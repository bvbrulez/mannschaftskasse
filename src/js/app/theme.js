// Umschalter hell/dunkel in der Kopfzeile. Die Wahl gilt pro Gerät; ohne Wahl ist die App dunkel.
// Das kleine Skript in index.html setzt data-look schon vor dem ersten Zeichnen, damit nichts aufblitzt.
// Bewusst nicht data-theme: Das setzt claude.ai selbst.
import { icon } from "../ui/dom.js";

const root = document.documentElement;
const THEME_COLOR = { dark: "#0f0a0c", light: "#8c0b3b" }; // Statusleiste der installierten App

export function setupTheme() {
  const sw = document.getElementById("look");
  const thumb = sw.querySelector(".thumb");
  const apply = look => {
    if (look === "light") root.dataset.look = "light"; else delete root.dataset.look;
    sw.setAttribute("aria-checked", String(look !== "light"));
    thumb.replaceChildren(icon(look === "light" ? "sun" : "moon"));
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[look]);
  };
  apply(root.dataset.look === "light" ? "light" : "dark");
  sw.addEventListener("click", () => {
    const look = root.dataset.look === "light" ? "dark" : "light";
    apply(look);
    try { localStorage.setItem("kasse.look", look); } catch (e) {}
  });
}
