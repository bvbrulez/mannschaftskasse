// Mitglieder: Namen, persönliche Daten nur für den Kassenwart, Löschen mit Rückgängig.
import { test, expect, go, store, seed } from "./fixtures.js";

test("Kassenwart sieht Geburtsdatum und Telefon; gespeichert wird privat", async ({ page, openApp }) => {
  await openApp({ view: "mitglieder" });
  const anton = page.locator("#view .item", { hasText: "Muster, Anton" }).first();
  await expect(anton).toContainText("geb. 20.05.1975");
  await expect(anton).toContainText("0171 2345678");
  await page.locator("#view button.item", { hasText: "Beispiel, Jan-Ole" }).click();
  await expect(page.locator("#mFirst")).toHaveValue("Jan-Ole");
  await expect(page.locator("#mLast")).toHaveValue("Beispiel");
  await page.locator("#mBirth").fill("1970-11-03");
  await page.locator("#mPhone").fill("040 123456");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  const s = await store(page);
  expect(s.members.m2).toMatchObject({ birthday: "11-03" });
  expect(s.members.m2.birthDate).toBeUndefined();
  expect(s.members.m2.phone).toBeUndefined();
  expect(s.private.m2).toEqual({ birthDate: "1970-11-03", phone: "040 123456" });
});

test("Prinz sieht nur Geburtstag ohne Jahr und keine Telefonnummer", async ({ page, openApp }) => {
  await openApp({ owner: false, view: "mitglieder" });
  const anton = page.locator("#view .item", { hasText: "Muster, Anton" }).first();
  await expect(anton).toContainText("Geburtstag 20.05.");
  await expect(page.locator("#view")).not.toContainText("1975");
  await expect(page.locator("#view")).not.toContainText("0171");
  await expect(page.locator(".card", { hasText: "Nächste Geburtstage" })).toContainText("in 10 Tagen");
  await anton.click();
  await expect(page.locator("dialog[open]")).toContainText("Anton Muster");
  await expect(page.locator("dialog[open]")).not.toContainText("Telefon");
});

test("Mehrere Mitglieder auf einmal: Nachname, Vorname", async ({ page, openApp }) => {
  await openApp({ view: "mitglieder" });
  await page.locator("#bulkNames").fill("Neumann, Nora\nLisa Marie Testfrau");
  await page.getByRole("button", { name: "Mitglieder anlegen" }).click();
  await expect(page.locator("#view .item", { hasText: "Testfrau, Lisa Marie" })).toBeVisible();
  await expect(page.locator("#toast")).toHaveText("2 Mitglieder angelegt");
  const added = Object.values((await store(page)).members).filter(m => ["Neumann", "Testfrau"].includes(m.lastName));
  expect(added.map(m => [m.firstName, m.lastName]).sort()).toEqual([["Lisa Marie", "Testfrau"], ["Nora", "Neumann"]]);
});

test("Mitglied ohne Buchungen löschen und wiederherstellen, samt privater Daten", async ({ page, openApp }) => {
  const data = (await import("./fixtures.js")).seed();
  data.private.m3 = { birthDate: "1968-02-01", phone: "0160 1" };
  await openApp({ view: "mitglieder", data });
  await page.locator("#view button.item", { hasText: "Probe, Jürgen" }).click();
  await page.getByRole("button", { name: "Löschen" }).click();
  await expect(page.locator("#view .item", { hasText: "Probe" })).toHaveCount(0);
  expect((await store(page)).private.m3).toBeUndefined();
  await page.locator("#toast").getByRole("button", { name: "Rückgängig" }).click();
  await expect(page.locator("#view .item", { hasText: "Probe, Jürgen" })).toHaveClass(/\bflash\b/);
  const s = await store(page);
  expect(s.members.m3.jersey).toBe(12);
  expect(s.private.m3).toEqual({ birthDate: "1968-02-01", phone: "0160 1" });
});

test("Mitglied mit Buchungen: erst Warnung, dann löschen", async ({ page, openApp }) => {
  await openApp({ view: "mitglieder" });
  await page.locator("#view button.item", { hasText: "Muster, Anton" }).click();
  await page.getByRole("button", { name: "Löschen" }).click();
  await expect(page.locator("dialog .banner")).toContainText("hat Buchungen");
  await page.getByRole("button", { name: "Trotzdem löschen" }).click();
  await expect(page.locator("#toast")).toContainText("Mitglied gelöscht");
});

test("Liste zeigt je Mitglied, was offen ist, statt der bezahlten Summe", async ({ page, openApp }) => {
  const data = seed();
  data.tx.t3 = { type: "in", amount: 3000, date: "2027-04-02", account: "bank", category: "Mitgliedsbeitrag", memberId: "m1", quarter: "2027-Q2", note: "Beitrag Q2", created: 3 };
  await openApp({ view: "mitglieder", data });
  const row = name => page.locator("#view .item", { hasText: name }).first();
  await expect(row("Muster, Anton").locator(".due")).toHaveText("✓ nichts offen");            // Q1 und Q2 bezahlt
  await expect(row("Beispiel, Jan-Ole").locator(".due")).toContainText("60,00 €");          // Q1 und Q2 offen
  await expect(row("Beispiel, Jan-Ole").locator(".due")).toContainText("offen");
  await expect(page.locator("#view")).not.toContainText("bezahlt");
});

test("Kreise überall gleich: Initialen, Trikotnummer als Abzeichen", async ({ page, openApp }) => {
  await openApp({ view: "mitglieder" });
  const anton = page.locator("#view .item", { hasText: "Muster, Anton" }).first().locator(".ic.av");
  await expect(anton).toContainText("AM");
  await expect(anton.locator(".jersey-no")).toHaveText("7");
  await expect(page.locator("#view .item", { hasText: "Beispiel, Jan-Ole" }).first().locator(".jersey-no")).toHaveCount(0);
  await go(page, "Beiträge");
  await expect(page.locator("#view .item", { hasText: "Muster, Anton" }).first().locator(".ic.av .jersey-no")).toHaveText("7");
});
