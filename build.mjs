// Baut aus src/ eine einzelne HTML-Datei, in zwei Varianten:
//   npm run build         dist/mannschaftskasse.html   Artifact auf claude.ai (Speicher von claude.ai)
//   npm run build:pages   dist-pages/index.html        GitHub Pages (Speicher bei Supabase)
//   npm run watch         claude.ai-Variante bei jeder Änderung neu bauen
// Die Supabase-Variante liest Adresse und öffentlichen Schlüssel aus config/supabase.json
// oder aus den Umgebungsvariablen SUPABASE_URL und SUPABASE_KEY.
import fs from "node:fs";
import path from "node:path";
import * as esbuild from "esbuild";
import * as sass from "sass";

const pages = process.argv.includes("--pages");
const outArg = process.argv.find(a => a.startsWith("--out="));
const out = outArg ? outArg.slice(6) : pages ? "dist-pages/index.html" : "dist/mannschaftskasse.html";

function supabaseConfig() {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_KEY) return { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_KEY };
  try { const c = JSON.parse(fs.readFileSync("config/supabase.json", "utf8")); return c.url && c.key ? c : null; } catch (e) { return null; }
}

// import ... from "backend" zeigt je nach Variante auf die passende Speicher-Anbindung
const backendPlugin = {
  name: "backend",
  setup(b) { b.onResolve({ filter: /^backend$/ }, () => ({ path: path.resolve(`src/js/backend/${pages ? "supabase" : "claude"}.js`) })); },
};

async function build() {
  const css = sass.compile("src/styles/main.scss", { style: "expanded" }).css;
  const js = (await esbuild.build({
    entryPoints: ["src/js/main.js"],
    bundle: true,
    format: "iife",
    target: "es2022",
    write: false,
    legalComments: "none",
    minify: pages, // Supabase-Bibliothek klein halten
    plugins: [backendPlugin],
    define: { __SUPABASE__: JSON.stringify(pages ? supabaseConfig() : null), __PAGES__: JSON.stringify(pages) },
  })).outputFiles[0].text;
  if (/<\/script/i.test(js) || /<\/style/i.test(css)) throw new Error("Code enthält </script> oder </style>");
  const { version } = JSON.parse(fs.readFileSync("package.json", "utf8"));
  // Zeitpunkt des Bauens in deutscher Zeit, auch auf den GitHub-Servern (UTC)
  const built = new Date().toLocaleString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  let html = fs.readFileSync("src/index.html", "utf8")
    .replace("{{version}}", version)
    .replace("{{built}}", built)
    .replace("/* @styles */", () => "\n" + css + "\n")
    .replace("/* @scripts */", () => "\n" + js);
  // GitHub Pages: vollständiges Dokument, UHC-Wappen im Kopf und als Favicon (Dateien aus assets/pages).
  // Die claude.ai-Variante behält die gezeichnete Krone; claude.ai ergänzt das Gerüst selbst.
  if (pages) {
    const crest = /<div class="crest" aria-hidden="true"><svg[\s\S]*?<\/svg><\/div>/;
    if (!crest.test(html)) throw new Error("Wappen-Platzhalter in src/index.html nicht gefunden");
    html = html.replace(crest, '<div class="crest logo" aria-hidden="true"><img src="uhc-logo.png" alt="" width="42" height="42"></div>');
    html = `<!doctype html>\n<html lang="de">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<meta name="robots" content="noindex">\n<link rel="icon" type="image/png" sizes="32x32" href="favicon.png">\n<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png">\n<link rel="apple-touch-icon" href="apple-touch-icon.png">\n<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="#0f0a0c">\n<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n<meta name="apple-mobile-web-app-title" content="Prinzen-Kasse">\n</head>\n<body>\n${html}</body>\n</html>\n`;
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (pages) for (const f of fs.readdirSync("assets/pages")) fs.copyFileSync(path.join("assets/pages", f), path.join(path.dirname(out), f));
  fs.writeFileSync(out, html);
  console.log(`${new Date().toLocaleTimeString("de-DE")}  ${out}  ${(html.length / 1024).toFixed(0)} KB${pages && !supabaseConfig() ? "  (ohne Supabase-Zugang)" : ""}`);
}

await build();
if (process.argv.includes("--watch")) {
  let t;
  fs.watch("src", { recursive: true }, () => { clearTimeout(t); t = setTimeout(() => build().catch(e => console.error(e.message)), 100); });
  console.log("Warte auf Änderungen in src/ …");
}
