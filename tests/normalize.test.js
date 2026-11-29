import { describe, it, expect } from 'vitest';
import { parseBP, normalizeTokens, transliterate, devanagariDigitsToAscii, toSpeakable, wordsToNumbers } from '../src/lib/normalize.js';

const bp = (sys, dia) => ({ systolic: sys, diastolic: dia });

describe('BP normalisation', () => {
  it.each([
    ['BP 140/90', bp(140, 90)],
    ['bp 140 / 90 hai', bp(140, 90)],
    ['140 by 90', bp(140, 90)],
    ['one forty by ninety', bp(140, 90)],
    ['one hundred forty by ninety', bp(140, 90)],
    ['ek sau chalis bata nabbe', bp(140, 90)],
    ['ek sau tees by assi', bp(130, 80)],
    ['बीपी १४० बटा ९०', bp(140, 90)],
    ['बीपी एक सौ चालीस बटा नब्बे', bp(140, 90)],
    ['B.P. 120/80', bp(120, 80)],
    ['BP 150 100', bp(150, 100)],
    ['Sunita Devi, 7th month, BP 140/90, pair mein soojan hai.', bp(140, 90)],
  ])('%s', (input, expected) => {
    expect(parseBP(input)).toEqual(expected);
  });

  it('keeps BP as one unit and does not split into other fields', () => {
    expect(normalizeTokens('BP 140/90').join(' ')).toBe('bp 140 / 90');
  });

  it('rejects implausible readings', () => {
    expect(parseBP('BP 90/140')).toBeNull();
    expect(parseBP('BP 400/90')).toBeNull();
  });

  it('two bare numbers only count when lenient (after "BP kitna hai?")', () => {
    expect(parseBP('140 90')).toBeNull();
    expect(parseBP('140 90', { lenient: true })).toEqual(bp(140, 90));
  });

  it('does not treat "bana do" as the number 2', () => {
    expect(normalizeTokens('report bana do')).toEqual(['report', 'bana', 'do']);
    expect(wordsToNumbers(['do', 'sau'])).toEqual(['200']);
  });
});

describe('script handling', () => {
  it('converts Devanagari digits', () => {
    expect(devanagariDigitsToAscii('१४०/९०')).toBe('140/90');
  });
  it('transliterates Devanagari to Roman', () => {
    expect(transliterate('सुनीता देवी')).toBe('suneetaa devee');
    expect(normalizeTokens('पैर में सूजन')).toEqual(['pair', 'men', 'sujan']);
  });
  it('reads numbers digit by digit for speech', () => {
    expect(toSpeakable('BP 140 by 90')).toBe('BP 1 4 0 by 9 0');
  });
});
