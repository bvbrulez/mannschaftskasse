// Unit-Tests für Datumslogik, Formate und Namen (node --test).
// „Heute“ ist fest der 10. Mai 2027 (Q2), wie in den Browser-Tests.
import { test, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { S } from "../../src/js/core/state.js";
import { feeStatus, firstChangeableQuarter, firstUnpaidQuarter, focusQuarter, isDue, memberOwes, openByMember, openDues, quarters, sumOf } from "../../src/js/core/calc.js";
import { parseAmount } from "../../src/js/core/bankcsv.js";
import { centsToInput, fmtDate, qStartISO, todayISO } from "../../src/js/core/format.js";
import { avInit, displayName, fullName, memberName, sortedMembers } from "../../src/js/core/names.js";
import { birthdayOf, phoneOf } from "../../src/js/core/private.js";

const at = iso => { mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: new Date(iso + "T10:00:00") }); };

beforeEach(() => {
  at("2027-05-10");
  S.settings = { fee: 3000, startQuarter: "2027-Q1", openingBank: 0, openingPaypal: 0 };
  S.members = [
    { id: "a", name: "Muster, Anton", firstName: "Anton", lastName: "Muster", joinQuarter: "2027-Q1", leaveQuarter: null },
    { id: "b", name: "Beispiel, Jan-Ole", firstName: "Jan-Ole", lastName: "Beispiel", joinQuarter: "2027-Q2", leaveQuarter: null },
  ];
  S.tx = [];
  S.priv = {};
});
afterEach(() => mock.timers.reset());

const fee = (id, q, amount = 3000) => ({ type: "in", category: "Mitgliedsbeitrag", memberId: id, quarter: q, amount, date: "2027-04-01", account: "bank" });

/* ---------- Quartale ---------- */
test("Quartale: Start plus drei, wächst mit der Zeit mit", () => {
  assert.equal(todayISO(), "2027-05-10");
  assert.deepEqual(quarters(), ["2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4"]);
  at("2028-08-01");
  assert.deepEqual(quarters().at(-1), "2028-Q3");
  assert.equal(quarters().length, 7);
});

test("Fokus-Quartal: laufendes, vor dem Start das erste", () => {
  assert.equal(focusQuarter(), "2027-Q2");
  at("2026-11-30");
  assert.equal(focusQuarter(), "2027-Q1");
});

test("Fällig ist ein Quartal ab seinem ersten Tag", () => {
  assert.equal(qStartISO("2027-Q3"), "2027-07-01");
  assert.equal(isDue("2027-Q2"), true);
  assert.equal(isDue("2027-Q3"), false);
  at("2027-07-01");
  assert.equal(isDue("2027-Q3"), true);
});

test("Beitragsänderung frühestens im nächsten Quartal, nie vor dem Start", () => {
  assert.equal(firstChangeableQuarter(), "2027-Q3");
  at("2026-06-01");
  assert.equal(firstChangeableQuarter(), "2027-Q1");
});

/* ---------- Beitragspflicht und offene Beiträge ---------- */
test("Beitragspflicht: ab Eintritt bis einschließlich Austritt", () => {
  const m = { joinQuarter: "2027-Q2", leaveQuarter: "2027-Q3" };
  assert.deepEqual(["2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4"].map(q => memberOwes(m, q)), [false, true, true, false]);
  assert.equal(memberOwes({ joinQuarter: null, leaveQuarter: null }, "2020-Q1"), true);
});

test("Status je Quartal: bezahlt, teilweise, offen, künftig, nicht pflichtig", () => {
  S.tx = [fee("a", "2027-Q1"), fee("a", "2027-Q2", 1000)];
  const [a, b] = S.members;
  assert.equal(feeStatus(a, "2027-Q1").cls, "paid");
  assert.equal(feeStatus(a, "2027-Q2").cls, "part");
  assert.equal(feeStatus(a, "2027-Q2").txt, "10,00 € von 30,00 €");
  assert.equal(feeStatus(b, "2027-Q2").cls, "open");
  assert.deepEqual(feeStatus(b, "2027-Q3"), { cls: "future", txt: "ab 01.07.", p: 0 });
  assert.equal(feeStatus(b, "2027-Q1").cls, "none");
});

test("Überzahlung gilt als bezahlt und macht kein anderes Quartal frei", () => {
  S.tx = [fee("a", "2027-Q1", 6000)];
  assert.equal(feeStatus(S.members[0], "2027-Q1").cls, "paid");
  assert.equal(feeStatus(S.members[0], "2027-Q2").cls, "open");
});

test("Offene Beiträge: nur fällige Quartale, nur beitragspflichtige Mitglieder, Rest nach Teilzahlung", () => {
  S.tx = [fee("a", "2027-Q1"), fee("a", "2027-Q2", 1000)];
  const { sum, who } = openDues();
  // Anton: Q2 noch 20 €; Jan-Ole: Q2 30 € (Q1 vor Eintritt, Q3 noch nicht fällig)
  assert.equal(sum, 5000);
  assert.deepEqual(who.map(x => [x.m.id, x.q, x.rest]), [["a", "2027-Q2", 2000], ["b", "2027-Q2", 3000]]);
});

test("Offene Beiträge je Mitglied: höchster Betrag zuerst, bei Gleichstand nach Name", () => {
  S.members.push({ id: "c", name: "Abel, Carl", joinQuarter: "2027-Q2", leaveQuarter: null });
  at("2027-08-01");
  const by = openByMember();
  assert.deepEqual(by.map(x => [x.m.id, x.sum, x.items.length]), [["a", 9000, 3], ["c", 6000, 2], ["b", 6000, 2]]);
});

test("Ausgetretene zahlen nach ihrem Austritt nichts mehr", () => {
  S.members[0].leaveQuarter = "2027-Q1";
  assert.deepEqual(openDues().who.map(x => [x.m.id, x.q]), [["a", "2027-Q1"], ["b", "2027-Q2"]]);
});

test("Summen nach Art und Bedingung", () => {
  S.tx = [fee("a", "2027-Q1"), { type: "out", amount: 500, category: "Platzmiete" }, { type: "out", amount: 700, category: "Trainer" }];
  assert.equal(sumOf("in", () => true), 3000);
  assert.equal(sumOf("out", t => t.category === "Trainer"), 700);
  assert.equal(sumOf("transfer", () => true), 0);
});

/* ---------- Formate ---------- */
test("Beträge eingeben: Komma, Tausenderpunkte, Euro-Zeichen, Leerzeichen; Unsinn wird NaN", () => {
  assert.equal(parseAmount("  1.234,56 € "), 123456);
  assert.equal(parseAmount("0,1"), 10);
  assert.equal(parseAmount("12"), 1200);
  assert.equal(parseAmount("45.50"), 4550); // Punkt als Dezimalzeichen (englische Handy-Tastatur)
  assert.equal(parseAmount("19,999"), 2000);
  assert.ok(Number.isNaN(parseAmount("zwölf")));
  assert.equal(centsToInput(4550), "45,50");
  assert.equal(centsToInput(null), "0,00");
});

test("Datum anzeigen", () => {
  assert.equal(fmtDate("2027-02-01"), "01.02.2027");
  assert.equal(fmtDate(""), "");
  assert.equal(fmtDate(null), "");
});

/* ---------- Namen und private Daten ---------- */
test("Namen: Anzeige, voller Name, Initialen, Sortierung nach Nachname", () => {
  assert.equal(displayName("Anton", "Muster"), "Muster, Anton");
  assert.equal(displayName("", "Muster"), "Muster");
  assert.equal(fullName(S.members[0]), "Anton Muster");
  assert.equal(avInit(S.members[1]), "JB");
  assert.equal(avInit({ firstName: "Özil", lastName: "Ärger" }), "ÖÄ");
  assert.equal(avInit({ firstName: "", lastName: "" }), "?");
  S.members.push({ id: "c", name: "Ärger, Bodo", firstName: "Bodo", lastName: "Ärger" });
  assert.deepEqual(sortedMembers().map(m => m.id), ["c", "b", "a"]);   // „Ärger“ vor „Beispiel“ (deutsche Sortierung)
});

test("Ehemalige Mitglieder in alten Buchungen", () => {
  assert.equal(memberName("a"), "Muster, Anton");
  assert.equal(memberName("weg"), "Ehemaliges Mitglied");
});

test("Private Daten nur aus „private“, nie aus Feldern am Mitglied", () => {
  const m = { id: "a", birthDate: "1975-05-20", phone: "0171" };
  S.priv = {};
  assert.equal(phoneOf(m), null);
  assert.equal(birthdayOf(m), null);
  S.priv = { a: { birthDate: "1975-05-20", phone: "0172" } };
  assert.equal(phoneOf(m), "0172");
  assert.equal(birthdayOf(m), "05-20");
  assert.equal(birthdayOf({ id: "x", birthday: "12-24" }), "12-24");
  assert.equal(birthdayOf({ id: "y" }), null);
});

test("Nachzahlung: ältestes nicht bezahltes Quartal, sonst das nächste künftige", () => {
  const [a, b] = S.members;
  assert.equal(firstUnpaidQuarter(a), "2027-Q1");
  S.tx = [fee("a", "2027-Q1", 1000)];
  assert.equal(firstUnpaidQuarter(a), "2027-Q1");                 // Teilzahlung: Rest fehlt noch
  S.tx = [fee("a", "2027-Q1"), fee("a", "2027-Q2")];
  assert.equal(firstUnpaidQuarter(a), "2027-Q3");                 // alles Fällige bezahlt: Vorauszahlung
  assert.equal(firstUnpaidQuarter(b), "2027-Q2");                 // vor dem Eintritt nichts
  b.leaveQuarter = "2027-Q1";
  assert.equal(firstUnpaidQuarter(b), null);
});
