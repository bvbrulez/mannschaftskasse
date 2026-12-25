// Vor- und Nachname
import { S } from "./state.js";
import { h } from "../ui/dom.js";

// Namen: firstName/lastName sind maßgeblich; name = "Nachname, Vorname" bleibt als Anzeige- und Sortiername erhalten
export function splitName(raw) {
  const t = String(raw || "").trim().replace(/\s+/g, " ");
  if (t.includes(",")) { const [l, ...f] = t.split(","); return { lastName: l.trim(), firstName: f.join(",").trim() }; }
  const i = t.lastIndexOf(" "); return i > 0 ? { firstName: t.slice(0, i), lastName: t.slice(i + 1) } : { firstName: "", lastName: t };
}
export const displayName = (first, last) => first ? `${last}, ${first}` : last;
export const fullName = m => [m.firstName, m.lastName].filter(Boolean).join(" ");
export const avInit = m => ((m.firstName?.[0] || "") + (m.lastName?.[0] || "")).toUpperCase() || "?";
export const sortedMembers = () => [...S.members].sort((a, b) => a.lastName.localeCompare(b.lastName, "de") || a.firstName.localeCompare(b.firstName, "de"));
export const memberName = id => S.members.find(m => m.id === id)?.name || "Ehemaliges Mitglied";
// Kreis eines Mitglieds, überall gleich: Initialen, die Trikotnummer (falls vorhanden) als kleines Abzeichen
export const avatar = m => h("div", { class: "ic av", title: m.jersey != null ? `Trikotnummer ${m.jersey}` : null }, avInit(m),
  m.jersey != null ? h("span", { class: "jersey-no", "aria-label": `Trikotnummer ${m.jersey}` }, String(m.jersey)) : null);
