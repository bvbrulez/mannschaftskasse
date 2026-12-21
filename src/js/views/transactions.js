// Ansicht Buchungen
import { exportCsv } from "../app/export.js";
import { render } from "../app/router.js";
import { quarters } from "../core/calc.js";
import { ACCOUNTS, CAT_IN, CAT_OUT, MONTHS } from "../core/constants.js";
import { fmt, fmtDate, qLabel, qOf } from "../core/format.js";
import { memberName } from "../core/names.js";
import { S, hasRc } from "../core/state.js";
import { showReceipts } from "../dialogs/receipts.js";
import { openImport } from "../dialogs/import.js";
import { openTx } from "../dialogs/transaction-form.js";
import { h, icon, opt } from "../ui/dom.js";

/* ---------- Buchungen ---------- */
export function txItem(t) {
  // Das Wichtigste zuerst, weil die Zeile auf dem Handy abgeschnitten wird:
  // Beitrag → Mitglied und Quartal; Ausgabe → Empfänger, dann Kategorie; Konto zuletzt.
  const acct = `${t.type === "in" ? "auf" : "von"} ${ACCOUNTS[t.account]}`;
  const meta = t.type === "transfer" ? `${ACCOUNTS[t.account]} → ${ACCOUNTS[t.toAccount]}`
    : t.memberId ? `${memberName(t.memberId)} · ${qLabel(t.quarter)} · ${acct}`
    : t.payee ? `an ${t.payee} · ${t.category} · ${acct}`
    : `${t.category} · ${acct}`;
  const cls = t.type === "in" ? "in" : t.type === "out" ? "out" : "";
  const inner = [
    h("div", { class: "ic " + cls }, icon(t.type === "in" ? "in" : t.type === "out" ? "out" : "swap")),
    h("div", { class: "txt" }, h("span", { class: "t1" }, t.note || (t.type === "transfer" ? "Umbuchung" : t.category), hasRc(t) ? icon("clip", "i mini") : null), h("span", { class: "t2" }, `${fmtDate(t.date).slice(0, 6)} · ${meta}`)),
    h("span", { class: "amt " + (cls === "in" ? "pos" : cls === "out" ? "out" : "") }, (t.type === "out" ? "−" : t.type === "in" ? "+" : "") + fmt(t.amount))];
  const label = `${t.note || t.category}, ${fmt(t.amount)}${hasRc(t) ? ", mit Beleg" : ""}`;
  const doc = "tx/" + t.id; // für die Hervorhebung nach „Rückgängig“
  if (S.owner) return h("button", { class: "item", "data-doc": doc, type: "button", "aria-label": "Buchung bearbeiten: " + label, onclick: () => openTx(t) }, inner);
  return hasRc(t) ? h("button", { class: "item", "data-doc": doc, type: "button", "aria-label": "Beleg ansehen: " + label, onclick: () => showReceipts(t) }, inner) : h("div", { class: "item" }, inner);
}
export function viewTx() {
  const f = S.filt, qs = quarters();
  // Filter als Chips in einer Zeile: zeigen die aktuelle Wahl, aktive sind hervorgehoben
  const chip = (id, label, val, opts, on) => h("select", { id, class: "fchip" + (val !== "alle" ? " on" : ""), "aria-label": label, onchange: e => { on(e.target.value); render(); } }, opts.map(([v, l]) => opt(v, l, v === val)));
  const active = ["q", "cat", "acc", "rc"].some(k => f[k] !== "alle");
  const filters = h("div", { class: "fchips", role: "group", "aria-label": "Filter" },
    chip("fQ", "Quartal", f.q, [["alle", "Alle Quartale"], ...qs.map(q => [q, qLabel(q)])], v => f.q = v),
    chip("fCat", "Kategorie", f.cat, [["alle", "Alle Kategorien"], ...[...CAT_IN, ...CAT_OUT, "Umbuchung"].map(c => [c, c])], v => f.cat = v),
    chip("fAcc", "Konto", f.acc, [["alle", "Beide Konten"], ["bank", "Bankkonto"], ["paypal", "PayPal"]], v => f.acc = v),
    chip("fRc", "Beleg", f.rc, [["alle", "Mit und ohne Beleg"], ["mit", "Mit Beleg"], ["ohne", "Ohne Beleg"]], v => f.rc = v),
    active ? h("button", { class: "fchip reset", type: "button", id: "fReset", onclick: () => { S.filt = { q: "alle", cat: "alle", acc: "alle", rc: "alle" }; render(); } }, "Zurücksetzen") : null);
  const list = S.tx.filter(t => (f.q === "alle" || qOf(t.date) === f.q) && (f.cat === "alle" || (f.cat === "Umbuchung" ? t.type === "transfer" : t.category === f.cat)) && (f.acc === "alle" || t.account === f.acc || t.toAccount === f.acc)
      && (f.rc === "alle" || (f.rc === "mit" ? hasRc(t) : t.type === "out" && !hasRc(t))))
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.created || 0) - (a.created || 0));
  let sIn = 0, sOut = 0; for (const t of list) { if (t.type === "in") sIn += t.amount; if (t.type === "out") sOut += t.amount; }

  const groups = []; let cur = null;
  for (const t of list) { const k = t.date.slice(0, 7); if (!cur || cur.k !== k) { cur = { k, items: [] }; groups.push(cur); } cur.items.push(t); }
  const body = list.length ? h("div", { class: "list" }, groups.map(g => {
    const [y, m] = g.k.split("-").map(Number);
    const net = g.items.reduce((a, t) => a + (t.type === "in" ? t.amount : t.type === "out" ? -t.amount : 0), 0);
    return [h("div", { class: "group-h" }, h("span", null, `${MONTHS[m - 1]} ${y}`), h("span", { class: "amt" }, (net > 0 ? "+" : "") + fmt(net))), g.items.map(txItem)];
  })) : h("div", { class: "empty" }, S.tx.length ? "Keine Buchungen für diese Auswahl." : (S.owner ? "Noch keine Buchungen. Erfasse die erste Einnahme oder Ausgabe." : "Noch keine Buchungen erfasst."),
    S.owner && !S.tx.length ? h("button", { class: "btn primary", type: "button", onclick: () => openTx({ type: "out" }) }, icon("plus"), "Buchung erfassen") : null);

  return h("section", { class: "card" },
    h("div", { class: "card-h" }, h("h2", null, "Buchungen"),
      S.owner ? h("div", { class: "actions" },
        h("button", { class: "btn quiet", type: "button", onclick: () => openImport() }, icon("up"), "Import"),
        S.dl ? h("button", { class: "btn quiet", type: "button", onclick: () => exportCsv(list) }, icon("dl"), "CSV") : null,
        h("button", { class: "btn quiet desk", type: "button", onclick: () => openTx({ type: "transfer" }) }, icon("swap"), "Umbuchung"),
        h("button", { class: "btn desk", type: "button", onclick: () => openTx({ type: "out" }) }, icon("out"), "Ausgabe"),
        h("button", { class: "btn primary desk", type: "button", onclick: () => openTx({ type: "in" }) }, icon("in"), "Einnahme")) : null),
    filters,
    list.length ? h("p", { class: "sums", id: "txSums" }, h("span", null, `${list.length} ${list.length === 1 ? "Buchung" : "Buchungen"}`), " · ", h("span", null, "Einnahmen ", h("b", { class: "pos amt" }, fmt(sIn))), " · ", h("span", null, "Ausgaben ", h("b", { class: "out amt" }, fmt(sOut)))) : null,
    body);
}
