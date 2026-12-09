// Last menstrual period (LMP) -> expected delivery date (EDD) and pregnancy month.
// "आखिरी माहवारी 10 जून" / "शेवटची पाळी 10 जून" / "last period 10 June".
// EDD = LMP + 280 days (Naegele's rule). Pure functions only.
import { normalizeTokens, lightKey, hasAny } from './normalize.js';
import { toISODate } from './records.js';

const DAY = 86400000;
export const PREGNANCY_DAYS = 280;
/** An LMP further back than this cannot be a current pregnancy (mis-heard date). */
export const MAX_LMP_DAYS = 300;

// Spoken / written month names in Hindi, Marathi and English (any script)
const MONTHS = [
  ['जनवरी', 'janvari', 'january', 'jan', 'जानेवारी', 'janevari'],
  ['फ़रवरी', 'फरवरी', 'farvari', 'farwari', 'february', 'feb', 'फेब्रुवारी', 'febravari', 'phebruvari'],
  ['मार्च', 'march', 'mar'],
  ['अप्रैल', 'aprail', 'april', 'apr', 'एप्रिल', 'epril'],
  ['मई', 'mai', 'may', 'मे'],
  ['जून', 'june', 'jun'],
  ['जुलाई', 'julai', 'july', 'jul', 'जुलै'],
  ['अगस्त', 'agast', 'august', 'aug', 'ऑगस्ट', 'ogast'],
  ['सितंबर', 'सितम्बर', 'sitambar', 'september', 'sep', 'sept', 'सप्टेंबर', 'saptembar'],
  ['अक्टूबर', 'aktubar', 'october', 'oct', 'ऑक्टोबर', 'oktobar'],
  ['नवंबर', 'नवम्बर', 'navambar', 'november', 'nov', 'नोव्हेंबर', 'novembar'],
  ['दिसंबर', 'दिसम्बर', 'disambar', 'december', 'dec', 'डिसेंबर', 'disembar'],
];
const MONTH_KEY = new Map();
MONTHS.forEach((names, i) => names.forEach((n) => normalizeTokens(n).forEach((k) => { if (!MONTH_KEY.has(k)) MONTH_KEY.set(k, i); })));

// "LMP", "आखिरी माहवारी", "पाळी", "मासिक धर्म", "last period", "MC"
const LMP_WORDS = ['lmp', 'mahvari', 'mahavari', 'mahwari', 'mahavaari', 'masik dharm', 'masik dharma', 'pali', 'mc', 'mens', 'menses',
  'period', 'periods', 'mahina band', 'mahavari band'].map((p) => p.split(' ').map(lightKey).join(' '));

const parseISO = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, m - 1, d); };
const midnight = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

/** True if the sentence talks about the last period. */
export const mentionsLMP = (tokens) => hasAny(tokens, LMP_WORDS);

/**
 * The LMP date (ISO) from "आखिरी माहवारी 10 जून", or null.
 * The year is the most recent one that puts the date in the past.
 */
export function parseLMP(input, today = new Date()) {
  const tokens = Array.isArray(input) ? input : normalizeTokens(input);
  if (!mentionsLMP(tokens)) return null;
  const isDay = (t) => /^\d{1,2}$/.test(t || '') && Number(t) >= 1 && Number(t) <= 31;
  for (let i = 0; i < tokens.length; i++) {
    const month = MONTH_KEY.get(tokens[i]);
    if (month === undefined) continue;
    // "10 जून" or "June 10"
    const day = isDay(tokens[i - 1]) ? Number(tokens[i - 1]) : isDay(tokens[i + 1]) ? Number(tokens[i + 1]) : null;
    if (!day) continue;
    const t = midnight(today);
    let d = new Date(t.getFullYear(), month, day);
    if (d.getMonth() !== month) continue; // 31 June
    if (d > t) d = new Date(t.getFullYear() - 1, month, day);
    if ((t - d) / DAY > MAX_LMP_DAYS) return null;
    return toISODate(d);
  }
  return null;
}

/** Expected delivery date (ISO): LMP + 280 days. */
export function eddFromLMP(lmpISO) {
  const d = parseISO(lmpISO);
  d.setDate(d.getDate() + PREGNANCY_DAYS);
  return toISODate(d);
}

/** Completed weeks of pregnancy on `today`. */
export const weeksFromLMP = (lmpISO, today = new Date()) => Math.max(0, Math.floor((midnight(today) - parseISO(lmpISO)) / DAY / 7));

/** Pregnancy month 1..9 on `today` (month 1 = first 30 days). */
export function monthFromLMP(lmpISO, today = new Date()) {
  const days = Math.round((midnight(today) - parseISO(lmpISO)) / DAY);
  return Math.min(9, Math.max(1, Math.floor(days / 30.44) + 1));
}

/** A patient with the pregnancy month worked out from her LMP (if recorded) for today. */
export function withCurrentMonth(patient, today = new Date()) {
  if (!patient?.lmp || patient.delivered) return patient;
  const m = monthFromLMP(patient.lmp, today);
  return m === patient.pregnancyMonth ? patient : { ...patient, pregnancyMonth: m };
}
