// Beitragsänderungen gelten nur für künftige Quartale.
import { test, expect, go, store } from "./fixtures.js";

const row = (page, name) => page.locator(".matrix tr", { hasText: name });

test("Neuer Beitrag ab Q3 lässt Q1 und Q2 unverändert", async ({ page, openApp }) => {
  const data = (await import("./fixtures.js")).seed();
  data.tx.t3 = { type: "in", amount: 3000, date: "2027-05-01", account: "bank", category: "Mitgliedsbeitrag", memberId: "m1", quarter: "2027-Q3", note: "x", created: 3 };
  await openApp({ view: "einstellungen", data });
  await expect(page.locator("#setFeeFrom")).toBeHidden();
  await page.locator("#setFee").fill("35,00");
  await expect(page.locator("#setFeeFrom")).toBeVisible();
  // Frühestens das nächste, noch nicht begonnene Quartal
  await expect(page.locator("#setFeeFrom option").first()).toHaveText("Q3 2027");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("ab Q3 2027")).toBeVisible();
  expect((await store(page))["settings/main"].feeHistory).toEqual([{ from: "2027-Q1", fee: 3000 }, { from: "2027-Q3", fee: 3500 }]);

  await page.setViewportSize({ width: 1280, height: 900 });
  await go(page, "Beiträge");
  await expect(row(page, "Muster, Anton")).toContainText("✓ bezahlt");          // Q1 mit 30 € bezahlt
  await expect(row(page, "Muster, Anton")).toContainText("30,00 € von 35,00 €"); // Q3 jetzt 35 €
  await page.locator(".chips button", { hasText: "Q2 2027" }).click();
  await expect(page.locator(".card-h .sub").first()).toHaveText("30,00 € pro Quartal");
  await page.locator(".chips button", { hasText: "Q3 2027" }).click();
  await expect(page.locator(".card-h .sub").first()).toHaveText("35,00 € pro Quartal");
});

test("Geplante Änderung entfernen", async ({ page, openApp }) => {
  const data = (await import("./fixtures.js")).seed();
  data["settings/main"].feeHistory = [{ from: "2027-Q1", fee: 3000 }, { from: "2027-Q4", fee: 4000 }];
  await openApp({ view: "einstellungen", data });
  await page.locator(".item", { hasText: "ab Q4 2027" }).getByRole("button", { name: "Entfernen" }).click();
  await expect(page.getByText("ab Q4 2027")).toHaveCount(0);
  expect((await store(page))["settings/main"].feeHistory).toEqual([{ from: "2027-Q1", fee: 3000 }]);
});
