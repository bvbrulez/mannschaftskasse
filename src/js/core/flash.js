// Kurze Hervorhebung einer Zeile, z. B. nach „Rückgängig“: zeigt, wo der Eintrag wieder steht.
// Die Ansichten werden bei jeder Datenänderung neu gebaut. Darum merkt sich dieses Modul den Pfad
// (Zeilen tragen ihn als data-doc) und setzt eine schon laufende Animation an derselben Stelle fort.
const SHOW = 1800;   // Dauer in ms, passt zu row-flash in _lists.scss
const WAIT = 8000;   // so lange darf die Zeile auf sich warten lassen (Netz, andere Ansicht)
let cur = null;      // { path, asked, start }

export function flash(path) { cur = { path, asked: performance.now(), start: null }; }
export function clearFlash() { cur = null; }

/** Nach jedem Zeichnen aufrufen. */
export function applyFlash(root) {
  if (!cur) return;
  const now = performance.now();
  if (cur.start == null ? now - cur.asked > WAIT : now - cur.start >= SHOW) { cur = null; return; }
  const row = [...root.querySelectorAll("[data-doc]")].find(e => e.dataset.doc === cur.path);
  if (!row) return;
  const first = cur.start == null;
  if (first) cur.start = now;
  const gone = now - cur.start;
  row.classList.add("flash");
  row.style.animationDelay = `-${Math.round(gone)}ms`;
  setTimeout(() => { row.classList.remove("flash"); row.style.animationDelay = ""; }, SHOW - gone);
  // Nur scrollen, wenn die Zeile nicht zu sehen ist
  if (first) row.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
