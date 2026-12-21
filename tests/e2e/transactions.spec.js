// Buchungen erfassen, prüfen, löschen und wiederherstellen.
import { seed, test, expect, store } from "./fixtures.js";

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

test("Filter als Chips: aktive hervorgehoben, Summen in einer Zeile, Zurücksetzen", async ({ page, openApp }) => {
  await openApp({ view: "buchungen" });
  await expect(page.locator("#txSums")).toContainText("2 Buchungen · Einnahmen 30,00 € · Ausgaben 120,00 €");
  await expect(page.locator("#fReset")).toHaveCount(0);
  await page.locator("#fCat").selectOption("Platzmiete");
  await expect(page.locator("#fCat")).toHaveClass(/\bon\b/);
  await expect(page.locator("#fQ")).not.toHaveClass(/\bon\b/);
  await expect(page.locator("#view .item")).toHaveCount(1);
  await expect(page.locator("#txSums")).toContainText("1 Buchung · Einnahmen 0,00 € · Ausgaben 120,00 €");
  await page.locator("#fReset").click();
  await expect(page.locator("#fCat")).toHaveValue("alle");
  await expect(page.locator("#view .item")).toHaveCount(2);
});

test("Filter-Zeile ist auf dem Handy niedrig: erste Buchung im ersten Bildschirm", async ({ page, openApp }, info) => {
  test.skip(info.project.name !== "handy");
  await openApp({ view: "buchungen" });
  const top = await page.locator("#view .item").first().boundingBox();
  expect(top.y).toBeLessThan(330);
});

test("Unterzeile: Mitglied bzw. Empfänger zuerst, Konto zuletzt", async ({ page, openApp }) => {
  await openApp({ view: "buchungen" });
  await expect(page.locator("#view .item", { hasText: "Beitrag Anton Muster" }).locator(".t2")).toHaveText("10.01. · Muster, Anton · Q1 2027 · auf Bankkonto");
  await expect(page.locator("#view .item", { hasText: "Platzmiete Februar" }).locator(".t2")).toHaveText("01.02. · an UHC · Platzmiete · von Bankkonto");
});

test("Haken zeichnet sich nach dem Speichern, nicht beim Löschen; ohne Bewegung sofort fertig", async ({ page, openApp }) => {
  await openApp({ view: "buchungen" });
  const path = page.locator("#toast svg.check path");
  const style = () => path.evaluate(e => { const s = getComputedStyle(e); return [s.animationName, s.strokeDashoffset]; });
  const save = async () => {
    await page.locator("#view button.item", { hasText: "Platzmiete Februar" }).click();
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.locator("#toast")).toHaveText("Buchung geändert");
  };
  await save();
  expect((await style())[0]).toBe("check-draw");
  await expect.poll(async () => parseFloat((await style())[1])).toBe(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await save();
  expect(await style()).toEqual(["none", "0px"]);
  await page.locator("#view button.item", { hasText: "Platzmiete Februar" }).click();
  await page.getByRole("button", { name: "Löschen" }).click();
  await expect(page.locator("#toast")).toContainText("Buchung gelöscht");
  await expect(path).toHaveCount(0);
});

for (const motion of ["no-preference", "reduce"]) {
  test(`Rückgängig: Zeile leuchtet kurz auf und ist sichtbar (Bewegung: ${motion})`, async ({ page, openApp }) => {
    await page.emulateMedia({ reducedMotion: motion });
    const data = seed();
    for (let i = 0; i < 30; i++) data.tx["n" + i] = { type: "out", amount: 100 + i, date: "2027-03-15", account: "bank", category: "Sonstiges", note: `Füller ${i}`, payee: "X", created: 50 + i };
    await openApp({ view: "buchungen", data });
    const row = page.locator("#view .item", { hasText: "Platzmiete Februar" });
    await row.click();
    await page.getByRole("button", { name: "Löschen" }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await page.evaluate(() => scrollTo(0, 0));
    await page.locator("#toast").getByRole("button", { name: "Rückgängig" }).click();
    await expect(row).toHaveClass(/\bflash\b/);
    await expect(page.locator("#view .flash")).toHaveCount(1);
    expect(await row.evaluate(e => getComputedStyle(e).animationName)).toBe(motion === "reduce" ? "none" : "row-flash");
    await expect(row).toBeInViewport({ ratio: 1 });
    await expect(row).not.toHaveClass(/\bflash\b/);
  });
}
