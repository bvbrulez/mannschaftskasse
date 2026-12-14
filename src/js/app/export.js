// CSV-Export
import { ACCOUNTS } from "../core/constants.js";
import { fmtDate, qLabel, todayISO } from "../core/format.js";
import { memberName } from "../core/names.js";
import { S, toast } from "../core/state.js";

/* ---------- CSV ---------- */
export async function exportCsv(list) {
  const esc = v => { const s = String(v ?? ""); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [["Datum", "Art", "Kategorie", "Konto", "Nach Konto", "Mitglied", "Quartal", "Empfänger", "Betrag", "Beschreibung"].join(";")];
  for (const t of [...list].reverse()) lines.push([fmtDate(t.date), t.type === "in" ? "Einnahme" : t.type === "out" ? "Ausgabe" : "Umbuchung", t.category, ACCOUNTS[t.account], t.toAccount ? ACCOUNTS[t.toAccount] : "", t.memberId ? memberName(t.memberId) : "", t.quarter ? qLabel(t.quarter) : "", t.payee || "", ((t.type === "out" ? -1 : 1) * t.amount / 100).toFixed(2).replace(".", ","), t.note].map(esc).join(";"));
  try { const r = await S.dl.save({ filename: `kasse-wesselbleker-prinzen-${todayISO()}.csv`, data: new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv" }) }); if (r?.status === "saved") toast("CSV gespeichert"); }
  catch (x) { if (x?.code !== "cancelled") toast("Export hat nicht geklappt."); }
}
