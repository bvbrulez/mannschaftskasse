// Alle Ansichten laden ohne Fehler, Rollen sehen nur, was sie dürfen.
import { test, expect, go } from "./fixtures.js";

const VIEWS = ["Übersicht", "Beiträge", "Buchungen", "Bericht", "Mitglieder"];

test("Kassenwart: alle Ansichten und Einstellungen", async ({ page, openApp }) => {
  await openApp();
  await expect(page.locator(".hero .big")).toHaveText("1.110,00 €"); // 1.200 € Anfang + 30 € Beitrag − 120 € Platzmiete
  for (const v of VIEWS) { await go(page, v); await expect(page.locator("#view h2, #view h3").first()).toBeVisible(); }
  await go(page, "Einstellungen");
  await expect(page.getByRole("heading", { name: "Einstellungen" })).toBeVisible();  // claude.ai-Variante: gezeichnete Krone statt Vereinswappen
  await expect(page.locator(".crest svg")).toHaveCount(1);
  await expect(page.locator(".crest.logo")).toHaveCount(0);
});

test("Prinz: nur lesen, keine Einstellungen, kein Bearbeiten", async ({ page, openApp }) => {
  await openApp({ owner: false });
  for (const v of VIEWS) await go(page, v);
  await expect(page.locator("#toptabs button, #bottomnav button", { hasText: /Einstellungen|Mehr/ })).toHaveCount(0);
  await expect(page.locator("#fab")).toBeHidden();
  await go(page, "Buchungen");
  await expect(page.getByRole("button", { name: /Import|Ausgabe|Einnahme/ })).toHaveCount(0);
});

test("Übersicht: offene Beiträge und Erinnerung mit Vorname und IBAN", async ({ page, openApp }) => {
  await openApp();
  // Q1 + Q2 fällig: Anton offen Q2, Beispiel und Probe je Q1 + Q2
  await expect(page.locator(".kpi", { hasText: "Offene Beiträge" })).toContainText("150,00 €");
  await page.getByRole("button", { name: "Erinnerung an Beispiel, Jan-Ole vorbereiten" }).click();
  const text = await page.locator("#remText").inputValue();
  expect(text).toContain("Hallo Jan-Ole,");
  expect(text).toContain("IBAN DE12 3456 7890 1234 5678 90");
  expect(text).toContain("„Beitrag Jan-Ole Beispiel Q1 2027, Q2 2027“");
});

test("Bericht: Summen des Jahres", async ({ page, openApp }) => {
  await openApp({ view: "bericht" });
  await expect(page.locator(".kpi", { hasText: "Einnahmen" })).toContainText("30,00 €");
  await expect(page.locator(".kpi", { hasText: "Ausgaben" })).toContainText("120,00 €");
  await expect(page.getByText("1 von 1 belegt")).toBeVisible();
});
