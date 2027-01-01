// Datos en IndexedDB, solo en este dispositivo.
const STORES = ['exercises', 'routines', 'sessions', 'body', 'kv'];
let db;

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('gym-log', 1);
  r.onupgradeneeded = () => STORES.forEach(s => r.result.createObjectStore(s, { keyPath: 'id' }));
  r.onsuccess = () => { r.result.onclose = () => { db = null; }; r.result.onversionchange = () => { r.result.close(); db = null; }; ok(r.result); };
  r.onerror = () => no(r.error);
});

// Todo lo que pase dentro de fn se guarda completo o no se guarda.
// iOS puede cerrar la conexión en segundo plano: se reabre y se reintenta una vez.
async function tx(fn, mode) {
  try { return await once(fn, mode); } catch (e) { console.warn('Reintentando guardado', e); try { db?.close(); } catch { /* ya cerrada */ } db = null; return once(fn, mode); }
}
async function once(fn, mode = 'readwrite') {
  db ??= await open();
  return new Promise((ok, no) => {
    const t = db.transaction(STORES, mode);
    const out = fn(name => t.objectStore(name));
    t.oncomplete = () => ok(out);
    t.onerror = t.onabort = () => no(t.error || new Error('No se pudo guardar'));
  });
}

export async function loadAll() {
  const reqs = await tx(s => STORES.map(n => s(n).getAll()), 'readonly');
  const [exercises, routines, sessions, body, kv] = reqs.map(r => r.result);
  const get = id => kv.find(x => x.id === id)?.value;
  return { exercises, routines, sessions, body, settings: get('settings'), active: get('active') };
}
export const put = (store, obj) => tx(s => { s(store).put(obj); });
export const putMany = (store, list) => tx(s => { list.forEach(o => s(store).put(o)); });
export const del = (store, id) => tx(s => { s(store).delete(id); });
export const setKV = (id, value) => tx(s => { value == null ? s('kv').delete(id) : s('kv').put({ id, value }); });
export const moveBody = (rec, oldId) => tx(s => { s('body').put(rec); if (oldId && oldId !== rec.id) s('body').delete(oldId); });
export const finishSession = session => tx(s => { s('sessions').put(session); s('kv').delete('active'); });
export const replaceAll = d => tx(s => {
  STORES.forEach(n => s(n).clear());
  for (const n of ['exercises', 'routines', 'sessions', 'body']) d[n].forEach(o => s(n).put(o));
  s('kv').put({ id: 'settings', value: d.settings });
});
