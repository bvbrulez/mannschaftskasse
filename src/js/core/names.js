// Vor- und Nachname
import { S } from "./state.js";

// Namen: firstName/lastName sind maßgeblich; name = "Nachname, Vorname" bleibt als Anzeige- und Sortiername erhalten
export function splitName(raw) {
  const t = String(raw || "").trim().replace(/\s+/g, " ");
  if (t.includes(",")) { const [l, ...f] = t.split(","); return { lastName: l.trim(), firstName: f.join(",").trim() }; }
  const i = t.lastIndexOf(" "); return i > 0 ? { firstName: t.slice(0, i), lastName: t.slice(i + 1) } : { firstName: "", lastName: t };
}
export const firstOf = m => m.firstName ?? splitName(m.name).firstName;
export const lastOf = m => m.lastName ?? splitName(m.name).lastName;
export const displayName = (first, last) => first ? `${last}, ${first}` : last;
export const fullName = m => [firstOf(m), lastOf(m)].filter(Boolean).join(" ");
export const avInit = m => ((firstOf(m)[0] || "") + (lastOf(m)[0] || "")).toUpperCase() || "?";
export const sortedMembers = () => [...S.members].sort((a, b) => lastOf(a).localeCompare(lastOf(b), "de") || firstOf(a).localeCompare(firstOf(b), "de"));
export const memberName = id => S.members.find(m => m.id === id)?.name || "Ehemaliges Mitglied";
