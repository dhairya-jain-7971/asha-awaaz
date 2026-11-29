// Queries over local records: vaccinations due, last visit, monthly report, CSV.
import { evaluateRisk } from './risk.js';
import { formatBP } from './normalize.js';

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
export function buildReport({ patients = [], children = [], visits = [], today = new Date() }) {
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
      symptoms: (v.symptoms || []).join(' '),
      flagged: evaluateRisk(v).flagged,
      highRisk: !!p?.highRisk,
    };
  });
  let vaccinesGivenCount = 0;
  for (const c of children) for (const v of c.vaccines || []) if (v.given && v.givenOn?.startsWith(ym)) vaccinesGivenCount++;
  return {
    period: ym,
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
    '',
    ['Date', 'Patient', 'Pregnancy month', 'BP', 'Symptoms', 'Flagged', 'High-risk patient'].join(','),
    ...report.rows.map((r) => [r.date, r.name, r.month, r.bp, r.symptoms, r.flagged ? 'yes' : 'no', r.highRisk ? 'yes' : 'no'].map(csvCell).join(',')),
    '',
    ['Child', 'Mother', 'Vaccine', 'Due date'].join(','),
    ...report.vaccinesDue.map((v) => [v.childName, v.motherName, v.vaccine, v.due].map(csvCell).join(',')),
  ];
  return lines.join('\n');
}
