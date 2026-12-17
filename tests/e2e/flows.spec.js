// Abläufe des Kassenwarts von Anfang bis Ende: Beitrag verbuchen, Umbuchung, Bearbeiten,
// Prüfungen im Formular, CSV-Export, Austritt eines Mitglieds.
import { test, expect, go, store, seed } from "./fixtures.js";

const txs = async page => Object.values((await store(page)).tx);
const save = page => page.getByRole("button", { name: "Speichern" }).click();
const newTx = async (page, type) => {
  const fab = page.locator("#fab");
  if (await fab.isVisible()) await fab.click(); else await page.getByRole("button", { name: "Ausgabe" }).first().click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.locator(`.seg button[data-t="${type}"]`).click();
};

test("Beitrag aus der Beitragsansicht: Formular ist vorausgefüllt, danach „bezahlt“", async ({ page, openApp }, info) => {
  await openApp({ view: "beitraege" });
  const row = info.project.name === "handy"
    ? page.locator(".dues-mobile .item", { hasText: "Beispiel, Jan-Ole" })
    : page.getByRole("button", { name: "Beispiel, Jan-Ole, Q2 2027: offen" });
  await row.click();
  await expect(page.locator("#txMem")).toHaveValue("m2");
  await expect(page.locator("#txQ")).toHaveValue("2027-Q2");
  await expect(page.locator("#txAmount")).toHaveValue("30,00");
  await save(page);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  const t = (await txs(page)).find(x => x.memberId === "m2");
  expect(t).toMatchObject({ type: "in", category: "Mitgliedsbeitrag", quarter: "2027-Q2", amount: 3000, note: "Beitrag Jan-Ole Beispiel · Q2 2027" });
  if (info.project.name === "handy") await expect(row.locator(".pill")).toHaveText("✓ bezahlt");
  else await expect(page.getByRole("button", { name: "Beispiel, Jan-Ole, Q2 2027: ✓ bezahlt" })).toBeVisible();
});

test("Bezahltes Quartal antippen zeigt die Zahlungen statt eines neuen Formulars", async ({ page, openApp }, info) => {
  test.skip(info.project.name !== "desktop", "Matrix nur auf dem Desktop");
  await openApp({ view: "beitraege" });
  await page.getByRole("button", { name: "Muster, Anton, Q1 2027: ✓ bezahlt" }).click();
  await expect(page.locator("dialog[open] h3")).toHaveText("Muster, Anton · Q1 2027");
  await expect(page.locator("dialog[open] .item")).toContainText("10.01.2027 · auf Bankkonto");
  await expect(page.locator("#txAmount")).toHaveCount(0);
});

test("Umbuchung: Gesamtstand bleibt, Konten verschieben sich; gleiches Konto wird abgelehnt", async ({ page, openApp }) => {
  await openApp({ view: "buchungen" });
  await newTx(page, "transfer");
  await page.locator("#txAmount").fill("100");
  await page.locator("#txNote").fill("PayPal auffüllen");
  await page.locator("#txAcc").selectOption("bank");
  await page.locator("#txTo").selectOption("bank");
  await save(page);
  await expect(page.locator("dialog .err")).toHaveText("Wähle zwei verschiedene Konten für die Umbuchung.");
  await page.locator("#txTo").selectOption("paypal");
  await save(page);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect((await txs(page)).find(t => t.type === "transfer")).toMatchObject({ amount: 10000, account: "bank", toAccount: "paypal", category: "Umbuchung" });
  await expect(page.locator("#view .item", { hasText: "PayPal auffüllen" }).locator(".t2")).toContainText("Bankkonto → PayPal");
  await go(page, "Übersicht");
  await expect(page.locator(".hero .big")).toHaveText(/^1\.110,00\s€$/);               // unverändert
  await expect(page.locator(".acct", { hasText: "Bankkonto" }).locator("b")).toHaveText(/^810,00\s€$/);
  await expect(page.locator(".acct", { hasText: "PayPal" }).locator("b")).toHaveText(/^300,00\s€$/);
});

test("Buchung bearbeiten: Betrag ändern ändert Liste, Summen und gespeicherte Daten", async ({ page, openApp }) => {
  await openApp({ view: "buchungen" });
  await page.locator("#view .item", { hasText: "Platzmiete Februar" }).click();
  await expect(page.locator("#txAmount")).toHaveValue("120,00");
  await page.locator("#txAmount").fill("135,50");
  await save(page);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator("#view .item", { hasText: "Platzmiete Februar" })).toContainText("−135,50 €");
  await expect(page.locator("#txSums")).toContainText(/Ausgaben 135,50\s€/);
  const t = (await store(page)).tx.t2;
  expect(t).toMatchObject({ amount: 13550, payee: "UHC", created: 2 });
  expect(t.receipts).toHaveLength(1);                                               // Beleg bleibt dran
});

test("Formular lehnt fehlerhafte Eingaben ab", async ({ page, openApp }) => {
  await openApp({ view: "buchungen" });
  await newTx(page, "in");
  await page.locator("#txCat").selectOption("Spende");
  const err = page.locator("dialog .err");
  await page.locator("#txAmount").fill("0");
  await save(page);
  await expect(err).toContainText("Betrag größer als 0");
  await page.locator("#txAmount").fill("abc");
  await save(page);
  await expect(err).toContainText("Betrag größer als 0");
  await page.locator("#txAmount").fill("50");
  // Vor dem Start: Das Datumsfeld hat min=Starttag, der Browser lässt das Formular nicht ab
  await page.locator("#txDate").fill("2026-12-31");
  await save(page);
  expect(await page.locator("#txDate").evaluate(n => n.validity.rangeUnderflow)).toBe(true);
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.locator("#txDate").fill("2027-05-01");
  await save(page);
  await expect(err).toContainText("Gib eine Beschreibung ein");
  await page.locator("#txNote").fill("Spende Sommerfest");
  await save(page);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect((await txs(page)).filter(t => t.category === "Spende")).toHaveLength(1);    // genau einmal gespeichert
});

test("CSV-Export: Kopfzeile, älteste zuerst, Ausgaben negativ, Felder mit Semikolon in Anführungszeichen", async ({ page, openApp }) => {
  const data = seed();
  data.tx.t3 = { type: "out", amount: 2500, date: "2027-03-05", account: "paypal", category: "Trainer", note: 'Trainer "Kalle"; März', payee: "Kalle", created: 3 };
  await openApp({ view: "buchungen", data });
  await page.getByRole("button", { name: "CSV" }).click();
  await expect(page.locator("#toast")).toHaveText("CSV gespeichert");
  const [file] = await page.evaluate(() => window.__mock.downloads);
  expect(file.filename).toBe("kasse-wesselbleker-prinzen-2027-05-10.csv");
  const lines = file.text.replace(/^﻿/, "").split("\r\n");
  expect(lines[0]).toBe("Datum;Art;Kategorie;Konto;Nach Konto;Mitglied;Quartal;Empfänger;Betrag;Beschreibung");
  expect(lines.slice(1)).toEqual([
    "10.01.2027;Einnahme;Mitgliedsbeitrag;Bankkonto;;Muster, Anton;Q1 2027;;30,00;Beitrag Anton Muster · Q1 2027",
    "01.02.2027;Ausgabe;Platzmiete;Bankkonto;;;;UHC;-120,00;Platzmiete Februar",
    '05.03.2027;Ausgabe;Trainer;PayPal;;;;Kalle;-25,00;"Trainer ""Kalle""; März"',
  ]);
});

test("CSV-Export folgt den Filtern", async ({ page, openApp }) => {
  await openApp({ view: "buchungen" });
  await page.locator("#fCat").selectOption("Platzmiete");
  await page.getByRole("button", { name: "CSV" }).click();
  await expect(page.locator("#toast")).toHaveText("CSV gespeichert");
  const [file] = await page.evaluate(() => window.__mock.downloads);
  expect(file.text.split("\r\n")).toHaveLength(2);
});

test("Austritt: ab dem Folgequartal nicht mehr beitragspflichtig, offene Summe sinkt", async ({ page, openApp }) => {
  const data = seed();
  data.members.m3.leaveQuarter = "2027-Q1";
  await openApp({ data });
  // Offen: Jan-Ole Q1+Q2 (60 €), Anton Q2 (30 €), Jürgen nur noch Q1 (30 €)
  await expect(page.locator(".kpi", { hasText: "Offene Beiträge" }).locator("b")).toHaveText(/^120,00\s€$/);
  await expect(page.locator("#debtors .item", { hasText: "Probe, Jürgen" })).toContainText("Q1 2027");
  await expect(page.locator("#debtors .item", { hasText: "Probe, Jürgen" })).not.toContainText("Q2 2027");
  await go(page, "Beiträge");
  const juergen = page.locator(".dues-mobile .item", { hasText: "Probe, Jürgen" });
  if (await juergen.isVisible()) await expect(juergen).toContainText("in diesem Quartal nicht beitragspflichtig");
  else await expect(page.locator(".matrix [aria-label='Probe, Jürgen, Q2 2027: –']")).toBeVisible();
});

test("Prinz: Beiträge nicht antippbar, bei Buchungen nur Belege ansehen", async ({ page, openApp }) => {
  await openApp({ owner: false, view: "beitraege" });
  await expect(page.locator("#view h2", { hasText: "Beiträge" })).toBeVisible();
  await expect(page.locator("#view .pill.open").first()).toBeAttached();
  await expect(page.locator("#view button.item")).toHaveCount(0);
  await expect(page.locator("#view .matrix button")).toHaveCount(0);
  await go(page, "Buchungen");
  // Nur die Buchung mit Beleg lässt sich öffnen, und zwar zum Ansehen, nicht zum Bearbeiten
  await expect(page.locator("#view button.item")).toHaveCount(1);
  await page.getByRole("button", { name: /^Beleg ansehen: / }).click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await expect(page.locator("#txAmount")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "CSV" })).toHaveCount(0);
  await expect(page.locator("#fab")).toBeHidden();
});

test("Nachzahlung über „+“: ältestes offenes Quartal ist vorgewählt und wird rückwirkend bezahlt", async ({ page, openApp }, info) => {
  await openApp({ view: "buchungen" });
  await newTx(page, "in");
  await page.locator("#txCat").selectOption("Mitgliedsbeitrag");
  await page.locator("#txMem").selectOption("m2");                        // Jan-Ole: Q1 und Q2 offen
  await expect(page.locator("#txQ")).toHaveValue("2027-Q1");             // nicht das laufende Q2
  await expect(page.locator("#txAmount")).toHaveValue("30,00");
  await expect(page.locator("#txQHint")).toHaveText("Offen: Q1 2027, Q2 2027");
  await expect(page.locator("#txQ option:checked")).toHaveText("Q1 2027 · offen");
  await page.locator("#txMem").selectOption("m1");                        // Anton: Q1 bezahlt, Q2 offen
  await expect(page.locator("#txQ")).toHaveValue("2027-Q2");
  await expect(page.locator("#txQ option[value='2027-Q1']")).toHaveText("Q1 2027 · bezahlt");
  await page.locator("#txMem").selectOption("m2");
  await save(page);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  const t = (await txs(page)).find(x => x.memberId === "m2");
  expect(t).toMatchObject({ quarter: "2027-Q1", date: "2027-05-10", amount: 3000 });   // gezahlt im Mai, gilt für Q1
  await go(page, "Beiträge");
  await page.locator(".chips button", { hasText: "Q1 2027" }).click();
  if (info.project.name === "handy") await expect(page.locator(".dues-mobile .item", { hasText: "Beispiel, Jan-Ole" }).locator(".pill")).toHaveText("✓ bezahlt");
  else await expect(page.getByRole("button", { name: "Beispiel, Jan-Ole, Q1 2027: ✓ bezahlt" })).toBeVisible();
});

test("Teilzahlung: vorgeschlagen wird der Rest; selbst gewähltes Quartal und eigener Betrag bleiben", async ({ page, openApp }) => {
  const data = seed();
  data.tx.t3 = { type: "in", amount: 1000, date: "2027-02-01", account: "bank", category: "Mitgliedsbeitrag", memberId: "m2", quarter: "2027-Q1", note: "Teil", created: 3 };
  await openApp({ view: "buchungen", data });
  await newTx(page, "in");
  await page.locator("#txCat").selectOption("Mitgliedsbeitrag");
  await page.locator("#txMem").selectOption("m2");
  await expect(page.locator("#txQ")).toHaveValue("2027-Q1");
  await expect(page.locator("#txAmount")).toHaveValue("20,00");
  await expect(page.locator("#txQ option:checked")).toHaveText(/^Q1 2027 · 20,00\s€ offen$/);
  await page.locator("#txQ").selectOption("2027-Q2");
  await page.locator("#txAmount").fill("15");
  await page.locator("#txMem").selectOption("m3");                        // Wechsel überschreibt die eigene Wahl nicht
  await expect(page.locator("#txQ")).toHaveValue("2027-Q2");
  await expect(page.locator("#txAmount")).toHaveValue("15");
  await page.locator('.seg button[data-t="out"]').click();
  await expect(page.locator("#txAmount")).toHaveValue("15");              // selbst getippt: bleibt
});
