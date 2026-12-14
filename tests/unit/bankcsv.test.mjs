// Unit-Tests für den Kontoauszug-Parser (node --test)
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { decode, parseAmount, parseDate, parseStatement, matchMember, quarterHint, guessCategory, looksLikeTransfer, rowRef } from "../../src/js/core/bankcsv.js";

test("Beträge in allen gängigen Schreibweisen", () => {
  const cases = { "1.234,56": 123456, "-30,00": -3000, "30.00": 3000, "1,234.56": 123456, "30,00-": -3000, "+ 30,00 €": 3000, "1.000": 100000, "12,5": 1250, "−7,10": -710, "": NaN, "abc": NaN };
  for (const [s, v] of Object.entries(cases)) assert.deepEqual(parseAmount(s), v, s);
});

test("Datumsformate", () => {
  assert.equal(parseDate("14.03.2027"), "2027-03-14");
  assert.equal(parseDate("4.3.27"), "2027-03-04");
  assert.equal(parseDate("2027-03-14"), "2027-03-14");
  assert.equal(parseDate("14/03/2027"), "2027-03-14");
  assert.equal(parseDate("Datum"), null);
});

test("Quartal im Verwendungszweck", () => {
  assert.equal(quarterHint("Beitrag Q1 2027"), "2027-Q1");
  assert.equal(quarterHint("Beitrag Q2/27"), "2027-Q2");
  assert.equal(quarterHint("3. Quartal 2027"), "2027-Q3");
  assert.equal(quarterHint("Beitrag 4/2027"), "2027-Q4");
  assert.equal(quarterHint("Q3", "2028-01-05"), "2028-Q3");
  assert.equal(quarterHint("Mitgliedsbeitrag"), null);
});

test("Sparkasse-Export in Windows-1252 mit Kopfzeilen davor", () => {
  const r = parseStatement(decode(fs.readFileSync(new URL("../fixtures/sparkasse.csv", import.meta.url))));
  assert.equal(r.account, "bank");
  assert.equal(r.rows.length, 6);
  assert.deepEqual(r.rows[1], { date: "2027-04-03", amount: 9000, name: "Jürgen Probe", purpose: "Mitgliedsbeitrag", kind: "" });
  assert.equal(r.rows[2].amount, -12000);
});

test("PayPal-Export: Netto, Betreff + Hinweis, ausstehende übersprungen", () => {
  const r = parseStatement(decode(fs.readFileSync(new URL("../fixtures/paypal.csv", import.meta.url))));
  assert.equal(r.account, "paypal");
  assert.equal(r.skipped, 1);
  assert.equal(r.rows[0].purpose, "Beitrag Q1 und Q2");
  assert.ok(looksLikeTransfer(r.rows[1], "paypal"));
});

test("Soll/Haben in getrennten Spalten", () => {
  const r = parseStatement("Buchungstag;Verwendungszweck;Soll;Haben\n01.04.2027;A;;30,00\n02.04.2027;B;12,00;\n");
  assert.deepEqual(r.rows.map(x => x.amount), [3000, -1200]);
});

test("Mitglied nur bei eindeutigem Treffer", () => {
  const ms = [{ id: "a", firstName: "Anton", lastName: "Muster" }, { id: "b", firstName: "Bernd", lastName: "Müller" }, { id: "c", firstName: "Carl", lastName: "Müller" }];
  assert.equal(matchMember({ name: "ANTON MUSTER", purpose: "" }, ms)?.id, "a");
  assert.equal(matchMember({ name: "Muster", purpose: "" }, ms)?.id, "a");
  assert.equal(matchMember({ name: "C. Mueller", purpose: "Beitrag Carl" }, ms)?.id, "c");
  assert.equal(matchMember({ name: "Mueller", purpose: "" }, ms), null);
});

test("Kategorie und Umbuchung raten", () => {
  assert.equal(guessCategory({ name: "UHC", purpose: "Platzmiete April" }), "Platzmiete");
  assert.equal(guessCategory({ name: "K. Schiri", purpose: "" }), "Schiedsrichter");
  assert.equal(guessCategory({ name: "Bäcker", purpose: "Brötchen" }), null);
  assert.ok(looksLikeTransfer({ name: "PayPal Europe", purpose: "" }, "bank"));
  assert.ok(!looksLikeTransfer({ name: "Anton", purpose: "Beitrag" }, "bank"));
});

test("Import-Schlüssel ist stabil und unterscheidet Umsätze", () => {
  const a = { date: "2027-04-01", amount: 3000, name: "A", purpose: "x" };
  assert.equal(rowRef("bank", a), rowRef("bank", { ...a }));
  assert.notEqual(rowRef("bank", a), rowRef("paypal", a));
  assert.notEqual(rowRef("bank", a), rowRef("bank", { ...a, amount: 3001 }));
});
