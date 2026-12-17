// Ansicht Mitglieder
import { phoneOf } from "../core/private.js";
import { focusQuarter, openByMember } from "../core/calc.js";
import { fmt, fmtDate, qLabel } from "../core/format.js";
import { avInit, displayName, sortedMembers, splitName } from "../core/names.js";
import { S, toast } from "../core/state.js";
import { birthdayLabel, showMember, upcomingBirthdays } from "../dialogs/member-detail.js";
import { openMember } from "../dialogs/member-form.js";
import { h, icon } from "../ui/dom.js";
import { showErr, writeErr } from "./settings.js";

/* ---------- Mitglieder ---------- */
export function viewMembers() {
  const ms = sortedMembers();
  const cur = focusQuarter();
  const open = new Map(openByMember().map(x => [x.m.id, x.sum])); // fällige, noch nicht bezahlte Beiträge
  const list = ms.length ? h("div", { class: "list" }, ms.map(m => {
    const owes = open.get(m.id) || 0;
    const status = m.leaveQuarter ? (m.leaveQuarter < cur ? `ausgetreten nach ${qLabel(m.leaveQuarter)}` : `zahlt bis ${qLabel(m.leaveQuarter)}`) : `zahlt ab ${qLabel(m.joinQuarter)}`;
    const bl = birthdayLabel(m), phone = S.owner ? phoneOf(m) : null;
    const facts = [bl, m.leaveQuarter || !bl ? status : null].filter(Boolean).join(" · ");
    const inner = [h("div", { class: "ic av" + (m.jersey != null ? " jersey" : ""), title: m.jersey != null ? "Trikotnummer" : null }, m.jersey != null ? String(m.jersey) : avInit(m)),
      h("div", { class: "txt" }, h("span", { class: "t1" }, m.name), h("span", { class: "t2" }, facts), phone ? h("span", { class: "t2" }, phone) : null),
      owes ? h("div", { class: "due", style: "display:grid;text-align:right" }, h("span", { class: "amt neg" }, fmt(owes)), h("span", { class: "t2 sub" }, "offen"))
        : h("span", { class: "pill paid due" }, "✓ nichts offen")];
    return S.owner ? h("button", { class: "item", type: "button", onclick: () => openMember(m) }, inner) : h("button", { class: "item", type: "button", onclick: () => showMember(m) }, inner);
  })) : h("div", { class: "empty" }, S.owner ? "Noch keine Mitglieder. Füge unten alle Namen auf einmal ein, einen pro Zeile." : "Noch keine Mitglieder eingetragen.");
  const out = [h("section", { class: "card" }, h("div", { class: "card-h" }, h("h2", null, "Mitglieder"), h("span", { class: "sub" }, `${ms.length} im Team`),
    S.owner ? h("button", { class: "btn primary", type: "button", onclick: () => openMember({}) }, icon("plus"), "Mitglied") : null), list)];
  const bdays = upcomingBirthdays(ms, 60);
  if (bdays.length) out.push(h("section", { class: "card" }, h("h3", null, "Nächste Geburtstage"),
    h("div", { class: "list" }, bdays.map(x => h("div", { class: "item" },
      h("div", { class: "ic av" + (x.m.jersey != null ? " jersey" : "") }, x.m.jersey != null ? String(x.m.jersey) : avInit(x.m)),
      h("div", { class: "txt" }, h("span", { class: "t1" }, x.m.name), h("span", { class: "t2" }, x.age ? `wird ${x.age} · ${fmtDate(x.date).slice(0, 6)}` : fmtDate(x.date).slice(0, 6))),
      h("span", { class: "pill " + (x.days === 0 ? "paid" : "future") }, x.days === 0 ? "heute" : x.days === 1 ? "morgen" : `in ${x.days} Tagen`))))));
  if (S.owner) {
    const ta = h("textarea", { id: "bulkNames", placeholder: "Ein Mitglied pro Zeile:\nNachname, Vorname" });
    const err = h("p", { class: "err", hidden: true });
    out.push(h("section", { class: "card" }, h("h3", null, "Mehrere auf einmal anlegen"),
      h("p", { class: "sub" }, `Alle zahlen ab ${qLabel(S.settings.startQuarter)}. Abweichungen stellst du danach pro Person ein.`),
      ta, err, h("div", { class: "actions" }, h("button", { class: "btn primary", type: "button", onclick: async e => {
        const names = ta.value.split("\n").map(s => s.trim()).filter(Boolean);
        if (!names.length) return showErr(err, "Trage mindestens einen Namen ein.");
        const btn = e.currentTarget; btn.disabled = true;
        try { for (const n of names) { const sp = splitName(n.slice(0, 120)); await S.db.collection("members").doc().set({ firstName: sp.firstName.slice(0, 40), lastName: sp.lastName.slice(0, 40), name: displayName(sp.firstName.slice(0, 40), sp.lastName.slice(0, 40)), joinQuarter: S.settings.startQuarter, leaveQuarter: null, created: Date.now() }); } toast(`${names.length} Mitglieder angelegt`); }
        catch (x) { showErr(err, writeErr(x)); btn.disabled = false; }
      } }, "Mitglieder anlegen"))));
  }
  return out;
}
