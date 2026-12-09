// Child growth (weight-for-age, WHO) and medicine stock.
import { describe, it, expect } from 'vitest';
import { cutoffs, weightStatus, ageInMonths, addGrowth, underweightStatus } from '../src/lib/growth.js';
import { stockItem, stockQty, stockAction, applyStock, lowItems, initialStock } from '../src/lib/stock.js';
import { detectIntent } from '../src/lib/intents.js';
import { handleInput, initialState } from '../src/lib/conversation.js';
import { buildReport, reportToCSV } from '../src/lib/records.js';
import { stockLabel } from '../src/lib/i18n.js';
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

describe('weight-for-age (WHO, config/growth.json)', () => {
  it('cut-offs by age and sex, interpolated between table ages', () => {
    expect(cutoffs(0, 'boy')).toEqual({ minus2: 2.5, minus3: 2.1 });
    expect(cutoffs(12, 'girl')).toEqual({ minus2: 7.0, minus3: 6.3 });
    expect(cutoffs(13.5, 'boy').minus2).toBe(8);
    // unknown sex uses the girls' (lower) cut-offs
    expect(cutoffs(6)).toEqual(cutoffs(6, 'girl'));
  });

  it('normal / under / severe; none after 5 years', () => {
    const dob = '2026-05-29'; // 6 months old
    expect(ageInMonths(dob, today)).toBeCloseTo(6, 0);
    expect(weightStatus({ weight: 7.2, dob, sex: 'boy', today })).toBe('normal');
    expect(weightStatus({ weight: 6.0, dob, sex: 'boy', today })).toBe('under');
    expect(weightStatus({ weight: 5.5, dob, sex: 'boy', today })).toBe('severe');
    expect(weightStatus({ weight: 15, dob: '2020-01-01', sex: 'boy', today })).toBe(null);
  });

  it('one record per day, latest status counts', () => {
    const c = { id: 'c', dob: '2026-05-29', sex: 'boy', growth: [] };
    const a = addGrowth(c, { date: '2026-11-29', weight: 6.0, status: 'under' });
    const b = addGrowth(a, { date: '2026-11-29', weight: 7.2, status: 'normal' });
    expect(b.growth).toHaveLength(1);
    expect([underweightStatus(a), underweightStatus(b)]).toEqual(['under', null]);
  });
});

describe('child weight by voice', () => {
  it.each([
    'कबीर का वज़न 3.6 किलो', 'Kabir ka vajan 3.6 kilo', "Kabir's weight is 3.6 kg", 'कबीरचे वजन 3.6 किलो',
  ])('%s -> child_weight', (text) => {
    expect(detectIntent(text).intent).toBe('child_weight');
  });

  it('a mother\'s weight (or a birth) is not a child weight', () => {
    expect(detectIntent('Sunita Devi, vajan 52 kilo').intent).toBe('log_visit');
    expect(detectIntent('सावित्री बाई को बेटा हुआ, वज़न 2.3 किलो').intent).toBe('record_birth');
  });

  it('reads back with the age, then flags underweight', () => {
    const [s1, s2] = run(['कबीर का वज़न 3.6 किलो', 'हाँ']);
    expect(s1.reply.text).toBe('कबीर, 6 हफ़्ते, वज़न 3.6 किलो। सही है?');
    expect(s1.effects).toEqual([]);
    expect(s2.effects[0]).toMatchObject({ type: 'saveGrowth', childId: 'c05', entry: { date: '2026-11-29', weight: 3.6, status: 'under' } });
    expect(s2.reply.text).toBe('सेव हो गया। वज़न उम्र के हिसाब से कम है। ANM को बताइए।');
    expect(s2.reply.risk).toBe(true);
  });

  it('a normal weight just saves; "nahi, 4.4" corrects it', () => {
    const [, s2, s3] = run(['Kabir ka vajan 3.6 kilo', 'nahi, 4.4 kilo', 'haan']);
    expect(s2.state.growth.weight).toBe(4.4);
    expect(s3.reply.text).toBe('सेव हो गया। वज़न उम्र के हिसाब से ठीक है।');
  });

  it('a 12.5 kg toddler weight is read as 12.5', () => {
    const [s1] = run(['Sneha ka vajan 12.5 kilo']);
    expect(s1.state.growth).toMatchObject({ childId: 'c06', weight: 12.5 });
  });

  it('asks which child, by the mother\'s name too', () => {
    const [s1, s2] = run(['बच्चे का वज़न 4 किलो', 'नेहा गुप्ता का बच्चा']);
    expect(s1.reply.text).toBe('किस बच्चे का वज़न?');
    expect(s2.state.growth).toMatchObject({ childId: 'c05', weight: 4 });
  });
});

describe('medicine stock', () => {
  it.each([
    ['ORS 20', 'ors'], ['50 आयरन की गोली', 'ifa'], ['लाल गोली', 'ifa'], ['कंडोम', 'condom'], ['निरोध', 'condom'],
    ['माला एन', 'pill'], ['गर्भनिरोधक गोली', 'pill'], ['lohachya golya', 'ifa'], ['just goli', null],
  ])('%s -> %s', (text, item) => {
    expect(stockItem(text)).toBe(item);
  });

  it('every item label (tap button) is understood in every language', () => {
    for (const lang of ['hi', 'mr', 'en']) for (const item of ['ifa', 'ors', 'condom', 'pill']) expect(stockItem(stockLabel(lang, item))).toBe(item);
  });

  it.each([
    ['स्टॉक कितना है?', 'ask_stock'], ['ORS कितने बचे हैं?', 'ask_stock'], ['साठा किती शिल्लक आहे?', 'ask_stock'], ['How much stock is left?', 'ask_stock'],
    ['ANM से 50 ORS मिले', 'stock_in'], ['ANM कडून 50 ORS मिळाले', 'stock_in'], ['Received 50 ORS packets from the ANM', 'stock_in'],
    ['सुनीता को 2 ORS दिए', 'stock_out'], ['3 condom diye', 'stock_out'], ['gave 2 pill strips', 'stock_out'],
    // a visit with iron tablets stays a visit
    ['Rekha Kumari, BP 118/76, IFA 30 goli di', 'log_visit'],
  ])('%s -> %s', (text, intent) => {
    expect(detectIntent(text).intent).toBe(intent);
  });

  it('counts, low warnings, never below zero', () => {
    expect(stockQty('ANM से 50 ORS मिले')).toBe(50);
    const s = initialStock();
    expect(s).toEqual({ ifa: 150, ors: 8, condom: 24, pill: 5 });
    expect(lowItems(s)).toEqual(['ors']);
    expect(applyStock(s, 'ors', 50).ors).toBe(58);
    expect(applyStock(s, 'pill', -10).pill).toBe(0);
  });

  it('"stock kitna hai" lists everything and what is low', () => {
    const [s1] = run(['स्टॉक कितना है?']);
    expect(s1.reply.text).toBe('आयरन की गोली 150, ORS पैकेट 8, कंडोम 24, गर्भनिरोधक गोली के पत्ते 5। ORS पैकेट कम है, ANM से माँगिए।');
    expect(s1.effects).toEqual([{ type: 'showStock' }]);
  });

  it('received: confirmed, then saved with the new count', () => {
    const [s1, s2] = run(['ANM से 50 ORS मिले', 'हाँ']);
    expect(s1.reply.text).toBe('ORS पैकेट 50 मिले। सही है?');
    expect(s1.effects).toEqual([]);
    expect(s2.effects).toEqual([{ type: 'updateStock', item: 'ors', delta: 50 }]);
    expect(s2.reply.text).toBe('सेव हो गया। अब ORS पैकेट 58।');
  });

  it('given out: warns when it gets low; asks what and how many when missing', () => {
    const [, s2] = run(['2 ORS दिए', 'हाँ']);
    expect(s2.effects).toEqual([{ type: 'updateStock', item: 'ors', delta: -2 }]);
    expect(s2.reply.text).toBe('सेव हो गया। अब ORS पैकेट 6। स्टॉक कम है, ANM से माँगिए।');
    const [a, b, c] = run(['condom diye', '5', 'haan'], ctx({ lang: 'en' }));
    expect(a.reply.text).toBe('How many condoms?');
    expect(b.reply.text).toBe('5 condoms given out. Is that correct?');
    expect(c.effects[0]).toEqual({ type: 'updateStock', item: 'condom', delta: -5 });
  });

  it('after two misses on "which medicine", shows the medicine buttons', () => {
    const steps = run(['50 dawai mili', 'kuch', 'pata nahi']);
    expect(steps[0].reply.text).toBe('कौन सी दवा?');
    expect(steps[2].fallback).toBe('stock');
  });

  it('iron tablets given at a visit come off the stock', () => {
    const [, s2] = run(['Rekha Kumari, 5 mahina, BP 118/76, IFA 30 goli', 'haan']);
    expect(s2.effects.map((e) => e.type)).toEqual(['saveVisit', 'updateStock']);
    expect(s2.effects[1]).toEqual({ type: 'updateStock', item: 'ifa', delta: -30 });
  });

  it('the monthly CSV has the stock and the underweight children', () => {
    const csv = reportToCSV(buildReport({ ...seed, today }));
    expect(csv).toContain('Underweight children,1');
    expect(csv).toContain('Rohan,Kiran Maurya,2026-11-27,4.6,underweight');
    expect(csv).toContain('ORS packets,8,yes');
  });
});
