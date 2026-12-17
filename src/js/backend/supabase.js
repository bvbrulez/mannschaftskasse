// Speicher-Anbindung für die Version auf GitHub Pages: Supabase (Datenbank, Anmeldung mit E-Mail und Passwort, Dateispeicher).
// Bildet dieselbe Schnittstelle nach wie der Speicher von claude.ai (doc/collection, onSnapshot,
// set/update/delete), damit der übrige Code für beide Versionen gleich bleibt.
// Wer was darf, entscheiden die Regeln in der Datenbank (supabase/migrations), nicht diese Datei.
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
      const { error } = await sb.from("docs").upsert({ collection: name, id, data }) // updated_at setzt die Datenbank;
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

// Änderungsprotokoll (Tabelle docs_history, nur für den Kassenwart lesbar)
function makeHistory(sb) {
  const COLS = "id,at,op,doc_id,old_data,new_data,actor_email";
  const rows = async q => { const { data, error } = await q; if (error) throw mapErr(error); return data; };
  return {
    /** Alle Änderungen an einem Dokument, neueste zuerst. */
    list: (collection, id) => rows(sb.from("docs_history").select(COLS).eq("collection", collection).eq("doc_id", id).order("id", { ascending: false }).limit(100)),
    /** Letzte Löschungen einer Sammlung, neueste zuerst (auch solche, die schon wiederhergestellt sind). */
    deletions: collection => rows(sb.from("docs_history").select(COLS).eq("collection", collection).eq("op", "delete").order("id", { ascending: false }).limit(100)),
    /** Welche dieser Belege gibt es nicht mehr im Speicher? Bei unklarer Antwort gilt ein Beleg als vorhanden. */
    async missingReceipts(ids) {
      const out = [];
      for (const id of ids) {
        const { error } = await sb.storage.from(BUCKET).createSignedUrl(id, 60);
        if (error && (Number(error.statusCode || error.status) === 404 || /not.?found/i.test(error.message || ""))) out.push(id);
      }
      return out;
    },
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

// Eigenes Passwort ändern (nur für den Kassenwart angeboten)
function makePassword(sb) {
  return { async change(password) { const { error } = await sb.auth.updateUser({ password }); if (error) throw error; } };
}

/* ---------- Bildschirme vor dem Laden der Kasse ---------- */
const card = (...kids) => h("section", { class: "card auth" }, ...kids);

function loginScreen(sb) {
  const email = h("input", { id: "loginEmail", type: "email", required: true, autocomplete: "username", placeholder: "name@uhc-prinzen.de" });
  const pw = h("input", { id: "loginPassword", type: "password", required: true, autocomplete: "current-password" });
  const err = h("p", { class: "err", hidden: true });
  const btn = h("button", { class: "btn primary", type: "submit" }, "Anmelden");
  return h("form", { class: "card auth", onsubmit: async e => {
    e.preventDefault(); err.hidden = true; btn.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: email.value.trim().toLowerCase(), password: pw.value });
    btn.disabled = false;
    if (!error) return; // die Seite lädt nach der Anmeldung neu
    err.textContent = error.status === 429 ? "Zu viele Versuche. Warte ein paar Minuten und versuche es dann noch einmal."
      : error.status === 400 || error.status === 401 ? "E-Mail-Adresse oder Passwort stimmt nicht."
      : "Die Anmeldung hat nicht geklappt. Prüfe die Verbindung und versuche es noch einmal.";
    err.hidden = false; pw.select();
  } },
    h("div", { class: "eyebrow" }, "Mannschaftskasse"), h("h2", null, "Anmelden"),
    h("p", { class: "sub" }, "Melde dich mit der E-Mail-Adresse und dem Passwort an, die du vom Kassenwart bekommen hast."),
    h("label", { class: "f" }, "E-Mail", email), h("label", { class: "f" }, "Passwort", pw), err, h("div", { class: "actions" }, btn));
}
const notAllowedScreen = (email, sb) => card(h("div", { class: "eyebrow" }, "Kein Zugriff"), h("h2", null, "Noch nicht freigeschaltet"),
  h("p", { class: "sub" }, `Du bist als ${email} angemeldet. Dieses Konto hat keinen Zugriff auf die Kasse. Melde dich mit dem Konto an, das du vom Kassenwart bekommen hast.`),
  h("div", { class: "actions" }, h("button", { class: "btn", type: "button", onclick: () => sb.auth.signOut() }, "Abmelden"), h("button", { class: "btn primary", type: "button", onclick: () => location.reload() }, "Neu laden")));
const messageScreen = (title, text) => card(h("h2", null, title), h("p", { class: "sub" }, text));

/* ---------- Zweiter Faktor (TOTP) für den Kassenwart ----------
   Die Datenbank lässt den Kassenwart nur mit einer Anmeldung der Stufe aal2 (Passwort + Code) an die Daten.
   Darum führt die App ihn nach dem Passwort erst durch den Code bzw. die einmalige Einrichtung. */
const mfaErr = e => e?.status === 429 ? "Zu viele Versuche. Warte ein paar Minuten und versuche es dann noch einmal."
  : /verification_failed|challenge_expired|invalid.*code/i.test(`${e?.code} ${e?.message}`) ? "Der Code stimmt nicht. Nimm den aktuellen Code aus der App; er wechselt alle 30 Sekunden."
  : "Das hat nicht geklappt. Prüfe die Verbindung und versuche es noch einmal.";

function codeField() {
  return h("input", { id: "mfaCode", inputmode: "numeric", autocomplete: "one-time-code", pattern: "[0-9]{6}", maxlength: "6", required: true, placeholder: "123456" });
}
function verifyForm(sb, factorId, { button, before = [] }) {
  const code = codeField(), err = h("p", { class: "err", hidden: true });
  const btn = h("button", { class: "btn primary", type: "submit" }, button);
  return h("form", { class: "card auth", onsubmit: async e => {
    e.preventDefault(); err.hidden = true; btn.disabled = true;
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: code.value.trim() });
    btn.disabled = false;
    if (!error) return location.reload();
    err.textContent = mfaErr(error); err.hidden = false; code.select();
  } }, ...before, h("label", { class: "f" }, "Code aus der App", code), err,
    h("div", { class: "actions" }, h("button", { class: "btn", type: "button", onclick: () => sb.auth.signOut() }, "Abmelden"), btn));
}
const mfaCodeScreen = (sb, factorId) => verifyForm(sb, factorId, { button: "Bestätigen", before: [
  h("div", { class: "eyebrow" }, "Kassenwart"), h("h2", null, "Code eingeben"),
  h("p", { class: "sub" }, "Gib den 6-stelligen Code aus deiner Authenticator-App ein.")] });

function mfaEnrollScreen(sb, stale) {
  const err = h("p", { class: "err", hidden: true });
  const start = h("button", { class: "btn primary", type: "button", onclick: async () => {
    start.disabled = true; err.hidden = true;
    for (const f of stale) await sb.auth.mfa.unenroll({ factorId: f.id }); // abgebrochene frühere Versuche
    const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Prinzen-Kasse", issuer: "Prinzen-Kasse" });
    start.disabled = false;
    if (error) { err.textContent = mfaErr(error); err.hidden = false; return; }
    box.replaceWith(verifyForm(sb, data.id, { button: "Einrichtung abschließen", before: [
      h("div", { class: "eyebrow" }, "Schritt 2 von 2"), h("h2", null, "Code scannen"),
      h("p", { class: "sub" }, "Scanne den QR-Code mit der Authenticator-App und gib dann den Code ein, den sie anzeigt. Richtest du es auf dem Handy mit der App ein, tippe auf „In der App öffnen“."),
      h("img", { class: "qr", src: data.totp.qr_code, alt: "QR-Code für die Authenticator-App", width: "200", height: "200" }),
      h("a", { class: "openapp", id: "mfaOpenApp", href: data.totp.uri }, "In der App öffnen"),
      h("p", { class: "sub" }, "Scannen geht nicht? Diesen Schlüssel von Hand eintragen:"),
      h("p", { class: "secret", id: "mfaSecret" }, data.totp.secret.replace(/(.{4})/g, "$1 ").trim())] }));
  } }, "Einrichten");
  const box = card(h("div", { class: "eyebrow" }, "Kassenwart · Schritt 1 von 2"), h("h2", null, "Anmeldung mit Code einrichten"),
    h("p", { class: "sub" }, "Das Kassenwart-Konto darf Buchungen ändern. Darum braucht es neben dem Passwort einen zweiten Schritt: einen Code aus einer Authenticator-App auf deinem Handy, zum Beispiel Google Authenticator, Microsoft Authenticator, 1Password oder die Passwörter-App auf dem iPhone. Das ist einmalig; danach fragt die Kasse bei jeder Anmeldung nach dem Code."),
    err, h("div", { class: "actions" }, h("button", { class: "btn", type: "button", onclick: () => sb.auth.signOut() }, "Abmelden"), start));
  return box;
}

// Stufe der Anmeldung und Faktoren des Kontos; null, wenn Supabase nicht antwortet
async function mfaState(sb) {
  const [{ data: aal, error: e1 }, { data: f, error: e2 }] = await Promise.all([sb.auth.mfa.getAuthenticatorAssuranceLevel(), sb.auth.mfa.listFactors()]);
  if (e1 || e2) return null;
  return { level: aal.currentLevel, verified: f.totp.filter(x => x.status === "verified"), stale: f.all.filter(x => x.status !== "verified") };
}

export async function connect() {
  if (!CFG?.url || !CFG?.key) return { screen: () => messageScreen("Noch nicht eingerichtet", "Für diese Seite ist noch keine Supabase-Datenbank hinterlegt (config/supabase.json).") };
  const sb = createClient(CFG.url, CFG.key);
  const { data: { session } } = await sb.auth.getSession();
  sb.auth.onAuthStateChange(ev => { if ((ev === "SIGNED_IN" && !session) || ev === "SIGNED_OUT") location.reload(); });
  if (!session) return { screen: () => loginScreen(sb), signedOut: true };
  const email = session.user.email;
  const { data: role, error } = await sb.rpc("my_role");
  if (error) return { screen: () => messageScreen("Nicht erreichbar", "Die Kassendaten sind gerade nicht erreichbar. Lade die Seite in ein paar Minuten neu."), badge: "Nicht erreichbar" };
  const account = { email, logout: () => sb.auth.signOut() };
  if (!role) return { screen: () => notAllowedScreen(email, sb), account };
  const owner = role === "kassenwart";
  if (owner) {
    const mfa = await mfaState(sb);
    if (!mfa) return { screen: () => messageScreen("Nicht erreichbar", "Die Anmeldung ist gerade nicht erreichbar. Lade die Seite in ein paar Minuten neu."), account, badge: "Nicht erreichbar" };
    if (mfa.level !== "aal2") return { screen: () => mfa.verified.length ? mfaCodeScreen(sb, mfa.verified[0].id) : mfaEnrollScreen(sb, mfa.stale), account, badge: "Anmeldung" };
  }
  return { db: makeDb(sb), owner, dl: downloads, assets: owner ? makeAssets(sb) : null, assetUrl: makeAssetUrl(sb), account, password: owner ? makePassword(sb) : null, history: owner ? makeHistory(sb) : null };
}
