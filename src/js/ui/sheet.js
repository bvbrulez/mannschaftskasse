// Blatt (Dialog) mit Federphysik
import { h } from "./dom.js";

/* ---------- Sheet: Federphysik, 1:1-Ziehen, Schwung, Gummiband ----------
   Feder nach Apple-Parametern: Dämpfungsverhältnis + Response (s).
   Jede Animation startet vom aktuellen Wert und ist jederzeit greifbar. */
export const Sheet = (() => {
  const d = document.getElementById("dlg");
  const mq = q => window.matchMedia(q).matches;
  const isMobile = () => mq("(max-width: 999px)");
  const reduced = () => mq("(prefers-reduced-motion: reduce)");
  let y = 0, v = 0, target = 0, raf = 0, onRest = null, H = 600, drag = null, suppressClick = false;
  const range = () => isMobile() ? (H = d.getBoundingClientRect().height || window.innerHeight * 0.8) : 24;
  function paint() {
    const R = isMobile() ? H : 24, p = Math.min(1, Math.max(0, y / R));
    if (reduced()) { d.style.transform = "none"; d.style.opacity = String(1 - p); }
    else if (isMobile()) { d.style.transform = `translate3d(0,${y.toFixed(2)}px,0)`; d.style.opacity = ""; }
    else { d.style.transform = `translate3d(0,${y.toFixed(2)}px,0) scale(${(1 - 0.04 * p).toFixed(4)})`; d.style.opacity = String(1 - p); }
    d.style.setProperty("--scrim", (1 - p).toFixed(3));
  }
  function spring(to, { damping = 1, response = 0.35, velocity = v } = {}, done) {
    cancelAnimationFrame(raf);
    target = to; v = velocity; onRest = done || null;
    const k = (2 * Math.PI / response) ** 2, c = 4 * Math.PI * damping / response;
    let last = performance.now();
    const step = now => {
      const dt = Math.min(0.064, (now - last) / 1000); last = now;
      const n = Math.max(1, Math.ceil(dt / 0.004)), hh = dt / n;
      for (let i = 0; i < n; i++) { v += (-k * (y - target) - c * v) * hh; y += v * hh; }
      if (Math.abs(y - target) < 0.4 && Math.abs(v) < 12) {
        y = target; v = 0; paint(); raf = 0;
        const f = onRest; onRest = null; if (f) f(); return;
      }
      paint(); raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  function finishClose() { d.close(); d.style.transform = ""; d.style.opacity = ""; y = 0; v = 0; }
  function open() {
    if (!d.open) { d.showModal(); y = range(); v = 0; paint(); } else range();
    spring(0, { damping: 1, response: 0.35 }); // kritisch gedämpft: kein Überschwingen beim Öffnen
  }
  function close(velocity) {
    if (!d.open) return;
    spring(range(), { damping: 1, response: 0.3, velocity: velocity ?? v }, finishClose);
  }
  // Apples Projektion: wo würde der Schwung das Blatt hintragen?
  const project = (vel, rate = 0.998) => (vel / 1000) * rate / (1 - rate);
  const rubber = (over, dim, cst = 0.55) => (over * dim * cst) / (dim + cst * Math.abs(over));

  d.addEventListener("pointerdown", e => {
    if (!isMobile() || e.button !== 0 || !d.open) return;
    if (!e.target.closest(".grab, .card-h") || e.target.closest("button, input, select, textarea, a")) return;
    cancelAnimationFrame(raf); raf = 0; onRest = null; // greifen mitten im Flug: vom aktuellen Wert weiter
    range();
    drag = { id: e.pointerId, offset: e.clientY - y, startY: e.clientY, active: false, hist: [{ t: e.timeStamp, y }] };
  });
  d.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.active) {
      if (Math.abs(e.clientY - drag.startY) < 6) return; // kleine Schwelle, dann 1:1
      drag.active = true; d.setPointerCapture(e.pointerId); d.classList.add("dragging");
    }
    const raw = e.clientY - drag.offset;
    y = raw < 0 ? -rubber(-raw, H) : raw;
    paint();
    drag.hist.push({ t: e.timeStamp, y });
    if (drag.hist.length > 6) drag.hist.shift();
  });
  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const g = drag; drag = null; d.classList.remove("dragging");
    if (!g.active) { if (y !== 0) spring(0); return; }
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 0); // Klick nach dem Ziehen ist kein Tipp auf den Hintergrund
    // Geschwindigkeit nur aus den letzten 100 ms: stand der Finger still, gibt es keinen Schwung
    const recent = g.hist.filter(p => e.timeStamp - p.t < 100);
    const a = recent[0], b = recent[recent.length - 1];
    const vel = recent.length > 1 && b.t > a.t ? (b.y - a.y) / ((b.t - a.t) / 1000) : 0;
    if (y + project(vel) > H * 0.5) close(vel);                       // Schwung reicht: zu
    else spring(0, { damping: Math.abs(vel) > 300 ? 0.8 : 1, response: 0.3, velocity: vel }); // zurückfedern
  }
  d.addEventListener("pointerup", release);
  d.addEventListener("pointercancel", release);
  d.addEventListener("cancel", e => { e.preventDefault(); close(); }); // Esc
  d.addEventListener("click", e => { if (e.target === d && !suppressClick) close(); });  // Tipp auf den Hintergrund
  // Inhalt einsetzen und öffnen; wide: breite Variante, bis das Blatt zugeht
  function show(node, wide) {
    if (wide && !d.classList.contains("wide")) { d.classList.add("wide"); d.addEventListener("close", () => d.classList.remove("wide"), { once: true }); }
    d.replaceChildren(node); open();
  }
  return { open, close, show };
})();
export const closeBtn = (label = "Schließen") => h("button", { class: "btn small", type: "button", onclick: () => Sheet.close() }, label);
// Griff und Kopfzeile eines Blatts: Titel, rechts die Knöpfe
export const sheetHead = (title, ...btns) => [h("div", { class: "grab" }), h("div", { class: "card-h" }, h("h3", null, title), ...btns)];
