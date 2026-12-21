// Navigation und Rendern
import { applyFlash } from "../core/flash.js";
import { S, VIEWS } from "../core/state.js";
import { h, icon } from "../ui/dom.js";
import { viewDues } from "../views/dues.js";
import { viewMembers } from "../views/members.js";
import { viewOverview } from "../views/overview.js";
import { viewReport } from "../views/report.js";
import { viewSettings } from "../views/settings.js";
import { viewTx } from "../views/transactions.js";

/* ---------- Navigation ---------- */
export function go(v) { S.view = v; try { localStorage.setItem("kasse.view", v); } catch (x) {} render(); window.scrollTo({ top: 0 }); }
export function renderChrome() {
  const vis = S.screen ? [] : VIEWS.filter(v => !v.owner || S.owner);
  document.getElementById("toptabs").replaceChildren(...vis.map(v => h("button", { type: "button", "aria-current": v.id === S.view ? "page" : null, onclick: () => go(v.id) }, v.label)));
  // Handy: höchstens 5 Ziele. Der Kassenwart findet Mitglieder unter „Mehr“.
  const bottom = S.owner ? vis.filter(v => v.id !== "mitglieder") : vis;
  const curBottom = S.owner && S.view === "mitglieder" ? "einstellungen" : S.view;
  document.getElementById("bottomnav").replaceChildren(...bottom.map(v => h("button", { type: "button", "aria-current": v.id === curBottom ? "page" : null, onclick: () => go(v.id) }, icon(v.icon), v.id === "einstellungen" ? "Mehr" : v.label)));
  // Vor der Anmeldung keine Navigation zeigen (auch keine leeren Leisten)
  document.getElementById("toptabs").hidden = !!S.screen;
  document.querySelector(".bottomnav").hidden = !!S.screen;
  document.getElementById("teamName").textContent = S.settings?.teamName || "Wesselbleker Prinzen";
  const r = document.getElementById("role");
  r.textContent = S.screen ? (S.badge || (S.account ? "Kein Zugriff" : "Nicht angemeldet")) : S.owner ? "Kassenwart" : "Prinz · nur lesen";
  r.className = "role" + (S.owner ? " owner" : "");
  const fab = document.getElementById("fab");
  fab.hidden = !(S.owner && S.settings);
  // Nur in der Supabase-Version: angemeldete Adresse und Abmelden
  const acc = document.getElementById("account");
  acc.hidden = !S.account;
  if (S.account) acc.replaceChildren(`Angemeldet als ${S.account.email} · `, h("button", { class: "linkbtn", type: "button", onclick: () => S.account.logout() }, "Abmelden"));
}

export function render() {
  if (S.view === "einstellungen" && S.roleKnown && !S.owner) S.view = "uebersicht";
  renderChrome();
  const root = document.getElementById("view");
  const loaded = S.ready.s && S.ready.m && S.ready.t;
  const msg = t => root.replaceChildren(h("div", { class: "empty" }, t));
  if (S.screen) return root.replaceChildren(S.screen());
  if (!S.db) return msg(S.dbMissing ? "Die Kassendaten sind in dieser Ansicht nicht erreichbar. Melde dich bei claude.ai an und öffne den Link, den dir der Kassenwart geschickt hat." : "Kassendaten werden geladen …");
  if (!loaded) return msg(S.slow ? "Die Kassendaten sind gerade nicht erreichbar. Die Seite versucht es weiter." : "Kassendaten werden geladen …");
  if (!S.settings) return S.owner ? root.replaceChildren(viewSettings(true)) : msg("Der Kassenwart richtet die Kasse gerade ein. Danach siehst du hier Kassenstand, Beiträge und Buchungen.");
  const views = { uebersicht: viewOverview, beitraege: viewDues, buchungen: viewTx, bericht: viewReport, mitglieder: viewMembers, einstellungen: () => viewSettings(false) };
  // Ansichten liefern einen Knoten oder eine Liste; fehlende Teile (null) nicht als Text „null“ ausgeben
  root.replaceChildren(...[].concat((views[S.view] || viewOverview)()).filter(n => n != null && n !== false));
  applyFlash(root);
}
