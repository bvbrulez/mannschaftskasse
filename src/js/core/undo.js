// Löschen mit „Rückgängig“: Dokumente werden sofort gelöscht und lassen sich
// einige Sekunden lang aus der mitgegebenen Kopie wiederherstellen.
import { S, toast } from "./state.js";

const strip = o => { const { id, ...rest } = o; return rest; };

/** entries: [{ path, data }]; onExpire läuft, wenn nicht rückgängig gemacht wurde (z. B. Belege endgültig löschen). */
export async function removeWithUndo(msg, entries, { onExpire } = {}) {
  for (const e of entries) await S.db.doc(e.path).delete();
  toast(msg, {
    label: "Rückgängig",
    expire: onExpire,
    run: async () => {
      try { for (const e of entries) await S.db.doc(e.path).set(strip(e.data)); toast("Wiederhergestellt"); }
      catch (x) { toast("Wiederherstellen hat nicht geklappt."); }
    }
  });
}
