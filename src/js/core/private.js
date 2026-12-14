// Persönliche Daten (Geburtsdatum, Telefon) liegen unter private/<mitgliedId>.
// Diesen Pfad darf nur der Kassenwart lesen und schreiben (Regel in der Artifact-Deklaration).
// Öffentlich am Mitglied steht nur der Geburtstag als "MM-TT" für die Geburtstagsliste.
import { S } from "./state.js";

// Fallback auf alte Felder am Mitglied, solange Daten noch nicht umgezogen sind
export const privOf = m => S.priv[m.id] || { birthDate: m.birthDate ?? null, phone: m.phone ?? null };
export const birthDateOf = m => privOf(m).birthDate || null;
export const phoneOf = m => privOf(m).phone || null;
export const birthdayOf = m => m.birthday || birthDateOf(m)?.slice(5) || null;
