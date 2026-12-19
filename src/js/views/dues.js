// Ansicht Beiträge
import { go, render } from "../app/router.js";
import { feeFor, feeStatus, focusQuarter, memberOwes, paidFor, quarters } from "../core/calc.js";
import { ACCOUNTS } from "../core/constants.js";
import { fmt, fmtDate, qLabel, qOf, todayISO } from "../core/format.js";
import { avatar, sortedMembers } from "../core/names.js";
import { S } from "../core/state.js";
import { openTx } from "../dialogs/transaction-form.js";
import { h, icon } from "../ui/dom.js";
import { Sheet } from "../ui/sheet.js";

/* ---------- Beiträge ---------- */
export function viewDues() {
  const qs = quarters();
  if (!S.duesQ || !qs.includes(S.duesQ)) S.duesQ = focusQuarter();
  const q = S.duesQ, fee = feeFor(q);
  if (!S.members.length) return h("section", { class: "card" }, h("h2", null, "Beiträge"), h("div", { class: "empty" }, S.owner ? "Noch keine Mitglieder." : "Noch keine Mitglieder eingetragen.", S.owner ? h("button", { class: "btn primary", type: "button", onclick: () => go("mitglieder") }, "Mitglieder anlegen") : null));
  const ms = sortedMembers();
  const owing = ms.filter(m => memberOwes(m, q));
  const paidCount = owing.filter(m => paidFor(m.id, q) >= fee).length;
  const got = owing.reduce((a, m) => a + paidFor(m.id, q), 0), want = owing.length * fee;
  const act = (m, qq, st) => st.p >= feeFor(qq) ? () => showPayments(m, qq) : () => openTx({ type: "in", category: "Mitgliedsbeitrag", memberId: m.id, quarter: qq, amount: feeFor(qq) - st.p });

  const chips = h("div", { class: "chips", role: "group", "aria-label": "Quartal wählen" }, qs.map(x => h("button", { type: "button", "aria-pressed": String(x === q), onclick: () => { S.duesQ = x; render(); } }, qLabel(x))));
  const summary = h("div", { class: "progress" },
    h("div", { class: "card-h" }, h("b", null, `${paidCount} von ${owing.length} bezahlt`), h("span", { class: "sub amt" }, `${fmt(got)} von ${fmt(want)}`)),
    h("div", { class: "track" }, h("div", { class: "fill", style: `width:${want ? Math.min(100, got / want * 100).toFixed(1) : 0}%` })));

  // Im laufenden Quartal ist „offen“ noch kein Rückstand: Pille nur umrandet statt gefüllt
  const pc = (st, x) => "pill " + st.cls + (st.cls === "open" && x === qOf(todayISO()) ? " cur" : "");
  const mobile = h("div", { class: "list dues-mobile" }, ms.map(m => {
    const st = feeStatus(m, q);
    const inner = [avatar(m), h("div", { class: "txt" }, h("span", { class: "t1" }, m.name), h("span", { class: "t2" }, st.cls === "none" ? "in diesem Quartal nicht beitragspflichtig" : `Beitrag ${fmt(fee)}`)), h("span", { class: pc(st, q) }, st.txt)];
    return S.owner && st.cls !== "none" ? h("button", { class: "item", type: "button", onclick: act(m, q, st) }, inner) : h("div", { class: "item" }, inner);
  }));

  const head = h("tr", null, h("th", null, "Mitglied"), qs.map(x => h("th", { class: x === q ? "sel" : null }, qLabel(x))));
  const body = ms.map(m => h("tr", null, h("td", null, m.name), qs.map(x => {
    const st = feeStatus(m, x);
    const label = `${m.name}, ${qLabel(x)}: ${st.txt}`;
    return h("td", null, S.owner && st.cls !== "none"
      ? h("button", { class: pc(st, x), type: "button", title: st.p >= feeFor(x) ? "Zahlungen ansehen" : "Zahlung verbuchen", "aria-label": label, onclick: act(m, x, st) }, st.txt)
      : h("span", { class: pc(st, x), "aria-label": label }, st.txt));
  })));
  const matrix = h("div", { class: "matrix-wrap" }, h("table", { class: "matrix" }, h("thead", null, head), h("tbody", null, body)));

  return h("section", { class: "card" },
    h("div", { class: "card-h" }, h("h2", null, "Beiträge"), h("span", { class: "sub" }, `${fmt(fee)} pro Quartal`)),
    chips, summary,
    S.owner ? h("p", { class: "sub" }, "Tippe auf ein Mitglied, um die Zahlung zu verbuchen.") : null,
    mobile, matrix);
}

export function showPayments(m, q) {
  const list = S.tx.filter(t => t.type === "in" && t.category === "Mitgliedsbeitrag" && t.memberId === m.id && t.quarter === q);
  const d = document.getElementById("dlg");
  d.replaceChildren(h("form", { method: "dialog" }, h("div", { class: "grab" }),
    h("h3", null, `${m.name} · ${qLabel(q)}`),
    h("div", { class: "list" }, list.map(t => h("button", { class: "item", type: "button", onclick: () => { openTx(t); } },
      h("div", { class: "ic in" }, icon("in")), h("div", { class: "txt" }, h("span", { class: "t1" }, t.note || "Mitgliedsbeitrag"), h("span", { class: "t2" }, `${fmtDate(t.date)} · auf ${ACCOUNTS[t.account]}`)), h("span", { class: "amt pos" }, fmt(t.amount))))),
    h("div", { class: "actions" }, h("button", { class: "btn", type: "button", onclick: () => Sheet.close() }, "Schließen"))));
  Sheet.open();
}
