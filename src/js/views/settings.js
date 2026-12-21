// Ansicht Einstellungen und Fehlertexte
import { go } from "../app/router.js";
import { feeFor, feeHistory, firstChangeableQuarter, focusQuarter } from "../core/calc.js";
import { centsToInput, fmt, qLabel, qNext, toCents } from "../core/format.js";
import { S, toast, toastDone } from "../core/state.js";
import { openDeleted } from "../dialogs/history.js";
import { fmtIban } from "../dialogs/reminder.js";
import { h, icon, opt } from "../ui/dom.js";

/* ---------- Einstellungen ---------- */
export function viewSettings(first) {
  const s = S.settings || { teamName: "Wesselbleker Prinzen", fee: 0, startQuarter: "2027-Q1", openingBank: 0, openingPaypal: 0 };
  const err = h("p", { class: "err", hidden: true });
  // Beitrag: Das Feld zeigt den Beitrag des aktuellen Quartals. Eine Änderung gilt nur ab einem künftigen Quartal.
  const curFee = first ? 0 : feeFor(focusQuarter());
  const fromQs = []; for (let q = firstChangeableQuarter(), i = 0; i < 8; i++, q = qNext(q)) fromQs.push(q);
  const feeFrom = h("label", { class: "f", hidden: true }, "Neuer Beitrag gilt ab", h("select", { id: "setFeeFrom" }, fromQs.map(q => opt(q, qLabel(q), false))));
  const fld = (label, id, val, extra, full) => h("label", { class: "f" + (full ? " full" : "") }, label, h("input", Object.assign({ id, value: val }, extra || {})));
  const form = h("form", { class: "card", onsubmit: async e => {
    e.preventDefault();
    const v = id => form.querySelector("#" + id).value;
    const fee = toCents(v("setFee")), ob = toCents(v("setBank")), op = toCents(v("setPaypal")), sq = v("setStart");
    if (!(fee > 0)) return showErr(err, "Gib den Quartalsbeitrag als Betrag an, z. B. 30,00.");
    let hist = first ? [{ from: sq, fee }] : feeHistory(s);
    if (!first && fee !== curFee) { const from = v("setFeeFrom"); hist = hist.filter(e => e.from < from).concat({ from, fee }); }
    if (isNaN(ob) || isNaN(op)) return showErr(err, "Gib beide Anfangsstände als Betrag an. 0 ist erlaubt, ein Minus auch.");
    const iban = v("setIban").replace(/\s+/g, "").toUpperCase();
    if (iban && !/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return showErr(err, "Die IBAN sieht nicht vollständig aus. Beispiel: DE12 3456 7890 1234 5678 90.");
    try { await S.db.doc("settings/main").set({ teamName: v("setTeam").trim().slice(0, 60) || "Wesselbleker Prinzen", fee: hist[0].fee, feeHistory: hist, startQuarter: sq, openingBank: ob, openingPaypal: op,
      payHolder: v("setHolder").trim().slice(0, 80), payIban: iban, payPaypal: v("setPaypalAddr").trim().slice(0, 120), signName: v("setSign").trim().slice(0, 60), updated: Date.now() }); toastDone(first ? "Kasse eingerichtet" : "Einstellungen gespeichert"); if (first) go("mitglieder"); }
    catch (x) { showErr(err, writeErr(x)); }
  } },
    h("div", null, h("div", { class: "eyebrow" }, first ? "Schritt 1 von 2" : "Grunddaten"), h("h2", null, first ? "Kasse einrichten" : "Einstellungen")),
    first ? h("p", { class: "sub" }, "Trage einmal die Grunddaten ein. Danach legst du die Mitglieder an.") : null,
    h("div", { class: "formgrid" },
      fld("Mannschaftsname", "setTeam", s.teamName, { maxlength: "60" }, true),
      fld(first ? "Beitrag pro Quartal (€)" : `Beitrag pro Quartal (€), aktuell ${qLabel(focusQuarter())}`, "setFee", curFee ? centsToInput(curFee) : "", { inputmode: "decimal", placeholder: "30,00", required: true,
        oninput: e => { feeFrom.hidden = toCents(e.target.value) === curFee; } }),
      first ? null : feeFrom,
      h("label", { class: "f" }, "Startquartal", h("select", { id: "setStart" }, ["2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4"].map(q => opt(q, qLabel(q), q === s.startQuarter)))),
      fld("Anfangsstand Bankkonto (€)", "setBank", centsToInput(s.openingBank), { inputmode: "decimal" }),
      fld("Anfangsstand PayPal (€)", "setPaypal", centsToInput(s.openingPaypal), { inputmode: "decimal" })),
    first ? null : feeHistoryBox(s),
    h("p", { class: "sub" }, "Die Anfangsstände gelten zum ersten Tag des Startquartals, vor allen Buchungen."),
    h("div", null, h("div", { class: "eyebrow" }, "Zahlungsdaten für Erinnerungen"), h("p", { class: "sub" }, "Erscheinen im Erinnerungstext. Leer gelassene Angaben werden weggelassen. Prinzen mit Lesezugriff sehen sie auch.")),
    h("div", { class: "formgrid" },
      fld("IBAN", "setIban", fmtIban(s.payIban), { maxlength: "42", autocomplete: "off", placeholder: "DE.." }, true),
      fld("Kontoinhaber", "setHolder", s.payHolder || "", { maxlength: "80", autocomplete: "off" }),
      fld("Unterschrift", "setSign", s.signName || "", { maxlength: "60", placeholder: "Dein Vorname" }),
      fld("PayPal (E-Mail oder paypal.me-Link)", "setPaypalAddr", s.payPaypal || "", { maxlength: "120", autocomplete: "off" }, true)),
    err, h("div", { class: "actions" }, h("button", { class: "btn primary", type: "submit" }, first ? "Weiter zu den Mitgliedern" : "Speichern")));
  if (first) return form;
  const membersCard = h("button", { class: "card item", type: "button", style: "display:flex;padding:16px;background:var(--surface);border:0", onclick: () => go("mitglieder") },
    h("div", { class: "ic av" }, icon("users")), h("div", { class: "txt" }, h("span", { class: "t1" }, "Mitglieder verwalten"), h("span", { class: "t2" }, `${S.members.length} im Team · anlegen, bearbeiten, Austritt eintragen`)), h("span", { class: "sub" }, "›"));
  const deletedCard = S.history ? h("button", { class: "card item", type: "button", id: "openDeleted", style: "display:flex;padding:16px;background:var(--surface);border:0", onclick: openDeleted },
    h("div", { class: "ic av" }, icon("list")), h("div", { class: "txt" }, h("span", { class: "t1" }, "Gelöschte Buchungen"), h("span", { class: "t2" }, "ansehen und wiederherstellen · der Verlauf einer Buchung steht in der Buchung selbst")), h("span", { class: "sub" }, "›")) : null;
  return [membersCard, deletedCard, form, S.password ? accessCard() : h("section", { class: "card" }, h("h3", null, "Lesezugriff für Prinzen"),
    h("p", { class: "sub" }, "Teile diese Seite über „Teilen“ und lade die Prinzen mit der Rolle „Kann ansehen“ ein. Sie melden sich mit ihrem Claude-Konto an, sehen alles und können nichts ändern. Wer nicht eingeladen oder nicht angemeldet ist, sieht keine Kassendaten."))];
}
// Beitragsverlauf mit Möglichkeit, eine geplante Änderung zurückzunehmen
function feeHistoryBox(s) {
  const hist = feeHistory(s), cur = focusQuarter(), first = firstChangeableQuarter();
  const note = h("p", { class: "sub" }, "Eine Beitragsänderung gilt erst ab einem Quartal, das noch nicht begonnen hat. Bereits begonnene Quartale behalten ihren Beitrag.");
  if (hist.length < 2 && !hist.some(e => e.from > cur)) return note;
  return h("div", { class: "f full" }, h("span", null, "Beitragsverlauf"),
    h("div", { class: "list" }, hist.map((e, i) => {
      const planned = e.from >= first && i > 0;
      return h("div", { class: "item" },
        h("div", { class: "txt" }, h("span", { class: "t1" }, `ab ${qLabel(e.from)}`), h("span", { class: "t2" }, planned ? "geplant" : e.from <= cur && (!hist[i + 1] || hist[i + 1].from > cur) ? "gilt jetzt" : "frühere Quartale")),
        h("span", { class: "amt" }, fmt(e.fee)),
        planned ? h("button", { class: "btn small", type: "button", onclick: async () => {
          try { await S.db.doc("settings/main").update({ feeHistory: hist.filter(x => x !== e), updated: Date.now() }); toast("Geplante Änderung entfernt"); }
          catch (x) { toast(writeErr(x)); }
        } }, "Entfernen") : null);
    })), note);
}
// Zugriff (Supabase-Version): zwei feste Konten; der Kassenwart (mit Code-Anmeldung) kann sein Passwort ändern
function accessCard() {
  const err = h("p", { class: "err", hidden: true });
  const pw1 = h("input", { id: "newPw", type: "password", autocomplete: "new-password", minlength: "8" });
  const pw2 = h("input", { id: "newPw2", type: "password", autocomplete: "new-password" });
  return h("form", { class: "card", onsubmit: async e => {
    e.preventDefault(); err.hidden = true;
    if (pw1.value.length < 8) return showErr(err, "Das neue Passwort braucht mindestens 8 Zeichen.");
    if (pw1.value !== pw2.value) return showErr(err, "Die beiden Passwörter stimmen nicht überein.");
    try { await S.password.change(pw1.value); pw1.value = pw2.value = ""; toastDone("Passwort geändert"); }
    catch (x) { showErr(err, x?.code === "same_password" ? "Das ist schon dein aktuelles Passwort." : "Das Passwort konnte nicht geändert werden. Versuche es noch einmal."); }
  } },
    h("h3", null, "Zugriff"),
    h("p", { class: "sub" }, "Die Prinzen melden sich alle mit dem gemeinsamen Lesekonto an. Sie sehen alles außer Geburtsjahr und Telefonnummern und können nichts ändern. Das Passwort des Lesekontos änderst du im Supabase-Dashboard unter Authentication → Users."),
    h("p", { class: "sub" }, "Dein Konto ist zusätzlich mit einem Code aus der Authenticator-App geschützt. Handy verloren oder App gelöscht: Im Supabase-Dashboard unter Authentication → Users dein Konto öffnen und den MFA-Faktor entfernen; bei der nächsten Anmeldung richtest du ihn neu ein."),
    h("div", { class: "eyebrow" }, "Dein Passwort ändern"),
    h("div", { class: "formgrid" }, h("label", { class: "f" }, "Neues Passwort", pw1), h("label", { class: "f" }, "Wiederholen", pw2)),
    err, h("div", { class: "actions" }, h("button", { class: "btn primary", type: "submit" }, "Passwort ändern")));
}
export function showErr(el, msg) { el.textContent = msg; el.hidden = false; }
export function writeErr(x) {
  if (x?.code === "invalid_argument") return "Du hast keine Schreibrechte für diese Kasse.";
  if (x?.code === "quota_exceeded") return "Der Speicher der Kasse ist voll. Exportiere alte Buchungen als CSV und lösche sie danach.";
  return "Speichern hat nicht geklappt. Prüfe die Verbindung und versuche es noch einmal.";
}
