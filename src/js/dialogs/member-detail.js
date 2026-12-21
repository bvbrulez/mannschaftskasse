// Geburtstage und Mitglied ansehen
import { focusQuarter } from "../core/calc.js";
import { fmtDate, qLabel, todayISO } from "../core/format.js";
import { avatar, fullName } from "../core/names.js";
import { birthDateOf, birthdayOf } from "../core/private.js";
import { copyText } from "./reminder.js";
import { h, icon } from "../ui/dom.js";
import { Sheet } from "../ui/sheet.js";

// Kassenwart: „geb. 14.03.1975“; Prinzen kennen nur Tag und Monat: „Geburtstag 14.03.“
export function birthdayLabel(m) {
  const full = birthDateOf(m), md = birthdayOf(m);
  if (full) { const [y, mo, d] = full.split("-"); return `geb. ${d}.${mo}.${y}`; }
  if (md) { const [mo, d] = md.split("-"); return `Geburtstag ${d}.${mo}.`; }
  return null;
}
export function upcomingBirthdays(ms, within) {
  const t = todayISO(), [ty] = t.split("-").map(Number), out = [];
  const t0 = new Date(t + "T00:00:00");
  for (const m of ms) {
    const md = birthdayOf(m);
    if (!md || (m.leaveQuarter && m.leaveQuarter < focusQuarter())) continue;
    const [bm, bd] = md.split("-").map(Number), by = birthDateOf(m) ? Number(birthDateOf(m).slice(0, 4)) : null;
    for (const y of [ty, ty + 1]) {
      const day = bm === 2 && bd === 29 && new Date(y, 1, 29).getMonth() !== 1 ? 28 : bd;
      const date = `${y}-${String(bm).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (date < t) continue;
      const days = Math.round((new Date(date + "T00:00:00") - t0) / 86400000);
      if (days <= within) out.push({ m, date, days, age: by ? y - by : null });
      break;
    }
  }
  return out.sort((a, b) => a.days - b.days);
}
// Zeile für die Geburtstagslisten (Übersicht und Mitglieder)
export const birthdayItem = x => h("div", { class: "item" },
  avatar(x.m),
  h("div", { class: "txt" }, h("span", { class: "t1" }, x.m.name), h("span", { class: "t2" }, x.age ? `wird ${x.age} · ${fmtDate(x.date).slice(0, 6)}` : fmtDate(x.date).slice(0, 6))),
  h("span", { class: "pill " + (x.days === 0 ? "paid" : "future") }, x.days === 0 ? "heute" : x.days === 1 ? "morgen" : `in ${x.days} Tagen`));
export function showMember(m) {
  const d = document.getElementById("dlg");
  const row = (k, v, copy) => h("div", { class: "item" }, h("div", { class: "txt" }, h("span", { class: "t2" }, k), h("span", { class: "t1", style: "user-select:text" }, v)),
    copy ? h("button", { class: "btn small", type: "button", onclick: () => copyText(v) }, icon("copy"), "Kopieren") : null);
  d.replaceChildren(h("form", { onsubmit: e => e.preventDefault() }, h("div", { class: "grab" }),
    h("div", { class: "card-h" }, h("h3", null, fullName(m)), h("button", { class: "btn small", type: "button", onclick: () => Sheet.close() }, "Schließen")),
    h("div", { class: "list" },
      m.jersey != null ? row("Trikotnummer", String(m.jersey)) : null,
      birthdayOf(m) ? row("Geburtstag", birthdayLabel(m).replace(/^Geburtstag |^geb\. /, "")) : null,
      row("Beitrag", m.leaveQuarter ? `${qLabel(m.joinQuarter)} bis ${qLabel(m.leaveQuarter)}` : `seit ${qLabel(m.joinQuarter)}`))));
  Sheet.open();
}
