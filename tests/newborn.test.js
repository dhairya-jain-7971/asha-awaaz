// Births and newborn home visits: "सावित्री बाई को बेटा हुआ, वज़न 2.3 किलो".
import { describe, it, expect } from 'vitest';
import { parseWeight, parseSex, parseBirth, buildNewborn, markHbncDone, HBNC_DAYS } from '../src/lib/newborn.js';
import { handleInput, initialState, fallbackFor } from '../src/lib/conversation.js';
import { detectIntent } from '../src/lib/intents.js';
import { todayPlan } from '../src/lib/plan.js';
import { buildReport, reportToCSV, dueVaccinations } from '../src/lib/records.js';
import { patientStatus, isNearDelivery, filterRoster } from '../src/lib/roster.js';
import { localName, speakable, demoChips } from '../src/lib/i18n.js';
import { buildSeed } from '../src/data/seed.js';

const today = new Date(2026, 10, 29);
const seed = buildSeed(today);
let n = 0;
const ctx = (over = {}) => ({ lang: 'hi', ...seed, today, makeId: (p) => `${p}_${++n}`, ...over });
function run(steps, c = ctx()) {
  let state = initialState();
  return steps.map((s) => {
    const r = handleInput(state, typeof s === 'string' ? { text: s, confidence: 0.95 } : s, c);
    state = r.state;
    return r;
  });
}

describe('parseWeight', () => {
  it.each([
    ['वज़न 2.3 किलो', 2.3], ['weight 2.5 kg', 2.5], ['3 kg', 3], ['ढाई किलो', 2.5], ['अडीच किलो', 2.5], ['डेढ़ किलो', 1.5],
    ['दो किलो तीन सौ ग्राम', 2.3], ['2 kilo 800 gram', 2.8], ['2300 ग्राम', 2.3], ['साढ़े तीन किलो', 3.5], ['सवा दो किलो', 2.25],
  ])('"%s" -> %s kg', (text, kg) => {
    expect(parseWeight(text)).toBe(kg);
  });

  it('a bare number only counts when the weight was asked', () => {
    expect(parseWeight('2.8')).toBeNull();
    expect(parseWeight('2.8', { lenient: true })).toBe(2.8);
    expect(parseWeight('2800', { lenient: true })).toBe(2.8);
    expect(parseWeight('ढाई', { lenient: true })).toBe(2.5);
  });

  it('impossible weights are rejected', () => {
    expect(parseWeight('25 kg')).toBeNull();
    expect(parseWeight('0.2 kg')).toBeNull();
  });
});

describe('parseBirth / parseSex', () => {
  it.each([['बेटा', 'boy'], ['बेटी', 'girl'], ['मुलगा', 'boy'], ['मुलगी', 'girl'], ['baby boy', 'boy'], ['a girl', 'girl'], ['लड़का', 'boy'], ['लड़की', 'girl']])('%s -> %s', (t, sex) => {
    expect(parseSex(t)).toBe(sex);
  });

  it.each(['hi', 'mr', 'en'])('demo chip in %s: Savitri Bai, boy, 2.3 kg', (lang) => {
    const chip = demoChips(lang).find((c) => c.id === 'birth');
    expect(detectIntent(chip.text).intent).toBe('record_birth');
    expect(parseBirth(chip.text, { patients: seed.patients })).toEqual({ motherName: 'Savitri Bai', motherId: 'p07', sex: 'boy', weight: 2.3 });
  });

  it.each(['सुनीता की डिलीवरी हो गई', 'सुनीताला मुलगी झाली', 'Sunita gave birth to a girl', 'बच्चा हुआ'])('"%s" -> record_birth', (t) => {
    expect(detectIntent(t).intent).toBe('record_birth');
  });
});

describe('birth conversation', () => {
  it('reads back, saves only after yes, flags low birth weight for the ANM', () => {
    const [s1, s2] = run(['सावित्री बाई को बेटा हुआ, वज़न 2.3 किलो', 'हाँ']);
    expect(s1.reply.text).toBe('सावित्री बाई, बेटा, वज़न 2.3 किलो। सही है?');
    expect(s1.reply.speech).toContain('दो दशमलव तीन किलो');
    expect(s1.effects).toEqual([]);
    expect(s1.state.mode).toBe('awaiting_birth_confirmation');
    expect(fallbackFor(s1.state)).toBe('yesno');
    expect(s2.effects[0]).toMatchObject({ type: 'recordBirth', motherId: 'p07' });
    expect(s2.effects[0].child).toMatchObject({ name: 'Baby of Savitri Bai', sex: 'boy', birthWeight: 2.3, lowBirthWeight: true, dob: '2026-11-29' });
    expect(s2.reply).toMatchObject({ saved: true, risk: true });
    expect(s2.reply.text).toContain('ANM को बताना ज़रूरी है');
  });

  it('normal weight: congratulations, no risk flag', () => {
    const [, s2] = run(['Savitri Bai had a baby girl, weight 3 kg', 'yes'], ctx({ lang: 'en' }));
    expect(s2.effects[0].child.lowBirthWeight).toBe(false);
    expect(s2.reply.text).toBe('Congratulations! The baby is registered. Vaccine and home-visit dates are set.');
    expect(s2.reply.risk).toBeUndefined();
  });

  it('asks for whatever is missing: mother, then boy/girl, then weight', () => {
    const [s1, s2, s3, s4] = run(['डिलीवरी हो गई', 'निर्मला', 'बेटी', '2.8']);
    expect(s1.reply.text).toBe('किसकी डिलीवरी हुई है?');
    expect(s2.reply.text).toBe('बेटा या बेटी?');
    expect(s3.reply.text).toBe('बच्चे का वज़न कितना है?');
    expect(s4.reply.text).toBe('निर्मला जाधव, बेटी, वज़न 2.8 किलो। सही है?');
  });

  it('after two misses the tap-buttons for boy/girl and weight appear', () => {
    const [, , s3] = run(['सावित्री बाई की डिलीवरी हो गई', 'अं', 'अं']);
    expect(s3.state.field).toBe('sex');
    expect(fallbackFor(s3.state)).toBe('sex');
  });

  it('"No, 2.6" changes only the weight', () => {
    const [, s2] = run(['सावित्री बाई को बेटा हुआ, वज़न 2.3 किलो', 'नहीं, 2.6']);
    expect(s2.state.birth).toMatchObject({ motherId: 'p07', sex: 'boy', weight: 2.6 });
  });

  it('cancel works', () => {
    const [, s2] = run(['सावित्री बाई को बेटा हुआ, वज़न 2.3 किलो', 'रद्द करो']);
    expect(s2.state.mode).toBe('idle');
    expect(s2.effects).toEqual([]);
  });
});

describe('newborn record, HBNC and the rest of the app', () => {
  const mother = seed.patients.find((p) => p.id === 'p07');
  const baby = buildNewborn({ id: 'c_new', mother, sex: 'boy', weight: 2.3, today });
  const after = {
    ...seed,
    patients: seed.patients.map((p) => (p.id === 'p07' ? { ...p, delivered: true, deliveredOn: '2026-11-29', nextANC: null } : p)),
    children: [...seed.children, baby],
  };

  it('HBNC visits on days 1, 3, 7, 14, 21, 28, 42 and the birth vaccines today', () => {
    expect(baby.hbnc.map((h) => h.day)).toEqual(HBNC_DAYS);
    expect(baby.hbnc.slice(0, 3).map((h) => h.due)).toEqual(['2026-11-29', '2026-12-01', '2026-12-05']);
    expect(baby.vaccines[0]).toMatchObject({ name: 'BCG, OPV-0, Hep-B birth', due: '2026-11-29', given: false });
  });

  it('the baby is on today\'s plan with low birth weight and the day-1 visit; the mother is no longer "near delivery"', () => {
    const plan = todayPlan({ ...after, today });
    const item = plan.find((x) => x.personId === 'c_new');
    expect(item.reasons.map((r) => r.type)).toEqual(['low_birth_weight', 'hbnc_today', 'vaccine_today']);
    expect(plan.some((x) => x.personId === 'p07')).toBe(false);
    expect(plan.findIndex((x) => x.personId === 'c_new')).toBeLessThan(plan.findIndex((x) => x.personId === 'p13'));
  });

  it('marking the visit done takes it off the plan until the next one is due', () => {
    const done = markHbncDone(baby, 1, today);
    expect(done.hbnc[0]).toMatchObject({ done: true, doneOn: '2026-11-29' });
    const children = [...seed.children, { ...done, vaccines: done.vaccines.map((v) => ({ ...v, given: true })) }];
    expect(todayPlan({ ...after, children, today }).some((x) => x.personId === 'c_new')).toBe(false);
    const day3 = new Date(2026, 11, 1);
    expect(todayPlan({ ...after, children, today: day3 }).find((x) => x.personId === 'c_new').reasons).toContainEqual({ type: 'hbnc_today', day: 3 });
  });

  it('a missed visit is overtaken by the next one', () => {
    const day4 = new Date(2026, 11, 2);
    const reasons = todayPlan({ ...after, today: day4 }).find((x) => x.personId === 'c_new').reasons;
    expect(reasons).toContainEqual({ type: 'hbnc_late', day: 3, days: 1 });
    expect(reasons.some((r) => r.day === 1)).toBe(false);
  });

  it('delivered mothers: roster status, no 3rd-trimester filter, not near delivery', () => {
    const p = after.patients.find((x) => x.id === 'p07');
    expect(patientStatus(p)).toBe('delivered');
    expect(isNearDelivery(p)).toBe(false);
    expect(filterRoster(after.patients, { filter: 'third_trimester' }).some((x) => x.id === 'p07')).toBe(false);
  });

  it('newborn names in each language, and in the vaccine list', () => {
    expect(localName('hi', 'Baby of Savitri Bai')).toBe('सावित्री बाई का बच्चा');
    expect(localName('mr', 'Baby of Savitri Bai')).toBe('सावित्री बाई यांचे बाळ');
    expect(localName('en', 'Baby of Savitri Bai')).toBe('Baby of Savitri Bai');
    const due = dueVaccinations(after.children, today);
    const [s1] = run([{ action: 'ask_vaccines' }], ctx({ children: after.children }));
    expect(due.some((d) => d.childName === 'Baby of Savitri Bai')).toBe(true);
    expect(s1.reply.text).toContain('सावित्री बाई का बच्चा');
  });

  it('the monthly report counts births and low birth weight', () => {
    const report = buildReport({ ...after, today });
    expect(report).toMatchObject({ birthsCount: 1, lowBirthWeightCount: 1 });
    expect(reportToCSV(report)).toContain('Births this month,1');
  });

  it('a mother who has delivered is not matched again for a new birth', () => {
    expect(parseBirth('सावित्री बाई को बेटा हुआ', { patients: after.patients }).motherId).toBeNull();
  });

  it('decimals are spoken with a point word', () => {
    expect(speakable('en', '2.3 kg')).toBe('two point three kg');
    expect(speakable('mr', '2.3 किलो')).toBe('दोन दशांश तीन किलो');
  });
});
