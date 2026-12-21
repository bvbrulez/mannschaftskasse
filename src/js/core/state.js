// Ansichten, App-Zustand, Toast
import { h, haptic, icon } from "../ui/dom.js";

export const VIEWS = [
  { id: "uebersicht", label: "Übersicht", icon: "home" },
  { id: "beitraege", label: "Beiträge", icon: "dues" },
  { id: "buchungen", label: "Buchungen", icon: "list" },
  { id: "bericht", label: "Bericht", icon: "doc" },
  { id: "mitglieder", label: "Mitglieder", icon: "users" },
  { id: "einstellungen", label: "Einstellungen", icon: "gear", owner: true }
];
export const S = { settings: null, members: [], tx: [], priv: {}, ready: { s: false, m: false, t: false }, owner: false, db: null, dl: null, view: "uebersicht", duesQ: null, filt: { q: "alle", cat: "alle", acc: "alle", rc: "alle" }, assets: null };
export const hasRc = t => Array.isArray(t.receipts) && t.receipts.length > 0;
export const missingRc = () => S.tx.filter(t => t.type === "out" && !hasRc(t));
try { const v = localStorage.getItem("kasse.view"); if (VIEWS.some(x => x.id === v)) S.view = v; } catch (e) {}

let toastT, pending = null;
// Toast, optional mit Aktion (z. B. „Rückgängig“). Eine offene Aktion läuft ab, sobald ein neuer Toast kommt.
export function toast(msg, action) {
  const t = document.getElementById("toast");
  clearTimeout(toastT);
  if (pending) { const p = pending; pending = null; p.expire?.(); }
  pending = action || null;
  // replaceChildren macht aus null den Text „null“, darum nur vorhandene Teile übergeben
  t.replaceChildren(...[h("span", null, msg), action ? h("button", { type: "button", onclick: () => { const a = pending; pending = null; clearTimeout(toastT); t.hidden = true; a?.run(); } }, action.label) : null].filter(Boolean));
  t.hidden = false; haptic();
  toastT = setTimeout(() => { t.hidden = true; const p = pending; pending = null; p?.expire?.(); }, action ? 6000 : 2600);
}
// Erfolgsmeldung nach dem Speichern: davor zeichnet sich ein Haken (Bewegung in _feedback.scss)
export function toastDone(msg) {
  toast(msg);
  document.getElementById("toast").prepend(icon("check", "i check"));
}
