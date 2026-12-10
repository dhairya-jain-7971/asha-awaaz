// Talks to the Asha-Awaaz server. Optional: with no account the app stays fully offline,
// and db.syncNow() (the simulated sync) is used as before.
import * as db from './db.js';

const AUTH_KEY = 'aa.auth';
const NOTES_KEY = 'aa.notes';
const ACK_KEY = 'aa.ack';
const LAST_USER_KEY = 'aa.lastUser'; // survives sign-out: tells us whose records are on this phone
const CHUNK = 500;
const SYNC_STORES = ['patients', 'children', 'visits', 'reminders'];

const mem = new Map();
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return mem.get(k) ?? null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { mem.set(k, v); } },
  del(k) { try { localStorage.removeItem(k); } catch { mem.delete(k); } },
};
const readJSON = (k, d) => { try { return JSON.parse(store.get(k)) ?? d; } catch { return d; } };

export const getAuth = () => readJSON(AUTH_KEY, null);
const setAuth = (a) => store.set(AUTH_KEY, JSON.stringify(a));
export const isSignedIn = () => !!getAuth()?.token;
export const getNotes = () => readJSON(NOTES_KEY, []);

/** Sign out. The records stay on the phone (for the same person signing in again); LAST_USER_KEY remembers whose they are. */
export function signOut() { for (const k of [AUTH_KEY, NOTES_KEY, ACK_KEY]) store.del(k); }

/** After the local data was reset to the demo village: pull everything back from the server on the next sync. */
export function resetSyncState() {
  const a = getAuth();
  if (a) setAuth({ ...a, cursor: 0, snapshotDone: false });
  store.del(ACK_KEY);
}

/** Returns the user, or throws an Error whose message is safe to show. */
export async function signIn(phone, pin, { fetchFn = fetch } = {}) {
  let res;
  try {
    res = await fetchFn('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, pin }) });
  } catch { throw Object.assign(new Error('offline'), { code: 'offline' }); }
  const body = await res.json().catch(() => ({}));
  // the UI shows its own translated text for each code; err.message is only for logs
  if (!res.ok) throw Object.assign(new Error(body.error || 'Could not sign in.'), { code: res.status === 429 ? 'locked' : res.status >= 500 ? 'server' : 'bad' });
  if (body.user?.role !== 'asha') throw Object.assign(new Error('ANM account'), { code: 'role' });
  // Another person's records must never be uploaded into this account.
  const previous = store.get(LAST_USER_KEY);
  if (previous !== body.user.id) {
    if ((await db.getAll('syncQueue')).length) throw Object.assign(new Error('unsynced records of another account'), { code: 'pending' });
    // The built-in demo village (or the previous account's data) must not be shown or uploaded: this account's records come from the server.
    await db.clearAll();
  }
  store.set(LAST_USER_KEY, body.user.id);
  // a different account on this phone must not inherit the previous one's sync position
  setAuth({ token: body.token, user: body.user, cursor: 0, snapshotDone: false });
  store.del(NOTES_KEY); store.del(ACK_KEY);
  return body.user;
}

export function ackNote(id) {
  store.set(ACK_KEY, JSON.stringify([...new Set([...readJSON(ACK_KEY, []), id])]));
  store.set(NOTES_KEY, JSON.stringify(getNotes().map((n) => (n.id === id ? { ...n, read: true } : n))));
}

async function post(path, body, token, fetchFn) {
  const res = await fetchFn(path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

/**
 * Push what changed here, pull what changed there, fetch ANM notes.
 * Resolves { ok, applied, notes } | { skipped } | { error: 'offline' | 'auth' | 'server' }. Never throws.
 * Nothing leaves the queue until the server has confirmed it.
 */
export async function cloudSync({ fetchFn = fetch } = {}) {
  const auth = getAuth();
  if (!auth?.token) return { skipped: true };
  try {
    const queue = await db.getAll('syncQueue');
    const wanted = new Map(); // "store/id" -> change
    const add = (storeName, rec, op = 'upsert') => {
      const key = `${storeName}/${rec.id}`;
      const prev = wanted.get(key);
      if (!prev || (rec.updatedAt || 0) >= (prev.record.updatedAt || 0)) wanted.set(key, { store: storeName, op, record: rec });
    };
    if (!auth.snapshotDone) { // first sign-in on this phone: everything goes up once (seeded data is never queued)
      for (const s of SYNC_STORES) for (const r of await db.getAll(s)) add(s, r);
      const stock = (await db.getAll('meta')).find((m) => m.id === 'stock');
      if (stock) add('meta', stock);
    }
    for (const q of queue) {
      if (q.op === 'delete') { add(q.store, { id: q.recordId, updatedAt: q.at }, 'delete'); continue; }
      const rec = (await db.getAll(q.store)).find((x) => x.id === q.recordId);
      if (rec) add(q.store, rec);
    }
    const changes = [...wanted.values()];
    const sent = changes.map((c) => [c.store, c.record.id, c.record.updatedAt || 0]);
    const ack = readJSON(ACK_KEY, []);

    let cursor = auth.cursor || 0;
    let applied = 0;
    let notes = getNotes();
    const batches = [];
    for (let i = 0; i < changes.length; i += CHUNK) batches.push(changes.slice(i, i + CHUNK));
    if (!batches.length) batches.push([]);
    for (let i = 0; i < batches.length; i++) {
      const { status, data } = await post('/api/sync', { changes: batches[i], cursor, ackNotes: i === 0 ? ack : [] }, auth.token, fetchFn);
      if (status === 401) { setAuth({ ...auth, token: null }); return { error: 'auth' }; }
      if (status !== 200) return { error: 'server' };
      applied += data.applied || 0;
      await db.applyRemote(data.records || []);
      cursor = data.cursor ?? cursor;
      notes = data.notes || notes;
    }
    await db.confirmSent(queue.map((q) => q.id), sent);
    setAuth({ ...auth, cursor, snapshotDone: true });
    store.set(NOTES_KEY, JSON.stringify(notes));
    store.del(ACK_KEY);
    return { ok: true, applied, notes };
  } catch {
    return { error: 'offline' };
  }
}
