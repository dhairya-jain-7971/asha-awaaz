// Mock data for one village: 15 pregnant women, 10 children, some past visits.
// Dates are generated relative to "today" so the demo always has vaccinations due this week.
import { addDaysISO } from '../lib/records.js';

export const VILLAGE = { name: 'Rampur Kalan', block: 'Bakshi Ka Talab', district: 'Lucknow', ashaName: 'Kamla' };

const PATIENTS = [
  // [id, name, age, husband, month, highRisk, riskNote]
  ['p01', 'Sunita Devi', 26, 'Ramesh Yadav', 7, false],
  ['p02', 'Rekha Kumari', 23, 'Suresh Kumar', 5, false],
  ['p03', 'Pooja Yadav', 21, 'Manoj Yadav', 3, false],
  ['p04', 'Anita Verma', 29, 'Rajesh Verma', 8, false],
  ['p05', 'Kavita Patil', 25, 'Santosh Patil', 6, false],
  ['p06', 'Meena Kumari', 32, 'Dinesh Prasad', 8, true, 'high_bp'],
  ['p07', 'Savitri Bai', 35, 'Ram Prakash', 9, false],
  ['p08', 'Geeta Devi', 27, 'Mahesh Gupta', 4, false],
  ['p09', 'Lakshmi Pawar', 24, 'Vijay Pawar', 2, false],
  ['p10', 'Radha Sharma', 22, 'Amit Sharma', 6, false],
  ['p11', 'Priyanka Singh', 28, 'Arvind Singh', 7, true, 'bleeding'],
  ['p12', 'Shanti Devi', 33, 'Kailash Nath', 5, false],
  ['p13', 'Nirmala Jadhav', 30, 'Ganesh Jadhav', 9, true, 'swelling'],
  ['p14', 'Babita Kumari', 20, 'Pappu Kumar', 1, false],
  ['p15', 'Jyoti Shinde', 26, 'Prakash Shinde', 4, false],
];

const CHILDREN = [
  // [id, name, mother, ageDays, vaccine, dueOffsetDays]
  ['c01', 'Aarav', 'Pooja Yadav', 44, 'Pentavalent-1, OPV-1, Rota-1', -2],
  ['c02', 'Priya', 'Shanti Devi', 70, 'Pentavalent-2, OPV-2', 0],
  ['c03', 'Rohan', 'Geeta Devi', 100, 'Pentavalent-3, OPV-3', 1],
  ['c04', 'Anjali', 'Rekha Kumari', 270, 'Measles-Rubella-1, Vitamin A', 3],
  ['c05', 'Kabir', 'Radha Sharma', 42, 'Pentavalent-1, OPV-1', 5],
  ['c06', 'Sneha', 'Lakshmi Pawar', 485, 'MR-2, DPT Booster-1', 6],
  ['c07', 'Arjun', 'Kavita Patil', 15, 'Hepatitis B birth dose check', 20],
  ['c08', 'Kavya', 'Anita Verma', 60, 'Pentavalent-2, OPV-2', 18],
  ['c09', 'Vihaan', 'Jyoti Shinde', 250, 'Measles-Rubella-1', 25],
  ['c10', 'Ishita', 'Babita Kumari', 120, 'Pentavalent-3, OPV-3', 40],
];

// Past visits: [patientId, daysAgo, sys, dia, symptoms]
const VISITS = [
  ['p01', 12, 128, 84, []],
  ['p02', 6, 118, 76, []],
  ['p06', 4, 148, 96, ['headache']],
  ['p11', 3, 122, 80, ['bleeding']],
  ['p13', 9, 136, 88, ['swelling']],
  ['p04', 2, 124, 82, []],
  ['p07', 15, 130, 86, []],
  ['p10', 20, 116, 74, []],
];

export function buildSeed(today = new Date()) {
  const patients = PATIENTS.map(([id, name, age, husband, month, highRisk, riskReason]) => ({
    id, name, age, husband, village: VILLAGE.name, pregnancyMonth: month,
    highRisk: !!highRisk, riskReasons: riskReason ? [riskReason] : [], phone: `98${id.slice(1).padStart(2, '0')}XXXX${(age * 7) % 100}`,
    synced: true,
  }));
  const children = CHILDREN.map(([id, name, motherName, ageDays, vaccine, due]) => ({
    id, name, motherName, dob: addDaysISO(today, -ageDays), village: VILLAGE.name,
    vaccines: [{ name: vaccine, due: addDaysISO(today, due), given: false }],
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
