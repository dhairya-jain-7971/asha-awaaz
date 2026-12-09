// Births and newborn home visits (HBNC).
// "सावित्री बाई को बेटा हुआ, वज़न 2.3 किलो" -> mother, sex, birth weight.
// A birth weight under 2.5 kg is FLAGGED for the ANM. Never a diagnosis.
import { normalizeTokens, lightKey } from './normalize.js';
import { findPersonInText } from './fuzzy.js';
import { addDaysISO, toISODate } from './records.js';

/** Birth weight below this (kg) is flagged as low birth weight. */
export const LOW_BIRTH_WEIGHT_KG = 2.5;
/** Home-based newborn care visits, by day of life (day 1 = day of birth). */
export const HBNC_DAYS = [1, 3, 7, 14, 21, 28, 42];
/** Vaccines from the national schedule, by days after birth. */
export const NEWBORN_VACCINES = [
  ['BCG, OPV-0, Hep-B birth', 0],
  ['Pentavalent-1, OPV-1, Rota-1', 42],
  ['Pentavalent-2, OPV-2, Rota-2', 70],
  ['Pentavalent-3, OPV-3, Rota-3, IPV', 98],
  ['Measles-Rubella-1, Vitamin A', 270],
];

const set = (list) => new Set(list.map(lightKey));
const BOY = set(['beta', 'bete', 'laraka', 'ladka', 'larka', 'mulaga', 'mulga', 'boy', 'son', 'putra']);
const GIRL = set(['beti', 'laraki', 'ladki', 'larki', 'mulagi', 'mulgi', 'girl', 'daughter', 'kanya']);
const KG = set(['kilo', 'kg', 'kgs', 'kilogram', 'kilograms', 'kilogr', 'kilograam']);
const GRAM = set(['gram', 'grams', 'gm', 'gms', 'g', 'gram', 'graam']);
const FIXED = { dhai: 2.5, adhai: 2.5, adich: 2.5, adhich: 2.5, derh: 1.5, dedh: 1.5, did: 1.5, dirh: 1.5 };
const PLUS_HALF = set(['sarhe', 'sadhe', 'sade', 'sare', 'sadetin', 'sadhe']);
const PLUS_QUARTER = set(['sava', 'sava']);
const MINUS_QUARTER = set(['paune', 'pavne', 'pavane']);
const SMALL = { do: 2, don: 2, ek: 1, tin: 3, char: 4 };

const isInt = (t) => /^\d+$/.test(t || '');
/** Newborns: 0.5–6 kg. Child growth passes a larger max. */
const plausibleKg = (kg, max = 6) => (kg >= 0.5 && kg <= max ? Math.round(kg * 100) / 100 : null);

/** Number just before index i (handles "2 3" from "2.3", ढाई, साढ़े तीन, सवा दो). */
function numberBefore(tokens, i) {
  const t = tokens[i - 1];
  if (t === undefined) return null;
  if (FIXED[t] !== undefined) return FIXED[t];
  let n = isInt(t) ? Number(t) : SMALL[t];
  if (n === undefined) return null;
  const prev = tokens[i - 2];
  // "2.3 kilo" is tokenised as "2 3 kilo"
  if (isInt(t) && t.length <= 3 && isInt(prev) && prev.length === 1) return Number(`${prev}.${t}`);
  // "12.5 kilo" -> "12 5 kilo" (an older child)
  if (isInt(t) && t.length === 1 && isInt(prev) && prev.length === 2) return Number(`${prev}.${t}`);
  if (PLUS_HALF.has(prev)) n += 0.5;
  else if (PLUS_QUARTER.has(prev)) n += 0.25;
  else if (MINUS_QUARTER.has(prev)) n -= 0.25;
  return n;
}

/**
 * Birth weight in kg from tokens, or null.
 * lenient: a bare number is accepted (she was just asked for the weight).
 */
export function parseWeight(input, { lenient = false, max = 6 } = {}) {
  const plausible = (kg) => plausibleKg(kg, max);
  const tokens = Array.isArray(input) ? input : normalizeTokens(input);
  const kgAt = tokens.findIndex((t) => KG.has(t));
  if (kgAt !== -1) {
    let kg = numberBefore(tokens, kgAt);
    if (kg === null) return null;
    if (isInt(tokens[kgAt + 1]) && GRAM.has(tokens[kgAt + 2])) kg += Number(tokens[kgAt + 1]) / 1000;
    return plausible(kg);
  }
  const gAt = tokens.findIndex((t, i) => GRAM.has(t) && isInt(tokens[i - 1]));
  if (gAt !== -1) return plausible(Number(tokens[gAt - 1]) / 1000);
  if (!lenient) return null;
  const fixed = tokens.find((t) => FIXED[t] !== undefined);
  if (fixed) return FIXED[fixed];
  const nums = tokens.map((t, i) => [t, i]).filter(([t]) => isInt(t));
  if (!nums.length) return null;
  const [[a, ia], b] = nums;
  if (b && b[1] === ia + 1 && (a.length === 1 || (a.length === 2 && b[0].length === 1))) return plausible(Number(`${a}.${b[0]}`));
  const n = Number(a);
  if (n >= 500) return plausible(n / 1000);
  const withPrefix = numberBefore(tokens, ia + 1);
  return plausible(withPrefix ?? n);
}

export function parseSex(input) {
  const tokens = Array.isArray(input) ? input : normalizeTokens(input);
  if (tokens.some((t) => BOY.has(t))) return 'boy';
  if (tokens.some((t) => GIRL.has(t))) return 'girl';
  return null;
}

/** Everything a birth sentence says. Missing parts are null. */
export function parseBirth(text, { patients = [], field = null } = {}) {
  const tokens = normalizeTokens(text);
  const match = findPersonInText(tokens, patients.filter((p) => !p.delivered));
  return {
    motherName: match ? match.person.name : null,
    motherId: match ? match.person.id : null,
    sex: parseSex(tokens),
    weight: parseWeight(tokens, { lenient: field === 'weight' }),
  };
}

export const isLowBirthWeight = (kg) => typeof kg === 'number' && kg < LOW_BIRTH_WEIGHT_KG;

/** The child record for a newborn, with the vaccine and HBNC schedule from today. */
export function buildNewborn({ id, mother, sex, weight, today = new Date() }) {
  const dob = toISODate(today);
  return {
    id,
    name: `Baby of ${mother.name}`,
    babyOf: mother.id,
    motherName: mother.name,
    motherPhone: mother.phone || null,
    village: mother.village || null,
    dob,
    sex,
    birthWeight: weight,
    lowBirthWeight: isLowBirthWeight(weight),
    vaccines: NEWBORN_VACCINES.map(([name, days]) => ({ name, due: addDaysISO(today, days), given: false })),
    hbnc: HBNC_DAYS.map((day) => ({ day, due: addDaysISO(today, day - 1), done: false })),
    isNew: true,
  };
}

/** Return a NEW child with that HBNC visit marked done today (pure). */
export function markHbncDone(child, day, today = new Date()) {
  return { ...child, hbnc: (child.hbnc || []).map((h) => (h.day === day && !h.done ? { ...h, done: true, doneOn: toISODate(today) } : h)) };
}

// ------------------------------------------- mother's check-ups after delivery (PNC)
/** PNC visits for the mother, on the same days as the newborn's home visits (one trip for both). */
export function buildPnc(today = new Date()) {
  return HBNC_DAYS.map((day) => ({ day, due: addDaysISO(today, day - 1), done: false }));
}

/** The PNC check due by today that is not done yet (a missed one is overtaken by the next), or null. */
export function pendingPnc(patient, today = new Date()) {
  const t = toISODate(today);
  const p = (patient?.pnc || []).filter((x) => x.due <= t).at(-1);
  return p && !p.done ? p : null;
}

/** Return a NEW mother with that PNC check marked done today (pure). */
export function markPncDone(patient, day, today = new Date()) {
  return { ...patient, pnc: (patient.pnc || []).map((x) => (x.day === day && !x.done ? { ...x, done: true, doneOn: toISODate(today) } : x)) };
}
