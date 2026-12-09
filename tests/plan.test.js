// Today's plan: "आज किसके घर जाना है?" – who to visit, most urgent first.
import { describe, it, expect } from 'vitest';
import { todayPlan } from '../src/lib/plan.js';
import { handleInput, initialState } from '../src/lib/conversation.js';
import { detectIntent } from '../src/lib/intents.js';
import { buildSeed } from '../src/data/seed.js';

const today = new Date(2026, 10, 29);
const seed = buildSeed(today);
const ctx = (over = {}) => ({ lang: 'hi', ...seed, today, makeId: (p) => `${p}_x`, ...over });

describe('todayPlan', () => {
  it('lists high-risk first, then near delivery, then overdue / due-today vaccines', () => {
    const plan = todayPlan({ ...seed, today });
    expect(plan.map((x) => x.name)).toEqual(['Meena Kumari', 'Nirmala Jadhav', 'Priyanka Singh', 'Savitri Bai', 'Aarav', 'Rohan', 'Priya']);
    // Rohan: underweight for his age at the last weighing (seed data)
    expect(plan.find((x) => x.name === 'Rohan').reasons).toEqual([{ type: 'underweight', weight: 4.6 }]);
    expect(plan.find((x) => x.name === 'Nirmala Jadhav').reasons.map((r) => r.type)).toEqual(['high_risk', 'near_delivery']);
    expect(plan.find((x) => x.name === 'Aarav')).toMatchObject({ kind: 'child', motherName: 'Pinki Devi', reasons: [{ type: 'vaccine_late', days: 2 }] });
    expect(plan.find((x) => x.name === 'Priya').reasons[0].type).toBe('vaccine_today');
  });

  it('one entry per person, even with several reasons', () => {
    const plan = todayPlan({ ...seed, today });
    expect(new Set(plan.map((x) => x.personId)).size).toBe(plan.length);
  });

  it('adds ANC that is late or due today, and reminders set for today', () => {
    const patients = seed.patients.map((p) => (p.id === 'p02' ? { ...p, nextANC: '2026-11-26' } : p.id === 'p03' ? { ...p, nextANC: '2026-11-29' } : p));
    const reminders = [{ id: 'r1', personId: 'p08', name: 'Geeta Devi', date: '2026-11-29', purpose: 'medicine' }, { id: 'r2', personId: 'p09', name: 'Lakshmi Pawar', date: '2026-11-30', purpose: 'anc' }];
    const plan = todayPlan({ ...seed, patients, reminders, today });
    expect(plan.find((x) => x.personId === 'p02').reasons).toEqual([{ type: 'anc_late', days: 3 }]);
    expect(plan.find((x) => x.personId === 'p03').reasons).toEqual([{ type: 'anc_today' }]);
    expect(plan.find((x) => x.personId === 'p08').reasons).toEqual([{ type: 'reminder', purpose: 'medicine' }]);
    expect(plan.find((x) => x.personId === 'p09')).toBeUndefined();
    // overdue ANC ranks above vaccines due today, below near delivery
    const order = plan.map((x) => x.personId);
    expect(order.indexOf('p02')).toBeGreaterThan(order.indexOf('p07'));
    expect(order.indexOf('p02')).toBeLessThan(order.indexOf('c01'));
  });

  it('given vaccines and future dates are not on the plan', () => {
    const plan = todayPlan({ ...seed, today });
    const rohan = plan.find((x) => x.personId === 'c03');
    expect(rohan.reasons.some((r) => r.type.startsWith('vaccine'))).toBe(false); // his vaccine is due tomorrow
  });

  it('empty village -> empty plan', () => {
    expect(todayPlan({ today })).toEqual([]);
  });
});

describe('asking for the plan by voice', () => {
  it.each([
    'आज किसके घर जाना है?', 'आज का प्लान बताओ', 'aaj kiske ghar jana hai',
    'आज कोणाच्या घरी जायचे आहे?', 'आजची यादी सांगा',
    'Whom should I visit today?', "Today's plan",
  ])('"%s" -> ask_today_plan', (text) => {
    expect(detectIntent(text).intent).toBe('ask_today_plan');
  });

  it('a visit with a BP is still a visit, not a plan question', () => {
    expect(detectIntent('Sunita visit today BP 120/80').intent).toBe('log_visit');
  });

  it('reads 5 names with the total, then the rest after "haan"', () => {
    const r1 = handleInput(initialState(), { text: 'आज किसके घर जाना है?' }, ctx());
    expect(r1.reply.text).toBe('आज 7 घर जाना है। मीना कुमारी, निर्मला जाधव, प्रियंका सिंह, सावित्री बाई, आरव। और सुनेंगी?');
    expect(r1.effects[0]).toMatchObject({ type: 'showPlan' });
    expect(r1.state.mode).toBe('awaiting_more');
    const r2 = handleInput(r1.state, { text: 'हाँ' }, ctx());
    expect(r2.reply.text).toBe('रोहन, प्रिया।');
    expect(r2.state.mode).toBe('idle');
  });

  it('English and Marathi replies', () => {
    expect(handleInput(initialState(), { text: 'Whom should I visit today?' }, ctx({ lang: 'en' })).reply.text)
      .toBe('7 home visits today. Meena Kumari, Nirmala Jadhav, Priyanka Singh, Savitri Bai, Aarav. Hear more?');
    expect(handleInput(initialState(), { action: 'today_plan' }, ctx({ lang: 'mr' })).reply.text)
      .toMatch(/^आज 7 घरी भेट द्यायची आहे\. /);
  });

  it('nothing urgent -> says so', () => {
    const r = handleInput(initialState(), { action: 'today_plan' }, ctx({ patients: [], children: [] }));
    expect(r.reply.text).toBe('आज कोई ज़रूरी विज़िट नहीं, दीदी।');
    expect(r.state.mode).toBe('idle');
  });
});
