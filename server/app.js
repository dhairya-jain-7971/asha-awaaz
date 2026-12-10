// Express API: PIN login, offline-first sync for ASHAs, read-only dashboard + notes for ANMs.
import express from 'express';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { verifyPin, signToken, verifyToken, validPin, normPhone, MAX_FAILED, LOCK_MS } from './auth.js';
import { nextSeq } from './db.js';
import { gnaniTranscribe, MAX_WAV_BYTES } from './transcribe.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const STOCK = JSON.parse(readFileSync(path.join(here, '../src/config/stock.json'), 'utf8')).items;

export const SYNC_STORES = ['patients', 'children', 'visits', 'reminders', 'meta'];
const MAX_CHANGES = 3000;
const toISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plusDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// demoAccounts: [{ role, name, phone, pin }] shown on the login pages, for demos only. Pass [] (or set SHOW_DEMO_LOGIN=0) for real use.
export function createApp({ db, secret, now = () => new Date(), distDir = path.join(here, '../dist'), demoAccounts = [], gnaniKey = '', gnaniFetch }) {
  if (!secret || secret.length < 16) throw new Error('SESSION_SECRET must be at least 16 characters');
  const users = db.collection('users');
  const records = db.collection('records');
  const notes = db.collection('notes');

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '5mb' }));
  app.use((req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); next(); });

  const auth = (role) => wrap(async (req, res, next) => {
    const token = (req.get('authorization') || '').replace(/^Bearer /, '');
    const claims = verifyToken(token, secret, now().getTime());
    if (!claims) return res.status(401).json({ error: 'Please sign in again.' });
    if (role && claims.role !== role) return res.status(403).json({ error: 'Not allowed.' });
    const user = await users.findOne({ _id: claims.sub });
    if (!user) return res.status(401).json({ error: 'Please sign in again.' });
    req.user = user;
    next();
  });
  const publicUser = (u) => ({ id: u._id, role: u.role, name: u.name, phone: u.phone, village: u.village ?? null });

  // ---- login ----
  app.post('/api/login', wrap(async (req, res) => {
    const phone = normPhone(req.body?.phone);
    const pin = req.body?.pin;
    const bad = () => res.status(401).json({ error: 'Wrong phone number or PIN.' });
    if (!phone || !validPin(pin)) return bad();
    const user = await users.findOne({ phone });
    if (!user) return bad();
    const t = now().getTime();
    if (user.lockedUntil && user.lockedUntil > t) {
      return res.status(429).json({ error: 'Too many wrong PINs. Try again in a few minutes.', retryAfterMs: user.lockedUntil - t });
    }
    if (user.lockedUntil) await users.updateOne({ _id: user._id, lockedUntil: { $gt: 0, $lte: t } }, { $set: { failed: 0, lockedUntil: 0 } }); // lock expired
    // Count the attempt first, atomically, so parallel guesses cannot all slip past the limit.
    const before = await users.findOneAndUpdate({ _id: user._id }, { $inc: { failed: 1 } }, { returnDocument: 'before' });
    if (((before?.value ?? before)?.failed || 0) >= MAX_FAILED) {
      await users.updateOne({ _id: user._id }, { $set: { lockedUntil: t + LOCK_MS } }); // failed stays at its count until the lock expires
      return res.status(429).json({ error: 'Too many wrong PINs. Try again in a few minutes.', retryAfterMs: LOCK_MS });
    }
    if (!(await verifyPin(pin, user.pinHash))) return bad();
    await users.updateOne({ _id: user._id }, { $set: { failed: 0, lockedUntil: 0 } });
    res.json({ token: signToken({ sub: user._id, role: user.role }, secret, t), user: publicUser(user) });
  }));

  app.get('/api/demo-accounts', (req, res) => res.json({ accounts: demoAccounts.map(({ role, name, phone, pin }) => ({ role, name, phone, pin })) }));

  app.get('/api/me', auth(), (req, res) => res.json({ user: publicUser(req.user) }));

  // ---- ASHA: sync ----
  // The ashaId always comes from the token, never from the request body.
  app.post('/api/sync', auth('asha'), wrap(async (req, res) => {
    const ashaId = req.user._id;
    const { changes = [], cursor = 0, ackNotes = [] } = req.body || {};
    if (!Array.isArray(changes) || changes.length > MAX_CHANGES) return res.status(400).json({ error: 'Too many changes in one request.' });

    const valid = changes.filter((c) => c && SYNC_STORES.includes(c.store) && c.record && typeof c.record.id === 'string'
      && !(c.store === 'meta' && c.record.id !== 'stock'));
    const written = new Set();
    let applied = 0;
    if (valid.length) {
      const first = await nextSeq(db, valid.length);
      let i = 0;
      for (const c of valid) {
        const id = c.record.id;
        const updatedAt = Number(c.record.updatedAt) || 0;
        const existing = await records.findOne({ ashaId, store: c.store, id });
        if (existing && existing.updatedAt >= updatedAt) continue; // last write wins; a tie keeps what the server has
        const { synced, ...data } = c.record;
        await records.updateOne(
          { ashaId, store: c.store, id },
          { $set: { data, updatedAt, deleted: c.op === 'delete', seq: first + i++ } },
          { upsert: true },
        );
        written.add(`${c.store}/${id}`);
        applied++;
      }
    }

    const pulled = await records.find({ ashaId, seq: { $gt: Number(cursor) || 0 } }).sort({ seq: 1 }).toArray();
    const newCursor = pulled.length ? pulled[pulled.length - 1].seq : Number(cursor) || 0;
    const outRecords = pulled.filter((r) => !written.has(`${r.store}/${r.id}`))
      .map((r) => ({ store: r.store, id: r.id, record: r.data, updatedAt: r.updatedAt, deleted: r.deleted }));

    const ack = Array.isArray(ackNotes) ? ackNotes.filter((x) => typeof x === 'string') : [];
    if (ack.length) await notes.updateMany({ _id: { $in: ack }, ashaId, readAt: null }, { $set: { readAt: now().getTime() } });
    const myNotes = await notes.find({ ashaId }).sort({ createdAt: -1 }).limit(30).toArray();

    res.json({
      applied, cursor: newCursor, records: outRecords,
      notes: myNotes.map((n) => ({ id: n._id, text: n.text, patientId: n.patientId ?? null, patientName: n.patientName ?? null, from: n.anmName, createdAt: n.createdAt, read: !!n.readAt })),
    });
  }));

  // ---- ANM ----
  async function loadAsha(ashaId) {
    const rows = await records.find({ ashaId, deleted: false }).toArray();
    const by = (s) => rows.filter((r) => r.store === s).map((r) => r.data);
    const stockRow = rows.find((r) => r.store === 'meta' && r.id === 'stock');
    return { patients: by('patients'), children: by('children'), visits: by('visits'), stock: stockRow?.data?.items || null, lastSyncSeq: rows.reduce((m, r) => Math.max(m, r.seq), 0) };
  }

  function summarize(asha, data) {
    const today = now();
    const todayISO = toISO(today);
    const weekISO = toISO(plusDays(today, 7));
    const monthStart = `${todayISO.slice(0, 8)}01`;
    const lastVisit = (pid) => data.visits.filter((v) => v.patientId === pid).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0] || null;

    const highRisk = data.patients.filter((p) => p.highRisk).map((p) => {
      const v = lastVisit(p.id);
      return { id: p.id, name: p.name, month: p.pregnancyMonth, reasons: p.riskReasons || [], hb: p.hb ?? null,
        bp: v?.bp ?? null, lastVisit: v?.date ?? null, nextANC: p.nextANC ?? null, phone: p.phone ?? null };
    });
    const overdueANC = data.patients.filter((p) => p.nextANC && p.nextANC < todayISO).map((p) => ({ id: p.id, name: p.name, nextANC: p.nextANC }));
    const vaccines = [];
    for (const c of data.children) for (const v of c.vaccines || []) {
      if (!v.given && v.due <= weekISO) vaccines.push({ childId: c.id, child: c.name, mother: c.motherName, vaccine: v.name, due: v.due, overdue: v.due < todayISO });
    }
    vaccines.sort((a, b) => a.due.localeCompare(b.due));
    const underweight = data.children.filter((c) => { const g = (c.growth || []).slice(-1)[0]; return g && g.status && g.status !== 'normal'; })
      .map((c) => ({ id: c.id, name: c.name, status: c.growth.slice(-1)[0].status }));
    const lowStock = data.stock ? Object.entries(STOCK).filter(([k, cfg]) => Number.isFinite(data.stock[k]) && data.stock[k] <= cfg.low)
      .map(([k, cfg]) => ({ item: k, left: data.stock[k], low: cfg.low })) : [];
    return {
      asha: { id: asha._id, name: asha.name, village: asha.village ?? null, phone: asha.phone },
      hasData: data.patients.length + data.children.length > 0,
      counts: {
        pregnantWomen: data.patients.length, children: data.children.length, highRisk: highRisk.length,
        visitsThisMonth: data.visits.filter((v) => (v.date || '') >= monthStart).length, overdueANC: overdueANC.length, vaccinesDue: vaccines.length,
      },
      highRisk, overdueANC, vaccines, underweight, lowStock, stock: data.stock,
    };
  }

  app.get('/api/anm/overview', auth('anm'), wrap(async (req, res) => {
    const ashas = await users.find({ role: 'asha', anmId: req.user._id }).sort({ name: 1 }).toArray();
    const out = [];
    for (const a of ashas) out.push(summarize(a, await loadAsha(a._id)));
    const sent = await notes.find({ anmId: req.user._id }).sort({ createdAt: -1 }).limit(50).toArray();
    res.json({
      generatedAt: now().toISOString(), anm: publicUser(req.user), ashas: out,
      notes: sent.map((n) => ({ id: n._id, ashaId: n.ashaId, patientName: n.patientName ?? null, text: n.text, createdAt: n.createdAt, read: !!n.readAt })),
    });
  }));

  app.post('/api/anm/notes', auth('anm'), wrap(async (req, res) => {
    const { ashaId, patientId = null, patientName = null } = req.body || {};
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text || text.length > 500) return res.status(400).json({ error: 'Write a note of up to 500 characters.' });
    const asha = await users.findOne({ _id: ashaId, role: 'asha', anmId: req.user._id }); // only your own ASHAs
    if (!asha) return res.status(404).json({ error: 'No such ASHA.' });
    const note = {
      _id: randomUUID(), ashaId: asha._id, anmId: req.user._id, anmName: req.user.name, text,
      patientId: typeof patientId === 'string' ? patientId : null, patientName: typeof patientName === 'string' ? patientName.slice(0, 80) : null,
      createdAt: now().getTime(), readAt: null,
    };
    await notes.insertOne(note);
    res.status(201).json({ id: note._id });
  }));

  // ---- speech to text (Gnani). The key stays here; the phone sends a short WAV clip. ----
  app.get('/api/stt-status', auth('asha'), (req, res) => res.json({ available: !!gnaniKey }));
  app.post('/api/transcribe', auth('asha'), express.raw({ type: 'audio/wav', limit: MAX_WAV_BYTES }), wrap(async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length < 100) return res.status(400).json({ error: 'No audio.' });
    const out = await gnaniTranscribe({ wav: req.body, lang: String(req.query.lang || 'hi'), key: gnaniKey, fetchFn: gnaniFetch });
    if (!out.ok) return res.status(out.status).json({ error: 'Speech service unavailable.', code: out.code });
    res.json({ text: out.text, language: out.language });
  }));

  // ---- static: ANM dashboard, and the built ASHA app when present ----
  app.use('/anm', express.static(path.join(here, 'public/anm'), { index: 'index.html' }));
  if (existsSync(path.join(distDir, 'index.html'))) {
    app.use(express.static(distDir));
    app.get(/^\/(?!api\/|anm\/).*/, (req, res) => res.sendFile(path.join(distDir, 'index.html')));
  }

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Bad request.' });
    console.error(err);
    res.status(500).json({ error: 'Server error.' });
  });
  return app;
}
