// Alle Ansichten in fünf Größen mit realistischen Daten: nichts ragt seitlich heraus,
// die Kopfzeile überlappt nicht, unter 1000 px gibt es die Leiste unten statt Reiter.
import { test, expect, go, seed } from "./fixtures.js";

const rich = () => {
  const d = seed();
  const names = [["Lukas", "Becker"], ["Felix", "Schröder"], ["Jonas", "Hoffmann-Lindqvist"], ["Tim", "Wagner"], ["Max", "Klein"], ["Paul", "Wolf"], ["Ben", "Neumann"], ["Leon", "Schwarz"], ["Finn", "Zimmermann"]];
  names.forEach(([f, l], i) => d.members["x" + i] = { firstName: f, lastName: l, name: `${l}, ${f}`, joinQuarter: "2027-Q1", leaveQuarter: null, jersey: i % 2 ? 10 + i : null, created: 10 + i });
  let n = 0;
  for (const [mo, cat, amt, payee] of [["01", "Platzmiete", 12000, "UHC"], ["02", "Schiedsrichter", 4500, "Schiri Hamburg e.V."], ["03", "Trainer", 20000, "Kalle Trainingsgesellschaft"], ["04", "Turniere & Reisen", 18000, "Deutsche Bahn"], ["05", "Sixpack Liga", 5000, "Sixpack Liga"]])
    d.tx["o" + (++n)] = { type: "out", amount: amt, date: `2027-${mo}-0${n + 1}`, account: n % 2 ? "bank" : "paypal", category: cat, note: `${cat} ${mo}/2027 – längere Beschreibung zum Testen`, payee, created: 100 + n };
  names.slice(0, 6).forEach((_, i) => d.tx["f" + i] = { type: "in", amount: 3000, date: "2027-01-1" + i, account: "bank", category: "Mitgliedsbeitrag", memberId: "x" + i, quarter: "2027-Q1", note: "Beitrag", created: 200 + i });
  return d;
};
const SIZES = { "Handy 320": [320, 640], "Handy 360": [360, 760], "Handy quer": [844, 390], "Tablet": [768, 1024], "Desktop": [1000, 800], "Groß": [1600, 1000] };
const VIEWS = ["Übersicht", "Beiträge", "Buchungen", "Bericht", "Mitglieder", "Einstellungen"];

for (const [name, [w, hgt]] of Object.entries(SIZES)) {
  test(`${name} (${w} px): keine Ansicht ragt seitlich heraus`, async ({ page, openApp }, info) => {
    test.skip(info.project.name !== "desktop", "Größen werden hier selbst gesetzt");
    await page.setViewportSize({ width: w, height: hgt });
    await openApp({ data: rich() });
    for (const view of VIEWS) {
      await go(page, view);
      await expect(page.locator("#view h2, #view h3").first()).toBeVisible();
      await expect(page.locator("#view")).toContainText(view === "Übersicht" ? "Kassenstand" : view === "Bericht" ? "Kassenbericht" : view);
      // Elemente in absichtlich seitlich scrollbaren Bereichen (Beitragsmatrix, Chip-Zeilen, Tabellen-Hülle) zählen nicht
      const out = await page.evaluate(() => ({
        page: document.documentElement.scrollWidth - innerWidth,
        els: [...document.querySelectorAll("#view *")].filter(e => {
          const r = e.getBoundingClientRect();
          return r.width && r.right > innerWidth + 1 && !e.closest(".matrix-wrap,.fchips,.chips,[style*='overflow-x']") && getComputedStyle(e).position !== "fixed";
        }).slice(0, 3).map(e => `${e.tagName.toLowerCase()}.${e.className} „${e.textContent.trim().slice(0, 30)}“`),
      }));
      expect(out, `Ansicht ${view}`).toEqual({ page: 0, els: [] });
    }
    // Navigation passend zur Breite; die Kopfzeile überlappt nicht
    const desk = w >= 1000;
    await expect(page.locator("#toptabs")).toBeVisible({ visible: desk });
    await expect(page.locator("#bottomnav")).toBeVisible({ visible: !desk });
    if (desk) {
      const boxes = await page.evaluate(() => [...document.querySelectorAll(".brand, #toptabs, #role")].map(e => e.getBoundingClientRect().toJSON()));
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++)
        expect(boxes[i].right <= boxes[j].left + 1 || boxes[j].right <= boxes[i].left + 1, "Kopfzeile überlappt").toBe(true);
    }
  });
}
