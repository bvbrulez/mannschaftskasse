// Gemeinsame Testdaten und Hilfen für die Browser-Tests
import { test as base, expect } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

const MOCK = fs.readFileSync(path.join(import.meta.dirname, "mock.js"), "utf8");
const APP = "file://" + path.resolve(import.meta.dirname, "../../dist/mannschaftskasse.html");

// Kasse mit Start Q1 2027, Beitrag 30 €. „Heute“ ist im Test der 10. Mai 2027 (Q2).
export const TODAY = "2027-05-10T10:00:00";
export const seed = () => ({
  "settings/main": { teamName: "Wesselbleker Prinzen", fee: 3000, startQuarter: "2027-Q1", openingBank: 100000, openingPaypal: 20000,
    payHolder: "Max Beispiel", payIban: "DE12345678901234567890", payPaypal: "kasse@example.com", signName: "Max" },
  members: {
    m1: { firstName: "Anton", lastName: "Muster", name: "Muster, Anton", joinQuarter: "2027-Q1", leaveQuarter: null, jersey: 7, birthday: "05-20", created: 1 },
    m2: { firstName: "Jan-Ole", lastName: "Beispiel", name: "Beispiel, Jan-Ole", joinQuarter: "2027-Q1", leaveQuarter: null, jersey: null, birthday: null, created: 2 },
    m3: { firstName: "Jürgen", lastName: "Probe", name: "Probe, Jürgen", joinQuarter: "2027-Q1", leaveQuarter: null, jersey: 12, birthday: null, created: 3 },
  },
  private: { m1: { birthDate: "1975-05-20", phone: "0171 2345678" } },
  tx: {
    t1: { type: "in", amount: 3000, date: "2027-01-10", account: "bank", category: "Mitgliedsbeitrag", memberId: "m1", quarter: "2027-Q1", note: "Beitrag Anton Muster · Q1 2027", created: 1 },
    t2: { type: "out", amount: 12000, date: "2027-02-01", account: "bank", category: "Platzmiete", note: "Platzmiete Februar", payee: "UHC", created: 2,
      receipts: [{ id: "r1", type: "image/jpeg", name: "beleg.jpg" }] },
  },
});

export const test = base.extend({
  /** Öffnet die App als Kassenwart (owner) oder Prinz, optional mit eigener Startansicht und Daten. */
  openApp: async ({ page }, use) => {
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await use(async ({ owner = true, view = "uebersicht", data = seed() } = {}) => {
      await page.clock.setFixedTime(new Date(TODAY));
      await page.addInitScript({ content: `${MOCK}\nwindow.__installMock(${JSON.stringify({ owner, seed: data })});\ntry { localStorage.setItem("kasse.view", ${JSON.stringify(view)}); } catch (e) {}` });
      await page.goto(APP);
      await expect(page.locator("#role")).toHaveText(owner ? "Kassenwart" : "Prinz · nur lesen");
      await expect(page.locator("#view .empty", { hasText: "werden geladen" })).toHaveCount(0);
    });
    expect(errors, "JavaScript-Fehler auf der Seite").toEqual([]);
  },
});

/** Zu einer Ansicht wechseln, egal ob Handy (Leiste unten) oder Desktop (Reiter oben). */
export async function go(page, label) {
  const top = page.locator("#toptabs button", { hasText: label });
  if (await top.isVisible()) return top.click();
  if (label === "Einstellungen" || (label === "Mitglieder" && await page.locator("#bottomnav button", { hasText: "Mehr" }).count())) {
    await page.locator("#bottomnav button", { hasText: "Mehr" }).click();
    if (label === "Mitglieder") await page.getByRole("button", { name: /Mitglieder verwalten/ }).click();
    return;
  }
  return page.locator("#bottomnav button", { hasText: label }).click();
}
export const store = page => page.evaluate(() => window.__mock.store);
export { expect };
