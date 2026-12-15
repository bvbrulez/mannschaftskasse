// Buchungen erfassen, prüfen, löschen und wiederherstellen.
import { test, expect, store } from "./fixtures.js";

const newTx = async page => {
  const fab = page.locator("#fab");
  if (await fab.isVisible()) await fab.click(); else await page.getByRole("button", { name: "Ausgabe" }).first().click();
  await expect(page.locator("dialog[open]")).toBeVisible();
};

test("Ausgabe erfassen: Empfänger ist Pflicht", async ({ page, openApp }) => {
  await openApp({ view: "buchungen" });
  await newTx(page);
  await page.locator('.seg button[data-t="out"]').click();
  await page.locator("#txAmount").fill("45,50");
  await page.locator("#txNote").fill("Schiri Heimspiel");
  await page.locator("#txCat").selectOption("Schiedsrichter");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.locator("dialog .err")).toContainText("an wen die Ausgabe ging");
  await page.locator("#txPayee").fill("Schiedsrichterin K.");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator("#view .item", { hasText: "Schiri Heimspiel" })).toContainText("−45,50 €");
  await expect(page.locator("#toast")).toHaveText("Buchung gespeichert");
  const tx = Object.values((await store(page)).tx).find(t => t.note === "Schiri Heimspiel");
  expect(tx).toMatchObject({ type: "out", amount: 4550, category: "Schiedsrichter", payee: "Schiedsrichterin K.", account: "bank" });
});

test("Buchung löschen und rückgängig machen; Belege bleiben erhalten", async ({ page, openApp }) => {
  await openApp({ view: "buchungen" });
  await page.locator("#view .item", { hasText: "Platzmiete Februar" }).click();
  await page.getByRole("button", { name: "Löschen" }).click();
  await expect(page.locator("#toast")).toContainText("Buchung gelöscht");
  expect((await store(page)).tx.t2).toBeUndefined();
  await page.locator("#toast").getByRole("button", { name: "Rückgängig" }).click();
  await expect(page.locator("#view .item", { hasText: "Platzmiete Februar" })).toBeVisible();
  const s = await store(page);
  expect(s.tx.t2).toMatchObject({ amount: 12000, receipts: [{ id: "r1" }] });
  await page.waitForTimeout(6500);
  expect(await page.evaluate(() => window.__mock.assetDeletes)).toEqual([]);
});

test("Gelöschte Buchung: Belege werden erst nach Ablauf entfernt", async ({ page, openApp }) => {
  await openApp({ view: "buchungen" });
  await page.locator("#view .item", { hasText: "Platzmiete Februar" }).click();
  await page.getByRole("button", { name: "Löschen" }).click();
  expect(await page.evaluate(() => window.__mock.assetDeletes)).toEqual([]);
  await page.waitForTimeout(6500);
  await expect(page.locator("#toast")).toBeHidden();
  expect(await page.evaluate(() => window.__mock.assetDeletes)).toEqual(["r1"]);
});
