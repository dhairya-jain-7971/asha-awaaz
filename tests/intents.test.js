import { describe, it, expect } from 'vitest';
import { detectIntent } from '../src/lib/intents.js';
import { parseVisit, parseMonth, parseDate, parseReminder } from '../src/lib/parse.js';
import { buildSeed } from '../src/data/seed.js';

const { patients, children } = buildSeed(new Date(2026, 10, 29));

describe('intent detection', () => {
  it.each([
    ['Sunita Devi, 7th month, BP 140/90, pair mein soojan hai.', 'log_visit'],
    ['सुनीता देवी सातवां महीना बीपी 140/90 पैर में सूजन है', 'log_visit'],
    ['haan', 'confirm_yes'],
    ['haan ji sahi hai', 'confirm_yes'],
    ['हाँ', 'confirm_yes'],
    ['ho', 'confirm_yes'],
    ['nahi', 'confirm_no'],
    ['nahi, 130', 'correct_field'],
    ['नहीं, एक सौ तीस', 'correct_field'],
    ['Aaj kiska teeka baaki hai?', 'ask_due_vaccinations'],
    ['आज किसका टीका बाकी है', 'ask_due_vaccinations'],
    ['Sunita Devi ki last visit kab thi?', 'ask_last_visit'],
    ['सुनीता देवी की लास्ट विजिट कब थी', 'ask_last_visit'],
    ['Kal Rekha ko yaad dila dena, ANC checkup hai.', 'create_reminder'],
    ['Is mahine ki report bana do', 'generate_report'],
    ['इस महीने की रिपोर्ट बना दो', 'generate_report'],
    ['cancel', 'cancel'],
    ['rehne do', 'cancel'],
    ['dobara bolo', 'repeat'],
    ['', 'none'],
    ['aaj mausam accha hai', 'unknown'],
  ])('%s -> %s', (text, intent) => {
    expect(detectIntent(text).intent).toBe(intent);
  });

  it('"aur" means "more" only while a list is being read', () => {
    expect(detectIntent('aur', 'awaiting_more').intent).toBe('more');
  });
});

describe('visit parsing', () => {
  it('extracts all fields from the main example', () => {
    const v = parseVisit('Sunita Devi, 7th month, BP 140/90, pair mein soojan hai.', { patients });
    expect(v).toMatchObject({ name: 'Sunita Devi', patientId: 'p01', month: 7, bp: { systolic: 140, diastolic: 90 }, symptoms: ['swelling'], feet: true });
    expect(v.lowConfidence).toEqual([]);
  });

  it('handles a mixed-language sentence', () => {
    const v = parseVisit('Rekha ka checkup kiya, BP one twenty by eighty, paanchwa mahina, sir dard hai', { patients });
    expect(v).toMatchObject({ name: 'Rekha Kumari', month: 5, bp: { systolic: 120, diastolic: 80 }, symptoms: ['headache'] });
  });

  it.each([
    ['7th month', 7], ['saatwaan mahina', 7], ['seventh month', 7], ['month 8', 8], ['सातवां महीना', 7], ['satava mahina', 7], ['8 mahine ki', 8],
  ])('month: %s -> %i', (text, m) => expect(parseMonth(text)).toBe(m));

  it('ignores negated symptoms', () => {
    expect(parseVisit('Sunita Devi BP 120/80 soojan nahi hai', { patients }).symptoms).toEqual([]);
  });
});

describe('reminder parsing', () => {
  const today = new Date(2026, 10, 29); // Sunday 29 Nov 2026
  it('kal = tomorrow, finds name and purpose', () => {
    const r = parseReminder('Kal Rekha ko yaad dila dena, ANC checkup hai.', { people: [...patients, ...children], today });
    expect(r.name).toBe('Rekha Kumari');
    expect(r.purpose).toBe('anc');
    expect(r.date.getDate()).toBe(30);
  });
  it('understands parso, weekdays and tarikh', () => {
    expect(parseDate('parso', today).getDate()).toBe(1);
    expect(parseDate('somvar ko', today).getDay()).toBe(1);
    expect(parseDate('5 tarikh ko', today).getDate()).toBe(5);
  });
});

describe('Hindi "eighth month" is not a reminder (आठवां vs आठवण)', () => {
  const visits = [
    'मीना कुमारी बीपी 150 बटा 95 सिर दर्द आठवां महीना',
    'अनीता वर्मा बीपी 120 बटा 80 आठवां महीना झटके आए',
    'मीना कुमारी बीपी 150 बटा 95 आठवां महीना',
    'Meena aathvan mahina BP 130 by 85',
  ];
  it.each(visits)('log_visit: %s', (t) => { expect(detectIntent(t).intent).toBe('log_visit'); });
  it.each([
    'Meena ko yaad dilana kal ANC hai',
    'मीना को आठवण करून द्या उद्या',
    'Rekha ko aathvan mahine ki yaad dilao',
  ])('still a reminder: %s', (t) => { expect(detectIntent(t).intent).toBe('create_reminder'); });
});
