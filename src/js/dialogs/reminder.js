// Zahlungserinnerung
import { go } from "../app/router.js";
import { feeFor, openByMember } from "../core/calc.js";
import { fmt, qLabel } from "../core/format.js";
import { firstOf, fullName, lastOf } from "../core/names.js";
import { S, toast } from "../core/state.js";
import { openTx } from "./transaction-form.js";
import { h, icon } from "../ui/dom.js";
import { Sheet } from "../ui/sheet.js";

/* ---------- Zahlungserinnerung ---------- */
export function fmtIban(i) { return String(i || "").replace(/(.{4})/g, "$1 ").trim(); }
export async function copyText(text, ta) {
  try { await navigator.clipboard.writeText(text); toast("Text kopiert"); }
  catch (e) { if (ta) { ta.focus(); ta.select(); toast("Text ist markiert. Jetzt kopieren."); } else toast("Kopieren ist hier nicht möglich."); }
}
export function reminderText(m, items) {
  const s = S.settings, first = firstOf(m) || lastOf(m);
  const sum = items.reduce((a, i) => a + i.rest, 0);
  const team = s.teamName || "Wesselbleker Prinzen";
  const lines = [`Hallo ${first},`, "", `kurze Erinnerung aus der Mannschaftskasse der ${team}:`];
  if (items.length === 1) lines.push(`Dein Beitrag für ${qLabel(items[0].q)} über ${fmt(items[0].rest)} ist noch offen.`);
  else { lines.push(`Folgende Beiträge sind noch offen:`); for (const i of items) lines.push(`• ${qLabel(i.q)}: ${fmt(i.rest)}`); lines.push(`Zusammen: ${fmt(sum)}`); }
  const ways = [];
  if (s.payIban) ways.push(`per Überweisung an ${s.payHolder || team}, IBAN ${fmtIban(s.payIban)}, Verwendungszweck „Beitrag ${fullName(m)} ${items.map(i => qLabel(i.q)).join(", ")}“`);
  if (s.payPaypal) ways.push(`per PayPal an ${s.payPaypal}`);
  lines.push("");
  if (ways.length) lines.push(`Bitte zahle ${fmt(sum)} ${ways.join(" oder ")}.`);
  else lines.push(`Bitte zahle ${fmt(sum)} bei nächster Gelegenheit.`);
  lines.push("", "Danke dir!", s.signName || "Dein Kassenwart");
  return lines.join("\n");
}
export function openReminder(m) {
  const entry = openByMember().find(x => x.m.id === m.id);
  const d = document.getElementById("dlg");
  if (!entry) { toast(`${m.name} hat keine offenen Beiträge.`); return; }
  const ta = h("textarea", { id: "remText", style: "min-height:240px" });
  ta.value = reminderText(m, entry.items);
  const missing = !S.settings.payIban && !S.settings.payPaypal;
  d.replaceChildren(h("form", { method: "dialog", onsubmit: e => e.preventDefault() }, h("div", { class: "grab" }),
    h("div", { class: "card-h" }, h("h3", null, `Erinnerung an ${fullName(m)}`), h("button", { class: "btn small", type: "button", onclick: () => Sheet.close() }, "Schließen")),
    h("div", { class: "list" }, entry.items.map(i => h("div", { class: "item" }, h("div", { class: "txt" }, h("span", { class: "t1" }, qLabel(i.q)), h("span", { class: "t2" }, i.rest < feeFor(i.q) ? "teilweise bezahlt" : "nicht bezahlt")), h("span", { class: "amt neg" }, fmt(i.rest)),
      h("button", { class: "btn small", type: "button", onclick: () => { openTx({ type: "in", category: "Mitgliedsbeitrag", memberId: m.id, quarter: i.q, amount: i.rest }); } }, "Verbuchen")))),
    missing ? h("div", { class: "banner" }, "Trage in den Einstellungen IBAN oder PayPal ein, dann stehen die Zahlungsdaten im Text.",
      h("button", { class: "btn small", type: "button", onclick: () => { Sheet.close(); go("einstellungen"); } }, "Zu den Einstellungen")) : null,
    h("label", { class: "f" }, "Nachricht (vor dem Kopieren änderbar)", ta),
    h("div", { class: "actions" }, h("button", { class: "btn primary", type: "button", onclick: () => copyText(ta.value, ta) }, icon("copy"), "Text kopieren"))));
  Sheet.open();
}
