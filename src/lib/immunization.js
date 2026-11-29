// Child vaccination helpers: due badges, mark-as-given, village coverage.
import { toISODate } from './records.js';

const DAY = 86400000;
const parseISO = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, m - 1, d); };
const dayDiff = (iso, today) => {
  const t = new Date(today); t.setHours(0, 0, 0, 0);
  return Math.round((parseISO(iso) - t) / DAY);
};

/** { kind: 'late' | 'today' | 'soon' | 'later', days } — days is always >= 0. */
export function dueStatus(dueISO, today = new Date()) {
  const d = dayDiff(dueISO, today);
  if (d < 0) return { kind: 'late', days: -d };
  if (d === 0) return { kind: 'today', days: 0 };
  if (d <= 7) return { kind: 'soon', days: d };
  return { kind: 'later', days: d };
}

/** Child's age as weeks (under 15 weeks) or months. */
export function childAge(dobISO, today = new Date()) {
  const days = Math.max(0, -dayDiff(dobISO, today));
  const weeks = Math.floor(days / 7);
  if (weeks < 15) return { value: weeks, unit: 'weeks' };
  return { value: Math.floor(days / 30.44), unit: 'months' };
}

/** Return a NEW child with that vaccine marked given today (pure, no mutation). */
export function markVaccineGiven(child, vaccineName, today = new Date()) {
  const givenOn = toISODate(today);
  let changed = false;
  const vaccines = (child.vaccines || []).map((v) => {
    if (!changed && v.name === vaccineName && !v.given) { changed = true; return { ...v, given: true, givenOn }; }
    return v;
  });
  return changed ? { ...child, vaccines } : child;
}

/** Remember that a (simulated) SMS reminder was sent for a vaccine. */
export function markSmsSent(child, vaccineName, now = Date.now()) {
  return { ...child, vaccines: (child.vaccines || []).map((v) => (v.name === vaccineName && !v.given ? { ...v, smsSentAt: now } : v)) };
}

/** Up to date for age = no vaccine that is due today or earlier is still pending. */
export function isUpToDate(child, today = new Date()) {
  const t = toISODate(today);
  return !(child.vaccines || []).some((v) => !v.given && v.due <= t);
}

export function coverage(children = [], today = new Date()) {
  const total = children.length;
  const covered = children.filter((c) => isUpToDate(c, today)).length;
  return { covered, total, percent: total ? Math.round((covered / total) * 100) : 0 };
}

/** Vaccines given in the current calendar month. */
export function vaccinesGivenThisMonth(children = [], today = new Date()) {
  const ym = toISODate(today).slice(0, 7);
  let n = 0;
  for (const c of children) for (const v of c.vaccines || []) if (v.given && v.givenOn?.startsWith(ym)) n++;
  return n;
}
