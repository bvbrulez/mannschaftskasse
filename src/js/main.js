// Einstieg: Start und Datenanbindung
import { connect } from "backend"; // claude.ai oder Supabase, je nach Bauvariante
import { setupInstall } from "./app/install.js";
import { render } from "./app/router.js";
import { setupTheme } from "./app/theme.js";
import { S } from "./core/state.js";
import { openTx } from "./dialogs/transaction-form.js";
import { icon } from "./ui/dom.js";

/* ---------- Start ---------- */
document.addEventListener("touchstart", () => {}, { passive: true });
const fab = document.getElementById("fab");
fab.append(icon("plus"));
fab.addEventListener("click", () => openTx({ type: "out" }));

setupTheme();
render();
setupInstall();

(async () => {
  const b = await connect().catch(() => ({}));
  S.account = b.account || null;
  if (b.screen) { S.screen = b.screen; S.badge = b.badge || null; render(); return; } // badge: Text oben rechts, z. B. „Anmeldung“
  if (!b.db) { S.dbMissing = true; render(); return; }
  const db = b.db;
  S.db = db;
  S.owner = b.owner === true;
  S.roleKnown = true;
  S.dl = S.owner ? b.dl : null;
  S.assets = S.owner ? b.assets : null;
  S.assetUrl = b.assetUrl || null;
  S.password = b.password || null;
  S.history = S.owner ? b.history || null : null; // Änderungsprotokoll (nur Supabase-Version)
  const slowT = setTimeout(() => { S.slow = true; render(); }, 10000);
  const done = k => { S.ready[k] = true; if (S.ready.s && S.ready.m && S.ready.t) clearTimeout(slowT); };
  const fail = k => () => { done(k); render(); };
  db.doc("settings/main").onSnapshot(s => { S.settings = s.exists ? s.data() : null; if (!s.metadata.fromCache || s.exists) done("s"); render(); }, fail("s"));
  db.collection("members").onSnapshot(s => { S.members = s.docs.map(d => ({ id: d.id, ...d.data() })); if (!s.metadata.fromCache || s.size) done("m"); render(); }, fail("m"));
  // Persönliche Daten: nur der Kassenwart darf sie lesen
  if (S.owner) db.collection("private").onSnapshot(s => { S.priv = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); render(); }, () => {});
  db.collection("tx").onSnapshot(s => { S.tx = s.docs.map(d => ({ id: d.id, ...d.data() })); if (!s.metadata.fromCache || s.size) done("t"); render(); }, fail("t"));
})();
