// Alle Ansichten laden ohne Fehler, Rollen sehen nur, was sie dürfen.
import fs from "node:fs";
import path from "node:path";
import { test, expect, go, seed } from "./fixtures.js";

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

test("Bericht: offene Beiträge je Person zusammengefasst, auch im Text", async ({ page, openApp, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openApp({ view: "bericht" });
  const rows = page.locator("#repOpen .item");
  await expect(rows).toHaveCount(3);                               // eine Zeile pro Person, nicht pro Quartal
  await expect(rows.filter({ hasText: "Beispiel, Jan-Ole" })).toContainText("Q1 2027, Q2 2027");
  await expect(rows.filter({ hasText: "Beispiel, Jan-Ole" })).toContainText("60,00 €");
  await expect(rows.filter({ hasText: "Muster, Anton" })).toContainText("Q2 2027");
  await page.getByRole("button", { name: "Als Text kopieren" }).click();
  const text = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\u00a0/g, " "); // Beträge haben ein geschütztes Leerzeichen vor €
  expect(text).toContain("  Beispiel, Jan-Ole: 60,00 € (Q1 2027, Q2 2027)");
  expect(text.match(/Beispiel, Jan-Ole/g)).toHaveLength(1);
});

test("Übersicht: lange Schuldnerliste zugeklappt, aufklappbar", async ({ page, openApp }) => {
  const data = seed();
  for (let i = 0; i < 6; i++) data.members["n" + i] = { firstName: "Vorname" + i, lastName: "Name" + i, name: `Name${i}, Vorname${i}`, joinQuarter: "2027-Q1", leaveQuarter: null, created: 10 + i };
  await openApp({ data });
  const items = page.locator("#debtors .item");
  await expect(items).toHaveCount(5);
  await page.locator("#debtorsMore").click();
  await expect(items).toHaveCount(9);
  await expect(page.locator("#debtorsMore")).toHaveText("Weniger anzeigen");
  await page.locator("#debtorsMore").click();
  await expect(items).toHaveCount(5);
});

test("Übersicht: kurze Schuldnerliste ohne Aufklappen", async ({ page, openApp }) => {
  await openApp();
  await expect(page.locator("#debtors .item")).toHaveCount(3);
  await expect(page.locator("#debtorsMore")).toHaveCount(0);
});

test("Übersicht: Verlauf des Kassenstands mit Zeiger und Tastatur, Anteile der Konten", async ({ page, openApp }) => {
  await openApp();
  // Start 1.200 €, Januar +30 €, Februar −120 € → heute 1.110 €
  await expect(page.locator("#trendCap")).toHaveText("Seit 01.01.2027: −90,00 €");
  const box = await page.locator("#trend").boundingBox();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2);   // zweiter von sechs Punkten
  await expect(page.locator("#trendCap")).toHaveText("Ende Januar 2027 · 1.230,00 €");
  await page.mouse.move(box.x + box.width / 2, box.y - 60);
  await expect(page.locator("#trendCap")).toHaveText("Seit 01.01.2027: −90,00 €");
  await page.locator("#trend").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#trendCap")).toHaveText("Ende April 2027 · 1.110,00 €");
  await expect(page.locator("#split")).toHaveAttribute("aria-label", /^Aufteilung: Bankkonto 910,00\s€ \(82 %\), PayPal 200,00\s€ \(18 %\)$/);
  await expect(page.locator(".acct", { hasText: "PayPal" })).toContainText("18 %");
});

test("Übersicht: Quartalstabelle nur bis zum laufenden Quartal", async ({ page, openApp }) => {
  await openApp();
  const card = page.locator(".card", { hasText: "Verlauf nach Quartal" });
  await expect(card.locator("tbody tr:not(.later)")).toHaveCount(2);           // Q1 und Q2 2027 (heute: Mai)
  await expect(card.locator("tr.later")).toHaveText("Q3 2027 bis Q4 2027: noch nicht begonnen");
});

test("Bericht: Größte Empfänger als eigene Karte, auf dem Desktop unter den Einnahmen", async ({ page, openApp }, info) => {
  await openApp({ view: "bericht" });
  const pay = page.locator("#repPayees");
  await expect(pay.locator("h3")).toHaveText("Größte Empfänger");
  await expect(pay).toContainText("UHC");
  const inc = await page.locator(".rep-in").boundingBox(), out = await page.locator(".rep-out").boundingBox(), p = await pay.boundingBox();
  if (info.project.name === "desktop") {
    expect(Math.abs(p.x - inc.x)).toBeLessThan(2);           // gleiche Spalte wie Einnahmen
    expect(p.y).toBeGreaterThan(inc.y + inc.height - 1);       // darunter
    expect(Math.abs((p.y + p.height) - (out.y + out.height))).toBeLessThan(2); // Spalten gleich hoch
  } else {
    expect(p.y).toBeGreaterThan(out.y + out.height - 1);       // Handy: nach den Ausgaben
  }
});

test("Keine Ansicht zeigt „null“, „undefined“ oder „NaN“", async ({ page, openApp }) => {
  for (const owner of [true, false]) {
    await openApp({ owner });
    for (const label of owner ? ["Übersicht", "Beiträge", "Buchungen", "Bericht", "Mitglieder", "Einstellungen"] : ["Übersicht", "Beiträge", "Buchungen", "Bericht"]) {
      await go(page, label);
      await expect(page.locator("#view")).not.toContainText(/null|undefined|NaN/);
    }
  }
});

test("Übersicht: Geburtstage der nächsten zwei Wochen, Alter nur für den Kassenwart", async ({ page, openApp }) => {
  const data = seed(); // heute: 10.05.2027; Anton (m1) hat am 20.05. Geburtstag
  const add = (id, name, birthday, leaveQuarter = null) => { data.members[id] = { firstName: name, lastName: "Test", name: `Test, ${name}`, joinQuarter: "2027-Q1", leaveQuarter, jersey: null, birthday, created: 50 }; };
  add("b0", "Heute", "05-10"); add("b1", "Morgen", "05-11"); add("b14", "Grenze", "05-24"); add("b15", "Spaeter", "05-25"); add("bg", "Gestern", "05-09"); add("bx", "Weg", "05-12", "2027-Q1");
  for (const owner of [true, false]) {
    await openApp({ data, owner });
    const items = page.locator("#birthdays .item");
    await expect(items.locator(".t1")).toHaveText(["Test, Heute", "Test, Morgen", "Muster, Anton", "Test, Grenze"]);
    await expect(items.locator(".pill")).toHaveText(["heute", "morgen", "in 10 Tagen", "in 14 Tagen"]);
    await expect(items.nth(2).locator(".t2")).toHaveText(owner ? "wird 52 · 20.05." : "20.05.");
  }
});

test("Übersicht: ohne nahe Geburtstage nennt die Karte den nächsten", async ({ page, openApp }) => {
  const data = seed();
  data.members.m1.birthday = "02-28"; data.private = {};
  await openApp({ data });
  await expect(page.locator("#birthdays")).toContainText("Als Nächstes: Anton Muster am 28.02.");
  data.members.m1.birthday = null;
  await openApp({ data });
  await expect(page.locator("#birthdays")).toContainText("Noch keine Geburtstage eingetragen.");
});

test("Verlauf: Antippen lässt den Wert stehen, bis man woanders hintippt", async ({ page, openApp }, info) => {
  test.skip(info.project.name !== "handy", "braucht Touch");
  await openApp();
  const cap = page.locator("#trendCap"), box = await page.locator("#trend").boundingBox();
  await expect(cap).toContainText("Seit 01.01.2027");
  await page.touchscreen.tap(box.x + 2, box.y + 20);
  await expect(cap).toContainText("Start 01.01.2027");
  await page.waitForTimeout(300);
  await expect(cap).toContainText("Start 01.01.2027");
  await page.locator(".hero .lbl").tap();
  await expect(cap).toContainText("Seit 01.01.2027");
});

test("Verlauf: Punkte liegen nach Datum, auch am ersten Tag und am Monatsersten", async ({ page, openApp }) => {
  const xs = async () => (await page.locator("#trend .line").getAttribute("d")).match(/[ML][\d.]+/g).map(s => Number(s.slice(1)));
  await openApp(); // 10.05.2027: 31, 59, 90, 120 und 130 von 130 Tagen
  expect(await xs()).toEqual([0, 31, 59, 90, 120, 130].map(d => Number((d / 130 * 300).toFixed(1))));
  await expect(page.locator("#trend .area")).toHaveCount(0);
  for (const [iso, days] of [["2027-01-01", [0, 1]], ["2027-02-01", [0, 31, 32]]]) {
    await page.clock.setFixedTime(new Date(iso + "T10:00:00"));
    await go(page, "Bericht"); await go(page, "Übersicht");
    expect(await xs()).toEqual(days.map(d => Number((d / days.at(-1) * 300).toFixed(1))));
  }
});

test("Fußzeile zeigt die Version aus package.json und den Zeitpunkt des Bauens", async ({ page, openApp }) => {
  const { version } = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "../../package.json"), "utf8"));
  await openApp();
  await expect(page.locator("#version")).toHaveText(new RegExp(`^Version ${version.replaceAll(".", "\\.")} · \\d{2}\\.\\d{2}\\.\\d{4}, \\d{2}:\\d{2} Uhr$`));
});
