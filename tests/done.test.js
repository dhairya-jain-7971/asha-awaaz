// "Mark done by voice": vaccine given, newborn (HBNC) visit done, ANC check-up done.
// Always read back and confirmed with "haan" before anything is saved.
import { describe, it, expect } from 'vitest';
import { detectIntent } from '../src/lib/intents.js';
import { parseDone, resolveDone, ancGapDays, vaccineHint, markAncDone } from '../src/lib/done.js';
import { handleInput, initialState } from '../src/lib/conversation.js';
import { buildNewborn } from '../src/lib/newborn.js';
import { normalizeTokens } from '../src/lib/normalize.js';
import { buildSeed } from '../src/data/seed.js';

const today = new Date(2026, 10, 29);
const seed = buildSeed(today);
let n = 0;
const ctx = (over = {}) => ({ lang: 'hi', ...seed, today, makeId: (p) => `${p}_${++n}`, ...over });
function run(utterances, c = ctx()) {
  let state = initialState();
  return utterances.map((u) => {
    const r = handleInput(state, typeof u === 'string' ? { text: u, confidence: 0.95 } : u, c);
    state = r.state;
    return r;
  });
}

// Savitri Bai delivered 3 days ago: day-3 newborn visit is due today
const savitri = seed.patients.find((p) => p.name === 'Savitri Bai');
const baby = buildNewborn({ id: 'c_new', mother: savitri, sex: 'boy', weight: 2.8, today: new Date(2026, 10, 27) });
const withBaby = () => ctx({ children: [...seed.children, baby], patients: seed.patients.map((p) => (p.id === savitri.id ? { ...p, delivered: true } : p)) });

describe('intent', () => {
  it.each([
    ['Aarav ko teeka lag gaya', 'mark_done'],
    ['आरव को टीका लग गया', 'mark_done'],
    ['आरवला लस दिली', 'mark_done'],
    ['Aarav got his vaccine', 'mark_done'],
    ['Priya ko penta 2 de diya', 'mark_done'],
    ['रेखा का ANC हो गया', 'mark_done'],
    ['सावित्री बाई के बच्चे की नवजात विज़िट हो गई', 'mark_done'],
    ['Savitri Bai ki newborn visit ho gayi', 'mark_done'],
    // questions and other sentences are not "done"
    ['Aarav ka teeka ho gaya kya?', 'ask_due_vaccinations'],
    ['आज किसका टीका बाकी है?', 'ask_due_vaccinations'],
    ['सावित्री बाई की डिलीवरी हो गई, बेटा हुआ', 'record_birth'],
    ['Kal Rekha ko yaad dila dena, ANC checkup hai.', 'create_reminder'],
    ['सुनीता देवी यांची शेवटची भेट कधी झाली?', 'ask_last_visit'],
    ['Rekha ka ANC ho gaya, BP 120/80', 'log_visit'],
  ])('%s -> %s', (text, intent) => {
    expect(detectIntent(text).intent).toBe(intent);
  });
});

describe('what is done', () => {
  it('picks the vaccine that is due for the child', () => {
    const d = parseDone('Aarav ko teeka lag gaya', seed);
    expect(d).toMatchObject({ kind: 'vaccine', personId: 'c01' });
    expect(resolveDone(d, { ...seed, today })).toMatchObject({ status: 'ok', name: 'Aarav', vaccine: 'Pentavalent-1, OPV-1, Rota-1' });
  });

  it('finds the child by the mother\'s name', () => {
    expect(parseDone('Pinki Devi ke bachche ka teeka lag gaya', seed).personId).toBe('c01');
  });

  it('understands a spoken vaccine name', () => {
    expect(vaccineHint(normalizeTokens('penta 2'))).toEqual({ parts: ['pentavalent'], dose: 2 });
    const d = parseDone('Priya ko penta 2 de diya', seed);
    expect(resolveDone(d, { ...seed, today }).vaccine).toBe('Pentavalent-2, OPV-2');
  });

  it('nothing due yet: says when the next one is', () => {
    const d = parseDone('Ishita ko teeka lag gaya', seed);
    const r = resolveDone(d, { ...seed, today });
    expect(r).toMatchObject({ status: 'none', name: 'Ishita' });
    expect(r.next).toBe('2027-04-28');
  });

  it('ANC: next check-up monthly, every 2 weeks in the 8th month, weekly in the 9th', () => {
    expect([ancGapDays(5), ancGapDays(8), ancGapDays(9)]).toEqual([28, 14, 7]);
    const d = parseDone('रेखा का ANC हो गया', seed);
    expect(resolveDone(d, { ...seed, today })).toMatchObject({ status: 'ok', kind: 'anc', personId: 'p02', nextANC: '2026-12-27' });
    expect(markAncDone(seed.patients[1], '2026-12-27', today)).toMatchObject({ lastANC: '2026-11-29', nextANC: '2026-12-27' });
  });

  it('newborn visit: the one due today', () => {
    const c = withBaby();
    const d = parseDone('सावित्री बाई के बच्चे की नवजात विज़िट हो गई', c);
    expect(d).toMatchObject({ kind: 'hbnc', personId: 'c_new' });
    expect(resolveDone(d, c)).toMatchObject({ status: 'ok', day: 3 });
  });
});

describe('conversation', () => {
  it('vaccine: reads back, saves only after "haan", tells the next date', () => {
    const [s1, s2] = run(['आरव को टीका लग गया', 'हाँ']);
    expect(s1.reply.text).toBe('आरव, Pentavalent-1, OPV-1, Rota-1 टीका लग गया। सही है?');
    expect(s1.effects).toEqual([]);
    expect(s1.fallback).toBe('yesno');
    expect(s2.effects).toEqual([{ type: 'markVaccineGiven', childId: 'c01', vaccine: 'Pentavalent-1, OPV-1, Rota-1' }]);
    expect(s2.reply.text).toBe('दर्ज हो गया, दीदी।');
    expect(s2.reply.saved).toBe(true);
    expect(s2.state.mode).toBe('idle');
  });

  it('"nahi" saves nothing', () => {
    const [, s2] = run(['Aarav ko teeka lag gaya', 'nahi']);
    expect(s2.effects).toEqual([]);
    expect(s2.reply.text).toBe('ठीक है, कुछ नहीं बदला।');
  });

  it('"nahi, Priya ko" switches to the other child', () => {
    const [, s2] = run(['Aarav ko teeka lag gaya', 'nahi, Priya ko']);
    expect(s2.state.task).toMatchObject({ personId: 'c02', vaccine: 'Pentavalent-2, OPV-2' });
    expect(s2.state.mode).toBe('awaiting_done_confirmation');
  });

  it('no name: asks whose, then shows the name list after two misses', () => {
    const [s1, s2, s3, s4] = run(['teeka lag gaya', 'pata nahi', 'kuch bhi', 'Aarav']);
    expect(s1.reply.text).toBe('किसको टीका लगा?');
    expect(s1.state.mode).toBe('awaiting_done_field');
    expect(s3.fallback).toBe('name');
    expect(s4.state.mode).toBe('awaiting_done_confirmation');
  });

  it('ANC done: books the next check-up', () => {
    const [s1, s2] = run(['रेखा का ANC हो गया', 'हाँ']);
    expect(s1.reply.text).toBe('रेखा कुमारी का ANC चेकअप हो गया। सही है?');
    expect(s2.effects).toEqual([{ type: 'markAncDone', patientId: 'p02', nextANC: '2026-12-27' }]);
    expect(s2.reply.text).toBe('दर्ज हो गया। अगला ANC 27 दिसंबर।');
  });

  it('newborn visit done, in Marathi and English', () => {
    const [mr, mr2] = run(['सावित्री बाईंच्या बाळाची भेट झाली', 'हो'], { ...withBaby(), lang: 'mr' });
    expect(mr.reply.text).toBe('सावित्री बाई यांचे बाळ, नवजात भेट दिवस 3 झाली. बरोबर आहे का?');
    expect(mr2.effects).toEqual([{ type: 'markHbncDone', childId: 'c_new', day: 3 }]);
    expect(mr2.reply.text).toBe('नोंद झाली. पुढची नवजात भेट 3 डिसेंबर.');
    const [en] = run(['Savitri Bai newborn visit done'], { ...withBaby(), lang: 'en' });
    expect(en.reply.text).toBe('Baby of Savitri Bai: newborn visit, day 3, done. Is that correct?');
  });

  it('nothing due: says so and saves nothing', () => {
    const [s1] = run(['Ishita ko teeka lag gaya']);
    expect(s1.reply.text).toBe('इशिता का अभी कोई टीका बाकी नहीं। अगला टीका 28 अप्रैल।');
    expect(s1.effects).toEqual([]);
    expect(s1.state.mode).toBe('idle');
  });
});
