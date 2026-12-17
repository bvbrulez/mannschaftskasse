// Zugriffsregeln, Änderungsprotokoll und Zeitstempel der Supabase-Datenbank (node --test).
// Läuft in PGlite (Postgres als WebAssembly) gegen einen Nachbau von Supabase (supabase-stub.sql):
// erst das Grundschema, dann alle weiteren Migrationen, jeweils zweimal, um das gefahrlose Wiederholen zu prüfen.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(import.meta.dirname, "../..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");
const migrations = fs.readdirSync(path.join(root, "supabase/migrations")).filter(f => f.endsWith(".sql")).sort();
const konten = read("supabase/konten.sql");

// aal2: Anmeldung mit Passwort und Code aus der Authenticator-App; aal1: nur Passwort
const KASSE = { sub: "11111111-1111-4111-8111-111111111111", email: "kasse@example.de", role: "authenticated", aal: "aal2" };
const KASSE_NUR_PASSWORT = { ...KASSE, aal: "aal1" };
const PRINZ = { sub: "22222222-2222-4222-8222-222222222222", email: "reader@uhc-prinzen.de", role: "authenticated", aal: "aal1" };
const FREMD = { sub: "33333333-3333-4333-8333-333333333333", email: "fremd@example.de", role: "authenticated" };
const SERVICE = { role: "service_role" };

let db;

/** SQL als bestimmte Person ausführen, wie PostgREST es tut: Rolle und JWT-Angaben nur für diese Transaktion. */
async function as(who, sql, params = []) {
  return db.transaction(async tx => {
    await tx.query(`select set_config('role', $1, true), set_config('request.jwt.claims', $2, true)`,
      [who?.role || "anon", who ? JSON.stringify(who) : ""]);
    return (await tx.query(sql, params)).rows;
  });
}
const denied = (p, msg) => assert.rejects(p, /permission denied|row-level security|violates/, msg);
const ids = rows => rows.map(r => `${r.collection}/${r.id}`).sort();

before(async () => {
  db = new PGlite();
  await db.exec(read("tests/db/supabase-stub.sql"));
  for (const u of [KASSE, PRINZ, FREMD]) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u.sub, u.email]);
  for (let i = 0; i < 2; i++) for (const f of migrations) await db.exec(read(`supabase/migrations/${f}`));
  await db.exec(konten.replace("'KASSENWART-EMAIL'", `'${KASSE.email}'`));
  await db.exec(`insert into storage.objects (bucket_id, name) values ('belege', 'a.jpg')`);
  for (const [c, id] of [["settings", "main"], ["members", "m1"], ["tx", "t1"], ["private", "m1"]])
    await as(KASSE, `insert into public.docs (collection, id, data) values ($1, $2, '{"v":1}')`, [c, id]);
});

test("Konten-Skript bricht ab, solange der Platzhalter drinsteht", async () => {
  await assert.rejects(db.exec(konten), /check constraint/);
  assert.equal((await db.query(`select count(*)::int n from public.roles`)).rows[0].n, 2);
});

test("Ohne Anmeldung: kein Zugriff auf Kassendaten, nur keepalive", async () => {
  await denied(as(null, `select * from public.docs`));
  await denied(as(null, `select * from public.roles`));
  await denied(as(null, `select * from public.docs_history`));
  await denied(as(null, `select public.my_role()`));
  assert.deepEqual(await as(null, `select public.keepalive() k`), [{ k: 1 }]);
});

test("Angemeldet ohne Rolle: sieht nichts, schreibt nichts", async () => {
  assert.deepEqual(await as(FREMD, `select * from public.docs`), []);
  assert.deepEqual(await as(FREMD, `select * from public.roles`), []);
  assert.deepEqual(await as(FREMD, `select * from public.docs_history`), []);
  assert.deepEqual(await as(FREMD, `select name from storage.objects`), []);
  assert.deepEqual(await as(FREMD, `select public.my_role() r`), [{ r: null }]);
  await denied(as(FREMD, `insert into public.docs (collection, id, data) values ('tx', 'x', '{}')`));
  await denied(as(FREMD, `insert into public.roles values ('fremd@example.de', 'kassenwart')`));
});

test("Prinz: liest alles außer private, ändert nichts", async () => {
  assert.deepEqual(ids(await as(PRINZ, `select collection, id from public.docs`)), ["members/m1", "settings/main", "tx/t1"]);
  assert.deepEqual(await as(PRINZ, `select email, role from public.roles`), [{ email: PRINZ.email, role: "prinz" }]);
  assert.deepEqual(await as(PRINZ, `select name from storage.objects`), [{ name: "a.jpg" }]);
  assert.deepEqual(await as(PRINZ, `select * from public.docs_history`), []);
  await denied(as(PRINZ, `insert into public.docs (collection, id, data) values ('tx', 'x', '{}')`));
  assert.deepEqual(await as(PRINZ, `update public.docs set data = '{"v":9}' returning id`), []);
  assert.deepEqual(await as(PRINZ, `delete from public.docs returning id`), []);
  assert.deepEqual(await as(PRINZ, `update public.roles set role = 'kassenwart' returning email`), []);
  await denied(as(PRINZ, `insert into storage.objects (bucket_id, name) values ('belege', 'b.jpg')`));
  assert.deepEqual(await as(PRINZ, `delete from storage.objects returning name`), []);
});

test("Kassenwart: liest und schreibt alles", async () => {
  assert.equal((await as(KASSE, `select * from public.docs`)).length, 4);
  assert.equal((await as(KASSE, `select * from public.roles`)).length, 2);
  await as(KASSE, `insert into public.docs (collection, id, data) values ('tx', 'k1', '{}')`);
  assert.deepEqual(await as(KASSE, `delete from public.docs where id = 'k1' returning id`), [{ id: "k1" }]);
  await as(KASSE, `insert into storage.objects (bucket_id, name) values ('belege', 'k.jpg')`);
  assert.deepEqual(await as(KASSE, `delete from storage.objects where name = 'k.jpg' returning name`), [{ name: "k.jpg" }]);
});

test("Nur bekannte Sammlungen", async () => {
  await assert.rejects(as(KASSE, `insert into public.docs (collection, id, data) values ('sonstiges', 'x', '{}')`), /docs_collection_check/);
});

test("Zeitstempel setzt die Datenbank, außer beim Zurückspielen mit geheimem Schlüssel", async () => {
  const [a] = await as(KASSE, `insert into public.docs (collection, id, data, updated_at) values ('tx', 'z1', '{}', '2000-01-01') returning updated_at`);
  assert.ok(a.updated_at > new Date("2026-01-01"), "Gerätezeit wird überschrieben");
  const [b] = await as(SERVICE, `insert into public.docs (collection, id, data, updated_at) values ('tx', 'z2', '{}', '2000-01-01') returning updated_at`);
  assert.equal(b.updated_at.toISOString(), "2000-01-01T00:00:00.000Z");
  await as(SERVICE, `delete from public.docs where id in ('z1', 'z2')`);
});

test("Änderungsprotokoll: jede Änderung mit Konto, nur für den Kassenwart lesbar", async () => {
  await as(KASSE, `insert into public.docs (collection, id, data) values ('tx', 'h1', '{"betrag":10}')`);
  await as(KASSE, `update public.docs set data = '{"betrag":12}' where id = 'h1'`);
  await as(KASSE, `update public.docs set data = '{"betrag":12}' where id = 'h1'`); // unverändert: kein Eintrag
  await as(KASSE, `delete from public.docs where id = 'h1'`);
  const h = await as(KASSE, `select op, old_data, new_data, actor_id, actor_email from public.docs_history where doc_id = 'h1' order by id`);
  assert.deepEqual(h.map(r => [r.op, r.old_data, r.new_data]), [
    ["insert", null, { betrag: 10 }],
    ["update", { betrag: 10 }, { betrag: 12 }],
    ["delete", { betrag: 12 }, null],
  ]);
  assert.ok(h.every(r => r.actor_id === KASSE.sub && r.actor_email === KASSE.email));

  await denied(as(KASSE, `insert into public.docs_history (op, collection, doc_id) values ('insert', 'tx', 'fake')`), "Protokoll nicht von Hand beschreibbar");
  await denied(as(KASSE, `delete from public.docs_history`), "Protokoll nicht löschbar");
  await denied(as(KASSE, `update public.docs_history set actor_email = 'x'`), "Protokoll nicht änderbar");
  await denied(as(KASSE, `select public.docs_log()`), "Trigger-Funktion nicht direkt aufrufbar");
});

test("Rolle hängt am Konto: E-Mail-Wechsel sperrt niemanden aus, fremde Adresse im Token bringt nichts", async () => {
  // Das Lesekonto ändert seine Adresse (wie per supabase.auth.updateUser({ email }))
  const neu = { ...PRINZ, email: "andere@example.de" };
  await db.query(`update auth.users set email = $1 where id = $2`, [neu.email, PRINZ.sub]);
  assert.deepEqual(await as(neu, `select public.my_role() r`), [{ r: "prinz" }]);
  assert.equal((await as(neu, `select * from public.docs`)).length, 3);
  assert.deepEqual(await as(neu, `select role from public.roles`), [{ role: "prinz" }]);
  await db.query(`update auth.users set email = $1 where id = $2`, [PRINZ.email, PRINZ.sub]);

  // Fremdes Konto mit der Kassenwart-Adresse im Token: keine Rolle
  const falsch = { ...FREMD, email: KASSE.email };
  assert.deepEqual(await as(falsch, `select public.my_role() r`), [{ r: null }]);
  assert.deepEqual(await as(falsch, `select * from public.docs`), []);
});

test("Konten-Skript verknüpft Konten, auch wenn sie erst später angelegt werden", async () => {
  const spaet = { sub: "44444444-4444-4444-8444-444444444444", email: "spaet@example.de", role: "authenticated" };
  await db.exec(`insert into public.roles (email, role) values ('${spaet.email}', 'prinz')`);
  assert.deepEqual((await db.query(`select user_id from public.roles where email = $1`, [spaet.email])).rows, [{ user_id: null }]);
  assert.deepEqual(await as(spaet, `select public.my_role() r`), [{ r: null }], "ohne Konto keine Rolle");

  await db.query(`insert into auth.users (id, email) values ($1, $2)`, [spaet.sub, spaet.email]);
  await db.exec(`insert into public.roles (email, role) values ('${spaet.email}', 'prinz') on conflict (email) do update set role = excluded.role`);
  assert.deepEqual(await as(spaet, `select public.my_role() r`), [{ r: "prinz" }]);

  // Adresse in roles ändern: Verknüpfung folgt der neuen Adresse
  await db.exec(`update public.roles set email = '${FREMD.email}' where email = '${spaet.email}'`);
  assert.deepEqual(await as(spaet, `select public.my_role() r`), [{ r: null }]);
  assert.deepEqual(await as(FREMD, `select public.my_role() r`), [{ r: "prinz" }]);
  await db.exec(`delete from public.roles where email = '${FREMD.email}'`);

  // Konto gelöscht: Rolle bleibt eingetragen, wirkt aber nicht mehr
  await db.query(`delete from auth.users where id = $1`, [spaet.sub]);
  assert.equal((await db.query(`select count(*)::int n from public.roles`)).rows[0].n, 2);
});

test("Verknüpfungs-Funktion ist nicht direkt aufrufbar", async () => {
  await denied(as(KASSE, `select public.roles_link_user()`));
});

test("Kassenwart nur mit Passwort (ohne Code): sieht nichts, ändert nichts", async () => {
  const K = KASSE_NUR_PASSWORT;
  assert.deepEqual(await as(K, `select public.my_role() r, public.is_kassenwart() k`), [{ r: "kassenwart", k: false }], "App erfährt die Rolle, um den Code abzufragen");
  assert.deepEqual(await as(K, `select * from public.docs`), []);
  assert.deepEqual(await as(K, `select * from public.docs_history`), []);
  assert.deepEqual(await as(K, `select name from storage.objects`), []);
  assert.deepEqual(await as(K, `select role from public.roles`), [{ role: "kassenwart" }], "nur der eigene Eintrag");
  await denied(as(K, `insert into public.docs (collection, id, data) values ('tx', 'x', '{}')`));
  assert.deepEqual(await as(K, `update public.docs set data = '{}' returning id`), []);
  assert.deepEqual(await as(K, `delete from public.docs returning id`), []);
  await denied(as(K, `insert into public.roles (email, role) values ('neu@example.de', 'prinz')`));
  await denied(as(K, `insert into storage.objects (bucket_id, name) values ('belege', 'x.jpg')`));
  assert.deepEqual(await as(K, `delete from storage.objects returning name`), []);
});

test("Code-Stufe hilft nur dem Kassenwart-Konto", async () => {
  assert.deepEqual(await as({ ...PRINZ, aal: "aal2" }, `select public.is_kassenwart() k`), [{ k: false }]);
  await denied(as({ ...PRINZ, aal: "aal2" }, `insert into public.docs (collection, id, data) values ('tx', 'x', '{}')`));
  assert.deepEqual(await as({ ...FREMD, aal: "aal2" }, `select * from public.docs`), []);
  await denied(as(null, `select public.is_kassenwart()`));
});
