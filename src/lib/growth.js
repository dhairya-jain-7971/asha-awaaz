// Child growth: "आरव का वज़न 4.2 किलो" -> weight-for-age against the WHO
// standard. Below -2 SD is FLAGGED as underweight (below -3 SD: severely)
// for the ANM. Never a diagnosis. Pure functions only.
import growth from '../config/growth.json' with { type: 'json' };
import { toISODate } from './records.js';

export const GROWTH = growth;
export const MAX_AGE_MONTHS = growth.ages[growth.ages.length - 1];

const DAY = 86400000;
const parseISO = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, m - 1, d); };

/** Age in months (with fraction) on `today`. */
export function ageInMonths(dobISO, today = new Date()) {
  const t = new Date(today); t.setHours(0, 0, 0, 0);
  return Math.max(0, (t - parseISO(dobISO)) / DAY / 30.4375);
}

const interpolate = (ages, values, m) => {
  if (m <= ages[0]) return values[0];
  for (let i = 1; i < ages.length; i++) {
    if (m <= ages[i]) {
      const f = (m - ages[i - 1]) / (ages[i] - ages[i - 1]);
      return values[i - 1] + f * (values[i] - values[i - 1]);
    }
  }
  return values[values.length - 1];
};

/**
 * The -2 SD and -3 SD weights (kg) for a child of this age and sex.
 * Unknown sex uses the girls' table (lower cut-offs: fewer false alarms).
 */
export function cutoffs(months, sex) {
  const table = sex === 'boy' ? growth.boy : growth.girl;
  const r = (x) => Math.round(x * 100) / 100;
  return { minus2: r(interpolate(growth.ages, table.minus2, months)), minus3: r(interpolate(growth.ages, table.minus3, months)) };
}

/**
 * 'normal' | 'under' | 'severe', or null when the child is older than
 * 5 years (outside the WHO table).
 */
export function weightStatus({ weight, dob, sex, today = new Date() }) {
  const months = ageInMonths(dob, today);
  if (months > MAX_AGE_MONTHS + 0.5) return null;
  const c = cutoffs(months, sex);
  if (weight < c.minus3) return 'severe';
  if (weight < c.minus2) return 'under';
  return 'normal';
}

/** One growth record for the child (date, weight, status). */
export function growthEntry(child, weight, today = new Date()) {
  return { date: toISODate(today), weight, status: weightStatus({ weight, dob: child.dob, sex: child.sex, today }) };
}

/** Return a NEW child with the weight added (one entry per day: the latest wins). */
export function addGrowth(child, entry) {
  const growthList = [...(child.growth || []).filter((g) => g.date !== entry.date), entry].sort((a, b) => a.date.localeCompare(b.date));
  return { ...child, growth: growthList };
}

/** The latest weight record, or null. */
export const latestGrowth = (child) => (child?.growth?.length ? child.growth[child.growth.length - 1] : null);

/** Underweight on the latest weighing ('under' | 'severe'), else null. */
export function underweightStatus(child) {
  const g = latestGrowth(child);
  return g && (g.status === 'under' || g.status === 'severe') ? g.status : null;
}
