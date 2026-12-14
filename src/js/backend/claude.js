// Speicher-Anbindung für die Version auf claude.ai: Daten, Rolle, Belege und Downloads
// kommen aus den Fähigkeiten der Artifact-Seite (window.claude).
export async function connect() {
  const c = window.claude;
  if (!c?.use) return {};
  const [db, user, dl] = await Promise.all([c.use("db"), c.use("user").catch(() => null), c.use("downloads").catch(() => null)]);
  if (!db) return {};
  const owner = (user ? await user.isOwner().catch(() => false) : false) === true;
  const assets = owner ? await c.use("assets").catch(() => null) : null;
  return { db, owner, dl, assets };
}
