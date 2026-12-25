// Berechnungen: Quartale, Salden, offene Beiträge
import { fmt, fmtDate, qNext, qOf, qStartISO, todayISO } from "./format.js";
import { S } from "./state.js";

/* ---------- Berechnungen ---------- */
// Beitragsverlauf: Jeder Eintrag gilt ab seinem Quartal bis zum nächsten Eintrag.
// Kassen ohne Verlauf haben nur "fee"; der gilt dann für alle Quartale.
export function feeHistory(s = S.settings) {
  const list = Array.isArray(s?.feeHistory) && s.feeHistory.length ? s.feeHistory : [{ from: s?.startQuarter || "2027-Q1", fee: s?.fee || 0 }];
  return [...list].sort((a, b) => a.from.localeCompare(b.from));
}
export function feeFor(q, s = S.settings) {
  const list = feeHistory(s); let f = list[0].fee;
  for (const e of list) if (e.from <= q) f = e.fee;
  return f;
}
export const startQ = () => S.settings?.startQuarter || "2027-Q1";
// Eine Beitragsänderung darf frühestens im nächsten, noch nicht begonnenen Quartal gelten.
export function firstChangeableQuarter() {
  const st = startQ(), next = qNext(qOf(todayISO()));
  return next > st ? next : st;
}
export function quarters() {
  const st = startQ();
  const cur = qOf(todayISO());
  let end = st; for (let i = 0; i < 3; i++) end = qNext(end);
  if (cur > end) end = cur;
  const out = []; for (let q = st; q <= end; q = qNext(q)) out.push(q);
  return out;
}
export const focusQuarter = () => { const qs = quarters(), cur = qOf(todayISO()); return qs.includes(cur) ? cur : (cur < qs[0] ? qs[0] : qs[qs.length - 1]); };
export const isDue = q => qStartISO(q) <= todayISO();
export const memberOwes = (m, q) => (m.joinQuarter || "0") <= q && (!m.leaveQuarter || q <= m.leaveQuarter);
export const feeTx = (mid, q) => S.tx.filter(t => t.type === "in" && t.category === "Mitgliedsbeitrag" && t.memberId === mid && t.quarter === q);
export const paidFor = (mid, q) => feeTx(mid, q).reduce((a, t) => a + t.amount, 0);
export function balances(beforeISO) {
  const b = { bank: S.settings?.openingBank || 0, paypal: S.settings?.openingPaypal || 0 };
  for (const t of S.tx) {
    if (beforeISO && !(t.date < beforeISO)) continue;
    if (t.type === "in") b[t.account] += t.amount;
    else if (t.type === "out") b[t.account] -= t.amount;
    else if (t.type === "transfer") { b[t.account] -= t.amount; b[t.toAccount] += t.amount; }
  }
  return b;
}
export function openDues() {
  let sum = 0; const who = [], qs = quarters();
  for (const m of S.members) for (const q of qs) {
    if (!isDue(q) || !memberOwes(m, q)) continue;
    const rest = feeFor(q) - paidFor(m.id, q);
    if (rest > 0) { sum += rest; who.push({ m, q, rest }); }
  }
  return { sum, who };
}
/** Offene Beiträge [{ m, q, rest }] je Person zusammenfassen, höchste Summe zuerst. */
export function byMember(list) {
  const by = new Map();
  for (const x of list) { const e = by.get(x.m.id) || { m: x.m, items: [], sum: 0 }; e.items.push({ q: x.q, rest: x.rest }); e.sum += x.rest; by.set(x.m.id, e); }
  return [...by.values()].sort((a, b) => b.sum - a.sum || a.m.name.localeCompare(b.m.name, "de"));
}
export const openByMember = () => byMember(openDues().who);
/** Ältestes Quartal, in dem beim Mitglied noch etwas fehlt (fällig oder künftig). Nachzahlungen
 *  gehören dorthin: Wer im August für Q1 zahlt, bekommt Q1 als bezahlt angerechnet. */
export function firstUnpaidQuarter(m) {
  return quarters().find(q => memberOwes(m, q) && paidFor(m.id, q) < feeFor(q)) || null;
}
export function feeStatus(m, q) {
  const fee = feeFor(q);
  if (!memberOwes(m, q)) return { cls: "none", txt: "–", p: 0 };
  const p = paidFor(m.id, q);
  if (p >= fee) return { cls: "paid", txt: "✓ bezahlt", p };
  if (p > 0) return { cls: "part", txt: `${fmt(p)} von ${fmt(fee)}`, p };
  if (isDue(q)) return { cls: "open", txt: "offen", p };
  return { cls: "future", txt: `ab ${fmtDate(qStartISO(q)).slice(0, 6)}`, p };
}

export const sumOf = (type, pred) => S.tx.filter(t => t.type === type && pred(t)).reduce((a, t) => a + t.amount, 0);
