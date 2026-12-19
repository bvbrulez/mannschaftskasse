// Kassenbericht
import { render } from "../app/router.js";
import { balances, feeFor, isDue, memberOwes, paidFor, sumOf } from "../core/calc.js";
import { CAT_IN, CAT_OUT } from "../core/constants.js";
import { fmt, fmtDate, qLabel, qStartISO, todayISO } from "../core/format.js";
import { S, hasRc, toast } from "../core/state.js";
import { copyText } from "../dialogs/reminder.js";
import { h, icon } from "../ui/dom.js";

/* ---------- Kassenbericht ---------- */
export function reportYears() {
  const y0 = Number((S.settings.startQuarter || "2027-Q1").slice(0, 4)), y1 = Math.max(y0, new Date().getFullYear());
  const out = []; for (let y = y0; y <= y1; y++) out.push(y); return out;
}
export function reportData(year) {
  const from = `${year}-01-01`, to = `${year + 1}-01-01`;
  const startQ = S.settings.startQuarter || "2027-Q1";
  const start = balances(from), end = balances(to);
  const inYear = t => t.date >= from && t.date < to;
  const inBy = CAT_IN.map(c => ({ c, v: sumOf("in", t => inYear(t) && t.category === c) })).filter(x => x.v);
  const outBy = CAT_OUT.map(c => ({ c, v: sumOf("out", t => inYear(t) && t.category === c) })).filter(x => x.v);
  const inSum = inBy.reduce((a, x) => a + x.v, 0), outSum = outBy.reduce((a, x) => a + x.v, 0);
  const qs = [1, 2, 3, 4].map(n => `${year}-Q${n}`).filter(q => q >= startQ);
  let soll = 0, ist = 0; const open = [];
  for (const q of qs) for (const m of S.members) {
    if (!memberOwes(m, q)) continue;
    const fee = feeFor(q), p = paidFor(m.id, q); ist += Math.min(p, fee);
    if (!isDue(q)) continue;
    soll += fee;
    if (p < fee) open.push({ m, q, rest: fee - p });
  }
  // Offene Beiträge je Person zusammengefasst: „Q1 2027, Q2 2027 · 60,00 €“
  const by = new Map();
  for (const x of open) { const e = by.get(x.m.id) || { m: x.m, qs: [], rest: 0 }; e.qs.push(x.q); e.rest += x.rest; by.set(x.m.id, e); }
  const openBy = [...by.values()].sort((a, b) => b.rest - a.rest || a.m.name.localeCompare(b.m.name, "de"));
  const payees = new Map();
  for (const t of S.tx) if (t.type === "out" && inYear(t)) { const k = t.payee || "ohne Angabe"; payees.set(k, (payees.get(k) || 0) + t.amount); }
  const topPayees = [...payees].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const openingDate = from < qStartISO(startQ) ? qStartISO(startQ) : from;
  const asOf = todayISO() < to ? todayISO() : `${year}-12-31`;
  const outs = S.tx.filter(t => t.type === "out" && inYear(t));
  const rcCount = outs.filter(hasRc).length, rcTotal = outs.length;
  return { year, start, end, inBy, outBy, inSum, outSum, soll, ist, open, openBy, topPayees, openingDate, asOf, rcCount, rcTotal, complete: todayISO() >= to };
}
export function reportText(r) {
  const s = S.settings, L = [];
  L.push(`Kassenbericht ${r.year} · ${s.teamName || "Wesselbleker Prinzen"} im UHC`);
  L.push(r.complete ? `Geschäftsjahr ${r.year}` : `Zwischenstand vom ${fmtDate(todayISO())}`);
  L.push("");
  L.push(`Anfangsbestand ${fmtDate(r.openingDate)}: ${fmt(r.start.bank + r.start.paypal)} (Bankkonto ${fmt(r.start.bank)}, PayPal ${fmt(r.start.paypal)})`);
  L.push("", `Einnahmen: ${fmt(r.inSum)}`); for (const x of r.inBy) L.push(`  ${x.c}: ${fmt(x.v)}`);
  L.push("", `Ausgaben: ${fmt(r.outSum)}`); for (const x of r.outBy) L.push(`  ${x.c}: ${fmt(x.v)}`);
  if (r.rcTotal) L.push(`  Belege: ${r.rcCount} von ${r.rcTotal} Ausgaben belegt`);
  L.push("", `Ergebnis: ${fmt(r.inSum - r.outSum)}`);
  L.push(`${r.complete ? "Endbestand 31.12." + r.year : "Aktueller Bestand"}: ${fmt(r.end.bank + r.end.paypal)} (Bankkonto ${fmt(r.end.bank)}, PayPal ${fmt(r.end.paypal)})`);
  L.push("", `Mitgliedsbeiträge (fällige Quartale): ${fmt(r.ist)} von ${fmt(r.soll)} eingegangen`);
  if (r.open.length) { L.push(`Offene Beiträge: ${fmt(r.open.reduce((a, x) => a + x.rest, 0))}`); for (const x of r.openBy) L.push(`  ${x.m.name}: ${fmt(x.rest)} (${x.qs.map(qLabel).join(", ")})`); }
  else L.push("Keine offenen Beiträge.");
  return L.join("\n");
}
export function reportHtml(r) {
  const e = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rows = (arr) => arr.map(x => `<tr><td>${e(x.c)}</td><td class="r">${e(fmt(x.v))}</td></tr>`).join("") || `<tr><td colspan="2">keine</td></tr>`;
  const team = e(S.settings.teamName || "Wesselbleker Prinzen");
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Kassenbericht ${r.year} – ${team}</title><style>
body{font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#11242a;max-width:720px;margin:32px auto;padding:0 20px}
h1{font-size:24px;margin:0}h2{font-size:16px;margin:28px 0 8px;border-bottom:2px solid #a60a43;padding-bottom:4px}
.sub{color:#5d7176}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td{padding:6px 0;border-bottom:1px solid #dfe7e8}
.r{text-align:right}.tot td{font-weight:700;border-bottom:0}.sign{margin-top:56px;display:flex;gap:40px}.sign div{flex:1;border-top:1px solid #11242a;padding-top:4px;color:#5d7176}
</style></head><body>
<h1>Kassenbericht ${r.year}</h1><p class="sub">${team} im UHC · Uhlenhorster Hockeyclub e.V. · ${r.complete ? "Geschäftsjahr " + r.year : "Zwischenstand vom " + e(fmtDate(todayISO()))}</p>
<h2>Bestände</h2><table>
<tr><td>Anfangsbestand ${e(fmtDate(r.openingDate))}</td><td class="r">${e(fmt(r.start.bank + r.start.paypal))}</td></tr>
<tr><td class="sub">davon Bankkonto / PayPal</td><td class="r sub">${e(fmt(r.start.bank))} / ${e(fmt(r.start.paypal))}</td></tr>
<tr><td>${r.complete ? "Endbestand 31.12." + r.year : "Aktueller Bestand"}</td><td class="r">${e(fmt(r.end.bank + r.end.paypal))}</td></tr>
<tr><td class="sub">davon Bankkonto / PayPal</td><td class="r sub">${e(fmt(r.end.bank))} / ${e(fmt(r.end.paypal))}</td></tr></table>
<h2>Einnahmen</h2><table>${rows(r.inBy)}<tr class="tot"><td>Summe Einnahmen</td><td class="r">${e(fmt(r.inSum))}</td></tr></table>
<h2>Ausgaben</h2><table>${rows(r.outBy)}<tr class="tot"><td>Summe Ausgaben</td><td class="r">${e(fmt(r.outSum))}</td></tr></table>
${r.rcTotal ? `<p class="sub">Belege: ${r.rcCount} von ${r.rcTotal} Ausgaben mit Beleg in der Kasse hinterlegt.</p>` : ""}
<h2>Ergebnis</h2><table><tr class="tot"><td>Einnahmen minus Ausgaben</td><td class="r">${e(fmt(r.inSum - r.outSum))}</td></tr></table>
<h2>Mitgliedsbeiträge</h2><p>${e(fmt(r.ist))} von ${e(fmt(r.soll))} für fällige Quartale eingegangen.</p>
${r.openBy.length ? `<table>${r.openBy.map(x => `<tr><td>${e(x.m.name)} <span class="sub">${e(x.qs.map(qLabel).join(", "))}</span></td><td class="r">${e(fmt(x.rest))}</td></tr>`).join("")}<tr class="tot"><td>Offen gesamt</td><td class="r">${e(fmt(r.open.reduce((a, x) => a + x.rest, 0)))}</td></tr></table>` : "<p>Keine offenen Beiträge.</p>"}
<div class="sign"><div>Kassenwart</div><div>Kassenprüfer</div></div>
</body></html>`;
}
export function viewReport() {
  const years = reportYears();
  if (!S.repYear || !years.includes(S.repYear)) S.repYear = years[years.length - 1];
  const r = reportData(S.repYear);
  const chips = years.length > 1 ? h("div", { class: "chips", role: "group", "aria-label": "Jahr wählen" }, years.map(y => h("button", { type: "button", "aria-pressed": String(y === S.repYear), onclick: () => { S.repYear = y; render(); } }, String(y)))) : null;
  const tbl = (arr, total, label) => h("table", null, h("tbody", null, arr.length ? arr.map(x => h("tr", null, h("td", null, x.c), h("td", { class: "r" }, fmt(x.v)))) : h("tr", null, h("td", { class: "sub", colspan: "2" }, "Noch keine Buchungen."))),
    h("tfoot", null, h("tr", null, h("td", null, h("b", null, label)), h("td", { class: "r" }, h("b", null, fmt(total))))));
  const openSum = r.open.reduce((a, x) => a + x.rest, 0);
  const actions = h("div", { class: "actions" },
    h("button", { class: "btn", type: "button", onclick: () => copyText(reportText(r)) }, icon("copy"), "Als Text kopieren"),
    S.dl ? h("button", { class: "btn primary", type: "button", onclick: async () => {
      try { const res = await S.dl.save({ filename: `kassenbericht-${r.year}-wesselbleker-prinzen.html`, data: new Blob([reportHtml(r)], { type: "text/html" }) }); if (res?.status === "saved") toast("Bericht gespeichert"); }
      catch (x) { if (x?.code !== "cancelled") toast("Speichern hat nicht geklappt."); }
    } }, icon("dl"), "Zum Drucken speichern") : null);
  return [
    h("section", { class: "card" },
      h("div", { class: "card-h" }, h("div", null, h("div", { class: "eyebrow" }, r.complete ? "Geschäftsjahr" : `Zwischenstand vom ${fmtDate(todayISO())}`), h("h2", null, `Kassenbericht ${r.year}`)), actions),
      chips,
      h("div", { class: "kpis" },
        h("div", { class: "kpi" }, h("span", null, `Anfang ${fmtDate(r.openingDate).slice(0, 6)}`), h("b", { class: "amt" }, fmt(r.start.bank + r.start.paypal))),
        h("div", { class: "kpi" }, h("span", null, "Einnahmen"), h("b", { class: "amt pos" }, fmt(r.inSum))),
        h("div", { class: "kpi" }, h("span", null, "Ausgaben"), h("b", { class: "amt out" }, fmt(r.outSum))),
        h("div", { class: "kpi" }, h("span", null, r.complete ? "Ende 31.12." : "Aktuell"), h("b", { class: "amt" }, fmt(r.end.bank + r.end.paypal)))),
      h("p", { class: "sub" }, `Ergebnis ${fmt(r.inSum - r.outSum)} · Bankkonto ${fmt(r.start.bank)} → ${fmt(r.end.bank)} · PayPal ${fmt(r.start.paypal)} → ${fmt(r.end.paypal)}`),
      S.dl ? h("p", { class: "sub" }, "„Zum Drucken speichern“ legt eine HTML-Datei ab. Öffne sie im Browser und drucke sie oder speichere sie als PDF.") : null),
    // Handy: Einnahmen, Ausgaben, Empfänger untereinander. Desktop: links Einnahmen und
    // Empfänger, rechts die (meist längere) Ausgaben-Karte, damit beide Spalten gleich hoch werden.
    h("div", { class: "cols rep-grid" + (r.topPayees.length ? " has-payees" : "") },
      h("section", { class: "card rep-in" }, h("h3", null, "Einnahmen"), tbl(r.inBy, r.inSum, "Summe")),
      h("section", { class: "card rep-out" }, h("div", { class: "card-h" }, h("h3", null, "Ausgaben"),
          r.rcTotal ? h("span", { class: "pill " + (r.rcCount === r.rcTotal ? "paid" : "part") }, `${r.rcCount} von ${r.rcTotal} belegt`) : null),
        tbl(r.outBy, r.outSum, "Summe")),
      r.topPayees.length ? h("section", { class: "card rep-pay", id: "repPayees" }, h("h3", null, "Größte Empfänger"),
        h("table", null, h("tbody", null, r.topPayees.map(([p, v]) => h("tr", null, h("td", null, p), h("td", { class: "r" }, fmt(v))))))) : null),
    h("section", { class: "card" }, h("div", { class: "card-h" }, h("h3", null, "Mitgliedsbeiträge"), h("span", { class: "sub amt" }, `${fmt(r.ist)} von ${fmt(r.soll)} fällig`)),
      h("div", { class: "progress" }, h("div", { class: "track" }, h("div", { class: "fill", style: `width:${r.soll ? Math.min(100, r.ist / r.soll * 100).toFixed(1) : 0}%` }))),
      r.openBy.length ? h("div", { class: "list", id: "repOpen" }, r.openBy.map(x => h("div", { class: "item" }, h("div", { class: "txt" }, h("span", { class: "t1" }, x.m.name), h("span", { class: "t2" }, x.qs.map(qLabel).join(", "))), h("span", { class: "amt neg" }, fmt(x.rest)))),
        h("div", { class: "group-h" }, h("span", null, "Offen gesamt"), h("span", { class: "amt" }, fmt(openSum))))
        : h("p", { class: "sub" }, r.soll ? "Alle fälligen Beiträge sind bezahlt." : "In diesem Jahr ist noch kein Beitrag fällig."))
  ];
}
