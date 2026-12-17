// Geld, Datum und Quartale formatieren und umrechnen

export const eur = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
// Negative Beträge mit echtem Minuszeichen (−), wie die Vorzeichen in den Listen; Intl liefert einen kurzen Bindestrich
export const fmt = c => eur.format((c || 0) / 100).replace(/^-/, "−");
export const fmtDate = d => { const [y, m, dd] = String(d || "").split("-"); return dd ? `${dd}.${m}.${y}` : ""; };
export const todayISO = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,"0")}-${String(t.getDate()).padStart(2,"0")}`; };
export const qOf = iso => { const [y, m] = iso.split("-").map(Number); return `${y}-Q${Math.ceil(m / 3)}`; };
export const qNext = q => { let [y, n] = q.split("-Q").map(Number); n++; if (n > 4) { n = 1; y++; } return `${y}-Q${n}`; };
export const qLabel = q => { const [y, n] = q.split("-Q"); return `Q${n} ${y}`; };
export const qStartISO = q => { const [y, n] = q.split("-Q").map(Number); return `${y}-${String((n - 1) * 3 + 1).padStart(2, "0")}-01`; };
export const toCents = s => { const v = Number(String(s).trim().replace(/\s|€/g, "").replace(/\./g, "").replace(",", ".")); return Number.isFinite(v) ? Math.round(v * 100) : NaN; };
export const centsToInput = c => ((c || 0) / 100).toFixed(2).replace(".", ",");
export const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();
