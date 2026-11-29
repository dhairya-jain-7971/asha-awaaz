// Mock data for one village: 15 pregnant women, 10 children, past visits.
// Dates are generated relative to "today" so the demo always has vaccinations
// and ANC check-ups due this week. All names and phone numbers are fictional
// placeholders.
import { addDaysISO } from '../lib/records.js';

export const VILLAGE = {
  name: 'Rampur', sector: 'Sector 4', block: 'Bakshi Ka Talab', district: 'Lucknow',
  ashaName: 'Kamla', ashaNameHi: 'कमला',
  phc: 'PHC Rampur', anm: 'Sangeeta Mishra', anmPhone: '+910000000108',
};

const PATIENTS = [
  // [id, name, age, husband, month, highRisk, riskReasons, hb, nextAncInDays]
  ['p01', 'Sunita Devi', 26, 'Ramesh Yadav', 7, false, [], 11.2, 2],
  ['p02', 'Rekha Kumari', 23, 'Suresh Kumar', 5, false, [], 11.8, 1],
  ['p03', 'Pooja Yadav', 21, 'Manoj Yadav', 3, false, [], 12.1, 12],
  ['p04', 'Anita Verma', 29, 'Rajesh Verma', 8, false, [], 10.9, 5],
  ['p05', 'Kavita Patil', 25, 'Santosh Patil', 6, false, [], 11.5, 18],
  ['p06', 'Meena Kumari', 32, 'Dinesh Prasad', 8, true, ['high_bp'], 10.4, 3],
  ['p07', 'Savitri Bai', 35, 'Ram Prakash', 9, false, [], 11.0, 4],
  ['p08', 'Geeta Devi', 27, 'Mahesh Gupta', 4, false, [], 12.4, 20],
  ['p09', 'Lakshmi Pawar', 24, 'Vijay Pawar', 2, false, [], 12.0, 25],
  ['p10', 'Radha Sharma', 22, 'Amit Sharma', 6, false, [], 11.3, 9],
  ['p11', 'Priyanka Singh', 28, 'Arvind Singh', 7, true, ['low_hb'], 7.8, 2],
  ['p12', 'Shanti Devi', 33, 'Kailash Nath', 5, false, [], 11.6, 14],
  ['p13', 'Nirmala Jadhav', 30, 'Ganesh Jadhav', 9, true, ['swelling'], 10.2, 1],
  ['p14', 'Babita Kumari', 20, 'Pappu Kumar', 1, false, [], 12.6, 28],
  ['p15', 'Jyoti Shinde', 26, 'Prakash Shinde', 4, false, [], 11.9, 16],
];

const CHILDREN = [
  // [id, name, mother, ageDays, vaccine due, dueOffsetDays, [given history: [vaccine, daysAgo]]]
  ['c01', 'Aarav', 'Pinki Devi', 44, 'Pentavalent-1, OPV-1, Rota-1', -2, [['BCG, OPV-0, Hep-B birth', 44]]],
  ['c02', 'Priya', 'Sushma Yadav', 70, 'Pentavalent-2, OPV-2', 0, [['Pentavalent-1, OPV-1', 28]]],
  ['c03', 'Rohan', 'Kiran Maurya', 100, 'Pentavalent-3 & IPV-2', 1, [['Pentavalent-2, OPV-2', 30]]],
  ['c04', 'Anjali', 'Rinku Devi', 270, 'Measles-Rubella-1, Vitamin A', 3, [['Pentavalent-3, IPV-2', 160]]],
  ['c05', 'Kabir', 'Neha Gupta', 42, 'Pentavalent-1, OPV-1', 5, [['BCG, OPV-0, Hep-B birth', 41]]],
  ['c06', 'Sneha', 'Mamta Pal', 485, 'MR-2, DPT Booster-1', 6, [['Measles-Rubella-1', 215]]],
  ['c07', 'Arjun', 'Sapna Rawat', 15, 'Pentavalent-1, OPV-1', 27, [['BCG, OPV-0, Hep-B birth', 14]]],
  ['c08', 'Kavya', 'Reena Kushwaha', 60, 'Pentavalent-2, OPV-2', 18, [['Pentavalent-1, OPV-1', 10]]],
  ['c09', 'Vihaan', 'Komal Nishad', 250, 'Measles-Rubella-1', 25, [['Pentavalent-3, IPV-2', 140]]],
  ['c10', 'Ishita', 'Seema Rajput', 120, 'Measles-Rubella-1', 150, [['Pentavalent-3, IPV-2', 3]]],
];

// Past visits: [patientId, daysAgo, sys, dia, symptoms]
const VISITS = [
  ['p01', 12, 128, 84, []],
  ['p02', 6, 118, 76, []],
  ['p06', 4, 148, 96, ['headache']],
  ['p11', 3, 122, 80, []],
  ['p13', 9, 136, 88, ['swelling']],
  ['p04', 2, 124, 82, []],
  ['p07', 15, 130, 86, []],
  ['p10', 20, 116, 74, []],
  ['p03', 18, 110, 70, []],
  ['p05', 25, 120, 78, []],
  ['p08', 22, 114, 72, []],
  ['p09', 27, 112, 74, []],
  ['p12', 16, 118, 80, []],
  ['p14', 24, 108, 70, []],
  ['p15', 19, 120, 76, []],
];

const phone = (n) => `+91000000${String(n).padStart(4, '0')}`;

export function buildSeed(today = new Date()) {
  const patients = PATIENTS.map(([id, name, age, husband, month, highRisk, riskReasons, hb, nextAnc], i) => ({
    id, name, age, husband, village: VILLAGE.name, pregnancyMonth: month,
    highRisk: !!highRisk, riskReasons, hb, nextANC: addDaysISO(today, nextAnc),
    phone: phone(i + 1), synced: true,
  }));
  const children = CHILDREN.map(([id, name, motherName, ageDays, vaccine, due, history], i) => ({
    id, name, motherName, motherPhone: phone(100 + i + 1), dob: addDaysISO(today, -ageDays), village: VILLAGE.name,
    vaccines: [
      ...history.map(([v, daysAgo]) => ({ name: v, due: addDaysISO(today, -daysAgo), given: true, givenOn: addDaysISO(today, -daysAgo) })),
      { name: vaccine, due: addDaysISO(today, due), given: false },
    ],
    synced: true,
  }));
  const visits = VISITS.map(([patientId, daysAgo, sys, dia, symptoms], i) => {
    const p = patients.find((x) => x.id === patientId);
    return {
      id: `v_seed_${i + 1}`, patientId, name: p.name, date: addDaysISO(today, -daysAgo), month: p.pregnancyMonth,
      bp: { systolic: sys, diastolic: dia }, symptoms, flagged: sys >= 140 || dia >= 90 || symptoms.some((s) => s !== 'headache'),
      createdAt: Date.now() - daysAgo * 86400000, synced: true, seed: true,
    };
  });
  return { patients, children, visits, reminders: [] };
}
