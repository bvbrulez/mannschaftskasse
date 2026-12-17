// Sicherung und Wiederherstellung gegen einen nachgebildeten Supabase-Server (node --test)
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { backup, restore, config, keyHint, checkReceipts } from "../../scripts/supabase-backup.mjs";

function fakeServer(state) {
  const seen = [];
  const f = async (url, opts = {}) => {
    const u = new URL(url), m = opts.method || "GET";
    seen.push({ m, p: u.pathname, h: opts.headers });
    const ok = body => new Response(typeof body === "string" || body instanceof Uint8Array ? body : JSON.stringify(body), { status: 200 });
    if (opts.headers?.apikey !== "sb_secret_test") return new Response("nope", { status: 401 });
    const table = u.pathname.match(/^\/rest\/v1\/(docs|roles|docs_history)$/)?.[1];
    if (table && m === "GET") { const off = +u.searchParams.get("offset") || 0, lim = +u.searchParams.get("limit"); return ok(state[table].slice(off, off + lim)); }
    if (table === "docs_history" && m === "POST") { for (const r of JSON.parse(opts.body)) state.docs_history.push({ id: state.docs_history.length + 1, ...r }); return ok(""); }
    if (table && m === "POST") { for (const r of JSON.parse(opts.body)) { const k = table === "docs" ? x => x.collection === r.collection && x.id === r.id : x => x.email === r.email; const i = state[table].findIndex(k); if (i >= 0) state[table][i] = r; else state[table].push(r); } return ok(""); }
    if (u.pathname === "/storage/v1/object/list/belege") { const b = JSON.parse(opts.body); return ok(Object.keys(state.files).slice(b.offset, b.offset + b.limit).map(n => ({ id: "x", name: n, metadata: { mimetype: "image/jpeg" } }))); }
    const file = u.pathname.match(/^\/storage\/v1\/object\/belege\/(.+)$/)?.[1];
    if (file && m === "GET") return ok(state.files[decodeURIComponent(file)]);
    if (file && m === "POST") { state.files[decodeURIComponent(file)] = new Uint8Array(opts.body); return ok(""); }
    return new Response("?", { status: 404 });
  };
  return { f, seen };
}

test("Konfiguration verlangt Adresse und geheimen Schlüssel", () => {
  assert.throws(() => config({ SUPABASE_URL: "https://x.supabase.co" }), /Schlüssel fehlt/);
  assert.deepEqual(config({ SUPABASE_URL: "https://x.supabase.co/", SUPABASE_SECRET_KEY: " sb_secret_k\n" }), { url: "https://x.supabase.co", key: "sb_secret_k" });
});

test("Sicherung (mit Seitenweise-Lesen) und Wiederherstellung in ein leeres Projekt", async () => {
  const docs = Array.from({ length: 1203 }, (_, i) => ({ collection: i ? "tx" : "settings", id: i ? "t" + i : "main", data: { amount: i }, updated_at: "2027-01-01" }));
  const history = [{ id: 7, op: "insert", collection: "tx", doc_id: "t1", new_data: { amount: 1 } }];
  const src = { docs, roles: [{ email: "kasse@example.de", role: "kassenwart" }], docs_history: history, files: { "a1.jpg": new Uint8Array([1, 2, 3]) } };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kasse-"));
  const cfg = { url: "https://x.supabase.co", key: "sb_secret_test" };
  const a = fakeServer(src);
  const r = await backup(dir, cfg, a.f);
  assert.deepEqual(r, { counts: { settings: 1, tx: 1202 }, roles: 1, history: 1, files: 1, orphans: 1, missing: 0 });
  assert.ok(a.seen.every(s => !s.h.Authorization), "neuer Schlüssel nur im apikey-Header");
  const saved = JSON.parse(fs.readFileSync(path.join(dir, "kasse.json"), "utf8"));
  assert.equal(saved.docs.length, 1203);
  assert.deepEqual([...fs.readFileSync(path.join(dir, "belege", "a1.jpg"))], [1, 2, 3]);

  const dst = { docs: [], roles: [], docs_history: [], files: {} };
  const b = fakeServer(dst);
  assert.deepEqual(await restore(dir, cfg, b.f), { docs: 1203, roles: 1, history: 1, historySkipped: false, files: 1 });
  assert.deepEqual(dst.docs_history, [{ id: 1, op: "insert", collection: "tx", doc_id: "t1", new_data: { amount: 1 } }], "neue ID vom Ziel");
  assert.equal(dst.docs.length, 1203);
  assert.deepEqual(dst.docs[5].data, { amount: 5 });
  assert.deepEqual(dst.roles, src.roles);
  assert.deepEqual([...dst.files["a1.jpg"]], [1, 2, 3]);

  // Zweites Zurückspielen: Protokoll ist nicht mehr leer und wird nicht verdoppelt
  assert.deepEqual(await restore(dir, cfg, b.f), { docs: 1203, roles: 1, history: 0, historySkipped: true, files: 1 });
  assert.equal(dst.docs_history.length, 1);
});

test("Falscher Schlüssel: verständlicher Fehler", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kasse-"));
  await assert.rejects(backup(dir, { url: "https://x.supabase.co", key: "falsch" }, fakeServer({ docs: [], roles: [], docs_history: [], files: {} }).f), /401/);
});

test("Verwechselte Schlüssel werden erkannt", () => {
  assert.match(keyHint("sb_publishable_abc"), /öffentlichen Schlüssel/);
  assert.match(keyHint("sb_secret_abc••••"), /verdeckte/);
  const jwt = r => "eyJhbGciOiJIUzI1NiJ9." + Buffer.from(JSON.stringify({ role: r })).toString("base64url") + ".x";
  assert.match(keyHint(jwt("anon")), /Rolle „anon“/);
  assert.equal(keyHint(jwt("service_role")), null);
  assert.equal(keyHint("sb_secret_abc"), null);
  assert.match(keyHint("irgendwas"), /unbekanntes Format \(9 Zeichen/);
});

test("Belege abgleichen: verwaiste und fehlende werden gemeldet, nicht gelöscht", () => {
  const docs = [
    { collection: "tx", id: "t1", data: { receipts: [{ id: "a.jpg" }, { id: "weg.pdf" }] } },
    { collection: "tx", id: "t2", data: { amount: 1 } },
    { collection: "members", id: "m1", data: { receipts: [{ id: "x.jpg" }] } }, // nur Buchungen zählen
  ];
  const files = [{ name: "a.jpg" }, { name: "alt.jpg" }, { name: "x.jpg" }];
  assert.deepEqual(checkReceipts(docs, files), { orphans: ["alt.jpg", "x.jpg"], missing: ["weg.pdf"] });
  assert.deepEqual(checkReceipts([], []), { orphans: [], missing: [] });
});
