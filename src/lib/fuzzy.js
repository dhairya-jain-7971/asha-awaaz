// Fuzzy name matching: Levenshtein distance over a phonetic key, so that
// "Suneeta", "Sunitha" and "सुनीता" all find "Sunita Devi".
import vocabulary from '../config/vocabulary.json' with { type: 'json' };
import namesConfig from '../config/names.json' with { type: 'json' };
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

// Devanagari spellings and variants from config/names.json, transliterated
// once into the same canonical Roman form the speech text is turned into.
const ALIASES = new Map(
  Object.entries(namesConfig.names).map(([latin, v]) => [
    latin,
    [...new Set([v.deva, v.mr, ...(v.variants || [])].filter(Boolean).map((a) => normalizeTokens(a).join(' ')).filter(Boolean))],
  ]),
);
export const nameAliases = (name) => ALIASES.get(name) || [];

// Marathi case endings glued to names: रेखाला, सुनीताची, देवींचा, मीनाने …
const SUFFIXES = ['nchya', 'nchi', 'ncha', 'nche', 'chya', 'chi', 'cha', 'che', 'yanchi', 'la', 'na', 'ne', 'ni', 'nni'].map(lightKey).sort((a, b) => b.length - a.length);
export function stripSuffix(word) {
  const w = lightKey(word);
  for (const suf of SUFFIXES) if (w.length - suf.length >= 3 && w.endsWith(suf)) return w.slice(0, -suf.length);
  return w;
}

/**
 * Score one spoken name against one person (Latin name + Devanagari aliases).
 * Full-name match wins; a first-name-only match is slightly discounted.
 * A Marathi case ending on the last spoken word is ignored.
 */
export function scoreName(spoken, fullName) {
  const words = String(spoken).trim().split(/\s+/);
  const stripped = [...words.slice(0, -1), stripSuffix(words[words.length - 1])].join(' ');
  const spokenForms = stripped === words.join(' ') ? [spoken] : [spoken, stripped];
  const targets = [fullName, ...nameAliases(fullName)];
  let best = 0;
  for (const sp of spokenForms) {
    for (const tg of targets) {
      best = Math.max(best, similarity(sp, tg));
      if (words.length === 1) best = Math.max(best, similarity(sp, firstName(tg)) * 0.97);
    }
  }
  return best;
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
  // Hindi / Marathi function words and verbs (as transliterated from Devanagari)
  'akhiri', 'vizit', 'raha', 'rahi', 'rahe', 'hil', 'hilta', 'hot', 'aahe', 'kami', 'yanchi', 'yanchya', 'kadhi', 'zali',
  'jhali', 'shevatachi', 'shevtachi', 'bhet', 'karun', 'dya', 'athavan', 'tapasani', 'mahinyacha', 'mahinyat', 'ahaval',
  'tayar', 'kara', 'karo', 'var', 'par', 'pathava', 'bhejo', 'konache', 'konachi', 'lasikaran', 'payala', 'suj',
  'satava', 'satavan', 'ho', 'barobar', 'ka', 'bana', 'kisaka', 'kitana', 'kiti', 'rad', 'radd', 'dobara', 'bolie',
  'boliye', 'punha', 'sanga', 'bola', 'halachal', 'balachi', 'bachche', 'raktasrav', 'dard', 'sir', 'doke', 'dukhi',
  'bukhar', 'ulti', 'ulati', 'chekap', 'an', 'um', 'umm', 'uh', 'aa', 'hmm', 'ya', 'he', 'tyanchi',
  // English words that appear around names
  'whose', 'vaccinations', 'vaccination', 'vaccine', 'vaccines', 'due', 'today', 'when', 'was', 'tomorrow', 'generate',
  'this', 'send', 'on', 'in', 'feet', 'foot', 'seven', 'seventh', 'over', 'how', 'many', 'say', 'again', 'that',
  'cancel', 'please', 'whatsapp', 'are', 'what', 'did', 'come', 'her', 'his', 'for', 'at', 'to', 'a', 'an',
  'pahala', 'pahila', 'dusara', 'dusra', 'tisara', 'tisra', 'chautha', 'panchavan', 'pachava', 'chhatha', 'chatha', 'sahava',
  'athava', 'nauvan', 'navava', 'mahina', 'mahine', 'mahinyat',
  // births: "सावित्री बाई को बेटा हुआ, वज़न 2.3 किलो"
  'beta', 'beti', 'hua', 'huva', 'laraka', 'laraki', 'ladka', 'ladki', 'mulaga', 'mulagi', 'mulga', 'mulgi', 'jhala', 'jhale', 'bal',
  'vazan', 'vajan', 'veight', 'weight', 'kilo', 'kg', 'gram', 'grams', 'boy', 'girl', 'son', 'daughter', 'had', 'gave', 'birth',
  'born', 'delivered', 'delivery', 'dilivari', 'prasuti', 'prasav', 'janm', 'janam', 'paida', 'dhai', 'adhai', 'adich', 'derh', 'sarhe', 'sava', 'paune',
  'newborn', 'gai', 'gayi', 'jhali', 'tyanna', 'yanna',
  // Hb, weight, iron tablets
  'hb', 'hemoglobin', 'ifa', 'iron', 'goli', 'goliyan', 'goliya', 'golya', 'tablet', 'tablets', 'lal', 'loh', 'lohachya', 'lohachi',
  'di', 'diya', 'dili', 'dilya', 'dile', 'point', 'level', 'sadhe', 'wajan', 'vajan', 'vazan',
  // danger signs
  'jhatke', 'jhatake', 'jhatka', 'daura', 'daure', 'mirgi', 'miragi', 'fits', 'fit', 'phit', 'akadi', 'ali', 'aali', 'aaye', 'aae', 'aye',
  'dhundhla', 'dhundla', 'dhundhala', 'dhundala', 'dikh', 'dikhta', 'dikhata', 'dikhai', 'andhera', 'andhuk', 'dhusar', 'disat', 'ankhon', 'aankhon',
  'aage', 'age', 'saaf', 'saf', 'blurred', 'blurry', 'vision', 'fever', 'jvar', 'jwar', 'tap', 'taap', 'seizure', 'convulsions', 'had', 'she',
  // "teeka lag gaya" / "ANC ho gaya" / "लस दिली"
  'lag', 'laga', 'lagaya', 'gaya', 'gya', 'las', 'navajat', 'navjat', 'done', 'given', 'got', 'gave', 'kar', 'diya', 'chuka', 'chuki',
  'zala', 'zali', 'jhale', 'his', 'vaccinated', 'completed', 'hbnc', 'bachche', 'bache',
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
