// Ansicht Übersicht
import { go, render } from "../app/router.js";
import { balances, feeFor, feeHistory, focusQuarter, isDue, openByMember, openDues, quarters, sumOf } from "../core/calc.js";
import { CAT_OUT } from "../core/constants.js";
import { fmt, fmtDate, qLabel, qOf, qStartISO } from "../core/format.js";
import { avInit } from "../core/names.js";
import { S, missingRc } from "../core/state.js";
import { openReminder } from "../dialogs/reminder.js";
import { openTx } from "../dialogs/transaction-form.js";
import { h, icon } from "../ui/dom.js";

/* ---------- Übersicht ---------- */
const SHORT = 5; // so viele Schuldner zeigt die Übersicht zugeklappt (bei genau einem mehr alle)
export function viewOverview() {
  const b = balances(), total = b.bank + b.paypal;
  const pos = Math.max(0, b.bank) + Math.max(0, b.paypal) || 1;
  const hero = h("section", { class: "hero", "aria-label": "Kassenstand" },
    h("div", null, h("div", { class: "lbl" }, "Kassenstand"), h("div", { class: "big amt" }, fmt(total))),
    h("div", { class: "split", "aria-hidden": "true" }, h("span", { class: "b", style: `width:${(Math.max(0, b.bank) / pos * 100).toFixed(1)}%` }), h("span", { class: "p", style: `width:${(Math.max(0, b.paypal) / pos * 100).toFixed(1)}%` })),
    h("div", { class: "accts" },
      h("div", { class: "acct", style: "--dot:var(--turf-ink)" }, h("span", null, "Bankkonto"), h("b", { class: "amt" }, fmt(b.bank))),
      h("div", { class: "acct", style: "--dot:var(--ball)" }, h("span", null, "PayPal"), h("b", { class: "amt" }, fmt(b.paypal)))));

  const fq = focusQuarter();
  const inQ = sumOf("in", t => qOf(t.date) === fq), outQ = sumOf("out", t => qOf(t.date) === fq);
  const od = openDues();
  const quarter = h("section", { class: "card" },
    h("div", { class: "card-h" }, h("div", null, h("div", { class: "eyebrow" }, isDue(fq) ? "Aktuelles Quartal" : "Erstes Quartal"), h("h2", null, qLabel(fq))),
      S.owner ? h("div", { class: "actions desk" }, h("button", { class: "btn", type: "button", onclick: () => openTx({ type: "out" }) }, icon("out"), "Ausgabe"), h("button", { class: "btn primary", type: "button", onclick: () => openTx({ type: "in" }) }, icon("in"), "Einnahme")) : null),
    h("div", { class: "kpis" },
      h("div", { class: "kpi" }, h("span", null, "Einnahmen"), h("b", { class: "pos amt" }, fmt(inQ))),
      h("div", { class: "kpi" }, h("span", null, "Ausgaben"), h("b", { class: "neg amt" }, fmt(outQ))),
      h("div", { class: "kpi" }, h("span", null, "Saldo"), h("b", { class: "amt" }, fmt(inQ - outQ))),
      h("div", { class: "kpi" }, h("span", null, "Offene Beiträge"), h("b", { class: "amt " + (od.sum ? "neg" : "") }, fmt(od.sum)))),
    h("p", { class: "sub" }, `${S.members.length} Mitglieder · Beitrag ${fmt(feeFor(fq))} pro Quartal`, ...feeHistory().filter(e => e.from > fq).slice(0, 1).map(e => ` · ab ${qLabel(e.from)}: ${fmt(e.fee)}`)),
    S.owner && missingRc().length ? h("button", { class: "hint", type: "button", onclick: () => { S.filt = { q: "alle", cat: "alle", acc: "alle", rc: "ohne" }; go("buchungen"); } }, icon("clip"),
      missingRc().length === 1 ? "1 Ausgabe ohne Beleg" : `${missingRc().length} Ausgaben ohne Beleg`) : null);

  const debtors = openByMember();
  const openCard = h("section", { class: "card" }, h("div", { class: "card-h" }, h("h3", null, "Wer muss noch zahlen?"), debtors.length ? h("span", { class: "pill open" }, `${debtors.length} offen`) : null),
    debtors.length ? h("div", { class: "list", id: "debtors" }, (debtors.length > SHORT + 1 && !S.allDebtors ? debtors.slice(0, SHORT) : debtors).map(x => {
      const inner = [h("div", { class: "ic av" }, avInit(x.m)), h("div", { class: "txt" }, h("span", { class: "t1" }, x.m.name), h("span", { class: "t2" }, x.items.map(i => qLabel(i.q)).join(", "))), h("span", { class: "amt neg" }, fmt(x.sum)),
        S.owner ? h("span", { class: "ic", style: "width:32px;height:32px;border-radius:10px", title: "Erinnerung" }, icon("bell")) : null];
      return S.owner ? h("button", { class: "item", type: "button", "aria-label": `Erinnerung an ${x.m.name} vorbereiten`, onclick: () => openReminder(x.m) }, inner) : h("div", { class: "item" }, inner);
    }), debtors.length > SHORT + 1 ? h("button", { class: "more", type: "button", id: "debtorsMore", "aria-expanded": String(!!S.allDebtors), onclick: () => { S.allDebtors = !S.allDebtors; render(); } },
      S.allDebtors ? "Weniger anzeigen" : `Alle ${debtors.length} anzeigen`) : null)
      : h("p", { class: "sub" }, isDue(quarters()[0]) ? "Alle fälligen Beiträge sind bezahlt." : `Die ersten Beiträge werden am ${fmtDate(qStartISO(quarters()[0]))} fällig.`));

  const byCat = CAT_OUT.map(c => ({ c, v: sumOf("out", t => t.category === c) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
  const max = Math.max(1, ...byCat.map(x => x.v));
  const catCard = h("section", { class: "card" }, h("h3", null, "Ausgaben nach Kategorie"),
    byCat.length ? h("div", { class: "bars" }, byCat.map(x => h("div", { class: "bar" }, h("div", { class: "lab" }, h("span", null, x.c), h("b", { class: "amt" }, fmt(x.v))), h("div", { class: "track" }, h("div", { class: "fill", style: `width:${(x.v / max * 100).toFixed(1)}%` })))))
      : h("p", { class: "sub" }, "Noch keine Ausgaben. Platzmiete, Heimspiele, Schiedsrichter und Trainer erscheinen hier, sobald sie gebucht sind."));

  let run = (S.settings.openingBank || 0) + (S.settings.openingPaypal || 0);
  const rows = quarters().map(q => {
    const i = sumOf("in", t => qOf(t.date) === q), o = sumOf("out", t => qOf(t.date) === q);
    run += i - o;
    return h("tr", null, h("td", null, qLabel(q)), h("td", { class: "r pos hide-sm" }, fmt(i)), h("td", { class: "r neg hide-sm" }, fmt(o)), h("td", { class: "r" }, fmt(i - o)), h("td", { class: "r" }, h("b", null, fmt(run))));
  });
  const histCard = h("section", { class: "card" }, h("div", { class: "card-h" }, h("h3", null, "Verlauf nach Quartal"), h("span", { class: "sub" }, `Start: ${fmt((S.settings.openingBank || 0) + (S.settings.openingPaypal || 0))}`)),
    h("div", { style: "overflow-x:auto" }, h("table", null, h("thead", null, h("tr", null, h("th", null, "Quartal"), h("th", { class: "r hide-sm" }, "Einnahmen"), h("th", { class: "r hide-sm" }, "Ausgaben"), h("th", { class: "r" }, "Saldo"), h("th", { class: "r" }, "Stand"))), h("tbody", null, rows))));

  return [h("div", { class: "cols hero-row" }, hero, quarter), h("div", { class: "cols two" }, openCard, h("div", { class: "cols" }, catCard, histCard))];
}
