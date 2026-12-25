// Unit-Tests für Beitrags- und Saldenberechnung (node --test)
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { S } from "../../src/js/core/state.js";
import { balances, feeFor, feeHistory, feeStatus, openDues, paidFor } from "../../src/js/core/calc.js";
import { parseAmount } from "../../src/js/core/bankcsv.js";
import { fmt, qLabel, qNext, qOf } from "../../src/js/core/format.js";
import { splitName } from "../../src/js/core/names.js";

beforeEach(() => {
  S.settings = { fee: 3000, startQuarter: "2027-Q1", openingBank: 10000, openingPaypal: 5000 };
  S.members = [{ id: "a", name: "A", joinQuarter: "2027-Q1", leaveQuarter: null }];
  S.tx = [];
});

test("Quartale und Beträge", () => {
  assert.equal(qOf("2027-05-10"), "2027-Q2");
  assert.equal(qNext("2027-Q4"), "2028-Q1");
  assert.equal(qLabel("2027-Q3"), "Q3 2027");
  assert.equal(parseAmount("45,50"), 4550);
  assert.equal(parseAmount("1.234,5"), 123450);
});

test("Namen trennen", () => {
  assert.deepEqual(splitName("Beispiel, Jan-Ole"), { lastName: "Beispiel", firstName: "Jan-Ole" });
  assert.deepEqual(splitName("Lisa Marie Testfrau"), { firstName: "Lisa Marie", lastName: "Testfrau" });
});

test("Ohne Verlauf gilt der eine Beitrag überall", () => {
  assert.deepEqual(feeHistory(), [{ from: "2027-Q1", fee: 3000 }]);
  assert.equal(feeFor("2030-Q4"), 3000);
});

test("Beitragsverlauf: jedes Quartal hat seinen Beitrag", () => {
  S.settings.feeHistory = [{ from: "2027-Q3", fee: 3500 }, { from: "2027-Q1", fee: 3000 }, { from: "2028-Q1", fee: 4000 }];
  assert.deepEqual(["2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4", "2028-Q1", "2029-Q2"].map(q => feeFor(q)), [3000, 3000, 3500, 3500, 4000, 4000]);
});

test("Teilzahlung nach Erhöhung", () => {
  S.settings.feeHistory = [{ from: "2027-Q1", fee: 3000 }, { from: "2027-Q3", fee: 3500 }];
  S.tx = [{ type: "in", category: "Mitgliedsbeitrag", memberId: "a", quarter: "2027-Q3", amount: 3000, date: "2027-05-01", account: "bank" }];
  assert.equal(paidFor("a", "2027-Q3"), 3000);
  assert.equal(feeStatus(S.members[0], "2027-Q3").cls, "part");
});

test("Salden mit Umbuchung", () => {
  S.tx = [
    { type: "in", amount: 3000, account: "bank", date: "2027-01-02" },
    { type: "out", amount: 1000, account: "paypal", date: "2027-01-03" },
    { type: "transfer", amount: 2000, account: "bank", toAccount: "paypal", date: "2027-01-04" },
  ];
  assert.deepEqual(balances(), { bank: 11000, paypal: 6000 });
  assert.deepEqual(balances("2027-01-03"), { bank: 13000, paypal: 5000 });
});

test("Offene Beiträge zählen nur begonnene Quartale", () => {
  const sum = openDues().sum;
  // Hängt vom heutigen Datum ab: vor 2027 ist nichts fällig, danach mindestens Q1
  if (new Date() < new Date("2027-01-01")) assert.equal(sum, 0); else assert.ok(sum >= 3000);
});

test("Beträge: echtes Minuszeichen, gleiche Breite wie Plus", () => {
  assert.equal(fmt(-14500), "−145,00\u00a0€");
  assert.equal(fmt(14500), "145,00\u00a0€");
  assert.equal(fmt(0), "0,00\u00a0€");
  assert.equal(fmt(-5), "−0,05\u00a0€");
});
