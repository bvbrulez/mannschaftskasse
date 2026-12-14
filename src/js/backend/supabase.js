// Speicher-Anbindung für die Version auf GitHub Pages: Supabase (Datenbank, Anmeldung, Dateispeicher).
// Bildet dieselbe Schnittstelle nach wie der Speicher von claude.ai (doc/collection, onSnapshot,
// set/update/delete), damit der übrige Code für beide Versionen gleich bleibt.
// Wer was darf, entscheiden die Regeln in der Datenbank (supabase/schema.sql), nicht diese Datei.
import { createClient } from "@supabase/supabase-js";
import { h } from "../ui/dom.js";

const CFG = __SUPABASE__; // { url, key } aus config/supabase.json, beim Bauen eingesetzt
const BUCKET = "belege";
const newId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 20);

// Fehler auf die Codes abbilden, die die App kennt (siehe writeErr/uploadErr)
function mapErr(e) {
  const code = String(e?.code || ""), status = Number(e?.status || e?.statusCode || 0);
  if (code === "42501" || status === 401 || status === 403) return { code: "invalid_argument", message: e?.message };
  if (status === 413 || /too large|exceeded the maximum/i.test(e?.message || "")) return { code: "too_large", message: e?.message };
  return { code: "unavailable", message: e?.message };
}

function makeDb(sb) {
  const cols = new Map();
  const clone = d => structuredClone(d);
  const emit = c => { if (c.ready) for (const l of c.listeners) l.next(); };

  async function refresh(c) {
    const rows = new Map();
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("docs").select("id,data").eq("collection", c.name).range(from, from + 999);
      if (error) throw error;
      for (const r of data) rows.set(r.id, r.data);
      if (data.length < 1000) break;
    }
    c.rows = rows; c.ready = true; emit(c);
  }
  function col(name) {
    let c = cols.get(name);
    if (!c) {
      c = { name, rows: new Map(), listeners: new Set(), ready: false };
      cols.set(name, c);
      refresh(c).catch(e => { const err = mapErr(e); for (const l of c.listeners) l.error?.(err); });
    }
    return c;
  }
  // Ein Kanal für alle Änderungen; nach jedem (Wieder-)Verbinden alles neu laden, damit nichts verloren geht
  let first = true;
  sb.channel("docs").on("postgres_changes", { event: "*", schema: "public", table: "docs" }, p => {
    const row = p.eventType === "DELETE" ? p.old : p.new;
    const c = cols.get(row?.collection);
    if (!c) return;
    if (p.eventType === "DELETE") c.rows.delete(row.id); else c.rows.set(row.id, row.data);
    emit(c);
  }).subscribe(status => {
    if (status !== "SUBSCRIBED") return;
    if (first) { first = false; return; }
    for (const c of cols.values()) refresh(c).catch(() => {});
  });

  const docSnap = (c, id) => ({ exists: c.rows.has(id), id, data: () => clone(c.rows.get(id)), metadata: { fromCache: false } });
  const colSnap = c => { const docs = [...c.rows].map(([id, d]) => ({ id, data: () => clone(d) })); return { docs, size: docs.length, metadata: { fromCache: false } }; };
  const listen = (c, next, error) => { const l = { next, error }; c.listeners.add(l); if (c.ready) next(); return () => c.listeners.delete(l); };

  function doc(path) {
    const [name, id] = path.split("/");
    const c = () => col(name);
    const write = async (data) => {
      const { error } = await sb.from("docs").upsert({ collection: name, id, data, updated_at: new Date().toISOString() });
      if (error) throw mapErr(error);
      c().rows.set(id, clone(data)); emit(c());
    };
    return {
      id, path,
      async get() { const { data, error } = await sb.from("docs").select("data").match({ collection: name, id }).maybeSingle(); if (error) throw mapErr(error); return { exists: !!data, id, data: () => clone(data?.data), metadata: { fromCache: false } }; },
      onSnapshot(next, error) { const cc = c(); return listen(cc, () => next(docSnap(cc, id)), error); },
      set: data => write(data),
      async update(data) { const cur = c().rows.get(id) ?? (await this.get()).data() ?? {}; return write({ ...cur, ...data }); },
      async delete() {
        const { data, error } = await sb.from("docs").delete().match({ collection: name, id }).select("id");
        if (error) throw mapErr(error);
        if (!data?.length && c().rows.has(id)) throw { code: "invalid_argument" }; // Regel hat das Löschen verhindert
        c().rows.delete(id); emit(c());
      },
    };
  }
  return {
    doc,
    collection: name => ({
      doc: id => doc(name + "/" + (id || newId())),
      onSnapshot(next, error) { const c = col(name); return listen(c, () => next(colSnap(c)), error); },
    }),
  };
}

function makeAssets(sb) {
  const store = sb.storage.from(BUCKET);
  return {
    async upload(blob, opts) {
      const type = opts?.type || blob.type || "application/octet-stream";
      const id = newId() + (type === "application/pdf" ? ".pdf" : type === "image/png" ? ".png" : ".jpg");
      const { error } = await store.upload(id, blob, { contentType: type, upsert: false });
      if (error) throw mapErr(error);
      return { id, contentType: type };
    },
    async delete(id) { const { error } = await store.remove([id]); if (error) throw mapErr(error); },
  };
}

// Belege sind nicht öffentlich: angezeigt werden sie über Links, die eine Stunde gültig sind
function makeAssetUrl(sb) {
  const cache = new Map();
  return id => {
    const hit = cache.get(id);
    if (hit && hit.until > Date.now()) return hit.url;
    return sb.storage.from(BUCKET).createSignedUrl(id, 3600).then(({ data, error }) => {
      if (error) throw error;
      cache.set(id, { url: data.signedUrl, until: Date.now() + 50 * 60 * 1000 });
      return data.signedUrl;
    });
  };
}

// Dateien speichern: im normalen Browser per Download-Link
const downloads = {
  async save({ filename, data }) {
    const url = URL.createObjectURL(data);
    const a = Object.assign(document.createElement("a"), { href: url, download: filename });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return { status: "saved" };
  },
};

// Zugriffsliste: Kassenwart und Prinzen nach E-Mail-Adresse
function makeRoles(sb) {
  return {
    async list() { const { data, error } = await sb.from("roles").select("email,role").order("role").order("email"); if (error) throw mapErr(error); return data; },
    async add(email, role) { const { error } = await sb.from("roles").upsert({ email: email.trim().toLowerCase(), role }); if (error) throw mapErr(error); },
    async remove(email) { const { error } = await sb.from("roles").delete().eq("email", email); if (error) throw mapErr(error); },
  };
}

/* ---------- Bildschirme vor dem Laden der Kasse ---------- */
const card = (...kids) => h("section", { class: "card auth" }, ...kids);

function loginScreen(sb) {
  const email = h("input", { id: "loginEmail", type: "email", required: true, autocomplete: "email", placeholder: "name@example.de" });
  const err = h("p", { class: "err", hidden: true });
  const btn = h("button", { class: "btn primary", type: "submit" }, "Anmeldelink senden");
  const form = h("form", { class: "card auth", onsubmit: async e => {
    e.preventDefault(); err.hidden = true; btn.disabled = true;
    const { error } = await sb.auth.signInWithOtp({ email: email.value.trim(), options: { emailRedirectTo: location.origin + location.pathname } });
    btn.disabled = false;
    if (error) { err.textContent = error.status === 429 ? "Zu viele Versuche. Warte ein paar Minuten und versuche es dann noch einmal." : "Der Link konnte nicht verschickt werden. Prüfe die Adresse und versuche es noch einmal."; err.hidden = false; return; }
    form.replaceChildren(h("div", { class: "eyebrow" }, "Fast geschafft"), h("h2", null, "Schau in dein Postfach"),
      h("p", { class: "sub" }, `Wir haben einen Anmeldelink an ${email.value.trim()} geschickt. Öffne ihn am besten auf diesem Gerät. Der Link ist eine Stunde gültig.`),
      h("div", { class: "actions" }, h("button", { class: "btn", type: "button", onclick: () => location.reload() }, "Andere Adresse")));
  } },
    h("div", { class: "eyebrow" }, "Mannschaftskasse"), h("h2", null, "Anmelden"),
    h("p", { class: "sub" }, "Gib deine E-Mail-Adresse ein. Du bekommst einen Link, mit dem du dich ohne Passwort anmeldest. Sehen kannst du die Kasse, wenn der Kassenwart deine Adresse freigeschaltet hat."),
    h("label", { class: "f" }, "E-Mail", email), err, h("div", { class: "actions" }, btn));
  return form;
}
const notAllowedScreen = (email, sb) => card(h("div", { class: "eyebrow" }, "Kein Zugriff"), h("h2", null, "Noch nicht freigeschaltet"),
  h("p", { class: "sub" }, `Du bist als ${email} angemeldet. Diese Adresse ist für die Kasse noch nicht freigeschaltet. Bitte den Kassenwart, dich einzutragen, und lade die Seite danach neu.`),
  h("div", { class: "actions" }, h("button", { class: "btn", type: "button", onclick: () => sb.auth.signOut() }, "Abmelden"), h("button", { class: "btn primary", type: "button", onclick: () => location.reload() }, "Neu laden")));
const messageScreen = (title, text) => card(h("h2", null, title), h("p", { class: "sub" }, text));

export async function connect() {
  if (!CFG?.url || !CFG?.key) return { screen: () => messageScreen("Noch nicht eingerichtet", "Für diese Seite ist noch keine Supabase-Datenbank hinterlegt (config/supabase.json).") };
  const sb = createClient(CFG.url, CFG.key);
  const { data: { session } } = await sb.auth.getSession();
  sb.auth.onAuthStateChange(ev => { if ((ev === "SIGNED_IN" && !session) || ev === "SIGNED_OUT") location.reload(); });
  if (!session) return { screen: () => loginScreen(sb), signedOut: true };
  const email = session.user.email;
  const { data: role, error } = await sb.rpc("my_role");
  if (error) return { screen: () => messageScreen("Nicht erreichbar", "Die Kassendaten sind gerade nicht erreichbar. Lade die Seite in ein paar Minuten neu.") };
  const account = { email, logout: () => sb.auth.signOut() };
  if (!role) return { screen: () => notAllowedScreen(email, sb), account };
  const owner = role === "kassenwart";
  return { db: makeDb(sb), owner, dl: downloads, assets: owner ? makeAssets(sb) : null, assetUrl: makeAssetUrl(sb), account, roles: owner ? makeRoles(sb) : null };
}
