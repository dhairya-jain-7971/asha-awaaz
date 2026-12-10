// Local-first storage in IndexedDB (falls back to memory if unavailable).
// Every write is also added to an offline sync queue; sync is simulated.
import { buildSeed } from '../data/seed.js';
import { normalizeStock } from './stock.js';

const DB_NAME = 'asha-awaaz';
const DB_VERSION = 1;
export const STORES = ['patients', 'children', 'visits', 'reminders', 'syncQueue', 'meta'];

let dbPromise = null;
const memory = Object.fromEntries(STORES.map((s) => [s, new Map()]));
const hasIDB = () => typeof indexedDB !== 'undefined';

function open() {
  if (!hasIDB()) return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null); // private mode etc. -> memory
    });
  }
  return dbPromise;
}

const promisify = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

async function tx(store, mode, fn) {
  const db = await open();
  if (!db) return fn(null);
  const t = db.transaction(store, mode);
  const result = await fn(t.objectStore(store));
  await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  return result;
}

export async function getAll(store) {
  return tx(store, 'readonly', (os) => (os ? promisify(os.getAll()) : [...memory[store].values()]));
}

export async function putMany(store, items) {
  return tx(store, 'readwrite', (os) => {
    for (const it of items) { if (os) os.put(it); else memory[store].set(it.id, it); }
    return items;
  });
}

export const put = (store, item) => putMany(store, [item]).then(() => item);

async function clearStore(store) {
  return tx(store, 'readwrite', (os) => { if (os) os.clear(); else memory[store].clear(); });
}

/** Load everything; seed the village on first run. */
export async function loadAll() {
  const meta = await getAll('meta');
  if (!meta.find((m) => m.id === 'seeded')) await seed();
  const [patients, children, visits, reminders, syncQueue] = await Promise.all(
    ['patients', 'children', 'visits', 'reminders', 'syncQueue'].map(getAll),
  );
  // medicine stock lives in the meta store (no schema change); older installs start from the defaults
  const stock = normalizeStock((await getAll('meta')).find((m) => m.id === 'stock')?.items);
  return { patients, children, visits, reminders, syncQueue, stock };
}

/** The stored medicine stock. */
export const getStock = async () => normalizeStock((await getAll('meta')).find((m) => m.id === 'stock')?.items);

/** Save the medicine stock (and queue it for sync). */
export const saveStock = (items) => saveAndQueue('meta', { id: 'stock', items: normalizeStock(items) });

export async function seed() {
  const data = buildSeed(new Date());
  await putMany('patients', data.patients);
  await putMany('children', data.children);
  await putMany('visits', data.visits);
  await put('meta', { id: 'stock', items: data.stock });
  await put('meta', { id: 'seeded', at: Date.now() });
}

/** Empty every store but keep the "already seeded" mark, so the built-in demo village does not come back. Used when signing in: the server is the source of data. */
export async function clearAll() {
  for (const s of STORES) await clearStore(s);
  await put('meta', { id: 'seeded', at: Date.now() });
}

export async function resetAll() {
  for (const s of STORES) await clearStore(s);
  await seed();
}

/** Save a record locally first and queue it for sync. */
export async function saveAndQueue(store, record, op = 'upsert') {
  const rec = { ...record, synced: false, updatedAt: Date.now() }; // updatedAt: last write wins when syncing
  await put(store, rec);
  await put('syncQueue', { id: `q_${store}_${rec.id}_${Date.now()}`, store, recordId: rec.id, op, at: Date.now() });
  return rec;
}

/** Simulated sync: mark every queued record as synced and empty the queue. */
/** After the server confirms: drop the sent queue entries, and mark records synced unless they changed meanwhile. */
export async function confirmSent(queueIds, sent) {
  for (const [store, id, updatedAt] of sent) {
    const rec = (await getAll(store)).find((x) => x.id === id);
    if (rec && (rec.updatedAt || 0) === updatedAt) await put(store, { ...rec, synced: true, syncedAt: Date.now() });
  }
  const ids = new Set(queueIds);
  const queue = await getAll('syncQueue');
  await tx('syncQueue', 'readwrite', (os) => { for (const q of queue) if (ids.has(q.id)) { if (os) os.delete(q.id); else memory.syncQueue.delete(q.id); } });
}

/** Merge records pulled from the server: the newer updatedAt wins; a tie keeps the local copy. */
export async function applyRemote(items) {
  let changed = 0;
  for (const r of items) {
    if (r.deleted || !r.record) continue;
    const incoming = r.store === 'meta' ? { id: r.id, items: r.record.items, updatedAt: r.updatedAt } : { ...r.record, updatedAt: r.updatedAt };
    const local = (await getAll(r.store)).find((x) => x.id === r.id);
    if (local && (local.updatedAt || 0) >= (r.updatedAt || 0)) continue;
    await put(r.store, { ...incoming, synced: true });
    changed++;
  }
  return changed;
}

export async function syncNow() {
  const queue = await getAll('syncQueue');
  for (const q of queue) {
    const items = await getAll(q.store);
    const rec = items.find((x) => x.id === q.recordId);
    if (rec) await put(q.store, { ...rec, synced: true, syncedAt: Date.now() });
  }
  await clearStore('syncQueue');
  return queue.length;
}
