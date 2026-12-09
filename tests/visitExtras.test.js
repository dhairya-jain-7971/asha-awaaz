// Hb, mother's weight and iron (IFA) tablets in a visit, and the new danger
// signs (fits, blurred vision, fever). Flags for the ANM only, never a diagnosis.
import { describe, it, expect } from 'vitest';
import { parseMeasures, parseVisit, parseSymptoms, parseCorrection } from '../src/lib/parse.js';
import { detectIntent } from '../src/lib/intents.js';
import { evaluateRisk, isLowHb, RISK_CONFIG } from '../src/lib/risk.js';
import { handleInput, initialState } from '../src/lib/conversation.js';
import { buildReport, reportToCSV } from '../src/lib/records.js';
import { riskReasonText } from '../src/lib/i18n.js';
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
const m = (text) => { const { spans, ...rest } = parseMeasures(text); return rest; };

describe('Hb, weight and iron tablets are read from speech', () => {
  it.each([
    ['Hb 8', { hb: 8, weight: null, ifa: null }],
    ['Hb 9.5', { hb: 9.5, weight: null, ifa: null }],
    ['एचबी 10.2', { hb: 10.2, weight: null, ifa: null }],
    ['हीमोग्लोबिन साढ़े नौ है', { hb: 9.5, weight: null, ifa: null }],
    ['Hb nau point paanch', { hb: 9.5, weight: null, ifa: null }],
    ['वज़न 52 किलो', { hb: null, weight: 52, ifa: null }],
    ['wajan 52.5 kilo', { hb: null, weight: 52.5, ifa: null }],
    ['weight 55 kg', { hb: null, weight: 55, ifa: null }],
    ['आयरन की 30 गोली दी', { hb: null, weight: null, ifa: 30 }],
    ['IFA 30 goli', { hb: null, weight: null, ifa: 30 }],
    ['gave 30 iron tablets', { hb: null, weight: null, ifa: 30 }],
    ['लोहाच्या 30 गोळ्या दिल्या', { hb: null, weight: null, ifa: 30 }],
    ['लाल गोली दी', { hb: null, weight: null, ifa: true }],
    ['आयरन की गोली नहीं दी', { hb: null, weight: null, ifa: null }],
  ])('%s', (text, expected) => {
    expect(m(text)).toEqual(expected);
  });

  it('ignores numbers that cannot be an Hb or a mother\'s weight', () => {
    expect(m('Hb 45').hb).toBe(null);
    expect(m('vajan 5 kilo').weight).toBe(null);
  });

  it('"Hb 9, 5 mahina" keeps Hb 9 and month 5 apart', () => {
    const v = parseVisit('Rekha Kumari, Hb 9, 5 mahina, BP 120/80', { patients: seed.patients });
    expect(v).toMatchObject({ hb: 9, month: 5, bp: { systolic: 120, diastolic: 80 } });
  });

  it('a whole visit sentence with all of them', () => {
    const v = parseVisit('प्रियंका सिंह, सातवां महीना, BP 120/80, Hb 8, वज़न 52 किलो, आयरन की 30 गोली दी', { patients: seed.patients });
    expect(v).toMatchObject({ name: 'Priyanka Singh', month: 7, bp: { systolic: 120, diastolic: 80 }, hb: 8, weight: 52, ifa: 30 });
  });

  it('"Hb 9" alone is a visit, not a month or a BP', () => {
    expect(detectIntent('Sunita Devi, Hb 9').intent).toBe('log_visit');
    expect(parseVisit('Sunita Devi, Hb 9', { patients: seed.patients })).toMatchObject({ hb: 9, month: null, bp: null });
  });

  it('a correction can change just the Hb, and "Hb 9" is not read as month 9', () => {
    const { patch, fields } = parseCorrection('Hb 10', { bp: { systolic: 120, diastolic: 80 }, month: 7 }, { patients: seed.patients });
    expect(patch).toEqual({ hb: 10 });
    expect(fields).toEqual(['hb']);
  });
});

describe('new danger signs', () => {
  it.each([
    ['झटके आए', ['convulsions']],
    ['दौरा पड़ा', ['convulsions']],
    ['आकडी आली', ['convulsions']],
    ['she had fits', ['convulsions']],
    ['धुंधला दिख रहा है', ['blurred_vision']],
    ['आँखों के आगे अंधेरा', ['blurred_vision']],
    ['अंधुक दिसत आहे', ['blurred_vision']],
    ['blurred vision', ['blurred_vision']],
    ['बुखार है', ['fever']],
    ['ताप आला', ['fever']],
    ['बुखार नहीं है', []],
    ['झटके नहीं', []],
    // "fit hai" = she is fine
    ['fit hai', []],
  ])('%s -> %j', (text, expected) => {
    expect(parseSymptoms(text)).toEqual(expected);
  });

  it('fits, blurred vision and fever are danger signs; headache and vomiting are not', () => {
    expect(RISK_CONFIG.dangerSymptoms).toEqual(expect.arrayContaining(['convulsions', 'blurred_vision', 'fever']));
    const normal = { systolic: 112, diastolic: 72 };
    for (const s of ['convulsions', 'blurred_vision', 'fever']) expect(evaluateRisk({ bp: normal, symptoms: [s] })).toEqual({ flagged: true, reasons: [s] });
    expect(evaluateRisk({ bp: normal, symptoms: ['headache', 'vomiting'] }).flagged).toBe(false);
  });
});

describe('low Hb is flagged for the ANM', () => {
  it('below 9 g/dL (config/risk.json)', () => {
    expect(RISK_CONFIG.hb.low).toBe(9);
    expect([isLowHb(8.9), isLowHb(9), isLowHb(11), isLowHb(null)]).toEqual([true, false, false, false]);
  });
  it('comes after high BP and danger signs, before a BP rise', () => {
    const prev = { bp: { systolic: 110, diastolic: 70 } };
    expect(evaluateRisk({ bp: { systolic: 150, diastolic: 96 }, hb: 7, symptoms: ['fever'] }).reasons).toEqual(['high_bp', 'fever', 'low_hb']);
    expect(evaluateRisk({ bp: { systolic: 128, diastolic: 82 }, hb: 8 }, RISK_CONFIG, prev).reasons).toEqual(['low_hb', 'bp_rising']);
  });
  it('the alert text names the Hb value', () => {
    expect(riskReasonText('hi', ['low_hb'], { hb: 8 })).toBe('Hb 8');
    expect(riskReasonText('en', ['convulsions', 'blurred_vision'], {})).toBe('fits and blurred vision');
  });
});

describe('visit flow with Hb, weight and iron tablets', () => {
  it('reads them back, saves them, and asks to mark low Hb as high-risk', () => {
    const [s1, s2, s3] = run(['Rekha Kumari, 5 mahina, BP 118/76, Hb 8, vajan 50 kilo, IFA 30 goli', 'haan', 'haan']);
    expect(s1.reply.text).toBe('रेखा कुमारी, पांचवां महीना, BP 118 बटा 76, Hb 8, वज़न 50 किलो, आयरन की 30 गोली। सही है?');
    expect(s1.reply.speech).toContain('Hb आठ');
    expect(s2.effects[0]).toMatchObject({ type: 'saveVisit', visit: { hb: 8, weight: 50, ifa: 30, flagged: true } });
    expect(s2.reply.text).toBe('Hb कम है। इसे हाई-रिस्क में डालूँ?');
    expect(s3.effects[0]).toMatchObject({ type: 'markHighRisk', reasons: ['low_hb'] });
  });

  it('reads back in Marathi and English', () => {
    const [mr] = run(['Rekha Kumari, 5 mahina, BP 118/76, Hb 9.5, IFA 30 goli'], ctx({ lang: 'mr' }));
    expect(mr.reply.text).toBe('रेखा कुमारी, पाचवा महिना, BP 118 बाय 76, Hb 9.5, लोहाच्या 30 गोळ्या. बरोबर आहे का?');
    const [en] = run(['Rekha Kumari, 5 mahina, BP 118/76, Hb 9.5, vajan 50 kilo'], ctx({ lang: 'en' }));
    expect(en.reply.text).toBe('Rekha Kumari, fifth month, BP 118 over 76, Hb 9.5, weight 50 kg. Is that correct?');
  });

  it('Hb said while the app asks for the BP is kept, and not mistaken for the BP', () => {
    const [s1, s2] = run(['Rekha Kumari ki visit', 'Hb 10, BP 120 80']);
    expect(s1.state.field).toBe('bp');
    expect(s2.state.draft).toMatchObject({ bp: { systolic: 120, diastolic: 80 }, hb: 10 });
  });

  it('"nahi, Hb 10" at the readback changes only the Hb', () => {
    const [s1, s2] = run(['Rekha Kumari, 5 mahina, BP 118/76, Hb 8', 'nahi, Hb 10']);
    expect(s2.state.draft).toMatchObject({ ...s1.state.draft, hb: 10, lowConfidence: [] });
    expect(s2.effects).toEqual([]);
  });

  it('a danger sign with normal BP asks to mark high-risk', () => {
    const [, s2] = run(['गीता देवी, चौथा महीना, BP 118/76, झटके आए और धुंधला दिख रहा है', 'हाँ']);
    expect(s2.effects[0].visit.symptoms).toEqual(['convulsions', 'blurred_vision']);
    expect(s2.reply.text).toBe('झटके आए हैं। इसे हाई-रिस्क में डालूँ?');
  });

  it('the monthly CSV has Hb, weight and iron-tablet columns', () => {
    const visits = [...seed.visits, { id: 'v1', patientId: 'p02', name: 'Rekha Kumari', date: '2026-11-29', month: 5, bp: { systolic: 118, diastolic: 76 }, hb: 8, weight: 50, ifa: 30, symptoms: [] }];
    const report = buildReport({ ...seed, visits, today });
    expect(report.ifaTabletsCount).toBe(30);
    const csv = reportToCSV(report);
    expect(csv).toContain('Date,Patient,Pregnancy month,BP,Hb,Weight (kg),Iron tablets,Symptoms,Flagged,High-risk patient');
    expect(csv).toContain('2026-11-29,Rekha Kumari,5,118/76,8,50,30,,yes,no');
  });
});
