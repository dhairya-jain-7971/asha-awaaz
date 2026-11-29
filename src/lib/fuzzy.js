// Fuzzy name matching: Levenshtein distance over a phonetic key, so that
// "Suneeta", "Sunitha" and "सुनीता" all find "Sunita Devi".
import vocabulary from '../config/vocabulary.json';
import { lightKey, normalizeTokens } from './normalize.js';

const PHONETIC_RULES = vocabulary.phonetic;

export const HIGH_CONFIDENCE = 0.85; // accept silently above this
export const MIN_MATCH = 0.6; // below this, treat as "no match"

export function levenshtein(a, b) {
  a = String(a); b = String(b);
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Phonetic key: collapses sounds that are often confused in speech. */
export function phoneticKey(text) {
  let s = String(text).split(/\s+/).map(lightKey).join('');
  for (const [from, to] of PHONETIC_RULES) s = s.split(from).join(to);
  return s
    .replace(/y$/, 'i')
    .replace(/h$/, '')
    .replace(/([a-z])\1+/g, '$1');
}

/** 0..1 similarity between two names using the phonetic key. */
export function similarity(a, b) {
  const ka = phoneticKey(a);
  const kb = phoneticKey(b);
  if (!ka || !kb) return 0;
  const d = levenshtein(ka, kb);
  return 1 - d / Math.max(ka.length, kb.length);
}

const firstName = (full) => String(full).trim().split(/\s+/)[0];

/**
 * Score one spoken name against one person.
 * Full-name match wins; a first-name-only match is slightly discounted.
 */
export function scoreName(spoken, fullName) {
  const spokenTokens = String(spoken).trim().split(/\s+/);
  const full = similarity(spoken, fullName);
  const first = spokenTokens.length === 1 ? similarity(spoken, firstName(fullName)) * 0.97 : 0;
  return Math.max(full, first);
}

/**
 * Best match for a spoken name in a list of people ({ id, name }).
 * Returns { person, score, confident, alternatives } or null.
 */
export function matchName(spoken, people, { min = MIN_MATCH } = {}) {
  if (!spoken || !people?.length) return null;
  const ranked = people
    .map((p) => ({ person: p, score: scoreName(spoken, p.name) }))
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (!best || best.score < min) return null;
  // two people almost equally likely -> not confident
  const runnerUp = ranked[1];
  const ambiguous = runnerUp && best.score - runnerUp.score < 0.05 && runnerUp.score >= min;
  return {
    person: best.person,
    score: Number(best.score.toFixed(3)),
    confident: best.score >= HIGH_CONFIDENCE && !ambiguous,
    alternatives: ranked.slice(1, 4).filter((r) => r.score >= min).map((r) => r.person),
  };
}

// Words that can never be part of a name.
const NOT_NAME = new Set([
  'bp', 'by', 'bata', 'month', 'mahina', 'mahine', 'mahinyacha', 'th', 'st', 'nd', 'rd', 'ki', 'ka', 'ke', 'ko',
  'hai', 'he', 'h', 'hain', 'tha', 'thi', 'mein', 'men', 'me', 'se', 'aur', 'or', 'and', 'the', 'is', 'of', 'ne',
  'pair', 'pairo', 'pairon', 'paon', 'soojan', 'sujan', 'khun', 'khoon', 'visit', 'last', 'kab', 'kal', 'aaj', 'aj',
  'yad', 'yaad', 'dila', 'dena', 'dilana', 'do', 'report', 'teeka', 'tika', 'anc', 'checkup', 'haan', 'han', 'ha',
  'nahi', 'nahin', 'na', 'no', 'yes', 'sahi', 'theek', 'thik', 'ok', 'bachcha', 'bacha', 'baby', 'pregnant',
  'garbhvati', 'mahila', 'didi', 'ji', 'remind', 'reminder', 'hafte', 'parso', 'tarikh', 'baki', 'kiska', 'kis',
  'kon', 'kaun', 'kya', 'swelling', 'bleeding', 'movement', 'kam', 'halchal', 'aayi', 'ai', 'hui', 'akhri', 'pichli',
  'udya', 'chi', 'cha', 'la', 'ahe', 'ani', 'with', 'month', 'months', 'patient', 'bai', 'naam', 'nam', 'name',
].map(lightKey));

export const isNameWord = (tok) => /^[a-z]{2,}$/.test(tok) && !NOT_NAME.has(tok);

/**
 * Find the best person mentioned anywhere in an utterance by scanning
 * 1- and 2-word windows. Returns matchName() result + { spoken } or null.
 */
export function findPersonInText(input, people, opts = {}) {
  const tokens = Array.isArray(input) ? input : normalizeTokens(input);
  let best = null;
  for (let i = 0; i < tokens.length; i++) {
    for (const len of [2, 1]) {
      const win = tokens.slice(i, i + len);
      if (win.length !== len || !win.every(isNameWord)) continue;
      const spoken = win.join(' ');
      const m = matchName(spoken, people, opts);
      if (m && (!best || m.score > best.score + 1e-9)) best = { ...m, spoken };
    }
  }
  return best;
}

/** Leading name-like words, used when the person is not in the village list. */
export function guessNewName(input) {
  // Keep the words as spoken ("Khatoon", not the canonical "khatun") for display.
  const rawWords = Array.isArray(input) ? input : String(input).split(/[\s,.;:!?।]+/).filter(Boolean);
  const words = [];
  for (const raw of rawWords) {
    const norm = normalizeTokens(raw);
    if (norm.length !== 1 || !isNameWord(norm[0])) break;
    words.push(raw.replace(/[^\p{L}\p{M}]/gu, ''));
    if (words.length === 3) break;
  }
  if (!words.length) return null;
  return words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}
