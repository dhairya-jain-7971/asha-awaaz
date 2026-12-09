// Patient roster helpers: pregnancy progress, status, stats, filters, voice search.
import { normalizeTokens } from './normalize.js';
import { scoreName, isNameWord, MIN_MATCH } from './fuzzy.js';
import { toISODate, addDaysISO, lastVisitFor } from './records.js';
import { bpRise, isHighBP } from './risk.js';

export const ROSTER_FILTERS = ['all', 'high_risk', 'third_trimester'];

/** Approximate gestational weeks from the pregnancy month (1 month ≈ 4.33 weeks). */
export const weeksFromMonth = (month) => (month ? Math.min(40, Math.round(month * 4.33)) : 0);
export const progressPercent = (month) => Math.min(100, Math.round((weeksFromMonth(month) / 40) * 100));
export const trimester = (month) => (!month ? null : month <= 3 ? 1 : month <= 6 ? 2 : 3);

/** 9th month: delivery expected soon (ambulance / birth-kit checklist). */
export const isNearDelivery = (p) => !p?.delivered && (p?.pregnancyMonth || 0) >= 9;

/** Primary status for the badge. A patient can also be near delivery while high-risk. */
export const patientStatus = (p) => (p.highRisk ? 'high_risk' : p.delivered ? 'delivered' : isNearDelivery(p) ? 'due_soon' : 'normal');

export function isAncDueThisWeek(p, today = new Date()) {
  if (!p.nextANC || p.delivered) return false;
  return p.nextANC >= toISODate(today) && p.nextANC <= addDaysISO(today, 7);
}

export function rosterStats(patients = [], today = new Date()) {
  return {
    total: patients.length,
    highRisk: patients.filter((p) => p.highRisk).length,
    dueThisWeek: patients.filter((p) => isAncDueThisWeek(p, today)).length,
  };
}

/** Best fuzzy score of any 1–2 word window of the spoken query against a name. */
export function searchScore(query, name) {
  const tokens = normalizeTokens(query).filter(isNameWord);
  let best = 0;
  for (let i = 0; i < tokens.length; i++) {
    for (const len of [1, 2]) {
      if (i + len > tokens.length) continue;
      best = Math.max(best, scoreName(tokens.slice(i, i + len).join(' '), name));
    }
  }
  return best;
}

/**
 * Filter + order the roster. With a query, only fuzzy matches are kept,
 * best match first; otherwise high-risk first, then by pregnancy month.
 */
export function filterRoster(patients = [], { filter = 'all', query = '' } = {}) {
  let list = patients;
  if (filter === 'high_risk') list = list.filter((p) => p.highRisk);
  if (filter === 'third_trimester') list = list.filter((p) => !p.delivered && trimester(p.pregnancyMonth) === 3);
  if (query && query.trim()) {
    return list
      .map((p) => ({ p, s: searchScore(query, p.name) }))
      .filter((x) => x.s >= MIN_MATCH)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.p);
  }
  return [...list].sort((a, b) => Number(b.highRisk) - Number(a.highRisk) || (b.pregnancyMonth || 0) - (a.pregnancyMonth || 0) || a.name.localeCompare(b.name));
}

/** BP went up since the visit before the last one, but is not yet high (140/90). */
export function isBpRising(patientId, visits = []) {
  const [last, before] = visits
    .filter((v) => v.patientId === patientId && v.bp)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  return !!before && !isHighBP(last.bp) && bpRise(before.bp, last.bp).rising;
}

/** Last visit date (ISO) and BP for a patient, or nulls. */
export function lastVisitInfo(patientId, visits = []) {
  const v = lastVisitFor(patientId, visits);
  return { date: v?.date || null, bp: v?.bp || null, visit: v };
}
