// "आज किसके घर जाना है?" – today's home-visit plan, most urgent first.
// One entry per person, with every reason she is on the list. Pure: no storage.
import { toISODate } from './records.js';
import { isNearDelivery } from './roster.js';
import { dueStatus } from './immunization.js';
import { pendingPnc } from './newborn.js';
import { underweightStatus, latestGrowth } from './growth.js';

/** Lower number = visit first. */
export const PLAN_PRIORITY = {
  high_risk: 0, low_birth_weight: 0, severe_underweight: 0, near_delivery: 1, hbnc_late: 1, pnc_late: 1, hbnc_today: 2, pnc_today: 2,
  // underweight: after overdue vaccines, before things merely due today
  anc_late: 3, vaccine_late: 4, underweight: 4.5, anc_today: 5, vaccine_today: 6, reminder: 7,
};

/**
 * Build today's plan.
 * Returns [{ personId, name, kind: 'patient' | 'child', motherName?, reasons: [{ type, days?, vaccine?, purpose?, risk? }] }]
 */
export function todayPlan({ patients = [], children = [], reminders = [], today = new Date() } = {}) {
  const todayISO = toISODate(today);
  const byId = new Map();
  const add = (person, kind, reason) => {
    if (!byId.has(person.id)) {
      byId.set(person.id, { personId: person.id, name: person.name, kind, motherName: person.motherName || null, reasons: [] });
    }
    byId.get(person.id).reasons.push(reason);
  };

  for (const p of patients) {
    if (p.delivered) {
      // mother's check-up after delivery (PNC), on the newborn-visit days
      const pnc = pendingPnc(p, today);
      if (pnc) {
        const s = dueStatus(pnc.due, today);
        add(p, 'patient', s.kind === 'late' ? { type: 'pnc_late', day: pnc.day, days: s.days } : { type: 'pnc_today', day: pnc.day });
      }
      continue;
    }
    if (p.highRisk) add(p, 'patient', { type: 'high_risk', risk: p.riskReasons || [] });
    if (isNearDelivery(p)) add(p, 'patient', { type: 'near_delivery' });
    if (p.nextANC && p.nextANC <= todayISO) {
      const s = dueStatus(p.nextANC, today);
      add(p, 'patient', s.kind === 'late' ? { type: 'anc_late', days: s.days } : { type: 'anc_today' });
    }
  }

  for (const c of children) {
    // newborn home visits (HBNC): the latest scheduled visit that is due by today,
    // if not done yet (a missed earlier one is overtaken by the next)
    const hbnc = (c.hbnc || []).filter((h) => h.due <= todayISO).at(-1);
    if (hbnc && !hbnc.done) {
      if (c.lowBirthWeight) add(c, 'child', { type: 'low_birth_weight', weight: c.birthWeight });
      const s = dueStatus(hbnc.due, today);
      add(c, 'child', s.kind === 'late' ? { type: 'hbnc_late', day: hbnc.day, days: s.days } : { type: 'hbnc_today', day: hbnc.day });
    }
    const uw = underweightStatus(c);
    if (uw) add(c, 'child', { type: uw === 'severe' ? 'severe_underweight' : 'underweight', weight: latestGrowth(c).weight });
    for (const v of c.vaccines || []) {
      if (v.given || v.due > todayISO) continue;
      const s = dueStatus(v.due, today);
      add(c, 'child', s.kind === 'late' ? { type: 'vaccine_late', days: s.days, vaccine: v.name } : { type: 'vaccine_today', vaccine: v.name });
    }
  }

  const people = [...patients, ...children];
  for (const r of reminders) {
    if (r.date !== todayISO) continue;
    const person = people.find((x) => x.id === r.personId) || { id: r.personId || `r:${r.id}`, name: r.name };
    add(person, children.some((c) => c.id === person.id) ? 'child' : 'patient', { type: 'reminder', purpose: r.purpose });
  }

  const rank = (item) => Math.min(...item.reasons.map((r) => PLAN_PRIORITY[r.type]));
  return [...byId.values()]
    .map((item) => ({ ...item, reasons: [...item.reasons].sort((a, b) => PLAN_PRIORITY[a.type] - PLAN_PRIORITY[b.type]) }))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
