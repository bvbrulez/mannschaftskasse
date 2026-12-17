// Sicherung und Wiederherstellung der Supabase-Kasse (Tabellen docs, roles und docs_history, Belege im Bucket "belege").
//
//   node scripts/supabase-backup.mjs backup  <ordner>          Daten nach <ordner>/kasse.json, Belege nach <ordner>/belege/
//   node scripts/supabase-backup.mjs restore <ordner> --ja     Sicherung zurückspielen (überschreibt gleichnamige Einträge)
//
// Braucht den geheimen Schlüssel in SUPABASE_SECRET_KEY (sb_secret_… oder service_role).
// Die Adresse kommt aus SUPABASE_URL oder config/supabase.json.
// Gibt nie Kassendaten aus, nur Anzahlen.
// Meldet außerdem Belege, die zu keiner Buchung mehr gehören (verwaist) oder die einer Buchung fehlen;
// gelöscht wird dabei nichts. Die Namen stehen in kasse.json unter receiptCheck.
import fs from "node:fs";
import path from "node:path";

const BUCKET = "belege";
const PAGE = 1000;

export function config(env = process.env) {
  let url = env.SUPABASE_URL;
  if (!url) try { url = JSON.parse(fs.readFileSync("config/supabase.json", "utf8")).url; } catch (e) {}
  const key = (env.SUPABASE_SECRET_KEY || "").trim(); // beim Einfügen mitkopierte Leerzeichen/Zeilenumbrüche entfernen
  if (!url) throw new Error("Supabase-Adresse fehlt (SUPABASE_URL oder config/supabase.json).");
  if (!key) throw new Error("Geheimer Schlüssel fehlt (SUPABASE_SECRET_KEY).");
  const hint = keyHint(key);
  if (hint) throw new Error(hint);
  return { url: url.replace(/\/+$/, ""), key };
}

// Häufige Verwechslungen erkennen, ohne den Schlüssel auszugeben
export function keyHint(key) {
  if (key.startsWith("sb_publishable_")) return "SUPABASE_SECRET_KEY enthält den öffentlichen Schlüssel (sb_publishable_…). Nötig ist der geheime Schlüssel (sb_secret_…) aus Project Settings → API Keys.";
  if (/[•…*]/.test(key)) return "SUPABASE_SECRET_KEY enthält verdeckte Zeichen (•). Im Dashboard den Schlüssel erst aufdecken bzw. über das Kopier-Symbol kopieren.";
  if (key.startsWith("eyJ")) {
    try { const role = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role; if (role !== "service_role") return `SUPABASE_SECRET_KEY ist ein JWT-Schlüssel mit Rolle „${role}“. Nötig ist service_role oder ein geheimer Schlüssel (sb_secret_…).`; }
    catch (e) { return "SUPABASE_SECRET_KEY sieht aus wie ein JWT, ist aber unvollständig."; }
    return null;
  }
  if (!key.startsWith("sb_secret_")) return `SUPABASE_SECRET_KEY hat ein unbekanntes Format (${key.length} Zeichen, beginnt nicht mit sb_secret_). Nötig ist der geheime Schlüssel aus Project Settings → API Keys.`;
  return null;
}

function client({ url, key }, fetchImpl = fetch) {
  // Neue Schlüssel (sb_secret_…) gehören nur in den apikey-Header, alte JWT-Schlüssel zusätzlich in Authorization
  const auth = key.startsWith("sb_") ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };
  return async (p, opts = {}) => {
    const res = await fetchImpl(url + p, { ...opts, headers: { ...auth, ...(opts.headers || {}) } });
    if (!res.ok) {
      const extra = res.status === 401 ? ` (Schlüssel mit ${key.length} Zeichen, beginnt mit ${key.slice(0, 10)}…: gehört er zu ${url}?)` : "";
      throw new Error(`${opts.method || "GET"} ${p.split("?")[0]} → ${res.status} ${(await res.text()).slice(0, 200)}${extra}`);
    }
    return res;
  };
}

const ORDER = { docs: "collection,id", roles: "email", docs_history: "id" };

/** Belege im Speicher mit den Belegen in den Buchungen abgleichen. */
export function checkReceipts(docs, files) {
  const used = new Set(docs.filter(d => d.collection === "tx").flatMap(d => (d.data?.receipts || []).map(r => r.id)));
  const stored = new Set(files.map(f => f.name));
  return { orphans: [...stored].filter(n => !used.has(n)).sort(), missing: [...used].filter(n => !stored.has(n)).sort() };
}

async function readTable(req, table, select) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const rows = await (await req(`/rest/v1/${table}?select=${select}&order=${ORDER[table]}&offset=${from}&limit=${PAGE}`)).json();
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

async function listFiles(req) {
  const out = [];
  for (let offset = 0; ; offset += PAGE) {
    const rows = await (await req(`/storage/v1/object/list/${BUCKET}`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prefix: "", limit: PAGE, offset, sortBy: { column: "name", order: "asc" } }) })).json();
    out.push(...rows.filter(r => r.id).map(r => ({ name: r.name, type: r.metadata?.mimetype || "application/octet-stream" })));
    if (rows.length < PAGE) return out;
  }
}

export async function backup(dir, cfg = config(), fetchImpl = fetch) {
  const req = client(cfg, fetchImpl);
  const docs = await readTable(req, "docs", "collection,id,data,updated_at");
  const roles = await readTable(req, "roles", "email,role");
  const history = await readTable(req, "docs_history", "*");
  const files = await listFiles(req);
  fs.mkdirSync(path.join(dir, "belege"), { recursive: true });
  for (const f of files) {
    const buf = Buffer.from(await (await req(`/storage/v1/object/${BUCKET}/${encodeURIComponent(f.name)}`)).arrayBuffer());
    fs.writeFileSync(path.join(dir, "belege", f.name), buf);
  }
  const counts = {};
  for (const d of docs) counts[d.collection] = (counts[d.collection] || 0) + 1;
  const receiptCheck = checkReceipts(docs, files);
  fs.writeFileSync(path.join(dir, "kasse.json"), JSON.stringify({ created: new Date().toISOString(), source: cfg.url, counts, docs, roles, history, files, receiptCheck }, null, 1));
  return { counts, roles: roles.length, history: history.length, files: files.length, orphans: receiptCheck.orphans.length, missing: receiptCheck.missing.length };
}

export async function restore(dir, cfg = config(), fetchImpl = fetch) {
  const req = client(cfg, fetchImpl);
  const b = JSON.parse(fs.readFileSync(path.join(dir, "kasse.json"), "utf8"));
  const upsert = (table, rows) => rows.length && req(`/rest/v1/${table}`, { method: "POST",
    headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(rows) });
  // Protokoll nur in ein leeres Protokoll übernehmen (sonst doppelte Einträge), und vor den Dokumenten,
  // deren Zurückspielen selbst neue Einträge erzeugt. Neue IDs vergibt die Datenbank.
  const history = b.history || [];
  const historyEmpty = !(await (await req(`/rest/v1/docs_history?select=id&limit=1`)).json()).length;
  if (historyEmpty) for (let i = 0; i < history.length; i += 500)
    await upsert("docs_history", history.slice(i, i + 500).map(({ id, ...r }) => r));
  for (let i = 0; i < b.docs.length; i += 500) await upsert("docs", b.docs.slice(i, i + 500));
  await upsert("roles", b.roles);
  for (const f of b.files) {
    const buf = fs.readFileSync(path.join(dir, "belege", f.name));
    await req(`/storage/v1/object/${BUCKET}/${encodeURIComponent(f.name)}`, { method: "POST", headers: { "Content-Type": f.type, "x-upsert": "true" }, body: buf });
  }
  return { docs: b.docs.length, roles: b.roles.length, history: historyEmpty ? history.length : 0, historySkipped: !historyEmpty && history.length > 0, files: b.files.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, dir] = process.argv.slice(2);
  try {
    if (cmd === "backup" && dir) {
      const r = await backup(dir);
      console.log(`Gesichert: ${Object.entries(r.counts).map(([k, v]) => `${k} ${v}`).join(", ") || "keine Dokumente"}, Rollen ${r.roles}, Protokoll ${r.history}, Belege ${r.files}`);
      const gh = process.env.GITHUB_ACTIONS ? "::warning::" : "Hinweis: ";
      if (r.orphans) console.log(`${gh}${r.orphans} Beleg(e) im Speicher gehören zu keiner Buchung (verwaist). Namen in kasse.json unter receiptCheck.orphans; gelöscht wurde nichts.`);
      if (r.missing) console.log(`${gh}${r.missing} Beleg(e) fehlen im Speicher, obwohl eine Buchung sie nennt. Namen in kasse.json unter receiptCheck.missing.`);
    } else if (cmd === "restore" && dir) {
      if (!process.argv.includes("--ja")) { console.error("Zum Zurückspielen --ja anhängen. Gleichnamige Einträge in Supabase werden überschrieben."); process.exit(2); }
      const r = await restore(dir);
      console.log(`Zurückgespielt: ${r.docs} Dokumente, ${r.roles} Rollen, ${r.history} Protokolleinträge, ${r.files} Belege`);
      if (r.historySkipped) console.log("Protokoll nicht übernommen: Das Ziel hat schon eigene Einträge. Es steht weiter in kasse.json.");
    } else { console.error("Aufruf: node scripts/supabase-backup.mjs backup|restore <ordner> [--ja]"); process.exit(2); }
  } catch (e) { console.error("Fehler: " + e.message); process.exit(1); }
}
