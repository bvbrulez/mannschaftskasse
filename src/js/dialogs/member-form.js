// Mitglied anlegen und bearbeiten
import { qLabel, qNext, todayISO } from "../core/format.js";
import { displayName, firstOf, lastOf } from "../core/names.js";
import { birthDateOf, phoneOf } from "../core/private.js";
import { S, toastDone } from "../core/state.js";
import { removeWithUndo } from "../core/undo.js";
import { h, opt } from "../ui/dom.js";
import { Sheet } from "../ui/sheet.js";
import { showErr, writeErr } from "../views/settings.js";

/* ---------- Mitglied bearbeiten ---------- */
export function openMember(m) {
  const editing = !!m.id;
  const d = document.getElementById("dlg");
  const err = h("p", { class: "err", hidden: true });
  const qs = []; for (let q = S.settings.startQuarter || "2027-Q1", i = 0; i < 16; i++, q = qNext(q)) qs.push(q);
  const first = h("input", { id: "mFirst", required: true, maxlength: "40", autocomplete: "off", value: m.id ? firstOf(m) : "" });
  const last = h("input", { id: "mLast", required: true, maxlength: "40", autocomplete: "off", value: m.id ? lastOf(m) : "" });
  const join = h("select", { id: "mJoin" }, qs.map(q => opt(q, qLabel(q), q === (m.joinQuarter || S.settings.startQuarter))));
  const leave = h("select", { id: "mLeave" }, opt("", "weiterhin aktiv", !m.leaveQuarter), qs.map(q => opt(q, qLabel(q), q === m.leaveQuarter)));
  const jersey = h("input", { id: "mJersey", inputmode: "numeric", maxlength: "3", placeholder: "z. B. 7", autocomplete: "off", value: m.jersey ?? "" });
  const birth = h("input", { id: "mBirth", type: "date", min: "1930-01-01", max: todayISO(), value: (m.id && birthDateOf(m)) || "" });
  const phone = h("input", { id: "mPhone", type: "tel", inputmode: "tel", maxlength: "30", placeholder: "z. B. 0171 2345678", autocomplete: "off", value: (m.id && phoneOf(m)) || "" });
  const hasTx = editing && S.tx.some(t => t.memberId === m.id);
  const del = async () => {
    try {
      const entries = [{ path: "members/" + m.id, data: m }];
      if (S.priv[m.id]) entries.push({ path: "private/" + m.id, data: S.priv[m.id] });
      await removeWithUndo("Mitglied gelöscht", entries); Sheet.close();
    } catch (x) { showErr(err, writeErr(x)); }
  };
  // Mit Buchungen erst warnen: ein Austritt ist meist besser als Löschen
  const confirmBox = h("div", { class: "banner", hidden: true }, "Dieses Mitglied hat Buchungen. Trage lieber ein letztes Quartal ein, damit die Beiträge zugeordnet bleiben.",
    h("button", { class: "btn small danger", type: "button", onclick: del }, "Trotzdem löschen"));
  const form = h("form", { onsubmit: async e => {
    e.preventDefault();
    const fn = first.value.trim().replace(/\s+/g, " "), ln = last.value.trim().replace(/\s+/g, " ");
    if (!fn) { first.focus(); return showErr(err, "Gib den Vornamen ein."); }
    if (!ln) { last.focus(); return showErr(err, "Gib den Nachnamen ein."); }
    if (leave.value && leave.value < join.value) return showErr(err, "Das letzte Beitragsquartal liegt vor dem ersten.");
    const jv = jersey.value.trim();
    if (jv && !/^\d{1,3}$/.test(jv)) { jersey.focus(); return showErr(err, "Die Trikotnummer darf nur aus Ziffern bestehen, z. B. 7 oder 23."); }
    const twin = jv && S.members.find(x => x.id !== m.id && String(x.jersey ?? "") === String(Number(jv)));
    if (twin && !form.dataset.twinOk) { form.dataset.twinOk = "1"; jersey.focus(); return showErr(err, `Die Nummer ${Number(jv)} hat schon ${twin.name}. Tippe nochmal auf Speichern, wenn das so bleiben soll.`); }
    if (birth.value && (birth.value > todayISO() || birth.value < "1930-01-01")) { birth.focus(); return showErr(err, "Prüfe das Geburtsdatum."); }
    const ph = phone.value.trim().replace(/\s+/g, " ");
    if (ph && !/^\+?[\d ()\/-]{6,}$/.test(ph)) { phone.focus(); return showErr(err, "Die Telefonnummer darf nur Ziffern, Leerzeichen, + / - und Klammern enthalten."); }
    const rec = { firstName: fn, lastName: ln, name: displayName(fn, ln), joinQuarter: join.value, leaveQuarter: leave.value || null, created: m.created || Date.now(),
      jersey: jv ? Number(jv) : null, birthday: birth.value ? birth.value.slice(5) : null };
    try {
      const ref = editing ? S.db.doc("members/" + m.id) : S.db.collection("members").doc();
      await ref.set(rec);
      const id = editing ? m.id : ref.id;
      if (id && (birth.value || ph || S.priv[id])) await S.db.doc("private/" + id).set({ birthDate: birth.value || null, phone: ph || null }); Sheet.close(); toastDone(editing ? "Mitglied gespeichert" : "Mitglied angelegt"); }
    catch (x) { showErr(err, writeErr(x)); }
  } },
    h("div", { class: "grab" }),
    h("div", { class: "card-h" }, h("h3", null, editing ? "Mitglied bearbeiten" : "Mitglied hinzufügen"), h("button", { class: "btn small", type: "button", onclick: () => Sheet.close() }, "Abbrechen")),
    h("div", { class: "formgrid" },
      h("label", { class: "f" }, "Vorname", first), h("label", { class: "f" }, "Nachname", last),
      h("label", { class: "f" }, "Trikotnummer", jersey), h("label", { class: "f" }, "Geburtsdatum", birth),
      h("label", { class: "f full" }, "Telefonnummer", phone),
      h("label", { class: "f" }, "Zahlt ab", join), h("label", { class: "f" }, "Zahlt bis", leave)),
    h("p", { class: "sub" }, "Alle Angaben außer dem Namen sind freiwillig. Geburtsdatum und Telefonnummer siehst nur du; die Prinzen sehen Tag und Monat des Geburtstags und die Trikotnummer."),
    err, confirmBox,
    h("div", { class: "actions" },
      editing ? h("button", { class: "btn danger", type: "button", style: "margin-right:auto", onclick: () => hasTx ? confirmBox.hidden = false : del() }, "Löschen") : null,
      h("button", { class: "btn primary", type: "submit" }, "Speichern")));
  jersey.addEventListener("input", () => { delete form.dataset.twinOk; });
  d.replaceChildren(form); Sheet.open(); if (!editing) first.focus();
}
