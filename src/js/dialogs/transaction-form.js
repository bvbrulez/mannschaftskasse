// Buchung erfassen und bearbeiten
import { feeFor, feeStatus, firstUnpaidQuarter, focusQuarter, isDue, memberOwes, paidFor, quarters } from "../core/calc.js";
import { ACCOUNTS, CAT_IN, CAT_OUT } from "../core/constants.js";
import { centsToInput, fmt, fmtDate, qLabel, qStartISO, toCents, todayISO } from "../core/format.js";
import { fullName, memberName, sortedMembers } from "../core/names.js";
import { S, toastDone } from "../core/state.js";
import { removeWithUndo } from "../core/undo.js";
import { openHistory } from "./history.js";
import { prepFile, rcThumb, uploadErr } from "./receipts.js";
import { h, icon, opt } from "../ui/dom.js";
import { Sheet } from "../ui/sheet.js";
import { showErr, writeErr } from "../views/settings.js";

/* ---------- Buchung erfassen / bearbeiten ---------- */
export function openTx(t) {
  const editing = !!t.id;
  let type = t.type || "in";
  const d = document.getElementById("dlg");
  const err = h("p", { class: "err", hidden: true });
  const qs = quarters();
  const amount = h("input", { id: "txAmount", class: "amount-in", inputmode: "decimal", required: true, placeholder: "0,00 €", value: t.amount ? centsToInput(t.amount) : "", "aria-label": "Betrag in Euro" });
  const firstDay = qStartISO(S.settings.startQuarter || "2027-Q1");
  const date = h("input", { id: "txDate", type: "date", required: true, min: firstDay, value: t.date || (todayISO() < firstDay ? firstDay : todayISO()) });
  const note = h("input", { id: "txNote", maxlength: "140", placeholder: "z. B. Platzmiete März", value: t.note || "" });
  const acc = h("select", { id: "txAcc" }, Object.entries(ACCOUNTS).map(([v, l]) => opt(v, l, v === (t.account || "bank"))));
  const toAcc = h("select", { id: "txTo" }, Object.entries(ACCOUNTS).map(([v, l]) => opt(v, l, v === (t.toAccount || "paypal"))));
  const cat = h("select", { id: "txCat" });
  const mem = h("select", { id: "txMem" }, sortedMembers().map(m => opt(m.id, m.name, m.id === t.memberId)));
  const qSel = h("select", { id: "txQ" }, qs.map(q => opt(q, qLabel(q), q === (t.quarter || focusQuarter()))));
  const noteWrap = h("label", { class: "f full" }, "Beschreibung", note);
  const knownPayees = [...new Set(S.tx.filter(x => x.payee).map(x => x.payee))].sort((a, b) => a.localeCompare(b, "de"));
  const payee = h("input", { id: "txPayee", maxlength: "80", list: "payeeList", autocomplete: "off", placeholder: "z. B. Platzbetreiber, Trainer, Schiedsrichter", value: t.payee || "" });
  const payeeWrap = h("label", { class: "f full" }, "An wen (Empfänger)", payee, h("datalist", { id: "payeeList" }, knownPayees.map(p => h("option", { value: p }))));
  const accWrap = h("label", { class: "f" }, "Konto", acc);
  const toWrap = h("label", { class: "f" }, "Auf Konto", toAcc);
  const catWrap = h("label", { class: "f" }, "Kategorie", cat);
  const memWrap = h("label", { class: "f" }, "Mitglied", mem);
  const qHint = h("span", { class: "sub", id: "txQHint" });
  const qWrap = h("label", { class: "f" }, "Für Quartal", qSel, qHint);
  // Neue Beitragsbuchung: Quartal und Betrag folgen dem Mitglied (ältestes offenes Quartal, dessen Rest),
  // bis man sie selbst ändert. Beim Bearbeiten und bei vorgegebenem Quartal bleibt alles, wie es ist.
  let autoQ = !editing && !t.quarter, autoAmt = !editing && !t.amount;
  const memberSel = () => S.members.find(x => x.id === mem.value);
  function syncFee() {
    const m = memberSel();
    if (!m) { qHint.textContent = ""; return; }
    if (autoQ) { const q = firstUnpaidQuarter(m); if (q) qSel.value = q; }
    // Stand je Quartal in der Auswahl (beim Bearbeiten ohne diese Buchung gerechnet)
    for (const o of qSel.options) {
      const q = o.value, paid = paidFor(m.id, q) - (editing && t.memberId === m.id && t.quarter === q ? t.amount : 0), fee = feeFor(q);
      o.textContent = qLabel(q) + (!memberOwes(m, q) ? " · nicht pflichtig" : paid >= fee ? " · bezahlt" : paid > 0 ? ` · ${fmt(fee - paid)} offen` : isDue(q) ? " · offen" : "");
    }
    const open = quarters().filter(q => isDue(q) && memberOwes(m, q) && paidFor(m.id, q) < feeFor(q));
    const st = feeStatus(m, qSel.value);
    qHint.textContent = !editing && st.cls === "paid" ? `${qLabel(qSel.value)} ist schon bezahlt.`
      : open.length ? `Offen: ${open.map(qLabel).join(", ")}` : "Keine offenen Beiträge.";
    if (autoAmt) { const rest = feeFor(qSel.value) - paidFor(m.id, qSel.value); amount.value = rest > 0 ? centsToInput(rest) : ""; }
  }
  mem.addEventListener("change", syncFee);
  qSel.addEventListener("change", () => { autoQ = false; syncFee(); });
  amount.addEventListener("input", () => { autoAmt = false; });
  const seg = h("div", { class: "seg", role: "group", "aria-label": "Art der Buchung" });

  // Belege: werden sofort hochgeladen; ohne Speichern werden neue wieder gelöscht.
  let rc = Array.isArray(t.receipts) ? t.receipts.slice() : [];
  const added = [], removed = [];
  let saved = false, busy = 0;
  const rcBox = h("div", { class: "rcpts" });
  const fileIn = h("input", { type: "file", id: "txFile", accept: "image/*,application/pdf", multiple: true, hidden: true, onchange: async e => {
    const files = [...e.target.files].slice(0, 5 - rc.length); e.target.value = "";
    for (const file of files) {
      busy++; drawRc();
      try {
        const p = await prepFile(file);
        let res;
        try { res = await S.assets.upload(p.blob, { type: p.type }); }
        catch (x) { if (x?.code !== "store_unavailable") throw x; await new Promise(r => setTimeout(r, 1200 + Math.random() * 800)); res = await S.assets.upload(p.blob, { type: p.type }); }
        const r = { id: res.id, type: res.contentType || p.type, name: file.name.slice(0, 80) };
        rc.push(r); added.push(r.id);
      } catch (x) { showErr(err, uploadErr(x)); }
      busy--; drawRc();
    }
  } });
  function drawRc() {
    rcBox.replaceChildren(
      ...rc.map(r => rcThumb(r, S.assets ? () => { rc = rc.filter(x => x !== r); if (added.includes(r.id)) S.assets.delete(r.id).catch(() => {}); else removed.push(r.id); drawRc(); } : null)),
      ...Array.from({ length: busy }, () => h("div", { class: "rcpt busy" }, "Lädt …")),
      S.assets && rc.length + busy < 5 ? h("button", { class: "rcpt add", type: "button", onclick: () => fileIn.click() }, icon("clip"), rc.length ? "Weiterer" : "Beleg") : null,
      fileIn);
  }
  const rcWrap = h("div", { class: "f full" }, h("span", null, "Belege (Foto oder PDF)"), rcBox,
    S.assets ? null : h("span", { class: "sub" }, "Belege hinzufügen geht nur in der Ansicht des Kassenwarts."));
  drawRc();
  d.addEventListener("close", () => { if (!saved) for (const id of added) S.assets?.delete(id).catch(() => {}); }, { once: true });

  function sync() {
    for (const b of seg.children) b.setAttribute("aria-pressed", String(b.dataset.t === type));
    const cats = type === "in" ? CAT_IN : CAT_OUT;
    const want = cat.value || t.category;
    cat.replaceChildren(...cats.map(c => opt(c, c, c === want)));
    accWrap.firstChild.textContent = type === "in" ? "Auf Konto" : "Von Konto";
    toWrap.hidden = type !== "transfer";
    catWrap.hidden = type === "transfer";
    payeeWrap.hidden = type !== "out";
    rcWrap.hidden = type === "transfer";
    const isFee = type === "in" && cat.value === "Mitgliedsbeitrag";
    memWrap.hidden = qWrap.hidden = !isFee;
    if (isFee) syncFee(); else if (autoAmt) amount.value = "";   // vorgeschlagenen Beitrag nicht in andere Buchungen mitnehmen
    noteWrap.firstChild.textContent = isFee ? "Beschreibung (optional)" : "Beschreibung";
    note.placeholder = isFee ? "leer = „Beitrag Name · Quartal“" : type === "transfer" ? "z. B. PayPal-Guthaben aufs Konto" : type === "in" ? "z. B. Spende Sommerfest" : "z. B. Platzmiete März";
  }
  for (const [v, l] of [["in", "Einnahme"], ["out", "Ausgabe"], ["transfer", "Umbuchung"]])
    seg.append(h("button", { type: "button", "data-t": v, onclick: () => { type = v; cat.value = ""; sync(); } }, l));
  cat.addEventListener("change", sync);

  const del = async () => {
    try {
      await removeWithUndo("Buchung gelöscht", [{ path: "tx/" + t.id, data: t }],
        { onExpire: () => { for (const r of (t.receipts || [])) S.assets?.delete(r.id).catch(() => {}); } });
      Sheet.close();
    } catch (x) { showErr(err, writeErr(x)); }
  };

  const form = h("form", { onsubmit: async e => {
    e.preventDefault();
    const a = toCents(amount.value);
    if (!(a > 0)) { amount.focus(); return showErr(err, "Gib einen Betrag größer als 0 an, z. B. 45,50."); }
    if (!date.value) return showErr(err, "Wähle ein Datum.");
    if (date.value < firstDay) return showErr(err, `Die Kasse beginnt am ${fmtDate(firstDay)}. Frühere Beträge gehören in den Anfangsstand.`);
    if (type === "transfer" && acc.value === toAcc.value) return showErr(err, "Wähle zwei verschiedene Konten für die Umbuchung.");
    const rec = { type, amount: a, date: date.value, account: acc.value, note: note.value.trim().slice(0, 140), created: t.created || Date.now() };
    if (type === "transfer") { rec.toAccount = toAcc.value; rec.category = "Umbuchung"; } else rec.category = cat.value;
    if (type === "in" && cat.value === "Mitgliedsbeitrag") {
      if (!mem.value) return showErr(err, "Lege zuerst Mitglieder an, dann kannst du Beiträge verbuchen.");
      rec.memberId = mem.value; rec.quarter = qSel.value;
      if (!rec.note) rec.note = `Beitrag ${fullName(S.members.find(x => x.id === mem.value) || { name: memberName(mem.value) })} · ${qLabel(qSel.value)}`.slice(0, 140);
    }
    if (!rec.note) { note.focus(); return showErr(err, "Gib eine Beschreibung ein, z. B. „Platzmiete März“."); }
    if (type === "out") {
      rec.payee = payee.value.trim().slice(0, 80);
      if (!rec.payee) { payee.focus(); return showErr(err, "Gib an, an wen die Ausgabe ging, z. B. den Platzbetreiber oder den Trainer."); }
    }
    if (busy) return showErr(err, "Warte kurz, bis der Beleg hochgeladen ist.");
    if (type !== "transfer" && rc.length) rec.receipts = rc;
    const dropped = type === "transfer" ? rc.map(r => r.id).concat(removed) : removed;
    const btn = form.querySelector("button[type=submit]"); btn.disabled = true;
    try {
      await (editing ? S.db.doc("tx/" + t.id) : S.db.collection("tx").doc()).set(rec);
      saved = true; for (const id of dropped) S.assets?.delete(id).catch(() => {});
      Sheet.close(); toastDone(editing ? "Buchung geändert" : "Buchung gespeichert");
    }
    catch (x) { showErr(err, writeErr(x)); btn.disabled = false; }
  } },
    h("div", { class: "grab" }),
    h("div", { class: "card-h" }, h("h3", null, editing ? "Buchung bearbeiten" : "Neue Buchung"),
      editing && S.history ? h("button", { class: "btn small", type: "button", style: "margin-left:auto;margin-right:8px", onclick: () => openHistory(t, () => openTx(t)) }, "Verlauf") : null,
      h("button", { class: "btn small", type: "button", onclick: () => Sheet.close() }, "Abbrechen")),
    seg, amount,
    h("div", { class: "formgrid" }, noteWrap, payeeWrap, accWrap, toWrap, catWrap, h("label", { class: "f" }, "Datum", date), memWrap, qWrap, rcWrap),
    err,
    h("div", { class: "actions" },
      editing ? h("button", { class: "btn danger", type: "button", style: "margin-right:auto", onclick: del }, "Löschen") : null,
      h("button", { class: "btn primary", type: "submit", style: "flex:1;justify-content:center;max-width:280px" }, "Speichern")));
  d.replaceChildren(form);
  sync();
  Sheet.open();
  if (!editing && !t.amount) amount.focus();
}
