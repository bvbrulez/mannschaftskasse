// Kontoauszug (CSV) importieren: Umsätze einlesen, Vorschläge machen, ausgewählte als Buchungen anlegen.
import { feeFor, memberOwes, paidFor } from "../core/calc.js";
import { ACCOUNTS, CAT_IN, CAT_OUT } from "../core/constants.js";
import { fmt, fmtDate, qLabel, qNext, qOf, qStartISO } from "../core/format.js";
import { decode, guessCategory, looksLikeTransfer, matchMember, parseStatement, quarterHint, rowRef } from "../core/bankcsv.js";
import { fullName, sortedMembers } from "../core/names.js";
import { S, toastDone } from "../core/state.js";
import { h, icon, opt } from "../ui/dom.js";
import { Sheet } from "../ui/sheet.js";
import { showErr, writeErr } from "../views/settings.js";

const MAX_ROWS = 500;
const other = a => a === "bank" ? "paypal" : "bank";
const dayDiff = (a, b) => Math.abs((new Date(a) - new Date(b)) / 86400000);

/** Schon gebucht? Gleicher Import-Schlüssel, oder gleiches Konto, Datum und Betrag (Umbuchungen: ±5 Tage). */
function findDuplicate(row, account, ref) {
  return S.tx.find(t => t.importRef === ref) || S.tx.find(t => {
    if (t.type === "transfer") return t.amount === Math.abs(row.amount) && (t.account === account || t.toAccount === account) && dayDiff(t.date, row.date) <= 5;
    return t.account === account && t.date === row.date && t.amount === Math.abs(row.amount) && (t.type === "in") === (row.amount > 0);
  }) || null;
}

/** Vorschlag für einen Umsatz: "m:<id>" Beitrag, "in:<Kat>", "out:<Kat>", "tr" Umbuchung oder "" nicht buchen */
function suggest(row, account, firstDay) {
  if (row.date < firstDay) return { choice: "", reason: "vor Kassenstart" };
  const dup = findDuplicate(row, account, row.ref);
  if (dup) return { choice: "", reason: "schon gebucht" };
  if (looksLikeTransfer(row, account)) return { choice: "tr" };
  if (row.amount > 0) { const m = matchMember(row, S.members); return { choice: m ? "m:" + m.id : "" }; }
  const c = guessCategory(row);
  return { choice: c ? "out:" + c : "" };
}

/**
 * Beitrag auf Quartale verteilen: ab dem Quartal im Verwendungszweck, sonst ab dem ältesten offenen.
 * `pending` zählt, was dieser Import schon verteilt hat. Ein Rest landet im letzten Quartal.
 */
function allocate(m, amount, hint, pending, date) {
  const start = S.settings.startQuarter || "2027-Q1";
  let q = hint && hint >= start ? hint : (m.joinQuarter > start ? m.joinQuarter : start);
  const out = []; let left = amount;
  for (let i = 0; i < 24 && left > 0; i++, q = qNext(q)) {
    if (!memberOwes(m, q)) { if (m.leaveQuarter && q > m.leaveQuarter) break; continue; }
    const key = m.id + "|" + q;
    const rest = feeFor(q) - paidFor(m.id, q) - (pending.get(key) || 0);
    if (rest <= 0) continue;
    const take = Math.min(rest, left);
    out.push({ q, amount: take }); pending.set(key, (pending.get(key) || 0) + take); left -= take;
  }
  if (left > 0) {
    if (out.length) out[out.length - 1].amount += left;
    else out.push({ q: hint || qOf(date), amount: left });
  }
  return out;
}

export function openImport() {
  const d = document.getElementById("dlg");
  d.classList.add("wide");
  d.addEventListener("close", () => d.classList.remove("wide"), { once: true });
  const firstDay = qStartISO(S.settings.startQuarter || "2027-Q1");
  const err = h("p", { class: "err", hidden: true });
  const accSel = h("select", { id: "impAcc", onchange: () => analyse() }, Object.entries(ACCOUNTS).map(([v, l]) => opt(v, l, v === "bank")));
  const list = h("div", { class: "list imp-list" });
  const summary = h("p", { class: "sub" });
  const submit = h("button", { class: "btn primary", type: "submit", disabled: true }, "Buchungen anlegen");
  const colBox = h("details", { class: "imp-cols", hidden: true });
  let text = null, parsed = null, rows = [], override = null;

  const fileIn = h("input", { type: "file", id: "impFile", accept: ".csv,text/csv,text/plain", hidden: true, onchange: async e => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    err.hidden = true;
    if (f.size > 5 * 1024 * 1024) return showErr(err, "Die Datei ist größer als 5 MB. Exportiere einen kürzeren Zeitraum.");
    text = decode(await f.arrayBuffer()); override = null;
    const first = parseStatement(text);
    if (!first.error) accSel.value = first.account;
    pick.lastChild.textContent = f.name;
    analyse();
  } });
  const pick = h("button", { class: "btn", type: "button", onclick: () => fileIn.click() }, icon("doc"), "CSV-Datei wählen");

  // Spaltenzuordnung prüfen und ändern
  function drawCols() {
    const hd = parsed.headers, c = parsed.cols;
    const sel = (key, label, optional) => h("label", { class: "f" }, label, h("select", { onchange: e => { override = { ...(override || {}), [key]: Number(e.target.value) }; analyse(); } },
      optional ? opt("-1", "– keine –", c[key] < 0) : null, hd.map((x, i) => opt(String(i), x || `Spalte ${i + 1}`, i === c[key]))));
    colBox.replaceChildren(h("summary", null, "Erkannte Spalten prüfen"),
      h("div", { class: "formgrid" }, sel("date", "Datum"), sel("amount", "Betrag"), sel("name", "Name", true), sel("purpose", "Verwendungszweck", true)));
    colBox.hidden = false;
  }

  function analyse() {
    if (text == null) return;
    parsed = parseStatement(text, override);
    if (parsed.error) { list.replaceChildren(); summary.textContent = ""; submit.disabled = true; colBox.hidden = true; return showErr(err, "In der Datei wurden keine Spalten für Datum und Betrag gefunden. Exportiere die Umsätze als CSV, nicht als PDF oder Excel."); }
    err.hidden = true;
    const account = accSel.value;
    rows = parsed.rows.slice(0, MAX_ROWS).sort((a, b) => a.date.localeCompare(b.date)).map(r => {
      const row = { ...r, ref: rowRef(account, r) };
      return Object.assign(row, suggest(row, account, firstDay));
    });
    drawCols(); draw();
  }

  function choiceSelect(row) {
    const s = h("select", { "aria-label": "Buchen als", disabled: row.reason === "vor Kassenstart", onchange: e => { row.choice = e.target.value; draw(); } },
      opt("", "Nicht buchen", !row.choice),
      row.amount > 0 ? [
        h("optgroup", { label: "Beitrag von" }, sortedMembers().map(m => opt("m:" + m.id, m.name, row.choice === "m:" + m.id))),
        h("optgroup", { label: "Einnahme" }, CAT_IN.filter(c => c !== "Mitgliedsbeitrag").map(c => opt("in:" + c, c, row.choice === "in:" + c))),
        opt("tr", `Umbuchung von ${ACCOUNTS[other(accSel.value)]}`, row.choice === "tr")
      ] : [
        h("optgroup", { label: "Ausgabe" }, CAT_OUT.map(c => opt("out:" + c, c, row.choice === "out:" + c))),
        opt("tr", `Umbuchung auf ${ACCOUNTS[other(accSel.value)]}`, row.choice === "tr")
      ]);
    return s;
  }

  function draw() {
    const pending = new Map();
    let n = 0;
    for (const r of rows) {
      r.alloc = null;
      if (r.choice.startsWith("m:")) {
        const m = S.members.find(x => x.id === r.choice.slice(2));
        if (m) { r.alloc = allocate(m, r.amount, quarterHint(r.purpose, r.date), pending, r.date); n += r.alloc.length; }
      } else if (r.choice) n++;
    }
    list.replaceChildren(...rows.map(r => h("div", { class: "item imp" + (r.choice ? " on" : "") },
      h("div", { class: "txt" },
        h("span", { class: "t1" }, r.name || r.kind || (r.amount > 0 ? "Eingang" : "Ausgang")),
        h("span", { class: "t2" }, [fmtDate(r.date), r.purpose].filter(Boolean).join(" · ")),
        r.reason ? h("span", { class: "t2 imp-note" }, r.reason) : null,
        r.alloc ? h("span", { class: "t2 imp-note" }, "→ " + r.alloc.map(a => `${qLabel(a.q)} ${fmt(a.amount)}`).join(", ")) : null,
        choiceSelect(r)),
      h("span", { class: "amt " + (r.amount > 0 ? "pos" : "out") }, (r.amount > 0 ? "+" : "−") + fmt(Math.abs(r.amount))))));
    const sug = rows.filter(r => r.choice).length;
    summary.textContent = `${rows.length} Umsätze` + (parsed.rows.length > MAX_ROWS ? ` (nur die ersten ${MAX_ROWS})` : "")
      + (parsed.skipped ? ` · ${parsed.skipped} übersprungen (leer, ausstehend oder storniert)` : "")
      + ` · ${sug} zum Buchen ausgewählt` + (rows.some(r => r.reason === "schon gebucht") ? ` · ${rows.filter(r => r.reason === "schon gebucht").length} schon gebucht` : "");
    submit.disabled = !n;
    submit.textContent = n === 1 ? "1 Buchung anlegen" : `${n} Buchungen anlegen`;
  }

  function records() {
    const account = accSel.value, out = [];
    for (const r of rows) {
      if (!r.choice) continue;
      const base = { date: r.date, account, created: Date.now(), importRef: r.ref };
      const text = [r.name, r.purpose].filter(Boolean).join(" · ").slice(0, 140);
      if (r.choice === "tr") {
        out.push({ ...base, type: "transfer", amount: Math.abs(r.amount), category: "Umbuchung", note: (r.purpose || r.kind || "Umbuchung").slice(0, 140),
          account: r.amount > 0 ? other(account) : account, toAccount: r.amount > 0 ? account : other(account) });
      } else if (r.choice.startsWith("m:")) {
        const m = S.members.find(x => x.id === r.choice.slice(2));
        for (const a of r.alloc || []) out.push({ ...base, type: "in", amount: a.amount, category: "Mitgliedsbeitrag", memberId: m.id, quarter: a.q, note: `Beitrag ${fullName(m)} · ${qLabel(a.q)}`.slice(0, 140) });
      } else if (r.choice.startsWith("in:")) {
        out.push({ ...base, type: "in", amount: r.amount, category: r.choice.slice(3), note: text || "Einnahme" });
      } else if (r.choice.startsWith("out:")) {
        out.push({ ...base, type: "out", amount: -r.amount, category: r.choice.slice(4), note: (r.purpose || r.name || "Ausgabe").slice(0, 140), payee: (r.name || "unbekannt").slice(0, 80) });
      }
    }
    return out;
  }

  const form = h("form", { onsubmit: async e => {
    e.preventDefault();
    const recs = records();
    if (!recs.length) return;
    submit.disabled = true; let done = 0;
    try {
      for (const rec of recs) { await S.db.collection("tx").doc().set(rec); done++; submit.textContent = `${done} von ${recs.length} …`; }
      Sheet.close(); toastDone(recs.length === 1 ? "1 Buchung importiert" : `${recs.length} Buchungen importiert`);
    } catch (x) {
      showErr(err, (done ? `${done} von ${recs.length} Buchungen wurden angelegt. ` : "") + writeErr(x));
      submit.disabled = false; submit.textContent = "Erneut versuchen";
      analyse(); // bereits angelegte erscheinen jetzt als „schon gebucht“
    }
  } },
    h("div", { class: "grab" }),
    h("div", { class: "card-h" }, h("h3", null, "Kontoauszug importieren"), h("button", { class: "btn small", type: "button", onclick: () => Sheet.close() }, "Abbrechen")),
    h("p", { class: "sub" }, "Exportiere die Umsätze im Online-Banking oder bei PayPal (Aktivitäten → Kontoauszüge) als CSV. Die App schlägt für jeden Umsatz eine Buchung vor; du prüfst und wählst aus. Nichts wird ohne dein Bestätigen gebucht."),
    h("div", { class: "formgrid" }, h("label", { class: "f" }, "Auszug von", accSel), h("div", { class: "f" }, h("span", null, "Datei"), pick)),
    fileIn, colBox, summary, list, err,
    h("div", { class: "actions" }, submit));
  d.replaceChildren(form);
  Sheet.open();
}
