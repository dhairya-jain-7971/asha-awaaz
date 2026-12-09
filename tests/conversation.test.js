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
    expect(s1.reply.text).toBe('सुनीता देवी, सातवां महीना, BP 140 बटा 90, पैर में सूजन। सही है?');
    expect(s1.effects).toEqual([]); // nothing saved yet
    expect(s1.state.mode).toBe('awaiting_confirmation');

    expect(s2.effects[0].type).toBe('saveVisit');
    expect(s2.reply.text).toBe('BP ज़्यादा है। इसे हाई-रिस्क में डालूँ?');
    expect(s2.reply.saved).toBe(true);
    expect(s2.state.mode).toBe('awaiting_risk_confirmation');

    expect(s3.effects[0]).toMatchObject({ type: 'markHighRisk', patientId: 'p01' });
    expect(s3.reply.text).toContain('ANM को बताना ज़रूरी है');
    expect(s3.reply.risk).toBe(true);
  });

  it('speaks numbers digit by digit', () => {
    const [s1] = run(['Sunita Devi, 7th month, BP 140/90']);
    expect(s1.reply.speech).toContain('BP एक चार शून्य बटा नौ शून्य');
  });

  it('"nahi" without data does not save and asks what to change', () => {
    const [, s2] = run(['Sunita Devi, 7th month, BP 140/90', 'nahi']);
    expect(s2.effects).toEqual([]);
    expect(s2.reply.text).toBe('क्या बदलना है, दीदी?');
  });

  it('asks one short question when the name is missing', () => {
    const [s1, s2] = run(['BP 120/80, 6th month', 'Radha Sharma']);
    expect(s1.reply.text).toBe('किसकी विज़िट है?');
    expect(s1.state.field).toBe('name');
    expect(s2.reply.text).toBe('राधा शर्मा, छठा महीना, BP 120 बटा 80। सही है?');
  });

  it('asks for BP when missing and accepts "ek sau bees by assi"', () => {
    const [s1, s2] = run(['Rekha Kumari ki visit', 'ek sau bees by assi']);
    expect(s1.reply.text).toBe('BP कितना है?');
    expect(s2.reply.text).toContain('BP 120 बटा 80');
  });

  it('normal BP saves without risk question', () => {
    const [, s2] = run(['Rekha Kumari, 5 mahina, BP 118/76', 'haan']);
    expect(s2.reply.text).toBe('सेव हो गया, दीदी।');
    expect(s2.state.mode).toBe('idle');
  });

  it('does not re-ask high-risk for an already high-risk patient', () => {
    const [, s2] = run(['Meena Kumari, BP 150/100', 'haan']);
    expect(s2.reply.text).toContain('पहले से हाई-रिस्क');
    expect(s2.effects.map((e) => e.type)).toEqual(['saveVisit']);
  });

  it('replies in Marathi and English too', () => {
    const [mr] = run(['Sunita Devi, 7th month, BP 140/90'], ctx({ lang: 'mr' }));
    expect(mr.reply.text).toBe('सुनीता देवी, सातवा महिना, BP 140 बाय 90. बरोबर आहे का?');
    const [en] = run(['Sunita Devi, 7th month, BP 140/90'], ctx({ lang: 'en' }));
    expect(en.reply.text).toBe('Sunita Devi, seventh month, BP 140 over 90. Is that correct?');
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
    expect(s2.reply.text).toBe('सुनीता देवी, सातवां महीना, BP 130 बटा 90, पैर में सूजन। सही है?');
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
    expect(s1.reply.text).toBe('नाम सुनीता देवी? सही है?');
  });

  it('then confirms BP separately, never guessing silently', () => {
    const [, s2, s3] = run([{ text: 'Suneeta debi saat mahina bp ek sau chalis by nabbe', confidence: 0.4 }, 'haan', 'haan']);
    expect(s2.reply.text).toBe('BP 140 बटा 90? सही है?');
    expect(s3.reply.text).toBe('सातवां महीना? सही है?');
  });

  it('a garbled name with good audio still asks to confirm', () => {
    const [s1] = run(['Sunta, BP 120/80, 7 mahina']);
    expect(s1.reply.text).toBe('नाम सुनीता देवी? सही है?');
  });

  it('an unknown name is confirmed as a new patient', () => {
    const [s1, s2, s3] = run(['Farida Khatoon, 4 mahina, BP 110/70', 'haan', 'haan']);
    expect(s1.reply.text).toBe('नया नाम Farida Khatoon। सही है?');
    expect(s2.reply.text).toBe('Farida Khatoon, चौथा महीना, BP 110 बटा 70। सही है?');
    expect(s3.effects.map((e) => e.type)).toEqual(['addPatient', 'saveVisit']);
  });

  it('nothing heard -> "सुनाई नहीं दिया, दोबारा बोलिए।"', () => {
    const [s1] = run([{ text: '', confidence: 0 }]);
    expect(s1.reply.text).toBe('सुनाई नहीं दिया, दोबारा बोलिए।');
  });

  it('after two failed attempts shows the BP number pad', () => {
    const steps = run(['Rekha Kumari ki visit', 'kuch bhi', 'pata nahi']);
    expect(steps[1].fallback).toBe(null);
    expect(steps[2].fallback).toBe('bp');
    expect(steps[2].reply.text).toBe('बटन से चुनिए, दीदी। BP कितना है?');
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
    expect(s1.reply.text).toBe('टीका बाकी: आरव, प्रिया, रोहन, अंजली, कबीर। और सुनेंगी?');
    expect(s2.reply.text).toBe('टीका बाकी: स्नेहा।');
  });

  it('answers last visit', () => {
    const [s1] = run(['Sunita Devi ki last visit kab thi?']);
    expect(s1.reply.text).toBe('सुनीता देवी की आखिरी विज़िट 17 नवंबर हुई थी।');
  });

  it('creates a reminder after confirmation, with SMS text', () => {
    const [s1, s2] = run(['Kal Rekha ko yaad dila dena, ANC checkup hai.', 'haan']);
    expect(s1.reply.text).toBe('रेखा कुमारी, कल, ANC चेकअप। सही है?');
    expect(s1.effects).toEqual([]);
    const eff = s2.effects[0];
    expect(eff.type).toBe('saveReminder');
    expect(eff.reminder.date).toBe('2026-11-30');
    expect(eff.reminder.sms).toContain('रेखा जी');
  });

  it('a new full sentence during confirmation replaces the draft', () => {
    const [, s2] = run(['Rekha Kumari, 5 mahina, BP 118/76, sir dard hai', 'Sunita Devi, 7th month, BP 140/90']);
    expect(s2.state.draft).toMatchObject({ name: 'Sunita Devi', month: 7, symptoms: [] });
  });

  it('Noise-test chip phrase asks to confirm instead of guessing', () => {
    const [s1] = run([{ text: 'umm suneta debi… saat mahina… bp ek sau chalis by… nabbe', confidence: 0.38 }]);
    expect(s1.reply.text).toBe('नाम सुनीता देवी? सही है?');
    expect(s1.state.draft.bp).toEqual({ systolic: 140, diastolic: 90 });
  });

  it('builds the monthly report', () => {
    const [s1] = run(['Is mahine ki report bana do']);
    expect(s1.effects[0].type).toBe('showReport');
    expect(s1.reply.text).toMatch(/^इस महीने \d+ विज़िट, 3 हाई-रिस्क, \d+ टीके बाकी।$/);
    expect(s1.reply.text.split(/\s+/).length).toBeLessThan(12);
  });
});

describe('BP rising since the last visit', () => {
  it('Rekha 118/76 -> 134/86: saved, told it is rising, not asked to mark high-risk', () => {
    const [s1, s2] = run(['रेखा कुमारी, पाँचवां महीना, BP 134/86', 'हाँ']);
    expect(s1.state.mode).toBe('awaiting_confirmation');
    expect(s2.effects.map((e) => e.type)).toEqual(['saveVisit']);
    expect(s2.effects[0].visit).toMatchObject({ flagged: true, bpRising: { from: { systolic: 118, diastolic: 76 } } });
    expect(s2.reply.text).toBe('सेव हो गया। पिछली बार BP 118 बटा 76 था, अब BP 134 बटा 86। BP बढ़ रहा है, ANM को बताइए।');
    expect(s2.reply).toMatchObject({ saved: true, watch: true });
    expect(s2.state.mode).toBe('idle');
  });

  it('a small change is just saved', () => {
    const [, s2] = run(['रेखा कुमारी, पाँचवां महीना, BP 122/78', 'हाँ']);
    expect(s2.reply.text).toBe('सेव हो गया, दीदी।');
    expect(s2.effects[0].visit.bpRising).toBeUndefined();
  });

  it('a new patient has no previous BP to compare', () => {
    const [, s2] = run(['Khatoon Bano, 5th month, BP 134/86', 'haan', 'haan']);
    expect(s2.reply.text).not.toContain('बढ़ रहा');
  });
});
