// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connect } from '../server/db.js';
import { createApp } from '../server/app.js';
import { seedUsers } from '../server/seedUsers.js';
import { signToken, verifyToken, hashPin, verifyPin } from '../server/auth.js';

const SECRET = 'test-secret-test-secret';
let mongod, client, db, server, base, clock;

const call = async (path, { method = 'GET', body, token } = {}) => {
  const res = await fetch(base + path, {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const login = async (phone, pin) => (await call('/api/login', { method: 'POST', body: { phone, pin } })).body?.token;

const ACCOUNTS = [
  { _id: 'anm1', role: 'anm', name: 'Sangeeta', phone: '+910000000108', pin: '4321' },
  { _id: 'anm2', role: 'anm', name: 'Other ANM', phone: '+910000000109', pin: '4322' },
  { _id: 'a1', role: 'asha', name: 'Kamla', phone: '+910000000101', pin: '1234', anmId: 'anm1' },
  { _id: 'a2', role: 'asha', name: 'Sunita', phone: '+910000000102', pin: '1235', anmId: 'anm2' },
];
const patient = (id, extra = {}) => ({ store: 'patients', op: 'upsert', record: { id, name: `Pt ${id}`, pregnancyMonth: 5, highRisk: false, riskReasons: [], updatedAt: 100, ...extra } });

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  ({ client, db } = await connect(mongod.getUri(), 'test'));
  clock = new Date('2026-12-09T10:00:00');
  const app = createApp({ db, secret: SECRET, now: () => clock });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
}, 120000);
afterAll(async () => { server?.close(); await client?.close(); await mongod?.stop(); });
beforeEach(async () => {
  clock = new Date('2026-12-09T10:00:00');
  for (const c of ['users', 'records', 'notes', 'counters']) await db.collection(c).deleteMany({});
  await seedUsers(db, ACCOUNTS);
});

describe('auth helpers', () => {
  it('hashes and verifies PINs', async () => {
    const h = await hashPin('1234');
    expect(h).not.toContain('1234');
    expect(await verifyPin('1234', h)).toBe(true);
    expect(await verifyPin('1235', h)).toBe(false);
    expect(await verifyPin('abcd', h)).toBe(false);
  });
  it('rejects tampered and expired tokens', () => {
    const t = signToken({ sub: 'x', role: 'asha' }, SECRET, 1000);
    expect(verifyToken(t, SECRET, 2000)?.sub).toBe('x');
    expect(verifyToken(t, 'other-secret-other-secret', 2000)).toBeNull();
    expect(verifyToken(t.replace(/.$/, 'A'), SECRET, 2000)).toBeNull();
    expect(verifyToken(t, SECRET, 1000 + 31 * 86400000)).toBeNull();
    expect(verifyToken('junk', SECRET)).toBeNull();
  });
});

describe('demo accounts on the login pages', () => {
  it('lists none unless the server was given some', async () => {
    expect((await call('/api/demo-accounts')).body).toEqual({ accounts: [] });
  });
  it('lists exactly role, name, phone and PIN when enabled, never a hash', async () => {
    const shown = [{ role: 'asha', name: 'Kamla', phone: '+910000000101', pin: '1234', pinHash: 'secret', anmId: 'x' }];
    const app = createApp({ db, secret: SECRET, demoAccounts: shown });
    const srv = await new Promise((r) => { const s2 = app.listen(0, () => r(s2)); });
    const res = await fetch(`http://127.0.0.1:${srv.address().port}/api/demo-accounts`);
    expect(await res.json()).toEqual({ accounts: [{ role: 'asha', name: 'Kamla', phone: '+910000000101', pin: '1234' }] });
    srv.close();
  });
});

describe('login', () => {
  it('signs in with phone and PIN (any phone formatting)', async () => {
    const r = await call('/api/login', { method: 'POST', body: { phone: '+91 00000 00101', pin: '1234' } });
    expect(r.status).toBe(200);
    expect(r.body.user).toMatchObject({ role: 'asha', name: 'Kamla' });
    expect(JSON.stringify(r.body)).not.toMatch(/pinHash/);
  });
  it('rejects a wrong PIN or unknown phone with the same message', async () => {
    const a = await call('/api/login', { method: 'POST', body: { phone: '+910000000101', pin: '9999' } });
    const b = await call('/api/login', { method: 'POST', body: { phone: '+919999999999', pin: '1234' } });
    expect(a.status).toBe(401); expect(b.status).toBe(401);
    expect(a.body.error).toBe(b.body.error);
  });
  it('locks the account after 5 wrong PINs, then unlocks after 15 minutes', async () => {
    for (let i = 0; i < 5; i++) await call('/api/login', { method: 'POST', body: { phone: '+910000000101', pin: '0000' } });
    const locked = await call('/api/login', { method: 'POST', body: { phone: '+910000000101', pin: '1234' } });
    expect(locked.status).toBe(429);
    clock = new Date(clock.getTime() + 16 * 60000);
    expect((await call('/api/login', { method: 'POST', body: { phone: '+910000000101', pin: '1234' } })).status).toBe(200);
  });
  it('counts parallel wrong guesses atomically: at most 5 are even checked', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => call('/api/login', { method: 'POST', body: { phone: '+910000000101', pin: String(1000 + i) } })));
    expect(results.filter((r) => r.status === 401).length).toBe(5);
    expect(results.filter((r) => r.status === 429).length).toBe(15);
  });
  it('requires a token, and the right role', async () => {
    expect((await call('/api/sync', { method: 'POST', body: {} })).status).toBe(401);
    const asha = await login('+910000000101', '1234');
    expect((await call('/api/anm/overview', { token: asha })).status).toBe(403);
    const anm = await login('+910000000108', '4321');
    expect((await call('/api/sync', { method: 'POST', body: {}, token: anm })).status).toBe(403);
  });
});

describe('sync', () => {
  it('stores pushed records and returns them to a fresh device', async () => {
    const t = await login('+910000000101', '1234');
    const push = await call('/api/sync', { method: 'POST', token: t, body: { changes: [patient('p01'), patient('p02')] } });
    expect(push.body.applied).toBe(2);
    expect(push.body.records).toHaveLength(0); // its own writes are not echoed
    const fresh = await call('/api/sync', { method: 'POST', token: t, body: { cursor: 0 } });
    expect(fresh.body.records.map((r) => r.id).sort()).toEqual(['p01', 'p02']);
    const again = await call('/api/sync', { method: 'POST', token: t, body: { cursor: fresh.body.cursor } });
    expect(again.body.records).toHaveLength(0);
  });
  it('last write wins by updatedAt; a tie keeps the server copy', async () => {
    const t = await login('+910000000101', '1234');
    await call('/api/sync', { method: 'POST', token: t, body: { changes: [patient('p01', { name: 'New', updatedAt: 200 })] } });
    await call('/api/sync', { method: 'POST', token: t, body: { changes: [patient('p01', { name: 'Old', updatedAt: 100 }), patient('p01', { name: 'Tie', updatedAt: 200 })] } });
    const r = await call('/api/sync', { method: 'POST', token: t, body: { cursor: 0 } });
    expect(r.body.records.find((x) => x.id === 'p01').record.name).toBe('New');
  });
  it('keeps two ASHAs with the same ids apart, and ignores a body ashaId', async () => {
    const t1 = await login('+910000000101', '1234');
    const t2 = await login('+910000000102', '1235');
    await call('/api/sync', { method: 'POST', token: t1, body: { changes: [patient('p01', { name: 'Kamla patient' })] } });
    await call('/api/sync', { method: 'POST', token: t2, body: { ashaId: 'a1', changes: [patient('p01', { name: 'Sunita patient' })] } });
    const r1 = await call('/api/sync', { method: 'POST', token: t1, body: { cursor: 0 } });
    expect(r1.body.records[0].record.name).toBe('Kamla patient');
    const r2 = await call('/api/sync', { method: 'POST', token: t2, body: { cursor: 0 } });
    expect(r2.body.records[0].record.name).toBe('Sunita patient');
  });
  it('only accepts known stores, and only the stock row of meta', async () => {
    const t = await login('+910000000101', '1234');
    const r = await call('/api/sync', { method: 'POST', token: t, body: { changes: [
      { store: 'users', op: 'upsert', record: { id: 'x' } }, { store: 'meta', op: 'upsert', record: { id: 'seeded' } },
      { store: 'meta', op: 'upsert', record: { id: 'stock', items: { ifa: 5 }, updatedAt: 1 } }, { store: 'patients', record: {} },
    ] } });
    expect(r.body.applied).toBe(1);
  });
  it('applies deletes', async () => {
    const t = await login('+910000000101', '1234');
    await call('/api/sync', { method: 'POST', token: t, body: { changes: [patient('p01')] } });
    await call('/api/sync', { method: 'POST', token: t, body: { changes: [{ store: 'patients', op: 'delete', record: { id: 'p01', updatedAt: 300 } }] } });
    const r = await call('/api/sync', { method: 'POST', token: t, body: { cursor: 0 } });
    expect(r.body.records[0]).toMatchObject({ id: 'p01', deleted: true });
  });
});

describe('ANM dashboard and notes', () => {
  const push = async () => {
    const t = await login('+910000000101', '1234');
    await call('/api/sync', { method: 'POST', token: t, body: { changes: [
      patient('p01'), patient('p06', { highRisk: true, riskReasons: ['high_bp'], nextANC: '2026-12-01' }),
      { store: 'children', op: 'upsert', record: { id: 'c01', name: 'Aarav', motherName: 'Pinki', updatedAt: 1, vaccines: [{ name: 'Penta-1', due: '2026-12-07', given: false }, { name: 'BCG', due: '2026-10-01', given: true }], growth: [{ date: '2026-12-01', weight: 4, status: 'underweight' }] } },
      { store: 'visits', op: 'upsert', record: { id: 'v1', patientId: 'p06', date: '2026-12-05', bp: { systolic: 150, diastolic: 95 }, updatedAt: 1 } },
      { store: 'meta', op: 'upsert', record: { id: 'stock', items: { ifa: 20, ors: 50, condom: 100, pill: 9 }, updatedAt: 1 } },
    ] } });
    return t;
  };
  it('shows an ANM the high-risk, vaccines, stock and counts of their own ASHAs only', async () => {
    await push();
    const anm = await login('+910000000108', '4321');
    const { body } = await call('/api/anm/overview', { token: anm });
    expect(body.ashas).toHaveLength(1);
    const a = body.ashas[0];
    expect(a.asha.name).toBe('Kamla');
    expect(a.counts).toMatchObject({ pregnantWomen: 2, children: 1, highRisk: 1, overdueANC: 1, vaccinesDue: 1, visitsThisMonth: 1 });
    expect(a.highRisk[0]).toMatchObject({ id: 'p06', reasons: ['high_bp'], bp: { systolic: 150, diastolic: 95 } });
    expect(a.vaccines[0]).toMatchObject({ child: 'Aarav', overdue: true });
    expect(a.underweight[0].name).toBe('Aarav');
    expect(a.lowStock.map((s) => s.item)).toEqual(['ifa']);
    const other = await login('+910000000109', '4322');
    expect((await call('/api/anm/overview', { token: other })).body.ashas.map((x) => x.asha.name)).toEqual(['Sunita']);
  });
  it('delivers an ANM note to the ASHA, who can mark it read', async () => {
    const asha = await push();
    const anm = await login('+910000000108', '4321');
    const made = await call('/api/anm/notes', { method: 'POST', token: anm, body: { ashaId: 'a1', patientId: 'p06', patientName: 'Pt p06', text: 'Please visit Meena today, BP was high.' } });
    expect(made.status).toBe(201);
    const s = await call('/api/sync', { method: 'POST', token: asha, body: { cursor: 0 } });
    expect(s.body.notes[0]).toMatchObject({ text: 'Please visit Meena today, BP was high.', patientId: 'p06', from: 'Sangeeta', read: false });
    const ack = await call('/api/sync', { method: 'POST', token: asha, body: { cursor: s.body.cursor, ackNotes: [s.body.notes[0].id] } });
    expect(ack.body.notes[0].read).toBe(true);
    const ov = await call('/api/anm/overview', { token: anm });
    expect(ov.body.notes[0].read).toBe(true);
  });
  it("refuses notes to another ANM's ASHA, and empty or huge notes", async () => {
    const anm = await login('+910000000108', '4321');
    expect((await call('/api/anm/notes', { method: 'POST', token: anm, body: { ashaId: 'a2', text: 'hi' } })).status).toBe(404);
    expect((await call('/api/anm/notes', { method: 'POST', token: anm, body: { ashaId: 'a1', text: '   ' } })).status).toBe(400);
    expect((await call('/api/anm/notes', { method: 'POST', token: anm, body: { ashaId: 'a1', text: 'x'.repeat(501) } })).status).toBe(400);
  });
});
