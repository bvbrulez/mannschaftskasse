// Verlauf einer Buchung und gelöschte Buchungen (nur Kassenwart, nur Supabase-Version).
// Die Einträge schreibt die Datenbank selbst (docs_history); hier werden sie nur gelesen und
// auf Wunsch ein früherer Stand zurückgeschrieben, was selbst wieder im Verlauf landet.
import { ACCOUNTS } from "../core/constants.js";
import { fmt, fmtDate, qLabel } from "../core/format.js";
import { memberName } from "../core/names.js";
import { S, toast } from "../core/state.js";
import { h } from "../ui/dom.js";
import { Sheet } from "../ui/sheet.js";
import { writeErr } from "../views/settings.js";

const TYPE = { in: "Einnahme", out: "Ausgabe", transfer: "Umbuchung" };
// Felder einer Buchung, in der Reihenfolge der Anzeige
const FIELDS = [
  ["type", "Art", v => TYPE[v] || v],
  ["amount", "Betrag", v => fmt(v)],
  ["date", "Datum", v => fmtDate(v)],
  ["note", "Beschreibung", v => v],
  ["payee", "Empfänger", v => v],
  ["account", "Konto", v => ACCOUNTS[v] || v],
  ["toAccount", "Auf Konto", v => ACCOUNTS[v] || v],
  ["category", "Kategorie", v => v],
  ["memberId", "Mitglied", v => memberName(v)],
  ["quarter", "Quartal", v => qLabel(v)],
  ["receipts", "Belege", v => String(v?.length || 0)],
];
const OP = { insert: "Angelegt", update: "Geändert", delete: "Gelöscht" };
const when = at => new Date(at).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const show = (f, v) => v == null || v === "" ? "–" : f[2](v);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
// Buchungen in S.tx tragen ihre id mit; gespeichert wird ohne
const dataOf = t => { if (!t) return null; const { id, ...rest } = t; return rest; };

/** Was hat sich zwischen zwei Ständen geändert? Liste „Feld: alt → neu“. */
export function changes(oldD, newD) {
  return FIELDS.filter(f => !same(oldD?.[f[0]], newD?.[f[0]]))
    .map(f => `${f[1]}: ${show(f, oldD?.[f[0]])} → ${show(f, newD?.[f[0]])}`);
}

/** Stand zurückschreiben. Belege, die inzwischen gelöscht sind, fallen weg (mit Hinweis). „Rückgängig“ stellt den vorherigen Stand her. */
async function restore(id, data, label) {
  const cur = dataOf(S.tx.find(x => x.id === id));
  const rec = structuredClone(data);
  let lost = 0;
  if (rec.receipts?.length) {
    const gone = new Set(await S.history.missingReceipts(rec.receipts.map(r => r.id)));
    lost = gone.size;
    rec.receipts = rec.receipts.filter(r => !gone.has(r.id));
    if (!rec.receipts.length) delete rec.receipts;
  }
  await S.db.doc("tx/" + id).set(rec);
  Sheet.close();
  const msg = label + (lost ? ` · ${lost} Beleg${lost > 1 ? "e waren" : " war"} schon gelöscht` : "");
  toast(msg, { label: "Rückgängig", run: async () => {
    try { await (cur ? S.db.doc("tx/" + id).set(cur) : S.db.doc("tx/" + id).delete()); toast("Rückgängig gemacht"); }
    catch (x) { toast(writeErr(x)); }
  } });
}

function sheet(title, back, body) {
  const d = document.getElementById("dlg");
  if (!d.classList.contains("wide")) { d.classList.add("wide"); d.addEventListener("close", () => d.classList.remove("wide"), { once: true }); }
  d.replaceChildren(h("div", { class: "history" },
    h("div", { class: "grab" }),
    h("div", { class: "card-h" }, h("h3", null, title),
      h("button", { class: "btn small", type: "button", onclick: back || (() => Sheet.close()) }, back ? "Zurück" : "Schließen")),
    body));
  Sheet.open();
}
const loading = () => h("p", { class: "sub", id: "histLoading" }, "Lädt …");
const failed = x => h("p", { class: "err" }, x?.code === "invalid_argument" ? "Den Verlauf darf nur der Kassenwart sehen." : "Der Verlauf ist gerade nicht erreichbar. Versuche es gleich noch einmal.");

/** Verlauf einer Buchung. back: zurück zum Bearbeiten. */
export async function openHistory(t, back) {
  const box = h("div", { class: "list", id: "histList" }, loading());
  sheet("Verlauf", back, [h("p", { class: "sub" }, t.note || ""), box]);
  let rows;
  try { rows = await S.history.list("tx", t.id); } catch (x) { return box.replaceChildren(failed(x)); }
  const cur = dataOf(S.tx.find(x => x.id === t.id));
  if (!rows.length) return box.replaceChildren(h("p", { class: "sub" }, "Noch keine Einträge. Der Verlauf beginnt mit der ersten Änderung, seit es ihn gibt."));
  box.replaceChildren(...rows.map(r => {
    const state = r.op === "delete" ? r.old_data : r.new_data; // Stand, den dieser Eintrag beschreibt
    const lines = r.op === "update" ? changes(r.old_data, r.new_data) : r.op === "insert" ? [`${fmt(state.amount)} · ${fmtDate(state.date)}`] : [];
    const isCurrent = same(state, cur);
    return h("div", { class: "item hist" },
      h("div", { class: "txt" },
        h("span", { class: "t1" }, `${OP[r.op]} · ${when(r.at)}`),
        h("span", { class: "t2" }, r.actor_email || "ohne Anmeldung (z. B. Sicherung zurückgespielt)"),
        lines.map(l => h("span", { class: "t2 change" }, l))),
      isCurrent ? h("span", { class: "sub" }, "aktueller Stand")
        : r.op === "delete" ? null
        : h("button", { class: "btn small", type: "button", onclick: async e => {
            e.target.disabled = true;
            try { await restore(t.id, state, "Früherer Stand wiederhergestellt"); }
            catch (x) { e.target.disabled = false; toast(writeErr(x)); }
          } }, "Diesen Stand wiederherstellen"));
  }));
}

/** Gelöschte Buchungen, die es nicht mehr gibt, mit „Wiederherstellen“. */
export async function openDeleted() {
  const box = h("div", { class: "list", id: "delList" }, loading());
  sheet("Gelöschte Buchungen", null, [h("p", { class: "sub" }, "Buchungen, die gelöscht und nicht wiederhergestellt wurden, neueste zuerst."), box]);
  let rows;
  try { rows = await S.history.deletions("tx"); } catch (x) { return box.replaceChildren(failed(x)); }
  const live = new Set(S.tx.map(x => x.id)), seen = new Set();
  rows = rows.filter(r => !live.has(r.doc_id) && !seen.has(r.doc_id) && seen.add(r.doc_id)).slice(0, 30);
  if (!rows.length) return box.replaceChildren(h("p", { class: "sub" }, "Keine gelöschten Buchungen."));
  box.replaceChildren(...rows.map(r => {
    const t = r.old_data || {};
    return h("div", { class: "item hist" },
      h("div", { class: "txt" },
        h("span", { class: "t1" }, t.note || "Buchung"),
        h("span", { class: "t2" }, `${fmtDate(t.date)} · ${TYPE[t.type] || ""} · gelöscht ${when(r.at)}${r.actor_email ? " von " + r.actor_email : ""}`)),
      h("span", { class: "amt" }, fmt(t.amount)),
      h("button", { class: "btn small", type: "button", onclick: async e => {
        e.target.disabled = true;
        try { await restore(r.doc_id, t, "Buchung wiederhergestellt"); }
        catch (x) { e.target.disabled = false; toast(writeErr(x)); }
      } }, "Wiederherstellen"));
  }));
}
