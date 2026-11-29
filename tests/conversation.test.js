import { describe, it, expect } from 'vitest';
import { handleInput, initialState } from '../src/lib/conversation.js';
import { buildSeed } from '../src/data/seed.js';

const today = new Date(2026, 10, 29);
const seed = buildSeed(today);
let n = 0;
const ctx = (over = {}) => ({ lang: 'hi', ...seed, today, makeId: (p) => `${p}_${++n}`, ...over });

/** Feed a list of utterances, return every step. */
function run(utterances, c = ctx()) {
  let state = initialState();
  const steps = [];
  for (const u of utterances) {
    const input = typeof u === 'string' ? { text: u, confidence: 0.95 } : u;
    const r = handleInput(state, input, c);
    steps.push(r);
    state = r.state;
  }
  return steps;
}

describe('log a visit', () => {
  it('reads back, saves only after "haan", then asks about high-risk', () => {
    const [s1, s2, s3] = run(['Sunita Devi, 7th month, BP 140/90, pair mein soojan hai.', 'haan', 'haan']);
    expect(s1.reply.text).toBe('Sunita Devi, saatwaan mahina, BP 140 by 90, pair mein soojan. Sahi hai?');
    expect(s1.effects).toEqual([]); // nothing saved yet
    expect(s1.state.mode).toBe('awaiting_confirmation');

    expect(s2.effects[0].type).toBe('saveVisit');
    expect(s2.reply.text).toBe('BP zyada hai. Isko high-risk mein daalun?');
    expect(s2.reply.saved).toBe(true);
    expect(s2.state.mode).toBe('awaiting_risk_confirmation');

    expect(s3.effects[0]).toMatchObject({ type: 'markHighRisk', patientId: 'p01' });
    expect(s3.reply.text).toContain('ANM ko batana zaroori hai');
    expect(s3.reply.risk).toBe(true);
  });

  it('speaks numbers digit by digit', () => {
    const [s1] = run(['Sunita Devi, 7th month, BP 140/90']);
    expect(s1.reply.speech).toContain('BP 1 4 0 by 9 0');
  });

  it('"nahi" without data does not save and asks what to change', () => {
    const [, s2] = run(['Sunita Devi, 7th month, BP 140/90', 'nahi']);
    expect(s2.effects).toEqual([]);
    expect(s2.reply.text).toBe('Kya badalna hai, didi?');
  });

  it('asks one short question when the name is missing', () => {
    const [s1, s2] = run(['BP 120/80, 6th month', 'Radha Sharma']);
    expect(s1.reply.text).toBe('Kiski visit hai?');
    expect(s1.state.field).toBe('name');
    expect(s2.reply.text).toBe('Radha Sharma, chhatha mahina, BP 120 by 80. Sahi hai?');
  });

  it('asks for BP when missing and accepts "ek sau bees by assi"', () => {
    const [s1, s2] = run(['Rekha Kumari ki visit', 'ek sau bees by assi']);
    expect(s1.reply.text).toBe('BP kitna hai?');
    expect(s2.reply.text).toContain('BP 120 by 80');
  });

  it('normal BP saves without risk question', () => {
    const [, s2] = run(['Rekha Kumari, 5 mahina, BP 118/76', 'haan']);
    expect(s2.reply.text).toBe('Save ho gaya, didi.');
    expect(s2.state.mode).toBe('idle');
  });

  it('does not re-ask high-risk for an already high-risk patient', () => {
    const [, s2] = run(['Meena Kumari, BP 150/100', 'haan']);
    expect(s2.reply.text).toContain('Pehle se high-risk');
    expect(s2.effects.map((e) => e.type)).toEqual(['saveVisit']);
  });

  it('replies in Marathi and English too', () => {
    const [mr] = run(['Sunita Devi, 7th month, BP 140/90'], ctx({ lang: 'mr' }));
    expect(mr.reply.text).toBe('Sunita Devi, satava mahina, BP 140 by 90. Barobar aahe?');
    const [en] = run(['Sunita Devi, 7th month, BP 140/90'], ctx({ lang: 'en' }));
    expect(en.reply.text).toBe('Sunita Devi, 7th month, BP 140 by 90. Correct?');
  });
});

describe('correction handling', () => {
  it('"nahi, 130" changes only the BP systolic value', () => {
    const [s1, s2] = run(['Sunita Devi, 7th month, BP 140/90, pair mein soojan hai.', 'nahi, 130']);
    const before = s1.state.draft;
    const after = s2.state.draft;
    expect(after.bp).toEqual({ systolic: 130, diastolic: 90 });
    expect(after.name).toBe(before.name);
    expect(after.month).toBe(before.month);
    expect(after.symptoms).toEqual(before.symptoms);
    expect(s2.reply.text).toBe('Sunita Devi, saatwaan mahina, BP 130 by 90, pair mein soojan. Sahi hai?');
    expect(s2.effects).toEqual([]);
  });

  it('"nahi, aathwan mahina" changes only the month', () => {
    const [, s2] = run(['Sunita Devi, 7th month, BP 140/90', 'nahi, aathwan mahina']);
    expect(s2.state.draft.month).toBe(8);
    expect(s2.state.draft.bp).toEqual({ systolic: 140, diastolic: 90 });
  });

  it('"nahi, BP 130 by 85" replaces the whole BP', () => {
    const [, s2] = run(['Sunita Devi, 7th month, BP 140/90', 'nahi, BP 130 by 85']);
    expect(s2.state.draft.bp).toEqual({ systolic: 130, diastolic: 85 });
  });
});

describe('low-confidence and failure behaviour', () => {
  it('reads back ONLY the uncertain name and asks to confirm', () => {
    const [s1] = run([{ text: 'Suneeta debi saat mahina bp ek sau chalis by nabbe', confidence: 0.4 }]);
    expect(s1.state.mode).toBe('awaiting_field_confirmation');
    expect(s1.state.field).toBe('name');
    expect(s1.reply.text).toBe('Naam Sunita Devi? Sahi hai?');
  });

  it('then confirms BP separately, never guessing silently', () => {
    const [, s2, s3] = run([{ text: 'Suneeta debi saat mahina bp ek sau chalis by nabbe', confidence: 0.4 }, 'haan', 'haan']);
    expect(s2.reply.text).toBe('BP 140 by 90? Sahi hai?');
    expect(s3.reply.text).toBe('saatwaan mahina? Sahi hai?');
  });

  it('a garbled name with good audio still asks to confirm', () => {
    const [s1] = run(['Sunta, BP 120/80, 7 mahina']);
    expect(s1.reply.text).toBe('Naam Sunita Devi? Sahi hai?');
  });

  it('an unknown name is confirmed as a new patient', () => {
    const [s1, s2, s3] = run(['Farida Khatoon, 4 mahina, BP 110/70', 'haan', 'haan']);
    expect(s1.reply.text).toBe('Naya naam Farida Khatoon. Sahi hai?');
    expect(s2.reply.text).toBe('Farida Khatoon, chautha mahina, BP 110 by 70. Sahi hai?');
    expect(s3.effects.map((e) => e.type)).toEqual(['addPatient', 'saveVisit']);
  });

  it('nothing heard -> "Sunai nahi diya, dobara bolo."', () => {
    const [s1] = run([{ text: '', confidence: 0 }]);
    expect(s1.reply.text).toBe('Sunai nahi diya, dobara bolo.');
  });

  it('after two failed attempts shows the BP number pad', () => {
    const steps = run(['Rekha Kumari ki visit', 'kuch bhi', 'pata nahi']);
    expect(steps[1].fallback).toBe(null);
    expect(steps[2].fallback).toBe('bp');
    expect(steps[2].reply.text).toBe('Button se chuno, didi. BP kitna hai?');
  });

  it('after two failed attempts on the name shows the name list', () => {
    const steps = run(['BP 120/80', '', '']);
    expect(steps[2].fallback).toBe('name');
  });

  it('cancel clears everything', () => {
    const [, s2] = run(['Sunita Devi, 7th month, BP 140/90', 'cancel']);
    expect(s2.state.mode).toBe('idle');
    expect(s2.effects).toEqual([]);
  });

  it('"dobara bolo" repeats the last reply', () => {
    const [s1, s2] = run(['Sunita Devi, 7th month, BP 140/90', 'dobara bolo']);
    expect(s2.reply.text).toBe(s1.reply.text);
    expect(s2.state.mode).toBe('awaiting_confirmation');
  });
});

describe('ask, remind, report', () => {
  it('lists up to 5 children with vaccines due and offers more', () => {
    const [s1, s2] = run(['Aaj kiska teeka baaki hai?', 'haan']);
    expect(s1.reply.text).toBe('Teeka baaki: Aarav, Priya, Rohan, Anjali, Kabir. Aur sunoge?');
    expect(s2.reply.text).toBe('Teeka baaki: Sneha.');
  });

  it('answers last visit', () => {
    const [s1] = run(['Sunita Devi ki last visit kab thi?']);
    expect(s1.reply.text).toBe('Sunita Devi ki last visit 17 Nov hui thi.');
  });

  it('creates a reminder after confirmation, with SMS text', () => {
    const [s1, s2] = run(['Kal Rekha ko yaad dila dena, ANC checkup hai.', 'haan']);
    expect(s1.reply.text).toBe('Rekha Kumari, kal, ANC checkup. Sahi hai?');
    expect(s1.effects).toEqual([]);
    const eff = s2.effects[0];
    expect(eff.type).toBe('saveReminder');
    expect(eff.reminder.date).toBe('2026-11-30');
    expect(eff.reminder.sms).toContain('Rekha ji');
  });

  it('a new full sentence during confirmation replaces the draft', () => {
    const [, s2] = run(['Rekha Kumari, 5 mahina, BP 118/76, sir dard hai', 'Sunita Devi, 7th month, BP 140/90']);
    expect(s2.state.draft).toMatchObject({ name: 'Sunita Devi', month: 7, symptoms: [] });
  });

  it('Noise-test chip phrase asks to confirm instead of guessing', () => {
    const [s1] = run([{ text: 'umm suneta debi… saat mahina… bp ek sau chalis by… nabbe', confidence: 0.38 }]);
    expect(s1.reply.text).toBe('Naam Sunita Devi? Sahi hai?');
    expect(s1.state.draft.bp).toEqual({ systolic: 140, diastolic: 90 });
  });

  it('builds the monthly report', () => {
    const [s1] = run(['Is mahine ki report bana do']);
    expect(s1.effects[0].type).toBe('showReport');
    expect(s1.reply.text).toMatch(/^Is mahine \d+ visit, 3 high-risk, \d+ teeke baaki\.$/);
    expect(s1.reply.text.split(/\s+/).length).toBeLessThan(12);
  });
});
