// Löschen mit „Rückgängig“: Dokumente werden sofort gelöscht und lassen sich
// einige Sekunden lang aus der mitgegebenen Kopie wiederherstellen.
import { clearFlash, flash } from "./flash.js";
import { S, toast } from "./state.js";

const strip = o => { const { id, ...rest } = o; return rest; };

/** entries: [{ path, data }]; onExpire läuft, wenn nicht rückgängig gemacht wurde (z. B. Belege endgültig löschen). */
export async function removeWithUndo(msg, entries, { onExpire } = {}) {
  for (const e of entries) await S.db.doc(e.path).delete();
  toast(msg, {
    label: "Rückgängig",
    expire: onExpire,
    run: async () => {
      flash(entries.find(e => !e.path.startsWith("private/"))?.path); // vor dem Schreiben: Die Liste zeichnet sich sofort neu
      try { for (const e of entries) await S.db.doc(e.path).set(strip(e.data)); toast("Wiederhergestellt"); }
      catch (x) { clearFlash(); toast("Wiederherstellen hat nicht geklappt."); }
    }
  });
}
