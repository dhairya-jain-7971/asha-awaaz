// @vitest-environment node
// End to end: the ASHA app's sync code against the real server and a real MongoDB.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connect } from '../server/db.js';
import { createApp } from '../server/app.js';
import { seedUsers } from '../server/seedUsers.js';
import { seedData } from '../server/seedData.js';
import * as db from '../src/lib/db.js';
import { signIn, signOut, cloudSync, getNotes, ackNote, isSignedIn } from '../src/lib/cloud.js';

let mongod, client, sdb, server, base, fetchFn;
const anmCall = async (path, token, body) => {
  const res = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined });
  return res.json();
};

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  ({ client, db: sdb } = await connect(mongod.getUri(), 'e2e'));
  await seedUsers(sdb, [
    { _id: 'anm1', role: 'anm', name: 'Sangeeta', phone: '+910000000108', pin: '4321' },
    { _id: 'a1', role: 'asha', name: 'Kamla', phone: '+910000000101', pin: '1234', anmId: 'anm1' },
    { _id: 'a2', role: 'asha', name: 'Sunita', phone: '+910000000102', pin: '2345', anmId: 'anm1' },
  ]);
  await seedData(sdb, 'a1'); // Kamla's village lives on the server
  const app = createApp({ db: sdb, secret: 'e2e-secret-e2e-secret' });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  fetchFn = (path, init) => fetch(base + path, init);
  await db.resetAll();
}, 120000);
afterAll(async () => { server?.close(); await client?.close(); await mongod?.stop(); });

describe('app <-> server', () => {
  it('does nothing without an account (the app stays offline-only)', async () => {
    expect(isSignedIn()).toBe(false);
    expect(await cloudSync({ fetchFn })).toEqual({ skipped: true });
  });
  it('rejects a wrong PIN and an ANM account', async () => {
    await expect(signIn('+910000000101', '9999', { fetchFn })).rejects.toThrow(/Wrong/);
    await expect(signIn('+910000000108', '4321', { fetchFn })).rejects.toMatchObject({ code: 'role' });
    expect(isSignedIn()).toBe(false);
  });

  it("signing in drops the built-in demo village; the first sync pulls the server's village; the ANM sees it", async () => {
    await signIn('+910000000101', '1234', { fetchFn });
    expect(await db.getAll('patients')).toHaveLength(0); // the built-in demo data is not kept or uploaded
    const r = await cloudSync({ fetchFn });
    expect(r.ok).toBe(true);
    expect(await db.getAll('patients')).toHaveLength(15);
    expect(await db.getAll('children')).toHaveLength(10);
    const anm = await (await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: '+910000000108', pin: '4321' }) })).json();
    const ov = await anmCall('/api/anm/overview', anm.token);
    expect(ov.ashas[0].counts).toMatchObject({ pregnantWomen: 15, children: 10 });
    expect(ov.ashas[0].counts.highRisk).toBe(3);
    globalThis.__anmToken = anm.token;
  });

  it('a new visit goes through the queue and the queue empties only after the server confirms', async () => {
    await db.saveAndQueue('visits', { id: 'v_new', patientId: 'p01', name: 'Sunita Devi', date: '2026-12-09', bp: { systolic: 150, diastolic: 95 }, symptoms: [], flagged: true });
    await db.saveAndQueue('patients', { ...(await db.getAll('patients')).find((p) => p.id === 'p01'), highRisk: true, riskReasons: ['high_bp'] });
    expect((await db.getAll('syncQueue')).length).toBe(2);

    const down = await cloudSync({ fetchFn: () => Promise.reject(new Error('no network')) });
    expect(down).toEqual({ error: 'offline' });
    expect((await db.getAll('syncQueue')).length).toBe(2); // still queued

    const up = await cloudSync({ fetchFn });
    expect(up.ok).toBe(true);
    expect((await db.getAll('syncQueue')).length).toBe(0);
    expect((await db.getAll('visits')).find((v) => v.id === 'v_new').synced).toBe(true);
    const ov = await anmCall('/api/anm/overview', globalThis.__anmToken);
    expect(ov.ashas[0].highRisk.map((p) => p.id)).toContain('p01');
    expect(ov.ashas[0].highRisk.find((p) => p.id === 'p01').bp).toMatchObject({ systolic: 150 });
  });

  it('ANM note reaches the ASHA and can be marked read', async () => {
    await anmCall('/api/anm/notes', globalThis.__anmToken, { ashaId: 'a1', patientId: 'p01', patientName: 'Sunita Devi', text: 'Visit Sunita today.' });
    const r = await cloudSync({ fetchFn });
    expect(r.notes[0]).toMatchObject({ text: 'Visit Sunita today.', from: 'Sangeeta', read: false });
    expect(getNotes()).toHaveLength(1);
    ackNote(r.notes[0].id);
    expect(getNotes()[0].read).toBe(true);
    await cloudSync({ fetchFn });
    expect(getNotes()[0].read).toBe(true);
    const ov = await anmCall('/api/anm/overview', globalThis.__anmToken);
    expect(ov.notes[0].read).toBe(true);
  });

  it('a lost phone: signing in on a fresh install restores the data from the server', async () => {
    signOut();
    await db.resetAll(); // fresh phone: only the seed
    expect((await db.getAll('visits')).find((v) => v.id === 'v_new')).toBeUndefined();
    await signIn('+910000000101', '1234', { fetchFn });
    expect((await cloudSync({ fetchFn })).ok).toBe(true);
    expect((await db.getAll('visits')).find((v) => v.id === 'v_new')).toBeTruthy();
    expect((await db.getAll('patients')).find((p) => p.id === 'p01').highRisk).toBe(true);
  });

  it("a second ASHA on the same phone never gets the first ASHA's records", async () => {
    // Kamla's unsynced work blocks the switch instead of being thrown away
    await db.saveAndQueue('visits', { id: 'v_unsynced', patientId: 'p03', name: 'Pooja Yadav', date: '2026-12-09', symptoms: [] });
    await signIn('+910000000101', '1234', { fetchFn }); // back in as Kamla (the previous test expired her session)
    await cloudSync({ fetchFn });
    await db.saveAndQueue('visits', { id: 'v_unsynced2', patientId: 'p03', name: 'Pooja Yadav', date: '2026-12-09', symptoms: [] });
    signOut();
    await expect(signIn('+910000000102', '2345', { fetchFn })).rejects.toMatchObject({ code: 'pending' });
    expect(isSignedIn()).toBe(false);
    // once Kamla has synced, Sunita can sign in; the phone starts clean and uploads nothing of Kamla's
    await signIn('+910000000101', '1234', { fetchFn });
    expect((await cloudSync({ fetchFn })).ok).toBe(true);
    signOut();
    await signIn('+910000000102', '2345', { fetchFn });
    expect((await db.getAll('visits')).find((v) => v.id === 'v_new')).toBeUndefined();
    await cloudSync({ fetchFn });
    const anm = await (await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: '+910000000108', pin: '4321' }) })).json();
    const ov = await anmCall('/api/anm/overview', anm.token);
    const sunita = ov.ashas.find((a) => a.asha.name === 'Sunita');
    expect(sunita.counts.pregnantWomen).toBe(0); // she starts empty: nothing of Kamla's, no built-in demo data
    expect(sunita.highRisk.map((p) => p.id)).not.toContain('p01');
  });

  it('an expired session asks to sign in again but keeps the queue', async () => {
    await db.saveAndQueue('visits', { id: 'v_late', patientId: 'p02', name: 'Rekha Kumari', date: '2026-12-09', symptoms: [] });
    const r = await cloudSync({ fetchFn: (p, init) => fetchFn(p, { ...init, headers: { ...init.headers, authorization: 'Bearer junk' } }) });
    expect(r).toEqual({ error: 'auth' });
    expect(isSignedIn()).toBe(false);
    expect((await db.getAll('syncQueue')).length).toBe(1);
  });
});
