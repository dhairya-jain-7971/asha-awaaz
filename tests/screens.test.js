import { describe, it, expect } from 'vitest';
import { buildSeed } from '../src/data/seed.js';
import { filterRoster, rosterStats, weeksFromMonth, progressPercent, trimester, patientStatus, isNearDelivery, searchScore } from '../src/lib/roster.js';
import { markVaccineGiven, markSmsSent, coverage, dueStatus, childAge, isUpToDate, vaccinesGivenThisMonth } from '../src/lib/immunization.js';
import { BP_PRESETS, presetInput, extractionScore, riskSummary, isVisitSession } from '../src/lib/session.js';
import { handleInput, initialState } from '../src/lib/conversation.js';
import { detectIntent } from '../src/lib/intents.js';
import { ui, riskReasonText, timeAgo } from '../src/lib/i18n.js';
import { whatsappLink, buildReport, reportToCSV } from '../src/lib/records.js';

const today = new Date(2026, 10, 29);
const seed = buildSeed(today);
const ctx = { lang: 'hi', ...seed, today, makeId: (p) => `${p}_x` };

describe('roster', () => {
  it('stats come from the data', () => {
    expect(rosterStats(seed.patients, today)).toEqual({ total: 15, highRisk: 3, dueThisWeek: 7 });
  });
  it('filters: all, high risk, 3rd trimester', () => {
    expect(filterRoster(seed.patients, { filter: 'all' })).toHaveLength(15);
    expect(filterRoster(seed.patients, { filter: 'high_risk' }).map((p) => p.name).sort()).toEqual(['Meena Kumari', 'Nirmala Jadhav', 'Priyanka Singh']);
    expect(filterRoster(seed.patients, { filter: 'third_trimester' }).every((p) => p.pregnancyMonth >= 7)).toBe(true);
  });
  it('lists high-risk first by default', () => {
    expect(filterRoster(seed.patients)[0].highRisk).toBe(true);
  });
  it('voice search uses fuzzy matching ("Suneeta ki jankari")', () => {
    const r = filterRoster(seed.patients, { query: 'Suneeta ki jankari chahiye' });
    expect(r[0].name).toBe('Sunita Devi');
    expect(searchScore('सुनीता', 'Sunita Devi')).toBeGreaterThan(0.85);
    expect(filterRoster(seed.patients, { query: 'xyzzy' })).toEqual([]);
  });
  it('pregnancy progress, weeks, trimester, status', () => {
    expect(weeksFromMonth(7)).toBe(30);
    expect(progressPercent(7)).toBe(75);
    expect(progressPercent(9)).toBe(98);
    expect([trimester(2), trimester(5), trimester(8)]).toEqual([1, 2, 3]);
    const savitri = seed.patients.find((p) => p.name === 'Savitri Bai');
    expect(isNearDelivery(savitri)).toBe(true);
    expect(patientStatus(savitri)).toBe('due_soon');
    expect(patientStatus(seed.patients.find((p) => p.name === 'Priyanka Singh'))).toBe('high_risk');
  });
  it('seed has a low-Hb flag and a near-delivery high-risk patient', () => {
    expect(seed.patients.find((p) => p.riskReasons.includes('low_hb')).hb).toBeLessThan(8);
    const nirmala = seed.patients.find((p) => p.name === 'Nirmala Jadhav');
    expect(nirmala.highRisk && isNearDelivery(nirmala)).toBe(true);
  });
});

describe('immunisation', () => {
  const aarav = seed.children.find((c) => c.name === 'Aarav');
  const due = aarav.vaccines.find((v) => !v.given);
  it('mark-as-given returns a new child and does not mutate', () => {
    const after = markVaccineGiven(aarav, due.name, today);
    expect(after).not.toBe(aarav);
    expect(after.vaccines.find((v) => v.name === due.name)).toMatchObject({ given: true, givenOn: '2026-11-29' });
    expect(due.given).toBe(false);
    expect(isUpToDate(after, today)).toBe(true);
  });
  it('marking an unknown vaccine changes nothing', () => {
    expect(markVaccineGiven(aarav, 'Nope', today)).toBe(aarav);
  });
  it('coverage percentage is computed from the data', () => {
    expect(coverage(seed.children, today)).toEqual({ covered: 8, total: 10, percent: 80 });
    const children = seed.children.map((c) => (c.name === 'Aarav' ? markVaccineGiven(c, due.name, today) : c));
    expect(coverage(children, today).percent).toBe(90);
    expect(coverage([], today).percent).toBe(0);
  });
  it('due badges: late, today, soon', () => {
    expect(dueStatus('2026-11-26', today)).toEqual({ kind: 'late', days: 3 });
    expect(dueStatus('2026-11-29', today)).toEqual({ kind: 'today', days: 0 });
    expect(dueStatus('2026-12-01', today)).toEqual({ kind: 'soon', days: 2 });
  });
  it('child age in weeks, then months', () => {
    expect(childAge('2026-10-16', today)).toEqual({ value: 6, unit: 'weeks' });
    expect(childAge('2026-03-01', today)).toEqual({ value: 8, unit: 'months' });
  });
  it('SMS sent flag and vaccines given this month', () => {
    expect(markSmsSent(aarav, due.name, 5).vaccines.find((v) => v.name === due.name).smsSentAt).toBe(5);
    expect(vaccinesGivenThisMonth(seed.children, today)).toBe(4); // Priya, Arjun, Kavya, Ishita
  });
});

describe('BP quick presets go through the correction path', () => {
  const high = BP_PRESETS.find((p) => p.id === 'high');
  const normal = BP_PRESETS.find((p) => p.id === 'normal');
  it('answers a missing BP', () => {
    let r = handleInput(initialState(), { text: 'Rekha Kumari ki visit' }, ctx);
    expect(r.state.field).toBe('bp');
    r = handleInput(r.state, { text: presetInput(high, r.state), confidence: 1 }, ctx);
    expect(r.state.draft.bp).toEqual({ systolic: 140, diastolic: 90 });
  });
  it('corrects BP on the full readback without touching other fields', () => {
    let r = handleInput(initialState(), { text: 'Sunita Devi, 7th month, BP 140/90, pair mein soojan hai' }, ctx);
    expect(presetInput(normal, r.state)).toBe('nahi, BP 120/80');
    r = handleInput(r.state, { text: presetInput(normal, r.state), confidence: 1 }, ctx);
    expect(r.state.draft).toMatchObject({ name: 'Sunita Devi', month: 7, bp: { systolic: 120, diastolic: 80 }, symptoms: ['swelling'] });
    expect(r.effects).toEqual([]); // still needs "haan"
  });
  it('is unavailable when a BP makes no sense', () => {
    expect(presetInput(high, initialState())).toBeNull();
    expect(presetInput(high, { mode: 'awaiting_missing_field', field: 'name' })).toBeNull();
  });
});

describe('voice session helpers', () => {
  it('extraction score is high for a clear sentence and lower when uncertain', () => {
    const clear = handleInput(initialState(), { text: 'Sunita Devi, 7th month, BP 140/90', confidence: 0.95 }, ctx);
    const noisy = handleInput(initialState(), { text: 'suneta debi saat mahina bp ek sau chalis by nabbe', confidence: 0.38 }, ctx);
    const a = extractionScore({ draft: clear.state.draft, heardText: 'Sunita Devi, 7th month, BP 140/90', confidence: 0.95, patients: seed.patients });
    const b = extractionScore({ draft: noisy.state.draft, heardText: 'suneta debi', confidence: 0.38, patients: seed.patients });
    expect(a).toBeGreaterThanOrEqual(90);
    expect(b).toBeLessThan(a);
    expect(isVisitSession(clear.state)).toBe(true);
    expect(isVisitSession(initialState())).toBe(false);
  });
  it('risk summary and reason text flag, never diagnose', () => {
    const draft = { bp: { systolic: 140, diastolic: 90 }, symptoms: ['swelling'], month: 7, feet: false };
    const s = riskSummary(draft);
    expect(s).toEqual({ flagged: true, reasons: ['high_bp', 'swelling'], trimester: 3 });
    expect(riskReasonText('en', s.reasons, draft, s.trimester)).toBe('BP 140/90 and swelling reported in 3rd trimester');
    expect(riskReasonText('hi', s.reasons, draft, s.trimester)).toBe('BP 140/90 और सूजन, तीसरी तिमाही में');
  });
});

describe('WhatsApp report intent', () => {
  it.each(['Report WhatsApp par bhejo', 'report bhej do', 'रिपोर्ट व्हाट्सएप पर भेजो'])('%s -> share_report', (t) => {
    expect(detectIntent(t).intent).toBe('share_report');
  });
  it('plain report request is unchanged', () => {
    expect(detectIntent('Is mahine ki report bana do').intent).toBe('generate_report');
  });
  it('creates a share effect, saves nothing', () => {
    const r = handleInput(initialState(), { text: 'Report WhatsApp par bhejo' }, ctx);
    expect(r.reply.text).toBe('WhatsApp खोल रही हूँ, दीदी।');
    expect(r.effects.map((e) => e.type)).toEqual(['shareReport']);
  });
  it('builds a wa.me link with the summary', () => {
    const report = buildReport(ctx);
    const text = ui('en', 'shareText', report, 'Rampur');
    expect(text).toMatch(/^Asha-Awaaz report 2026-11 \(Rampur\): \d+ visits, 3 high-risk/);
    expect(whatsappLink(text)).toBe(`https://wa.me/?text=${encodeURIComponent(text)}`);
    expect(reportToCSV(report)).toContain('Vaccinations given this month,4');
  });
});

describe('i18n for the new screens', () => {
  const keys = ['navAwaaz', 'navMareez', 'navTeeka', 'navReport', 'rosterTitle', 'riskYes', 'riskNo', 'presets', 'coverage', 'whatsapp', 'birthKit', 'referralNote'];
  it.each(['hi', 'mr', 'en'])('%s has every label', (lang) => {
    for (const k of keys) expect(ui(lang, k)).not.toBe(k);
    expect(ui(lang, 'badgeLate', 3)).toContain('3');
    expect(Array.isArray(ui(lang, 'kitItems'))).toBe(true);
  });
  it('time ago', () => {
    const now = 10_000_000_000;
    expect(timeAgo('en', now - 30 * 60000, now)).toBe('30 min ago');
    expect(timeAgo('hi', now - 2 * 3600000, now)).toBe('2 घंटे पहले');
    expect(timeAgo('en', now - 3 * 86400000, now)).toBe('3 days ago');
  });
  it('no diagnostic wording anywhere in labels', () => {
    for (const lang of ['hi', 'mr', 'en']) {
      for (const k of ['presetBorderline', 'extracted', 'riskAlert', 'referralNote']) {
        expect(String(ui(lang, k))).not.toMatch(/stage|gestational|hypertension|pre-?htn|preeclampsia|AI analysis/i);
      }
    }
  });
});

describe('roster: BP rising badge', () => {
  it('rising since the visit before, but not yet high', async () => {
    const { isBpRising } = await import('../src/lib/roster.js');
    const v = (id, date, s, d) => ({ id, patientId: 'p', date, bp: { systolic: s, diastolic: d } });
    expect(isBpRising('p', [v(1, '2026-10-01', 118, 76), v(2, '2026-11-01', 134, 86)])).toBe(true);
    expect(isBpRising('p', [v(1, '2026-10-01', 118, 76), v(2, '2026-11-01', 142, 92)])).toBe(false); // already high
    expect(isBpRising('p', [v(2, '2026-11-01', 134, 86)])).toBe(false);
  });
});
