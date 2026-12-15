// „Als App aufs Handy legen“ (nur Pages-Variante): Android/Chrome bekommt einen Knopf,
// iPhone/iPad einen Hinweis auf „Teilen → Zum Home-Bildschirm“. In der installierten App erscheint nichts.
import { h } from "../ui/dom.js";

export function setupInstall() {
  if (!__PAGES__) return;
  const el = document.getElementById("install");
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (!el || standalone) return;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let deferred = null;
  const show = () => {
    el.hidden = false;
    el.replaceChildren(deferred
      ? h("button", { class: "linkbtn", type: "button", onclick: async () => { const d = deferred; deferred = null; d.prompt(); await d.userChoice.catch(() => {}); el.hidden = true; } }, "Als App aufs Handy legen")
      : "Als App aufs iPhone: in Safari unten auf „Teilen“ tippen, dann „Zum Home-Bildschirm“.");
  };
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; show(); });
  addEventListener("appinstalled", () => { el.hidden = true; });
  if (ios) show();
}
