// Belege vorbereiten, hochladen, anzeigen
import { fmt, fmtDate } from "../core/format.js";
import { S } from "../core/state.js";
import { h, icon } from "../ui/dom.js";
import { Sheet } from "../ui/sheet.js";

/* ---------- Belege ---------- */
export const RC_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export async function prepFile(file) {
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return { blob: file, type: "application/pdf" };
  if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name)) throw { code: "unsupported_type" };
  try {
    // Fotos verkleinern (max. 2000 px, JPEG), damit der Speicher lange reicht
    const bmp = await createImageBitmap(file);
    const sc = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement("canvas");
    cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
    cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
    bmp.close?.();
    const blob = await new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error("toBlob")), "image/jpeg", 0.82));
    return { blob, type: "image/jpeg" };
  } catch (e) {
    if (RC_TYPES.includes(file.type)) return { blob: file, type: file.type };
    throw { code: "unsupported_type" };
  }
}
export function uploadErr(x) {
  if (x?.code === "unsupported_type") return "Dieses Dateiformat geht nicht. Nimm ein Foto (JPG oder PNG) oder ein PDF.";
  if (x?.code === "too_large") return "Die Datei ist zu groß. Höchstens 32 MB sind möglich.";
  if (x?.code === "quota_or_state") return "Der Speicher für Belege ist voll. Entferne alte Belege, bevor du neue hinzufügst.";
  if (x?.code === "rate_limited") return "Zu viele Uploads auf einmal. Warte einen Moment und versuche es dann noch einmal.";
  if (["not_granted", "capability_disabled", "capability_removed"].includes(x?.code)) return "Belege hochladen ist in dieser Ansicht nicht möglich.";
  return "Der Beleg konnte nicht hochgeladen werden. Versuche es noch einmal.";
}
// Adresse eines Belegs: bei claude.ai fest, bei Supabase ein zeitlich begrenzter Link (asynchron)
export function withUrl(el, attr, r) {
  const u = S.assetUrl ? S.assetUrl(r.id) : "/_blob/" + encodeURIComponent(r.id);
  if (typeof u === "string") el.setAttribute(attr, u);
  else u.then(x => el.setAttribute(attr, x)).catch(() => el.dispatchEvent(new Event("error")));
  return el;
}
export function rcThumb(r, onRemove) {
  const isPdf = r.type === "application/pdf";
  const a = withUrl(h("a", { target: "_blank", rel: "noopener", title: r.name || "Beleg" }), "href", r);
  if (isPdf) a.append(icon("doc"), "PDF");
  else {
    const img = withUrl(h("img", { alt: r.name || "Beleg", loading: "lazy" }), "src", r);
    img.addEventListener("error", () => a.replaceChildren(icon("clip"), "nicht verfügbar"), { once: true });
    a.append(img);
  }
  return h("div", { class: "rcpt" }, a, onRemove ? h("button", { class: "x", type: "button", "aria-label": "Beleg entfernen", onclick: onRemove }, "×") : null);
}
export function showReceipts(t) {
  const d = document.getElementById("dlg");
  d.replaceChildren(h("form", { method: "dialog" }, h("div", { class: "grab" }),
    h("div", { class: "card-h" }, h("h3", null, t.note || t.category), h("button", { class: "btn small", type: "button", onclick: () => Sheet.close() }, "Schließen")),
    h("p", { class: "sub" }, `${fmtDate(t.date)} · ${t.category}${t.payee ? " · an " + t.payee : ""} · ${fmt(t.amount)}`),
    h("div", { class: "rcpt-big" }, (t.receipts || []).map(r => {
      if (r.type === "application/pdf") return withUrl(h("a", { class: "btn", target: "_blank", rel: "noopener" }, icon("doc"), r.name || "PDF-Beleg öffnen"), "href", r);
      const img = withUrl(h("img", { alt: r.name || "Beleg" }), "src", r);
      img.addEventListener("error", () => img.replaceWith(h("p", { class: "sub" }, "Dieser Beleg ist für dich nicht abrufbar.")), { once: true });
      return withUrl(h("a", { target: "_blank", rel: "noopener" }, img), "href", r);
    }))));
  Sheet.open();
}
