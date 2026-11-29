import { describe, it, expect } from 'vitest';
import { levenshtein, matchName, findPersonInText, phoneticKey } from '../src/lib/fuzzy.js';
import { buildSeed } from '../src/data/seed.js';

const { patients } = buildSeed(new Date(2026, 10, 29));

describe('levenshtein', () => {
  it('computes edit distance', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('same', 'same')).toBe(0);
  });
});

describe('name fuzzy matching', () => {
  it.each([
    ['Suneeta', 'Sunita Devi'],
    ['Sunitha Devi', 'Sunita Devi'],
    ['suneeta debi', 'Sunita Devi'],
    ['सुनीता देवी', 'Sunita Devi'],
    ['Rekha', 'Rekha Kumari'],
    ['Laxmi', 'Lakshmi Pawar'],
    ['Jyothi', 'Jyoti Shinde'],
    ['Kavitha Patil', 'Kavita Patil'],
    ['Savitri', 'Savitri Bai'],
  ])('"%s" finds %s', (spoken, expected) => {
    const m = findPersonInText(spoken, patients);
    expect(m?.person.name).toBe(expected);
  });

  it('is confident on an exact name', () => {
    expect(matchName('Sunita Devi', patients).confident).toBe(true);
  });

  it('is NOT confident on a garbled name, so the app must ask', () => {
    const m = matchName('Sunta', patients);
    expect(m.person.name).toBe('Sunita Devi');
    expect(m.confident).toBe(false);
  });

  it('returns null for an unrelated word', () => {
    expect(matchName('Xylophone', patients)).toBeNull();
  });

  it('uses the phonetic map', () => {
    expect(phoneticKey('Sunitha')).toBe(phoneticKey('Sunita'));
    expect(phoneticKey('Lakshmi')).toBe(phoneticKey('Laksmi'));
  });
});
