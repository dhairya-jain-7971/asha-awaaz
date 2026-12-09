// Due date from the last period (LMP), and the mother's check-ups after
// delivery (PNC).
import { describe, it, expect } from 'vitest';
import { parseLMP, eddFromLMP, monthFromLMP, weeksFromLMP, withCurrentMonth } from '../src/lib/lmp.js';
import { parseVisit } from '../src/lib/parse.js';
import { detectIntent } from '../src/lib/intents.js';
import { handleInput, initialState } from '../src/lib/conversation.js';
import { buildPnc, pendingPnc, markPncDone } from '../src/lib/newborn.js';
import { todayPlan } from '../src/lib/plan.js';
import { parseSymptoms } from '../src/lib/parse.js';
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

describe('LMP -> due date and month', () => {
  it.each([
    ['आखिरी माहवारी 10 जून', '2026-06-10'],
    ['LMP 10 June', '2026-06-10'],
    ['last period June 10', '2026-06-10'],
    ['शेवटची पाळी 10 जून', '2026-06-10'],
    ['aakhri mahwari 5 farvari', '2026-02-05'],
  ])('%s -> %s', (text, iso) => {
    expect(parseLMP(text, today)).toBe(iso);
  });

  it('a date later in the year means last year', () => {
    expect(parseLMP('आखिरी माहवारी 20 दिसंबर', new Date(2027, 0, 10))).toBe('2026-12-20');
  });

  it('needs the period words, and rejects dates too far back', () => {
    expect(parseLMP('10 जून', today)).toBe(null);
    expect(parseLMP('आखिरी माहवारी 31 जून', today)).toBe(null);
    expect(parseLMP('आखिरी माहवारी 1 जनवरी', today)).toBe(null); // 332 days ago
  });

  it('EDD = LMP + 280 days; month and weeks from the LMP', () => {
    expect(eddFromLMP('2026-06-10')).toBe('2027-03-17');
    expect(weeksFromLMP('2026-06-10', today)).toBe(24);
    expect(monthFromLMP('2026-06-10', today)).toBe(6);
    expect(monthFromLMP('2026-11-20', today)).toBe(1);
    expect(monthFromLMP('2026-02-10', today)).toBe(9);
  });

  it('the month moves on by itself', () => {
    const p = { id: 'x', pregnancyMonth: 5, lmp: '2026-06-10' };
    expect(withCurrentMonth(p, today).pregnancyMonth).toBe(6);
    expect(withCurrentMonth(p, new Date(2027, 0, 15)).pregnancyMonth).toBe(8);
    expect(withCurrentMonth({ ...p, delivered: true }, today).pregnancyMonth).toBe(5);
  });

  it('a visit with the LMP fills the month and reads back the due date', () => {
    expect(detectIntent('Radha Sharma, aakhri mahwari 10 June').intent).toBe('log_visit');
    expect(parseVisit('राधा शर्मा, BP 118/76, आखिरी माहवारी 10 जून', { patients: seed.patients, today })).toMatchObject({ lmp: '2026-06-10', month: null });
    const [s1, s2] = run(['राधा शर्मा, BP 118/76, आखिरी माहवारी 10 जून', 'हाँ']);
    expect(s1.reply.text).toBe('राधा शर्मा, छठा महीना, BP 118 बटा 76, आखिरी माहवारी 10 जून, डिलीवरी की तारीख 17 मार्च। सही है?');
    expect(s2.effects[0].visit).toMatchObject({ lmp: '2026-06-10', month: 6 });
  });

  it('English and Marathi readback', () => {
    const [en] = run(['Radha Sharma, BP 118/76, last period 10 June'], ctx({ lang: 'en' }));
    expect(en.reply.text).toBe('Radha Sharma, sixth month, BP 118 over 76, last period 10 Jun, due date 17 Mar. Is that correct?');
    const [mr] = run(['राधा शर्मा, BP 118/76, शेवटची पाळी 10 जून'], ctx({ lang: 'mr' }));
    expect(mr.reply.text).toContain('शेवटची पाळी 10 जून, प्रसूतीची तारीख 17 मार्च');
  });

  it('a new LMP in a correction changes the month', () => {
    const [, s2] = run(['Radha Sharma, BP 118/76, aakhri mahwari 10 June', 'nahi, aakhri mahwari 10 August']);
    expect(s2.state.draft).toMatchObject({ lmp: '2026-08-10', month: 4 });
  });
});

describe('PNC: mother\'s check-ups after delivery', () => {
  const deliveredOn = new Date(2026, 10, 27); // 2 days ago: the day-3 check is due today
  const savitri = { ...seed.patients.find((p) => p.name === 'Savitri Bai'), delivered: true, pnc: buildPnc(deliveredOn) };
  const patients = seed.patients.map((p) => (p.id === savitri.id ? savitri : p));

  it('same days as the newborn visits', () => {
    expect(savitri.pnc.map((x) => x.day)).toEqual([1, 3, 7, 14, 21, 28, 42]);
    expect(pendingPnc(savitri, today)).toMatchObject({ day: 3, due: '2026-11-29' });
    const done = markPncDone(savitri, 3, today);
    expect(pendingPnc(done, today)).toBe(null);
  });

  it('a birth schedules the PNC checks', () => {
    const steps = run(['सावित्री बाई को बेटा हुआ, वज़न 2.8 किलो', 'हाँ']);
    expect(steps[1].effects[0].pnc).toHaveLength(7);
    expect(steps[1].effects[0].pnc[0]).toEqual({ day: 1, due: '2026-11-29', done: false });
  });

  it('is on today\'s plan, and off once done', () => {
    const plan = todayPlan({ ...seed, patients, today });
    expect(plan.find((x) => x.personId === savitri.id).reasons).toEqual([{ type: 'pnc_today', day: 3 }]);
    const after = todayPlan({ ...seed, patients: patients.map((p) => (p.id === savitri.id ? markPncDone(p, 3, today) : p)), today });
    expect(after.find((x) => x.personId === savitri.id)).toBeUndefined();
  });

  it('a visit for a delivered mother is her PNC check: no month asked, marked done', () => {
    const [s1, s2] = run(['सावित्री बाई, BP 120/80', 'हाँ'], ctx({ patients }));
    expect(s1.reply.text).toBe('सावित्री बाई, प्रसव के बाद जाँच, BP 120 बटा 80। सही है?');
    expect(s2.effects.map((e) => e.type)).toEqual(['saveVisit', 'markPncDone']);
    expect(s2.effects[0].visit).toMatchObject({ postnatal: true, month: null, pncDay: 3 });
    expect(s2.effects[1]).toEqual({ type: 'markPncDone', patientId: savitri.id, day: 3 });
  });

  it('danger signs after delivery: fever, heavy bleeding, foul-smelling discharge', () => {
    expect(parseSymptoms('बदबूदार पानी आ रहा है')).toEqual(['foul_discharge']);
    expect(parseSymptoms('smelly discharge and fever')).toEqual(['fever', 'foul_discharge']);
    const [, s2] = run(['सावित्री बाई, BP 120/80, बुखार है', 'हाँ'], ctx({ patients }));
    expect(s2.reply.text).toBe('बुखार है। इसे हाई-रिस्क में डालूँ?');
  });

  it('"PNC ho gayi" by voice', () => {
    expect(detectIntent('सावित्री बाई की प्रसव के बाद जाँच हो गई').intent).toBe('mark_done');
    const [s1, s2] = run(['Savitri Bai ki PNC ho gayi', 'haan'], ctx({ patients }));
    expect(s1.reply.text).toBe('सावित्री बाई, प्रसव के बाद जाँच दिन 3 हो गई। सही है?');
    expect(s2.effects).toEqual([{ type: 'markPncDone', patientId: savitri.id, day: 3 }]);
    expect(s2.reply.text).toBe('दर्ज हो गया। अगली जाँच 3 दिसंबर।');
  });
});
