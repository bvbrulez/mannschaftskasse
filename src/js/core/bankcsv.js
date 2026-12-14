// Kontoauszüge (CSV) von Banken und PayPal lesen.
// Reine Funktionen ohne DOM, damit sie sich direkt mit Node testen lassen.

/** Bytes → Text. Deutsche Banken liefern oft Windows-1252 statt UTF-8. */
export function decode(buf) {
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); }
  catch (e) { text = new TextDecoder("windows-1252").decode(buf); }
  return text.replace(/^﻿/, "");
}

/** Trennzeichen raten: das häufigste von ; , Tab in den ersten Zeilen. */
export function detectDelimiter(text) {
  const head = text.split(/\r?\n/).slice(0, 30).join("\n");
  const count = c => head.split(c).length - 1;
  return [";", "\t", ","].map(c => [c, count(c)]).sort((a, b) => b[1] - a[1])[0][0];
}

/** CSV mit Anführungszeichen, "" und Zeilenumbrüchen in Feldern. */
export function parseCsv(text, delim = detectDelimiter(text)) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(s => s.trim())).filter(r => r.some(Boolean));
}

/** "1.234,56" · "-30,00" · "30.00" · "1,234.56" · "30,00-" · "+ 30,00 €" → Cent */
export function parseAmount(raw) {
  let s = String(raw ?? "").replace(/[\s €]|EUR/gi, "");
  if (!s) return NaN;
  let neg = false;
  if (/^[-−]/.test(s)) { neg = true; s = s.slice(1); } else if (/^\+/.test(s)) s = s.slice(1);
  if (/[-−]$/.test(s)) { neg = true; s = s.slice(0, -1); }
  const lc = s.lastIndexOf(","), ld = s.lastIndexOf(".");
  if (lc >= 0 && ld >= 0) s = lc > ld ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (lc >= 0) s = s.replace(",", ".");
  else if (ld >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
  const v = Math.round(Number(s) * 100);
  return neg ? -v : v;
}

/** "14.03.2027" · "14.03.27" · "2027-03-14" · "14/03/2027" → "2027-03-14" */
export function parseDate(raw) {
  const s = String(raw ?? "").trim();
  let m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2}|\d{4})\b/);
  if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

const norm = s => String(s || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").trim();

// Spaltennamen gängiger Exporte (Sparkasse/Haspa, Volksbanken, DKB, ING, Commerzbank, comdirect, N26, PayPal)
const COLS = {
  date: ["buchungstag", "buchungsdatum", "datum", "date", "transaktionsdatum", "wertstellung", "valutadatum", "valuta"],
  amount: ["netto", "betrag", "betrag eur", "betrag in eur", "betrag euro", "umsatz", "umsatz in eur", "amount", "brutto"],
  name: ["name zahlungsbeteiligter", "beguenstigter zahlungspflichtiger", "zahlungspflichtiger", "auftraggeber empfaenger", "empfaenger auftraggeber", "zahlungsempfaenger", "auftraggeber", "empfaenger", "name", "partner name", "gegenkonto name"],
  purpose: ["verwendungszweck", "betreff", "hinweis", "beschreibung", "purpose", "reference", "buchungstext"],
  sign: ["soll haben", "s h"],
  debit: ["soll", "belastung", "ausgang"],
  credit: ["haben", "gutschrift", "eingang"],
  status: ["status"],
  kind: ["typ", "type"],
};
function findCol(headers, keys) {
  const h = headers.map(norm);
  for (const k of keys) { const i = h.indexOf(k); if (i >= 0) return i; }
  for (const k of keys) { const i = h.findIndex(x => x.startsWith(k + " ")); if (i >= 0) return i; }
  return -1;
}

/** Spalten in einer Kopfzeile erkennen. */
export function detectColumns(headers) {
  const c = Object.fromEntries(Object.entries(COLS).map(([k, v]) => [k, findCol(headers, v)]));
  // Ein weiteres Zweck-Feld (PayPal: Betreff + Hinweis) wird angehängt
  c.purpose2 = ["betreff", "hinweis"].map(k => headers.map(norm).indexOf(k)).find(i => i >= 0 && i !== c.purpose) ?? -1;
  return c;
}

/**
 * Kontoauszug lesen. Sucht die Kopfzeile (Banken schreiben oft Kontodaten davor),
 * erkennt Spalten und liefert Umsätze mit Datum, Betrag in Cent (+ Eingang, − Ausgang), Name und Zweck.
 */
export function parseStatement(text, override) {
  const rows = parseCsv(text);
  let hi = -1, cols = null;
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const c = detectColumns(rows[i]);
    if (c.date >= 0 && (c.amount >= 0 || (c.debit >= 0 && c.credit >= 0))) { hi = i; cols = c; break; }
  }
  if (hi < 0) return { error: "no_header", rows: [] };
  const headers = rows[hi];
  if (override) cols = { ...cols, ...override };
  const hn = headers.map(norm);
  const account = hn.includes("brutto") || hn.includes("transaktionscode") ? "paypal" : "bank";
  const out = [];
  let skipped = 0;
  for (const r of rows.slice(hi + 1)) {
    const date = parseDate(r[cols.date]);
    let amount = cols.amount >= 0 ? parseAmount(r[cols.amount]) : NaN;
    if (Number.isNaN(amount) && cols.debit >= 0 && cols.credit >= 0) {
      const d = parseAmount(r[cols.debit]), c = parseAmount(r[cols.credit]);
      amount = (Number.isNaN(c) ? 0 : Math.abs(c)) - (Number.isNaN(d) ? 0 : Math.abs(d));
      if (Number.isNaN(d) && Number.isNaN(c)) amount = NaN;
    }
    if (cols.sign >= 0 && /^s/i.test(r[cols.sign] || "")) amount = -Math.abs(amount);
    const status = cols.status >= 0 ? norm(r[cols.status]) : "";
    if (!date || Number.isNaN(amount) || amount === 0 || /ausstehend|pending|storniert|abgelehnt|denied/.test(status)) { skipped++; continue; }
    const purpose = [r[cols.purpose], r[cols.purpose2]].filter(x => x && x.trim()).join(" · ");
    out.push({ date, amount, name: cols.name >= 0 ? r[cols.name] || "" : "", purpose: purpose.replace(/\s+/g, " ").trim(), kind: cols.kind >= 0 ? r[cols.kind] || "" : "" });
  }
  return { headers, cols, account, rows: out, skipped };
}

/** Mitglied anhand von Name und Verwendungszweck finden. Nur eindeutige Treffer zählen. */
export function matchMember(row, members) {
  const hay = " " + norm(row.name + " " + row.purpose) + " ";
  const has = w => w && hay.includes(" " + norm(w) + " ");
  let best = [], bestScore = 0;
  for (const m of members) {
    const last = m.lastName ?? "", first = (m.firstName ?? "").split(/[\s-]/)[0];
    if (!has(last)) continue;
    const score = has(m.firstName) ? 3 : has(first) ? 2 : 1;
    if (score > bestScore) { best = [m]; bestScore = score; } else if (score === bestScore) best.push(m);
  }
  return best.length === 1 ? best[0] : null;
}

/** Quartal im Verwendungszweck: „Q1 2027“, „Q1/27“, „1. Quartal 2027“, „1/2027“. Ohne Jahr gilt das Jahr der Zahlung. */
export function quarterHint(text, dateISO) {
  const s = String(text || ""), y = String(dateISO || "").slice(0, 4);
  let m = s.match(/\bQ\s*([1-4])(?:\s*[/\-. ]?\s*(?:20)?(\d{2}))?\b/i) || s.match(/\b([1-4])\.?\s*Quartal(?:\s*(?:20)?(\d{2}))?\b/i);
  if (m) return m[2] ? `20${m[2]}-Q${m[1]}` : y ? `${y}-Q${m[1]}` : null;
  m = s.match(/\b([1-4])\s*\/\s*(20\d{2})\b/);
  return m ? `${m[2]}-Q${m[1]}` : null;
}

/** Ausgabe-Kategorie aus Name/Zweck raten */
export function guessCategory(row) {
  const s = norm(row.name + " " + row.purpose);
  const rules = [
    [/\bplatz|platzmiete|hallenmiete|kunstrasen/, "Platzmiete"],
    [/schiri|schiedsrichter/, "Schiedsrichter"],
    [/trainer|training/, "Trainer"],
    [/sixpack/, "Sixpack Liga"],
    [/herbst ?cup/, "Herbst Cup"],
    [/heimspiel|catering|getraenk|verpflegung/, "Heimspiele"],
    [/turnier|reise|hotel|bahn|startgeld/, "Turniere & Reisen"],
  ];
  return rules.find(([re]) => re.test(s))?.[1] || null;
}

/** Umbuchung zwischen Bank und PayPal erkennen */
export const looksLikeTransfer = (row, account) => {
  const s = norm(row.name + " " + row.purpose + " " + (row.kind || ""));
  return account === "bank" ? /\bpaypal\b/.test(s) : /bankgutschrift|bankkonto|abbuchung auf|auszahlung auf|ueberweisung auf bank|einzahlung von bank|aufladung/.test(s);
};

/** Fester Schlüssel eines Umsatzes, damit ein erneuter Import ihn wiedererkennt. */
export function rowRef(account, row) {
  const s = [account, row.date, row.amount, norm(row.name), norm(row.purpose)].join("|");
  let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
