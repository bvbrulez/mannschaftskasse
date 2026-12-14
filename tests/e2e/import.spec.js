// Kontoauszug-Import: Vorschläge, Beiträge auf Quartale verteilen, Doppelte erkennen.
import { test, expect, go, store } from "./fixtures.js";
import path from "node:path";

const fixture = name => path.join(import.meta.dirname, "../fixtures", name);
const item = (page, text) => page.locator("dialog .imp", { hasText: text });

test("Sparkasse-CSV (Windows-1252): Vorschläge und Buchungen", async ({ page, openApp }) => {
  await openApp({ view: "buchungen" });
  await page.getByRole("button", { name: "Import" }).click();
  await page.locator("#impFile").setInputFiles(fixture("sparkasse.csv"));
  await expect(page.locator("#impAcc")).toHaveValue("bank");
  await expect(item(page, "Anton Muster").locator("select")).toHaveValue("m:m1");
  await expect(item(page, "Anton Muster")).toContainText("→ Q2 2027 30,00 €");
  // Umlaut aus Windows-1252 richtig gelesen; 90 € auf die drei offenen Quartale verteilt
  await expect(item(page, "Jürgen Probe")).toContainText("→ Q1 2027 30,00 €, Q2 2027 30,00 €, Q3 2027 30,00 €");
  await expect(item(page, "Uhlenhorster HC").filter({ hasText: "April" }).locator("select")).toHaveValue("out:Platzmiete");
  await expect(item(page, "PayPal Europe").locator("select")).toHaveValue("tr");
  await expect(item(page, "Unbekannt GmbH").locator("select")).toHaveValue("");
  await expect(item(page, "Platzmiete Februar")).toContainText("schon gebucht");
  await item(page, "Unbekannt GmbH").locator("select").selectOption("in:Spende");
  await page.getByRole("button", { name: "7 Buchungen anlegen" }).click();
  await expect(page.locator("#toast")).toContainText("7 Buchungen importiert");

  const tx = Object.values((await store(page)).tx).filter(t => t.importRef);
  const probe = tx.filter(t => t.memberId === "m3").map(t => [t.quarter, t.amount]).sort();
  expect(probe).toEqual([["2027-Q1", 3000], ["2027-Q2", 3000], ["2027-Q3", 3000]]);
  expect(tx.find(t => t.type === "transfer")).toMatchObject({ account: "bank", toAccount: "paypal", amount: 5000 });
  expect(tx.find(t => t.category === "Platzmiete")).toMatchObject({ type: "out", amount: 12000, payee: "Uhlenhorster HC" });
  expect(tx.find(t => t.category === "Spende")).toMatchObject({ type: "in", amount: 2500 });

  // Zweiter Import derselben Datei: alles schon gebucht
  await page.getByRole("button", { name: "Import" }).click();
  await page.locator("#impFile").setInputFiles(fixture("sparkasse.csv"));
  await expect(page.locator("dialog .imp-note", { hasText: "schon gebucht" })).toHaveCount(6);
  await expect(page.locator("dialog button[type=submit]")).toBeDisabled();
});

test("PayPal-CSV: Konto erkannt, ausstehende übersprungen, Umbuchung schon über die Bank gebucht", async ({ page, openApp }) => {
  const data = (await import("./fixtures.js")).seed();
  data.tx.t9 = { type: "transfer", amount: 5000, date: "2027-04-06", account: "bank", toAccount: "paypal", category: "Umbuchung", note: "Guthaben", created: 9 };
  await openApp({ view: "buchungen", data });
  await page.getByRole("button", { name: "Import" }).click();
  await page.locator("#impFile").setInputFiles(fixture("paypal.csv"));
  await expect(page.locator("#impAcc")).toHaveValue("paypal");
  await expect(page.locator("dialog")).toContainText("1 übersprungen");
  await expect(item(page, "Jan-Ole Beispiel").locator("select")).toHaveValue("m:m2");
  await expect(item(page, "Jan-Ole Beispiel")).toContainText("→ Q1 2027 30,00 €, Q2 2027 30,00 €");
  await expect(item(page, "Bankgutschrift")).toContainText("schon gebucht");
  await page.getByRole("button", { name: "2 Buchungen anlegen" }).click();
  await expect(page.locator("#toast")).toContainText("2 Buchungen importiert");
  const tx = Object.values((await store(page)).tx).filter(t => t.memberId === "m2");
  expect(tx.every(t => t.account === "paypal")).toBe(true);
});

test("Datei ohne erkennbare Spalten", async ({ page, openApp }) => {
  await openApp({ view: "buchungen" });
  await page.getByRole("button", { name: "Import" }).click();
  await page.locator("#impFile").setInputFiles({ name: "x.csv", mimeType: "text/csv", buffer: Buffer.from("a;b\n1;2\n") });
  await expect(page.locator("dialog .err")).toContainText("keine Spalten für Datum und Betrag");
});
