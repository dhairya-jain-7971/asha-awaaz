// Text normalisation for noisy, code-mixed (Hindi / Marathi / English) speech.
// Everything downstream (intents, parsing, fuzzy matching) works on the
// canonical Roman-script token list produced here.
import vocabulary from '../config/vocabulary.json' with { type: 'json' };

const DEVANAGARI_DIGITS = '०१२३४५६७८९';

const VOWELS = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri',
  'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o', 'ऍ': 'e',
};
const MATRAS = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e',
};
const CONSONANTS = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j',
  'झ': 'jh', 'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't',
  'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh',
  'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's',
  'ह': 'h', 'ळ': 'l',
};
const NUKTA_BASE = { 'क': 'q', 'ख': 'kh', 'ग': 'g', 'ज': 'z', 'ड': 'r', 'ढ': 'rh', 'फ': 'f' };
const HALANT = '्';
const NUKTA = '़';
const ANUSVARA = new Set(['ं', 'ँ']);
const VISARGA = 'ः';

const isDevanagariLetter = (ch) =>
  !!ch && (ch in CONSONANTS || ch in VOWELS || ch in MATRAS || ch === HALANT || ch === NUKTA || ANUSVARA.has(ch) || ch === VISARGA);

/** Convert Devanagari digits (०-९) to ASCII digits. */
export function devanagariDigitsToAscii(text) {
  return String(text).replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
}

/**
 * Simple, lossy Devanagari -> Roman transliteration with word-final schwa
 * deletion. Good enough for keyword spotting and fuzzy name matching.
 */
export function transliterate(text) {
  const chars = Array.from(String(text).normalize('NFC'));
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch in CONSONANTS) {
      let base = CONSONANTS[ch];
      let j = i + 1;
      if (chars[j] === NUKTA) { base = NUKTA_BASE[ch] || base; j++; }
      const next = chars[j];
      if (next === HALANT) { out += base; i = j; continue; }
      if (next in MATRAS) { out += base + MATRAS[next]; i = j; continue; }
      // inherent 'a' – dropped at the end of a word (schwa deletion)
      out += isDevanagariLetter(next) ? base + 'a' : base;
      i = j - 1;
      continue;
    }
    if (ch in VOWELS) out += VOWELS[ch];
    else if (ANUSVARA.has(ch)) out += 'n';
    else if (ch === VISARGA) out += 'h';
    else if (ch in MATRAS) out += MATRAS[ch];
    else if (ch === NUKTA || ch === HALANT) out += '';
    else if (ch === '।' || ch === '॥') out += '.';
    else out += ch;
  }
  return out;
}

/**
 * Light canonical key for a single word: lower-case, long vowels shortened,
 * w->v, repeated letters collapsed. "Saatwaan" -> "satvan", "nabbe" -> "nabe".
 */
export function lightKey(word) {
  return String(word)
    .toLowerCase()
    .replace(/[^a-z0-9/]/g, '')
    .replace(/w/g, 'v')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/([a-z])\1+/g, '$1');
}

// ---------------------------------------------------------------- vocabulary
const VOCAB = Object.entries(vocabulary.replacements)
  .map(([from, to]) => ({
    from: from.split(/\s+/).map(lightKey).filter(Boolean),
    to: to.split(/\s+/).map(lightKey).filter(Boolean),
  }))
  .filter((v) => v.from.length)
  // longer phrases first so "bee pee" wins over single words
  .sort((a, b) => b.from.length - a.from.length);

export function applyVocabulary(tokens) {
  const out = [];
  let i = 0;
  while (i < tokens.length) {
    const hit = VOCAB.find((v) => v.from.every((w, k) => tokens[i + k] === w));
    if (hit) { out.push(...hit.to); i += hit.from.length; } else { out.push(tokens[i]); i++; }
  }
  return out;
}

// ------------------------------------------------------------- number words
const NUM_WORDS = {
  // English
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fourty: 40,
  fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 'x100',
  // Hindi (Roman, as typed or as transliterated from Devanagari)
  shunya: 0, sunya: 0, ek: 1, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5,
  chhe: 6, chhah: 6, chah: 6, saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11,
  barah: 12, terah: 13, chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18,
  unnees: 19, bees: 20, pachchees: 25, pachis: 25, tees: 30, paintees: 35, chaalees: 40,
  chalis: 40, paintaalees: 45, pachaas: 50, pachpan: 55, painsath: 65, sattar: 70,
  pachattar: 75, assi: 80, pachaasi: 85, nabbe: 90, nabbey: 90, navve: 90,
  pachaanve: 95, sau: 'x100',
  // Marathi
  don: 2, paach: 5, saha: 6, daha: 10, vees: 20, pannas: 50, aishi: 80, ainshi: 80,
  navvad: 90, shambhar: 'x100',
  // Marathi: एकशे (one hundred) is a single word
  ekashe: 100, ekshe: 100, ekse: 100,
};
// words that are also common non-number words ("bana do", "ke saath")
const AMBIGUOUS_NUM_WORDS = { do: 2, saath: 60 };

const NUM_LOOKUP = new Map(Object.entries(NUM_WORDS).map(([k, v]) => [lightKey(k), v]));
const AMBIG_LOOKUP = new Map(Object.entries(AMBIGUOUS_NUM_WORDS).map(([k, v]) => [lightKey(k), v]));
const NUMBER_CONTEXT = new Set(['bp', 'by', 'bata', 'sau', 'mahina', 'month', 'over', '/'].map(lightKey));

function numberValue(tok) {
  if (/^\d+$/.test(tok)) return Number(tok);
  return NUM_LOOKUP.get(tok);
}

// A run is a list of { v, word } – digits typed/recognised as digits never merge
// with each other ("140 90" stays two numbers); spoken number words do.
function mergeRun(run) {
  const nums = [];
  let cur = null;
  const flush = () => { if (cur !== null) nums.push(cur); cur = null; };
  for (let k = 0; k < run.length; k++) {
    const { v, word } = run[k];
    const prevWord = run[k - 1]?.word;
    if (cur !== null && !word && !prevWord) { flush(); cur = v; continue; }
    if (v === 'x100') { cur = (cur === null ? 1 : cur) * 100; continue; }
    if (cur === null) {
      // "one forty" => 140 (a spoken 1/2 followed by a spoken tens value)
      const nx = run[k + 1];
      if (word && nx?.word && (v === 1 || v === 2) && typeof nx.v === 'number' && nx.v >= 10 && nx.v < 100) { cur = v * 100; continue; }
      cur = v;
      continue;
    }
    const afterHundred = cur >= 100 && cur % 100 === 0 && v < 100;
    const tensThenUnit = cur >= 20 && cur < 100 && cur % 10 === 0 && v < 10;
    if (afterHundred || tensThenUnit) cur += v;
    else { flush(); cur = v; }
  }
  flush();
  return nums;
}

/**
 * Replace number words with digits and merge multi-word numbers:
 * "ek sau chalis" -> "140", "one forty" -> "140", "forty five" -> "45".
 */
export function wordsToNumbers(tokens) {
  const vals = tokens.map((t) => numberValue(t));
  // ambiguous words only count as numbers next to another number / BP context
  tokens.forEach((t, i) => {
    if (vals[i] === undefined && AMBIG_LOOKUP.has(t)) {
      const near = [i - 1, i + 1].some((k) => (vals[k] !== undefined && !AMBIG_LOOKUP.has(tokens[k])) || NUMBER_CONTEXT.has(tokens[k]));
      if (near) vals[i] = AMBIG_LOOKUP.get(t);
    }
  });

  const out = [];
  let i = 0;
  while (i < tokens.length) {
    if (vals[i] === undefined) { out.push(tokens[i]); i++; continue; }
    const run = [];
    while (i < tokens.length && (vals[i] !== undefined || (tokens[i] === 'and' && run.length && vals[i + 1] !== undefined))) {
      if (vals[i] !== undefined) run.push({ v: vals[i], word: !/^\d+$/.test(tokens[i]) });
      i++;
    }
    out.push(...mergeRun(run).map(String));
  }
  return out;
}

/**
 * Full normalisation: raw transcript -> canonical token list.
 * Handles Devanagari script/digits, "B.P.", "140/90", punctuation,
 * local-pronunciation vocabulary and number words.
 */
export function normalizeTokens(raw) {
  let text = devanagariDigitsToAscii(String(raw || ''));
  text = transliterate(text).toLowerCase();
  text = text.replace(/\bb\s*\.\s*p\b\.?/g, 'bp');
  text = text.replace(/(\d)\s*\/\s*(\d)/g, '$1 / $2');
  text = text.replace(/(\d)(st|nd|rd|th)\b/g, '$1 $2');
  text = text.replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2');
  text = text.replace(/[,.;:!?"'()–—-]+/g, ' ');
  const tokens = text.split(/\s+/).map(lightKey).filter(Boolean);
  return wordsToNumbers(applyVocabulary(tokens));
}

export function normalizeText(raw) {
  return normalizeTokens(raw).join(' ');
}

/** Find a phrase (array of tokens or space separated string) in a token list. */
export function findPhrase(tokens, phrase) {
  const p = Array.isArray(phrase) ? phrase : String(phrase).split(/\s+/).map(lightKey).filter(Boolean);
  if (!p.length) return -1;
  for (let i = 0; i + p.length <= tokens.length; i++) {
    if (p.every((w, k) => tokens[i + k] === w)) return i;
  }
  return -1;
}

export const hasPhrase = (tokens, phrase) => findPhrase(tokens, phrase) !== -1;
export const hasAny = (tokens, phrases) => phrases.some((p) => hasPhrase(tokens, p));

// ----------------------------------------------------------------- BP
// बटा (Hindi), बाय (Marathi), by / over (English)
const BP_SEPARATORS = new Set(['/', 'by', 'bata', 'bate', 'over', 'upon', 'ba', 'par', 'on', 'x', 'slash', 'baya', 'bay', 'baay', 'bai'].map(lightKey));
const DEFAULT_PLAUSIBLE = { systolicMin: 70, systolicMax: 250, diastolicMin: 40, diastolicMax: 150 };

export function isPlausibleBP(sys, dia, cfg = DEFAULT_PLAUSIBLE) {
  return Number.isFinite(sys) && Number.isFinite(dia)
    && sys >= cfg.systolicMin && sys <= cfg.systolicMax
    && dia >= cfg.diastolicMin && dia <= cfg.diastolicMax && sys > dia;
}

/**
 * Extract a blood-pressure reading as one unit.
 * Accepts "140/90", "140 by 90", "one forty by ninety", "ek sau chalis bata nabbe",
 * "BP 140 90" and Devanagari digits. Returns { systolic, diastolic } or null.
 * With { lenient: true } any two plausible numbers count (used right after
 * the app asked "BP kitna hai?").
 */
export function parseBP(input, { lenient = false } = {}) {
  const tokens = Array.isArray(input) ? input : normalizeTokens(input);
  const isNum = (t) => /^\d{2,3}$/.test(t || '');
  for (let i = 0; i < tokens.length - 2; i++) {
    if (isNum(tokens[i]) && BP_SEPARATORS.has(tokens[i + 1]) && isNum(tokens[i + 2])) {
      const r = { systolic: Number(tokens[i]), diastolic: Number(tokens[i + 2]) };
      if (isPlausibleBP(r.systolic, r.diastolic)) return r;
    }
  }
  const bpIdx = tokens.indexOf('bp');
  const scanFrom = bpIdx >= 0 ? bpIdx + 1 : lenient ? 0 : -1;
  if (scanFrom >= 0) {
    const nums = [];
    for (let i = scanFrom; i < tokens.length && nums.length < 2; i++) {
      if (isNum(tokens[i])) nums.push(Number(tokens[i]));
      else if (nums.length && !BP_SEPARATORS.has(tokens[i])) break;
    }
    if (nums.length === 2 && isPlausibleBP(nums[0], nums[1])) return { systolic: nums[0], diastolic: nums[1] };
  }
  return null;
}

export const formatBP = (bp) => (bp ? `${bp.systolic}/${bp.diastolic}` : '');

/** For speech output: read numbers digit by digit ("140" -> "1 4 0"). */
export function toSpeakable(text) {
  return String(text)
    .replace(/(\d+)\s*\/\s*(\d+)/g, '$1 by $2')
    .replace(/\d{2,}/g, (n) => n.split('').join(' '));
}
