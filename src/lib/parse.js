// Field extraction from a normalised utterance: name, pregnancy month, BP,
// symptoms, corrections, reminder date & purpose. Pure functions only.
import riskConfig from '../config/risk.json' with { type: 'json' };
import { normalizeTokens, parseBP, hasPhrase, lightKey, isPlausibleBP } from './normalize.js';
import { findPersonInText, guessNewName, HIGH_CONFIDENCE } from './fuzzy.js';
import { parseLMP } from './lmp.js';

export const LOW_INPUT_CONFIDENCE = 0.6;

const MONTH_WORDS = ['month', 'months', 'mahina', 'mahine', 'mahinya', 'mahinyacha', 'mahinyachi', 'mahin', 'manth'].map(lightKey);
const ORDINALS = {
  1: ['pehla', 'pahla', 'pahala', 'pahila', 'pehle', 'first'],
  2: ['dusra', 'doosra', 'dusara', 'dusre', 'dusare', 'second'],
  3: ['tisra', 'teesra', 'tisara', 'tisre', 'tisare', 'third'],
  4: ['chautha', 'chotha', 'chauthe', 'fourth'],
  5: ['panchvan', 'paanchwaan', 'panchva', 'pachva', 'panchve', 'panchavan', 'pachava', 'panchava', 'fifth'],
  6: ['chhatha', 'chhata', 'chhathe', 'chhathva', 'chhathavan', 'sahava', 'sixth'],
  7: ['saatwaan', 'satvan', 'satva', 'satve', 'satvi', 'saatvan', 'satava', 'satavan', 'seventh'],
  8: ['aathwaan', 'athvan', 'athva', 'athve', 'athava', 'athavan', 'eighth'],
  9: ['nauwaan', 'nauvan', 'nauva', 'nauve', 'navva', 'navava', 'nava', 'nauvan', 'navavan', 'ninth'],
};
const ORDINAL_LOOKUP = new Map();
for (const [n, words] of Object.entries(ORDINALS)) for (const w of words) ORDINAL_LOOKUP.set(lightKey(w), Number(n));

const isMonthWord = (t) => MONTH_WORDS.includes(t);
const SUFFIXES = new Set(['st', 'nd', 'rd', 'th', 'va', 'van', 've', 'vi', 'vam', 'ka', 'ki', 'ke', 'chal', 'chalu', 'ja']);

/** Pregnancy month 1..9 from tokens, e.g. "7th month", "saatwaan mahina", "seventh month", "month 7". */
export function parseMonth(input, { lenient = false } = {}) {
  const tokens = Array.isArray(input) ? input : normalizeTokens(input);
  const asMonth = (t) => {
    if (/^\d$/.test(t) && Number(t) >= 1) return Number(t);
    return ORDINAL_LOOKUP.get(t);
  };
  for (let i = 0; i < tokens.length; i++) {
    if (!isMonthWord(tokens[i])) continue;
    // look back up to 2 tokens: "7 th month", "saatwaan mahina", "7 ka mahina"
    for (let k = 1; k <= 3; k++) {
      const t = tokens[i - k];
      if (t === undefined) break;
      const m = asMonth(t);
      if (m) return m;
      if (!SUFFIXES.has(t)) break;
    }
    // "month 7"
    const after = asMonth(tokens[i + 1] || '');
    if (after) return after;
  }
  // ordinal on its own ("satvan chal raha hai") is still clear
  // 'nava' = new, 'athavan' = Marathi आठवण (reminder): those count only next to a month word
  for (const t of tokens) if (ORDINAL_LOOKUP.has(t) && t !== 'nava' && t !== 'athavan') return ORDINAL_LOOKUP.get(t);
  if (lenient) {
    const digit = tokens.find((t) => /^\d$/.test(t) && Number(t) >= 1);
    if (digit) return Number(digit);
  }
  return null;
}

const SYMPTOM_KEYWORDS = Object.entries(riskConfig.symptoms).map(([key, v]) => ({ key, keywords: v.keywords }));
const NEGATIONS = ['nahi', 'nahin', 'nai', 'no', 'not', 'nahi hai', 'nahi he'].map(lightKey);

/** Symptom keys mentioned in the text. "soojan nahi hai" is treated as absent. */
export function parseSymptoms(input) {
  const tokens = Array.isArray(input) ? input : normalizeTokens(input);
  const found = [];
  for (const { key, keywords } of SYMPTOM_KEYWORDS) {
    for (const kw of keywords) {
      const kwTokens = kw.split(/\s+/).map(lightKey);
      const idx = tokens.findIndex((_, i) => kwTokens.every((w, k) => tokens[i + k] === w));
      if (idx === -1) continue;
      const after = tokens[idx + kwTokens.length];
      if (key !== 'reduced_movement' && NEGATIONS.includes(after)) continue;
      if (!found.includes(key)) found.push(key);
      break;
    }
  }
  return found;
}

// ------------------------------------------- Hb, mother's weight, iron tablets
// "Hb 9.5", "हीमोग्लोबिन साढ़े नौ", "वज़न 52 किलो", "आयरन की 30 गोली", "लाल गोली दी".
// "9.5" reaches us as the tokens "9 5" (punctuation is stripped in normalize).
const set = (list) => new Set(list.map(lightKey));
const HB_WORDS = set(['hb', 'hemoglobin', 'haemoglobin', 'himoglobin', 'hemoglobin', 'heemoglobin', 'hemogloben']);
const WEIGHT_WORDS = set(['vajan', 'vazan', 'wajan', 'wazan', 'weight', 'vajn', 'vojan']);
const KG_WORDS = set(['kilo', 'kg', 'kgs', 'kilogram', 'kilograms', 'kilogr']);
const IFA_WORDS = set(['ifa', 'iron', 'ayaran', 'aayaran', 'airan', 'aairan', 'loh', 'lohachya', 'lohachi']);
const TABLET_WORDS = set(['goli', 'goliyan', 'goliya', 'golian', 'golya', 'goliyaan', 'tablet', 'tablets', 'tab', 'tabs', 'golyaa']);
const DECIMAL_WORDS = set(['point', 'dashamlav', 'dashamalav', 'dashansh', 'dasamlav']);
const HALF_WORDS = set(['sadhe', 'sarhe', 'sade', 'sare', 'sadhe']);
// small words that may sit between the label and the number: "Hb hai 9", "वज़न है 52"
const FILLERS = set(['hai', 'he', 'ahe', 'aahe', 'is', 'was', 'ka', 'ki', 'ke', 'cha', 'chi', 'che', 'level', 'tha', 'thi', 'of', 'about', 'lagbhag', 'karib']);
const isInt = (t) => /^\d+$/.test(t || '');

/** A number starting at tokens[i]: "9", "9 5" (= 9.5), "9 point 5", "sadhe 9". Returns { value, end } or null. */
function readNumber(tokens, i, { decimals = true } = {}) {
  let j = i;
  let half = 0;
  if (HALF_WORDS.has(tokens[j])) { half = 0.5; j++; }
  if (!isInt(tokens[j])) return null;
  let value = Number(tokens[j]);
  let end = j + 1;
  if (decimals && !half) {
    if (DECIMAL_WORDS.has(tokens[end]) && isInt(tokens[end + 1])) { value = Number(`${tokens[j]}.${tokens[end + 1]}`); end += 2; }
    else if (isInt(tokens[end]) && tokens[end].length === 1 && !isMonthWord(tokens[end + 1])) { value = Number(`${tokens[j]}.${tokens[end]}`); end += 1; }
  }
  return { value: value + half, end };
}

/** Number right after a label word, allowing one filler word in between. */
function numberAfter(tokens, at, opts) {
  for (let k = at + 1; k <= at + 2 && k < tokens.length; k++) {
    const n = readNumber(tokens, k, opts);
    if (n) return { ...n, start: k };
    if (!FILLERS.has(tokens[k]) && !HALF_WORDS.has(tokens[k])) break;
  }
  return null;
}

const inRange = (v, min, max) => (typeof v === 'number' && v >= min && v <= max ? v : null);
const round1 = (v) => Math.round(v * 10) / 10;

/**
 * Hb, mother's weight and iron (IFA) tablets mentioned in a visit sentence.
 * Returns { hb, weight, ifa, spans } — ifa is a tablet count, or true for
 * "iron tablets given" without a number. spans are the [start, end) token
 * ranges used, so the numbers are not read again as BP or month.
 */
export function parseMeasures(input) {
  const tokens = Array.isArray(input) ? input : normalizeTokens(input);
  const out = { hb: null, weight: null, ifa: null, spans: [] };

  const hbAt = tokens.findIndex((t) => HB_WORDS.has(t));
  if (hbAt !== -1) {
    const n = numberAfter(tokens, hbAt);
    const hb = n && inRange(n.value, riskConfig.hb.plausibleMin, riskConfig.hb.plausibleMax);
    if (hb) { out.hb = round1(hb); out.spans.push([hbAt, n.end]); }
  }

  const wAt = tokens.findIndex((t) => WEIGHT_WORDS.has(t));
  const kgAt = tokens.findIndex((t) => KG_WORDS.has(t));
  const { min: wMin, max: wMax } = riskConfig.plausibleWeight;
  if (wAt !== -1) {
    const n = numberAfter(tokens, wAt);
    const w = n && inRange(n.value, wMin, wMax);
    if (w) out.weight = round1(w);
    if (w) out.spans.push([wAt, KG_WORDS.has(tokens[n.end]) ? n.end + 1 : n.end]);
  }
  if (out.weight === null && kgAt > 0) {
    // "52 kilo", "52 5 kilo" (52.5)
    const from = isInt(tokens[kgAt - 2]) && tokens[kgAt - 1].length === 1 ? kgAt - 2 : kgAt - 1;
    const n = readNumber(tokens, from);
    const w = n && n.end === kgAt && inRange(n.value, wMin, wMax);
    if (w) { out.weight = round1(w); out.spans.push([from, kgAt + 1]); }
  }

  const ifaAt = tokens.findIndex((t) => IFA_WORDS.has(t));
  const lalGoli = tokens.findIndex((t, i) => t === 'lal' && TABLET_WORDS.has(tokens[i + 1]));
  const at = ifaAt !== -1 ? ifaAt : lalGoli;
  if (at !== -1) {
    const { min, max } = riskConfig.plausibleIfa;
    const tabAt = tokens.findIndex((t, i) => i >= at && TABLET_WORDS.has(t));
    let count = null;
    let span = [at, tabAt !== -1 ? tabAt + 1 : at + 1];
    // "30 goli" / "IFA 30" / "30 IFA goli"
    if (tabAt > 0 && isInt(tokens[tabAt - 1])) { count = Number(tokens[tabAt - 1]); span = [Math.min(at, tabAt - 1), tabAt + 1]; }
    if (count === null) {
      const n = numberAfter(tokens, at, { decimals: false });
      if (n) { count = n.value; span = [at, Math.max(n.end, span[1])]; }
    }
    if (count === null && isInt(tokens[at - 1])) { count = Number(tokens[at - 1]); span = [at - 1, span[1]]; }
    if (count !== null) count = inRange(count, min, max);
    // a count that is not plausible is dropped; the word alone still means "given"
    // "आयरन की गोली नहीं दी" / "iron not given": nothing recorded
    const negated = tokens.slice(span[1], span[1] + 3).some((t) => NEGATIONS.includes(t));
    out.ifa = negated ? null : count ?? true;
    out.spans.push(span);
  }
  return out;
}

/** Tokens with the Hb / weight / iron-tablet phrases removed (before reading BP or month leniently). */
export function stripMeasures(input) {
  const tokens = Array.isArray(input) ? input : normalizeTokens(input);
  const { spans } = parseMeasures(tokens);
  if (!spans.length) return tokens;
  return tokens.filter((_, i) => !spans.some(([s, e]) => i >= s && i < e));
}

/** True if swelling is said to be in the feet ("pair mein soojan"). */
export const mentionsFeet = (tokens) => ['pair', 'pairo', 'pairon', 'paon', 'pav', 'payala', 'feet', 'leg', 'legs', 'pao'].map(lightKey).some((w) => tokens.includes(w));

/**
 * Parse a visit utterance.
 * Returns { name, patientId, isNew, month, bp, hb, weight, ifa, symptoms, feet, lowConfidence: [] , nameScore }
 * Fields that are not found are null. lowConfidence lists fields that
 * must be read back and confirmed before use.
 */
export function parseVisit(text, { patients = [], confidence = 1, today = new Date() } = {}) {
  const tokens = normalizeTokens(text);
  const lowInput = confidence < LOW_INPUT_CONFIDENCE;
  const result = {
    name: null, patientId: null, isNew: false, month: null, bp: null, hb: null, weight: null, ifa: null,
    symptoms: parseSymptoms(tokens), feet: mentionsFeet(tokens), lowConfidence: [], nameScore: 0,
  };
  const measures = parseMeasures(tokens);
  for (const k of ['hb', 'weight', 'ifa']) result[k] = measures[k];
  // "आखिरी माहवारी 10 जून" -> LMP (the due date and month follow from it)
  result.lmp = parseLMP(tokens, today);

  const match = findPersonInText(tokens, patients);
  if (match) {
    result.name = match.person.name;
    result.patientId = match.person.id;
    result.nameScore = match.score;
    if (!match.confident || lowInput) result.lowConfidence.push('name');
  } else {
    const guess = guessNewName(text);
    if (guess) {
      result.name = guess;
      result.isNew = true;
      result.lowConfidence.push('name'); // never accept an unknown name silently
    }
  }

  result.bp = parseBP(tokens);
  if (result.bp && lowInput) result.lowConfidence.push('bp');
  result.month = parseMonth(tokens);
  if (result.month && lowInput) result.lowConfidence.push('month');
  return result;
}

/**
 * Interpret a correction after "nahi", e.g. "nahi, 130" -> BP systolic 130,
 * "nahi, 8 mahina" -> month 8, "nahi, Rekha" -> name.
 * Only the field that was mentioned is returned in `patch`.
 */
export function parseCorrection(text, current, { patients = [], confidence = 1, today = new Date() } = {}) {
  const all = normalizeTokens(text);
  const patch = {};
  const fields = [];

  // "nahi, Hb 10" / "nahi, vajan 55" / "nahi, 40 goli"
  const measures = parseMeasures(all);
  for (const k of ['hb', 'weight', 'ifa']) if (measures[k] !== null) { patch[k] = measures[k]; fields.push(k); }
  const lmp = parseLMP(all, today);
  if (lmp) { patch.lmp = lmp; fields.push('lmp'); }
  // the rest is read without those numbers, so "Hb 9" is never taken as month 9
  const tokens = stripMeasures(all);

  const bp = parseBP(tokens) || (tokens.includes('bp') ? null : parseBP(tokens, { lenient: true }));
  const month = parseMonth(tokens);
  if (bp) { patch.bp = bp; fields.push('bp'); }
  if (month) { patch.month = month; fields.push('month'); }

  if (!bp) {
    const nums = tokens.filter((t) => /^\d{1,3}$/.test(t)).map(Number);
    const single = nums.length === 1 ? nums[0] : null;
    if (single !== null && !month) {
      const hasBPWord = tokens.includes('bp');
      if (single >= 1 && single <= 9 && !hasBPWord) { patch.month = single; fields.push('month'); }
      else if (current?.bp) {
        // one number: decide which half of the BP it replaces
        const dia = current.bp.diastolic;
        const sys = current.bp.systolic;
        const saysLower = hasPhrase(tokens, 'niche') || hasPhrase(tokens, 'neeche') || hasPhrase(tokens, 'diastolic');
        if (!saysLower && isPlausibleBP(single, dia)) { patch.bp = { systolic: single, diastolic: dia }; fields.push('bp'); }
        else if (isPlausibleBP(sys, single)) { patch.bp = { systolic: sys, diastolic: single }; fields.push('bp'); }
      }
    }
  }

  const match = findPersonInText(tokens, patients);
  if (match) {
    patch.name = match.person.name;
    patch.patientId = match.person.id;
    patch.isNew = false;
    fields.push('name');
    if (!match.confident || confidence < LOW_INPUT_CONFIDENCE) patch.nameLow = true;
  }

  const symptoms = parseSymptoms(tokens);
  if (symptoms.length) { patch.symptoms = [...new Set([...(current?.symptoms || []), ...symptoms])]; fields.push('symptoms'); }
  // "soojan nahi hai" -> remove that symptom
  if (current?.symptoms?.length) {
    const removed = current.symptoms.filter((s) => riskConfig.symptoms[s]?.keywords.some((kw) => {
      const idx = tokens.indexOf(lightKey(kw.split(/\s+/)[0]));
      return idx !== -1 && NEGATIONS.includes(tokens[idx + kw.split(/\s+/).length]);
    }));
    if (removed.length) { patch.symptoms = current.symptoms.filter((s) => !removed.includes(s)); fields.push('symptoms'); }
  }
  return { patch, fields };
}

// ------------------------------------------------------------- reminders
const WEEKDAYS = {
  0: ['ravivar', 'itvar', 'raviwar', 'sunday'],
  1: ['somvar', 'somwar', 'somavar', 'monday'],
  2: ['mangalvar', 'mangalwar', 'mangalavar', 'tuesday'],
  3: ['budhvar', 'budhwar', 'budhavar', 'wednesday'],
  4: ['guruvar', 'guruwar', 'brihaspativar', 'thursday'],
  5: ['shukravar', 'shukrawar', 'friday'],
  6: ['shanivar', 'shaniwar', 'saturday'],
};
const addDays = (d, n) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + n); return x; };

/** Date words -> Date (midnight). kal = tomorrow (for reminders), parso = +2, weekday names, "5 tarikh". */
export function parseDate(input, today = new Date()) {
  const tokens = Array.isArray(input) ? input : normalizeTokens(input);
  const has = (...words) => words.some((w) => tokens.includes(lightKey(w)));
  if (has('parso', 'parson', 'parason', 'parva', 'parava') || hasPhrase(tokens, 'day after tomorrow')) return addDays(today, 2);
  if (has('kal', 'kaal', 'tomorrow', 'udya', 'udyaa')) return addDays(today, 1);
  if (['agle hafte', 'agale hafte', 'next week', 'pudhchya athavdyat', 'pudhachya athavadyat'].some((p) => hasPhrase(tokens, p))) return addDays(today, 7);
  if (has('aaj', 'aj', 'today')) return addDays(today, 0);
  for (const [day, words] of Object.entries(WEEKDAYS)) {
    if (words.some((w) => tokens.includes(lightKey(w)))) {
      const diff = (Number(day) - today.getDay() + 7) % 7 || 7;
      return addDays(today, diff);
    }
  }
  const tIdx = tokens.findIndex((t) => ['tarikh', 'tareekh', 'tarkh', 'tarkhela', 'tarikhko', 'date'].map(lightKey).includes(t));
  if (tIdx > 0 && /^\d{1,2}$/.test(tokens[tIdx - 1])) {
    const day = Number(tokens[tIdx - 1]);
    if (day >= 1 && day <= 31) {
      const d = new Date(today.getFullYear(), today.getMonth(), day);
      if (d < addDays(today, 0)) d.setMonth(d.getMonth() + 1);
      return d;
    }
  }
  return null;
}

const PURPOSES = [
  { key: 'anc', words: ['anc', 'prasav purv', 'garbh janch'] },
  { key: 'vaccine', words: ['teeka', 'tika', 'vaccine', 'lasikaran', 'lasi', 'injection'] },
  { key: 'medicine', words: ['dawai', 'davai', 'dava', 'goli', 'iron', 'ifa', 'medicine', 'aushadh'] },
  { key: 'checkup', words: ['checkup', 'janch', 'jaanch', 'tapasani', 'test'] },
];

export function parsePurpose(input) {
  const tokens = Array.isArray(input) ? input : normalizeTokens(input);
  for (const p of PURPOSES) if (p.words.some((w) => hasPhrase(tokens, w))) return p.key;
  return null;
}

/** "Kal Rekha ko yaad dila dena, ANC checkup hai" -> { name, personId, date, purpose } */
export function parseReminder(text, { people = [], today = new Date(), confidence = 1 } = {}) {
  const tokens = normalizeTokens(text);
  const match = findPersonInText(tokens, people);
  return {
    name: match?.person.name || null,
    personId: match?.person.id || null,
    nameLow: match ? (!match.confident || confidence < LOW_INPUT_CONFIDENCE) : false,
    date: parseDate(tokens, today),
    purpose: parsePurpose(tokens) || 'visit',
  };
}

export { HIGH_CONFIDENCE };
