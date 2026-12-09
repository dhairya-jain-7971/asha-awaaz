// Queries over local records: vaccinations due, last visit, monthly report, CSV.
import { evaluateRisk } from './risk.js';
import { formatBP } from './normalize.js';
import { underweightStatus, latestGrowth } from './growth.js';
import { normalizeStock, lowItems } from './stock.js';

export const toISODate = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
export const addDaysISO = (today, n) => { const d = new Date(today); d.setDate(d.getDate() + n); return toISODate(d); };

/** Children with a vaccine not yet given and due on/before today + windowDays (overdue first). */
export function dueVaccinations(children = [], today = new Date(), windowDays = 7) {
  const limit = addDaysISO(today, windowDays);
  const out = [];
  for (const c of children) {
    for (const v of c.vaccines || []) {
      if (!v.given && v.due <= limit) out.push({ childId: c.id, childName: c.name, motherName: c.motherName, vaccine: v.name, due: v.due });
    }
  }
  return out.sort((a, b) => a.due.localeCompare(b.due) || a.childName.localeCompare(b.childName));
}

/** Most recent visit for a patient, or null. */
export function lastVisitFor(patientId, visits = []) {
  return visits
    .filter((v) => v.patientId === patientId)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0))[0] || null;
}

/** Monthly report for the ANM supervisor. */
export function buildReport({ patients = [], children = [], visits = [], today = new Date(), stock = null }) {
  const ym = toISODate(today).slice(0, 7);
  const monthVisits = visits.filter((v) => v.date.startsWith(ym)).sort((a, b) => a.date.localeCompare(b.date));
  const highRisk = patients.filter((p) => p.highRisk);
  // overdue + due in the next 30 days, so the ANM sees what needs planning
  const monthEnd = addDaysISO(today, 30);
  const vaccinesDue = [];
  for (const c of children) {
    for (const v of c.vaccines || []) {
      if (!v.given && v.due <= monthEnd) vaccinesDue.push({ childName: c.name, motherName: c.motherName, vaccine: v.name, due: v.due });
    }
  }
  vaccinesDue.sort((a, b) => a.due.localeCompare(b.due));
  const rows = monthVisits.map((v) => {
    const p = patients.find((x) => x.id === v.patientId);
    return {
      date: v.date,
      name: v.name || p?.name || '',
      month: v.month || '',
      bp: formatBP(v.bp),
      hb: v.hb ?? '',
      weight: v.weight ?? '',
      ifa: v.ifa === true ? 'yes' : v.ifa ?? '',
      symptoms: (v.symptoms || []).join(' '),
      flagged: evaluateRisk(v).flagged,
      highRisk: !!p?.highRisk,
    };
  });
  let vaccinesGivenCount = 0;
  for (const c of children) for (const v of c.vaccines || []) if (v.given && v.givenOn?.startsWith(ym)) vaccinesGivenCount++;
  const births = children
    .filter((c) => c.babyOf && c.dob?.startsWith(ym))
    .map((c) => ({ motherName: c.motherName, dob: c.dob, sex: c.sex, weight: c.birthWeight, low: !!c.lowBirthWeight }));
  return {
    period: ym,
    births,
    birthsCount: births.length,
    ifaTabletsCount: monthVisits.reduce((n, v) => n + (typeof v.ifa === 'number' ? v.ifa : 0), 0),
    underweight: children.filter((c) => underweightStatus(c)).map((c) => ({ name: c.name, motherName: c.motherName, ...latestGrowth(c) })),
    stock: normalizeStock(stock),
    lowStock: lowItems(normalizeStock(stock)),
    lowBirthWeightCount: births.filter((b) => b.low).length,
    vaccinesGivenCount,
    visitCount: monthVisits.length,
    highRiskCount: highRisk.length,
    highRiskNames: highRisk.map((p) => p.name),
    vaccinesDueCount: vaccinesDue.length,
    vaccinesDue,
    rows,
  };
}

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** wa.me share link (opens WhatsApp with the text pre-filled; the app sends nothing itself). */
export const whatsappLink = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;

export function reportToCSV(report) {
  const lines = [
    ['Asha-Awaaz monthly report', report.period].map(csvCell).join(','),
    ['Visits', report.visitCount].join(','),
    ['High-risk cases', report.highRiskCount].join(','),
    ['Vaccinations due', report.vaccinesDueCount].join(','),
    ['Vaccinations given this month', report.vaccinesGivenCount ?? 0].join(','),
    ['Births this month', report.birthsCount ?? 0].join(','),
    ['Low birth weight (under 2.5 kg)', report.lowBirthWeightCount ?? 0].join(','),
    ['Iron (IFA) tablets given', report.ifaTabletsCount ?? 0].join(','),
    ['Underweight children', report.underweight?.length ?? 0].join(','),
    '',
    ['Date', 'Patient', 'Pregnancy month', 'BP', 'Hb', 'Weight (kg)', 'Iron tablets', 'Symptoms', 'Flagged', 'High-risk patient'].join(','),
    ...report.rows.map((r) => [r.date, r.name, r.month, r.bp, r.hb, r.weight, r.ifa, r.symptoms, r.flagged ? 'yes' : 'no', r.highRisk ? 'yes' : 'no'].map(csvCell).join(',')),
    '',
    ['Child', 'Mother', 'Vaccine', 'Due date'].join(','),
    ...report.vaccinesDue.map((v) => [v.childName, v.motherName, v.vaccine, v.due].map(csvCell).join(',')),
    ...(report.underweight?.length ? [
      '',
      ['Child', 'Mother', 'Weighed on', 'Weight (kg)', 'Weight for age'].join(','),
      ...report.underweight.map((u) => [u.name, u.motherName, u.date, u.weight, u.status === 'severe' ? 'severely underweight' : 'underweight'].map(csvCell).join(',')),
    ] : []),
    ...(report.stock ? [
      '',
      ['Medicine stock', 'Count', 'Low'].join(','),
      ...Object.entries(report.stock).map(([k, n]) => [{ ifa: 'Iron (IFA) tablets', ors: 'ORS packets', condom: 'Condoms', pill: 'Contraceptive pill strips' }[k] || k, n, report.lowStock.includes(k) ? 'yes' : 'no'].join(',')),
    ] : []),
    ...(report.births?.length ? [
      '',
      ['Mother', 'Date of birth', 'Sex', 'Birth weight (kg)', 'Low birth weight'].join(','),
      ...report.births.map((b) => [b.motherName, b.dob, b.sex, b.weight, b.low ? 'yes' : 'no'].map(csvCell).join(',')),
    ] : []),
  ];
  return lines.join('\n');
}
