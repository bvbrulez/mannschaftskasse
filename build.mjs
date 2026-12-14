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
    define: { __SUPABASE__: JSON.stringify(pages ? supabaseConfig() : null) },
  })).outputFiles[0].text;
  if (/<\/script/i.test(js) || /<\/style/i.test(css)) throw new Error("Code enthält </script> oder </style>");
  let html = fs.readFileSync("src/index.html", "utf8")
    .replace("/* @styles */", () => "\n" + css + "\n")
    .replace("/* @scripts */", () => "\n" + js);
  // GitHub Pages bekommt ein vollständiges Dokument (claude.ai ergänzt das Gerüst selbst)
  if (pages) html = `<!doctype html>\n<html lang="de">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<meta name="robots" content="noindex">\n</head>\n<body>\n${html}</body>\n</html>\n`;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(`${new Date().toLocaleTimeString("de-DE")}  ${out}  ${(html.length / 1024).toFixed(0)} KB${pages && !supabaseConfig() ? "  (ohne Supabase-Zugang)" : ""}`);
}

await build();
if (process.argv.includes("--watch")) {
  let t;
  fs.watch("src", { recursive: true }, () => { clearTimeout(t); t = setTimeout(() => build().catch(e => console.error(e.message)), 100); });
  console.log("Warte auf Änderungen in src/ …");
}
