// Ansicht Übersicht
import { go, render } from "../app/router.js";
import { balances, feeFor, feeHistory, focusQuarter, isDue, openByMember, openDues, quarters, sumOf } from "../core/calc.js";
import { CAT_OUT, MONTHS } from "../core/constants.js";
import { fmt, fmtDate, qLabel, qOf, qStartISO, todayISO } from "../core/format.js";
import { avatar, fullName } from "../core/names.js";
import { S, missingRc } from "../core/state.js";
import { birthdayItem, upcomingBirthdays } from "../dialogs/member-detail.js";
import { openReminder } from "../dialogs/reminder.js";
import { openTx } from "../dialogs/transaction-form.js";
import { h, icon } from "../ui/dom.js";

/* ---------- Übersicht ---------- */
const SHORT = 5; // so viele Schuldner zeigt die Übersicht zugeklappt (bei genau einem mehr alle)
const BDAY_DAYS = 14; // Geburtstage der kommenden zwei Wochen
const sum2 = b => b.bank + b.paypal;
const pct = (v, all) => `${Math.round(v / all * 100)} %`;

/** Kassenstand am Start und am Ende jedes Monats bis heute (letzter Punkt: heute). */
export function trendPoints() {
  const st = qStartISO(S.settings.startQuarter || "2027-Q1"), today = todayISO();
  if (today < st) return [];
  const day = iso => Date.parse(iso) / 86400000; // Tage; ein Stand gilt am Ende seines Tages, darum „heute“ + 1
  const pts = [{ label: `Start ${fmtDate(st)}`, d: day(st), v: sum2(balances(st)) }];
  let [y, m] = st.split("-").map(Number);
  for (let i = 0; i < 240; i++) {
    const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1, next = `${ny}-${String(nm).padStart(2, "0")}-01`;
    if (next > today) { pts.push({ label: `Heute, ${fmtDate(today)}`, d: day(today) + 1, v: sum2(balances()) }); break; }
    pts.push({ label: `Ende ${MONTHS[m - 1]} ${y}`, d: day(next), v: sum2(balances(next)) });
    y = ny; m = nm;
  }
  return pts;
}

/* Verlauf des Kassenstands als Linie: zurückhaltend weiß, aktueller Punkt gold.
   Keine Fläche darunter: Die Skala beginnt nicht bei 0, eine Fläche sähe nach „fast leer“ aus.
   Zeiger oder Pfeiltasten wählen einen Punkt; die Zeile darunter nennt Monat und Stand. */
function trend() {
  const pts = trendPoints();
  if (pts.length < 2) return null;
  const W = 300, H = 56, pad = 6, vs = pts.map(p => p.v);
  // Sichtbare Spanne mindestens ein Viertel des Höchststands: kleine Schwankungen sollen klein aussehen
  const hi = Math.max(...vs), lo = Math.min(Math.min(...vs), hi - Math.max(hi - Math.min(...vs), Math.abs(hi) * 0.25)), span = hi - lo || 1;
  const d0 = pts[0].d, days = pts[pts.length - 1].d - d0;
  const X = i => (pts[i].d - d0) / days * W, // nach Datum: Der laufende Monat ist nur so breit wie seine Tage
     Y = v => pad + (1 - (v - lo) / span) * (H - 2 * pad);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(" ");
  const NS = "http://www.w3.org/2000/svg", el = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", "aria-hidden": "true" });
  svg.append(el("path", { d: line, class: "line", "vector-effect": "non-scaling-stroke" }));
  const at = i => ({ left: `${(X(i) / W * 100).toFixed(2)}%`, top: `${(Y(pts[i].v) / H * 100).toFixed(2)}%` });
  const place = (n, i) => Object.assign(n.style, at(i));
  const now = h("span", { class: "dot now" }), cur = h("span", { class: "dot cur", hidden: true });
  place(now, pts.length - 1);
  const first = pts[0], last = pts[pts.length - 1], delta = last.v - first.v;
  const summary = `${first.label.replace("Start ", "Seit ")}: ${delta > 0 ? "+" : ""}${fmt(delta)}`;
  const cap = h("div", { class: "trend-cap", id: "trendCap", "aria-live": "polite" }, summary);
  let sel = null;
  const show = i => { sel = i; if (i == null) { cur.hidden = true; cap.textContent = summary; return; } cur.hidden = false; place(cur, i); cap.textContent = `${pts[i].label} · ${fmt(pts[i].v)}`; };
  const pick = e => { const r = box.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * W;
    show(pts.reduce((best, _, i) => Math.abs(X(i) - x) < Math.abs(X(best) - x) ? i : best, 0)); };
  // Nach dem Antippen bleibt der Wert stehen, bis man woanders hintippt
  const outside = e => { if (!box.isConnected) return document.removeEventListener("pointerdown", outside); if (!box.contains(e.target)) show(null); };
  document.addEventListener("pointerdown", outside);
  const box = h("div", { class: "trend", id: "trend", tabindex: "0", role: "img",
    "aria-label": `Verlauf des Kassenstands, ${pts.length} Punkte, von ${fmt(first.v)} auf ${fmt(last.v)}. Pfeiltasten zeigen einzelne Monate.`,
    onpointermove: pick, onpointerdown: pick, onpointerleave: e => { if (e.pointerType !== "touch") show(null); }, onpointercancel: () => show(null), onblur: () => show(null),
    onkeydown: e => { if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return; e.preventDefault(); const i = sel ?? pts.length - 1; show(Math.max(0, Math.min(pts.length - 1, i + (e.key === "ArrowLeft" ? -1 : 1)))); } },
    svg, now, cur);
  return h("div", { class: "trend-wrap" }, box, cap);
}
export function viewOverview() {
  const b = balances(), total = b.bank + b.paypal;
  const pos = Math.max(0, b.bank) + Math.max(0, b.paypal) || 1;
  const hero = h("section", { class: "hero", "aria-label": "Kassenstand" },
    h("div", null, h("div", { class: "lbl" }, "Kassenstand"), h("div", { class: "big amt" }, fmt(total))),
    trend(),
    // Aufteilung auf die Konten: dünner geteilter Balken, Anteile stehen an den Kontonamen
    b.bank > 0 && b.paypal > 0 ? h("div", { class: "split", role: "img", id: "split", title: `Bankkonto ${pct(Math.max(0, b.bank), pos)} · PayPal ${pct(Math.max(0, b.paypal), pos)}`,
      "aria-label": `Aufteilung: Bankkonto ${fmt(b.bank)} (${pct(Math.max(0, b.bank), pos)}), PayPal ${fmt(b.paypal)} (${pct(Math.max(0, b.paypal), pos)})` },
      b.bank > 0 ? h("span", { class: "b", style: `flex-grow:${b.bank}` }) : null, b.paypal > 0 ? h("span", { class: "p", style: `flex-grow:${b.paypal}` }) : null) : null,
    h("div", { class: "accts" },
      h("div", { class: "acct", style: "--dot:var(--turf-ink)" }, h("span", null, "Bankkonto", h("i", null, pct(Math.max(0, b.bank), pos))), h("b", { class: "amt" }, fmt(b.bank))),
      h("div", { class: "acct", style: "--dot:var(--ball)" }, h("span", null, "PayPal", h("i", null, pct(Math.max(0, b.paypal), pos))), h("b", { class: "amt" }, fmt(b.paypal)))));

  const fq = focusQuarter();
  const inQ = sumOf("in", t => qOf(t.date) === fq), outQ = sumOf("out", t => qOf(t.date) === fq);
  const od = openDues();
  const quarter = h("section", { class: "card" },
    h("div", { class: "card-h" }, h("div", null, h("div", { class: "eyebrow" }, isDue(fq) ? "Aktuelles Quartal" : "Erstes Quartal"), h("h2", null, qLabel(fq))),
      S.owner ? h("div", { class: "actions desk" }, h("button", { class: "btn", type: "button", onclick: () => openTx({ type: "out" }) }, icon("out"), "Ausgabe"), h("button", { class: "btn primary", type: "button", onclick: () => openTx({ type: "in" }) }, icon("in"), "Einnahme")) : null),
    h("div", { class: "kpis" },
      h("div", { class: "kpi" }, h("span", null, "Einnahmen"), h("b", { class: "pos amt" }, fmt(inQ))),
      h("div", { class: "kpi" }, h("span", null, "Ausgaben"), h("b", { class: "out amt" }, fmt(outQ))),
      h("div", { class: "kpi" }, h("span", null, "Saldo"), h("b", { class: "amt" }, fmt(inQ - outQ))),
      h("div", { class: "kpi" }, h("span", null, "Offene Beiträge"), h("b", { class: "amt " + (od.sum ? "neg" : "") }, fmt(od.sum)))),
    h("p", { class: "sub" }, `${S.members.length} Mitglieder · Beitrag ${fmt(feeFor(fq))} pro Quartal`, ...feeHistory().filter(e => e.from > fq).slice(0, 1).map(e => ` · ab ${qLabel(e.from)}: ${fmt(e.fee)}`)),
    S.owner && missingRc().length ? h("button", { class: "hint", type: "button", onclick: () => { S.filt = { q: "alle", cat: "alle", acc: "alle", rc: "ohne" }; go("buchungen"); } }, icon("clip"),
      missingRc().length === 1 ? "1 Ausgabe ohne Beleg" : `${missingRc().length} Ausgaben ohne Beleg`) : null);

  const debtors = openByMember();
  const openCard = h("section", { class: "card" }, h("div", { class: "card-h" }, h("h3", null, "Wer muss noch zahlen?"), debtors.length ? h("span", { class: "pill open" }, `${debtors.length} offen`) : null),
    debtors.length ? h("div", { class: "list", id: "debtors" }, (debtors.length > SHORT + 1 && !S.allDebtors ? debtors.slice(0, SHORT) : debtors).map(x => {
      const inner = [avatar(x.m), h("div", { class: "txt" }, h("span", { class: "t1" }, x.m.name), h("span", { class: "t2" }, x.items.map(i => qLabel(i.q)).join(", "))), h("span", { class: "amt neg" }, fmt(x.sum)),
        S.owner ? h("span", { class: "ic bell", style: "width:32px;height:32px;border-radius:10px", title: "Erinnerung" }, icon("bell")) : null];
      return S.owner ? h("button", { class: "item", type: "button", "aria-label": `Erinnerung an ${x.m.name} vorbereiten`, onclick: () => openReminder(x.m) }, inner) : h("div", { class: "item" }, inner);
    }), debtors.length > SHORT + 1 ? h("button", { class: "more", type: "button", id: "debtorsMore", "aria-expanded": String(!!S.allDebtors), onclick: () => { S.allDebtors = !S.allDebtors; render(); } },
      S.allDebtors ? "Weniger anzeigen" : `Alle ${debtors.length} anzeigen`) : null)
      : h("p", { class: "sub" }, isDue(quarters()[0]) ? "Alle fälligen Beiträge sind bezahlt." : `Die ersten Beiträge werden am ${fmtDate(qStartISO(quarters()[0]))} fällig.`));

  // Sind keine Geburtstage in Sicht, nennt die Karte den nächsten, statt zu verschwinden
  const nextB = upcomingBirthdays(S.members, 366), soon = nextB.filter(x => x.days <= BDAY_DAYS);
  const bdayCard = h("section", { class: "card", id: "birthdays" }, h("div", { class: "card-h" }, h("h3", null, "Geburtstage"), h("span", { class: "sub" }, "nächste 2 Wochen")),
    soon.length ? h("div", { class: "list" }, soon.map(birthdayItem))
      : h("p", { class: "sub" }, nextB.length ? `Gerade keine. Als Nächstes: ${fullName(nextB[0].m)} am ${fmtDate(nextB[0].date).slice(0, 6)}` : "Noch keine Geburtstage eingetragen."));

  const byCat = CAT_OUT.map(c => ({ c, v: sumOf("out", t => t.category === c) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
  const max = Math.max(1, ...byCat.map(x => x.v));
  const catCard = h("section", { class: "card" }, h("h3", null, "Ausgaben nach Kategorie"),
    byCat.length ? h("div", { class: "bars" }, byCat.map(x => h("div", { class: "bar" }, h("div", { class: "lab" }, h("span", null, x.c), h("b", { class: "amt" }, fmt(x.v))), h("div", { class: "track" }, h("div", { class: "fill", style: `width:${(x.v / max * 100).toFixed(1)}%` })))))
      : h("p", { class: "sub" }, "Noch keine Ausgaben. Platzmiete, Heimspiele, Schiedsrichter und Trainer erscheinen hier, sobald sie gebucht sind."));

  let run = (S.settings.openingBank || 0) + (S.settings.openingPaypal || 0);
  // Nur begonnene Quartale (vor dem Start: das erste); die künftigen fasst eine blasse Zeile zusammen
  const shown = quarters().filter(q => q <= fq), later = quarters().filter(q => q > fq);
  const rows = shown.map(q => {
    const i = sumOf("in", t => qOf(t.date) === q), o = sumOf("out", t => qOf(t.date) === q);
    run += i - o;
    return h("tr", null, h("td", null, qLabel(q)), h("td", { class: "r pos hide-sm" }, fmt(i)), h("td", { class: "r hide-sm" }, fmt(o)), h("td", { class: "r" }, fmt(i - o)), h("td", { class: "r" }, h("b", null, fmt(run))));
  });
  const histCard = h("section", { class: "card" }, h("div", { class: "card-h" }, h("h3", null, "Verlauf nach Quartal"), h("span", { class: "sub" }, `Start: ${fmt((S.settings.openingBank || 0) + (S.settings.openingPaypal || 0))}`)),
    h("div", { style: "overflow-x:auto" }, h("table", { class: "qtab" }, h("thead", null, h("tr", null, h("th", null, "Quartal"), h("th", { class: "r hide-sm" }, "Einnahmen"), h("th", { class: "r hide-sm" }, "Ausgaben"), h("th", { class: "r" }, "Saldo"), h("th", { class: "r" }, "Stand"))), h("tbody", null, rows,
      later.length ? h("tr", { class: "later" }, h("td", { colspan: "5" }, `${later.length === 1 ? qLabel(later[0]) : `${qLabel(later[0])} bis ${qLabel(later[later.length - 1])}`}: noch nicht begonnen`)) : null))));

  return [h("div", { class: "cols hero-row" }, hero, quarter), h("div", { class: "cols two" }, h("div", { class: "cols" }, openCard, bdayCard), h("div", { class: "cols" }, catCard, histCard))];
}
