// Läuft bei „npm version …“ (Skript „version“ in package.json): macht aus dem Abschnitt
// „Unveröffentlicht“ in CHANGELOG.md die neue Version mit Datum. Ist er leer, bricht es ab.
import fs from "node:fs";

const { version } = JSON.parse(fs.readFileSync("package.json", "utf8"));
const text = fs.readFileSync("CHANGELOG.md", "utf8");
const m = text.match(/^## Unveröffentlicht\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
if (!m || !/^- /m.test(m[1])) {
  console.error("CHANGELOG.md: Unter „Unveröffentlicht“ steht nichts. Trage zuerst ein, was sich geändert hat.");
  process.exit(1);
}
const d = new Date(), date = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-");
fs.writeFileSync("CHANGELOG.md", text.replace("## Unveröffentlicht\n", () => `## Unveröffentlicht\n\n## ${version} – ${date}\n`));
