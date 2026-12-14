// Ersatz für window.claude im Test: speichert alles im Speicher der Seite und hält die
// Zugriffsregeln der echten Kasse ein (nur der Kassenwart schreibt; "private" liest nur er).
// Wird per page.addInitScript vor dem App-Code geladen.
window.__installMock = function ({ owner = true, seed }) {
  const store = structuredClone(seed);         // { "settings/main": {...}, members: {id: {...}}, tx: {...}, private: {...} }
  const listeners = [];
  const log = window.__mock = { writes: [], downloads: [], assetDeletes: [], store };
  const canRead = path => owner || !path.startsWith("private");
  const deny = () => Promise.reject({ code: "invalid_argument", message: "write denied" });
  const docSnap = path => { const [c, id] = path.split("/"); const d = c === "settings" ? store[path] : store[c]?.[id];
    return { exists: !!d && canRead(path), data: () => structuredClone(d), metadata: { fromCache: false } }; };
  const colSnap = c => { const docs = canRead(c) ? Object.entries(store[c] || {}).map(([id, d]) => ({ id, data: () => structuredClone(d) })) : [];
    return { docs, size: docs.length, metadata: { fromCache: false } }; };
  const fire = () => setTimeout(() => listeners.forEach(l => l()), 0);
  const put = (path, d) => { const [c, id] = path.split("/"); if (c === "settings") store[path] = d; else (store[c] ||= {})[id] = d; };
  let n = 0;
  const docRef = path => ({
    id: path.split("/")[1], path,
    get: async () => docSnap(path),
    onSnapshot(next) { const l = () => next(docSnap(path)); listeners.push(l); setTimeout(l, 5); return () => {}; },
    async set(d) { if (!owner) return deny(); put(path, structuredClone(d)); log.writes.push({ op: "set", path, d }); fire(); },
    async update(d) { if (!owner) return deny(); const cur = docSnap(path).exists ? docSnap(path).data() : {}; put(path, { ...cur, ...d }); log.writes.push({ op: "update", path, d }); fire(); },
    async delete() { if (!owner) return deny(); const [c, id] = path.split("/"); delete store[c]?.[id]; log.writes.push({ op: "delete", path }); fire(); },
  });
  const db = {
    doc: docRef,
    collection: c => ({
      doc: id => docRef(c + "/" + (id || "new" + (++n))),
      onSnapshot(next) { const l = () => next(colSnap(c)); listeners.push(l); setTimeout(l, 5); return () => {}; },
    }),
  };
  const caps = {
    db,
    user: { isOwner: async () => owner, id: async () => owner ? "owner" : "prinz" },
    downloads: owner ? { save: async f => { log.downloads.push({ filename: f.filename, text: await f.data.text() }); return { status: "saved" }; } } : null,
    assets: owner ? { upload: async (b, o) => ({ id: "a" + (++n), contentType: o?.type || b.type }), delete: async id => { log.assetDeletes.push(id); } } : null,
  };
  window.claude = { use: async name => caps[name] ?? null };
};
