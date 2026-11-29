// Every string the app says or shows, in Hindi (Roman-script Hinglish),
// Marathi (Roman) and English. Spoken replies are kept under 12 words.
import { toSpeakable } from './normalize.js';

export const LANGS = [
  { code: 'hi', label: 'हिंदी', speech: 'hi-IN' },
  { code: 'mr', label: 'मराठी', speech: 'mr-IN' },
  { code: 'en', label: 'English', speech: 'en-IN' },
];
export const speechLang = (code) => LANGS.find((l) => l.code === code)?.speech || 'hi-IN';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const ORDINAL = {
  hi: ['pehla', 'doosra', 'teesra', 'chautha', 'paanchwaan', 'chhatha', 'saatwaan', 'aathwaan', 'nauwaan'],
  mr: ['pahila', 'dusra', 'tisra', 'chautha', 'pachva', 'sahava', 'satava', 'athava', 'navva'],
  en: ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'],
};

const SYMPTOM = {
  hi: { swelling: 'soojan', swelling_feet: 'pair mein soojan', bleeding: 'khoon aana', reduced_movement: 'bachche ki halchal kam', headache: 'sir dard', fever: 'bukhar', vomiting: 'ulti' },
  mr: { swelling: 'suj', swelling_feet: 'payala suj', bleeding: 'raktasrav', reduced_movement: 'balachi halchal kami', headache: 'doke dukhi', fever: 'taap', vomiting: 'ulti' },
  en: { swelling: 'swelling', swelling_feet: 'swelling in feet', bleeding: 'bleeding', reduced_movement: 'less baby movement', headache: 'headache', fever: 'fever', vomiting: 'vomiting' },
};

const RISK_REASON = {
  hi: { high_bp: 'BP zyada hai.', swelling: 'Soojan hai.', bleeding: 'Khoon aa raha hai.', reduced_movement: 'Bachcha kam hil raha hai.' },
  mr: { high_bp: 'BP jast aahe.', swelling: 'Suj aahe.', bleeding: 'Raktasrav hot aahe.', reduced_movement: 'Bal kami halchal karte.' },
  en: { high_bp: 'BP is high.', swelling: 'There is swelling.', bleeding: 'There is bleeding.', reduced_movement: 'Baby is moving less.' },
};

const PURPOSE = {
  hi: { anc: 'ANC checkup', vaccine: 'teeka', medicine: 'dawai', checkup: 'checkup', visit: 'ghar visit' },
  mr: { anc: 'ANC checkup', vaccine: 'lasikaran', medicine: 'aushadh', checkup: 'tapasani', visit: 'gruh bhet' },
  en: { anc: 'ANC checkup', vaccine: 'vaccination', medicine: 'medicine', checkup: 'checkup', visit: 'home visit' },
};

const REL_DAY = {
  hi: ['aaj', 'kal', 'parso'],
  mr: ['aaj', 'udya', 'parva'],
  en: ['today', 'tomorrow', 'day after tomorrow'],
};

export const monthLabel = (lang, m) => {
  const o = ORDINAL[lang] || ORDINAL.hi;
  if (!m || m < 1 || m > 9) return '';
  return lang === 'en' ? `${o[m - 1]} month` : `${o[m - 1]} mahina`;
};

export const symptomLabel = (lang, key, feet = false) => {
  const s = SYMPTOM[lang] || SYMPTOM.hi;
  return key === 'swelling' && feet ? s.swelling_feet : s[key] || key;
};

export const purposeLabel = (lang, key) => (PURPOSE[lang] || PURPOSE.hi)[key] || key;

const parseISO = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, m - 1, d); };

/** "aaj" / "kal" / "24 Nov" */
export function dateLabel(lang, iso, today = new Date()) {
  const d = parseISO(iso);
  const t = new Date(today); t.setHours(0, 0, 0, 0);
  const diff = Math.round((d - t) / 86400000);
  if (diff >= 0 && diff <= 2) return (REL_DAY[lang] || REL_DAY.hi)[diff];
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

export const shortDate = (iso) => { const d = parseISO(iso); return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`; };

const bpText = (bp) => `BP ${bp.systolic} by ${bp.diastolic}`;

function readback(lang, d) {
  const parts = [d.name];
  if (d.month) parts.push(monthLabel(lang, d.month));
  if (d.bp) parts.push(bpText(d.bp));
  for (const s of d.symptoms || []) parts.push(symptomLabel(lang, s, d.feet));
  return parts.join(', ');
}

const first = (name) => String(name).split(/\s+/)[0];

const STRINGS = {
  hi: {
    welcome: () => 'Namaste didi! Mic dabao aur bolo.',
    notHeard: () => 'Sunai nahi diya, dobara bolo.',
    notUnderstood: () => 'Samajh nahi aaya, didi. Dobara bolo.',
    sorry: () => 'Samajh nahi aaya.',
    useButtons: () => 'Button se chuno, didi.',
    sayYesNo: () => 'Haan ya nahi bolo, didi.',
    askName: () => 'Kiski visit hai?',
    askBP: () => 'BP kitna hai?',
    askMonth: () => 'Kaun sa mahina hai?',
    confirmName: (n) => `Naam ${n}? Sahi hai?`,
    confirmNewName: (n) => `Naya naam ${n}. Sahi hai?`,
    confirmBP: (bp) => `${bpText(bp)}? Sahi hai?`,
    confirmMonth: (m) => `${monthLabel('hi', m)}? Sahi hai?`,
    readback: (d) => `${readback('hi', d)}. Sahi hai?`,
    whatToChange: () => 'Kya badalna hai, didi?',
    saved: () => 'Save ho gaya, didi.',
    riskAsk: (r) => `${RISK_REASON.hi[r] || RISK_REASON.hi.high_bp} Isko high-risk mein daalun?`,
    riskMarked: () => 'High-risk mein daal diya. ANM ko batana zaroori hai.',
    alreadyHighRisk: () => 'Save hua. Pehle se high-risk hai. ANM ko batana zaroori hai.',
    riskSkipped: () => 'Theek hai, sirf visit save hui.',
    cancelled: () => 'Theek hai, cancel kar diya.',
    ok: () => 'Theek hai, didi.',
    dueList: (names, more) => `Teeka baaki: ${names.join(', ')}.${more ? ' Aur sunoge?' : ''}`,
    noDue: () => 'Is hafte koi teeka baaki nahi, didi.',
    noMore: () => 'Bas itne hi, didi.',
    lastVisit: (n, date) => `${n} ki last visit ${date} ko thi.`,
    noVisit: (n) => `${n} ki koi visit nahi mili.`,
    askWhoLast: () => 'Kiski visit poochni hai?',
    askWhoRemind: () => 'Kisko yaad dilana hai?',
    askWhenRemind: () => 'Kab yaad dilana hai?',
    reminderConfirm: (n, date, p) => `${n}, ${date}, ${p}. Sahi hai?`,
    reminderSaved: () => 'Reminder ban gaya. SMS taiyaar hai.',
    report: (v, h, d) => `Is mahine ${v} visit, ${h} high-risk, ${d} teeke baaki.`,
    idleYes: () => 'Bolo didi, kya likhun?',
    sms: (n, date, p) => `Namaste ${first(n)} ji, ${date} ${p} hai. Zaroor aaiye. - ASHA didi`,
  },
  mr: {
    welcome: () => 'Namaskar tai! Mic daba ani bola.',
    notHeard: () => 'Aikla nahi, punha bola.',
    notUnderstood: () => 'Samajla nahi, tai. Punha bola.',
    sorry: () => 'Samajla nahi.',
    useButtons: () => 'Button dabun nivda, tai.',
    sayYesNo: () => 'Ho kiva nahi bola, tai.',
    askName: () => 'Kunachi bhet aahe?',
    askBP: () => 'BP kiti aahe?',
    askMonth: () => 'Kitva mahina aahe?',
    confirmName: (n) => `Nav ${n}? Barobar aahe?`,
    confirmNewName: (n) => `Nave nav ${n}. Barobar aahe?`,
    confirmBP: (bp) => `${bpText(bp)}? Barobar aahe?`,
    confirmMonth: (m) => `${monthLabel('mr', m)}? Barobar aahe?`,
    readback: (d) => `${readback('mr', d)}. Barobar aahe?`,
    whatToChange: () => 'Kay badlaycha, tai?',
    saved: () => 'Save zala, tai.',
    riskAsk: (r) => `${RISK_REASON.mr[r] || RISK_REASON.mr.high_bp} High-risk madhe taku?`,
    riskMarked: () => 'High-risk madhe takla. ANM la sangne garjeche aahe.',
    alreadyHighRisk: () => 'Save zala. Aadhich high-risk aahe. ANM la sanga.',
    riskSkipped: () => 'Theek aahe, fakt bhet save zali.',
    cancelled: () => 'Theek aahe, radd kela.',
    ok: () => 'Theek aahe, tai.',
    dueList: (names, more) => `Lasi baaki: ${names.join(', ')}.${more ? ' Ajun aikaycha?' : ''}`,
    noDue: () => 'Ya aathavdyat konachi lasi baaki nahi.',
    noMore: () => 'Evdhech, tai.',
    lastVisit: (n, date) => `${n} chi shevatchi bhet ${date} la zali.`,
    noVisit: (n) => `${n} chi bhet sapadli nahi.`,
    askWhoLast: () => 'Kunachi bhet vicharaychi?',
    askWhoRemind: () => 'Konala aathvan dyaychi?',
    askWhenRemind: () => 'Kadhi aathvan dyaychi?',
    reminderConfirm: (n, date, p) => `${n}, ${date}, ${p}. Barobar aahe?`,
    reminderSaved: () => 'Reminder zala. SMS tayar aahe.',
    report: (v, h, d) => `Ya mahinyat ${v} bheti, ${h} high-risk, ${d} lasi baaki.`,
    idleYes: () => 'Bola tai, kay lihu?',
    sms: (n, date, p) => `Namaskar ${first(n)} tai, ${date} ${p} aahe. Nakki ya. - ASHA tai`,
  },
  en: {
    welcome: () => 'Namaste didi! Tap the mic and speak.',
    notHeard: () => "Didn't hear you, please say again.",
    notUnderstood: () => "Didn't understand, didi. Please say again.",
    sorry: () => "Didn't understand.",
    useButtons: () => 'Please tap a button, didi.',
    sayYesNo: () => 'Please say yes or no, didi.',
    askName: () => 'Whose visit is this?',
    askBP: () => 'What is the BP?',
    askMonth: () => 'Which month of pregnancy?',
    confirmName: (n) => `Name ${n}? Correct?`,
    confirmNewName: (n) => `New name ${n}. Correct?`,
    confirmBP: (bp) => `${bpText(bp)}? Correct?`,
    confirmMonth: (m) => `${monthLabel('en', m)}? Correct?`,
    readback: (d) => `${readback('en', d)}. Correct?`,
    whatToChange: () => 'What should I change, didi?',
    saved: () => 'Saved, didi.',
    riskAsk: (r) => `${RISK_REASON.en[r] || RISK_REASON.en.high_bp} Mark as high-risk?`,
    riskMarked: () => 'Marked high-risk. Please inform the ANM.',
    alreadyHighRisk: () => 'Saved. Already high-risk. Please inform the ANM.',
    riskSkipped: () => 'Okay, only the visit is saved.',
    cancelled: () => 'Okay, cancelled.',
    ok: () => 'Okay, didi.',
    dueList: (names, more) => `Vaccines due: ${names.join(', ')}.${more ? ' Hear more?' : ''}`,
    noDue: () => 'No vaccines due this week, didi.',
    noMore: () => "That's all, didi.",
    lastVisit: (n, date) => `${n}'s last visit was on ${date}.`,
    noVisit: (n) => `No visit found for ${n}.`,
    askWhoLast: () => 'Whose visit do you want?',
    askWhoRemind: () => 'Whom should I remind?',
    askWhenRemind: () => 'When should I remind?',
    reminderConfirm: (n, date, p) => `${n}, ${date}, ${p}. Correct?`,
    reminderSaved: () => 'Reminder set. SMS is ready.',
    report: (v, h, d) => `This month: ${v} visits, ${h} high-risk, ${d} vaccines due.`,
    idleYes: () => 'Tell me, didi. What should I record?',
    sms: (n, date, p) => `Hello ${first(n)}, ${p} is ${date}. Please come. - ASHA worker`,
  },
};

/** Text for a reply key in a language. */
export function t(lang, key, ...args) {
  const table = STRINGS[lang] || STRINGS.hi;
  const fn = table[key] || STRINGS.hi[key];
  if (!fn) return key;
  return fn(...args);
}

/** Build a reply: same words on screen and in speech (numbers digit by digit). */
export function reply(lang, key, args = [], extra = {}) {
  const text = Array.isArray(key)
    ? key.map(([k, a = []]) => t(lang, k, ...a)).join(' ')
    : t(lang, key, ...args);
  return { key: Array.isArray(key) ? key.map((k) => k[0]).join('+') : key, text, speech: toSpeakable(text), lang, ...extra };
}

// ------------------------------------------------------------- UI labels
const UI = {
  hi: {
    tagline: 'Bolo, likh jayega', tapToTalk: 'Dabao aur bolo', listening: 'Sun rahi hoon…', stop: 'Ruko',
    lastEntries: 'Pichhli 5 entries', noEntries: 'Abhi koi entry nahi', demo: 'Demo', demoTitle: 'Demo: phrase dabao (mic ki zarurat nahi)',
    syncPending: 'sync baaki', synced: 'Sab sync', offline: 'Offline', report: 'Report', downloadCsv: 'Download CSV', close: 'Band karo',
    yes: 'Haan', no: 'Nahi', replay: 'Phir suno', highRisk: 'HIGH-RISK', saved: 'Save hua', bpTitle: 'BP chuno', namesTitle: 'Naam chuno',
    monthTitle: 'Mahina chuno', quickVisit: 'Visit likho', quickVaccine: 'Teeka baaki', quickReport: 'Report', smsTitle: 'SMS preview (simulated)',
    simulateOffline: 'Offline test', voiceNotSupported: 'Is browser mein voice nahi chalega, Demo Mode use karo.', micDenied: 'Mic ki permission do, didi.',
    reportTitle: 'Mahine ki report', visits: 'Visits', highRiskCases: 'High-risk', vaccinesDue: 'Teeke baaki', date: 'Tarikh', patient: 'Naam',
    month: 'Mahina', bp: 'BP', symptoms: 'Lakshan', vaccineList: 'Teeka list', village: 'Gaon', youSaid: 'Aapne kaha', clear: 'Mitao', ok: 'Theek',
    send: 'Bhejo', disclaimer: 'Yeh app ilaaj nahi batata. Sirf ANM ko suchna ke liye.', noiseNote: 'kam bharosa', reminder: 'Reminder',
  },
  mr: {
    tagline: 'Bola, lihila jail', tapToTalk: 'Daba ani bola', listening: 'Aikat aahe…', stop: 'Thamba',
    lastEntries: 'Shevatchya 5 nondi', noEntries: 'Ajun nond nahi', demo: 'Demo', demoTitle: 'Demo: vakya daba (mic nako)',
    syncPending: 'sync baaki', synced: 'Sarva sync', offline: 'Offline', report: 'Ahwal', downloadCsv: 'Download CSV', close: 'Band kara',
    yes: 'Ho', no: 'Nahi', replay: 'Punha aika', highRisk: 'HIGH-RISK', saved: 'Save zala', bpTitle: 'BP nivda', namesTitle: 'Nav nivda',
    monthTitle: 'Mahina nivda', quickVisit: 'Bhet liha', quickVaccine: 'Lasi baaki', quickReport: 'Ahwal', smsTitle: 'SMS preview (simulated)',
    simulateOffline: 'Offline test', voiceNotSupported: 'Ya browser madhe voice chalat nahi, Demo Mode vapra.', micDenied: 'Mic chi parvangi dya, tai.',
    reportTitle: 'Mahinyacha ahwal', visits: 'Bheti', highRiskCases: 'High-risk', vaccinesDue: 'Lasi baaki', date: 'Tarikh', patient: 'Nav',
    month: 'Mahina', bp: 'BP', symptoms: 'Lakshane', vaccineList: 'Lasi yadi', village: 'Gaav', youSaid: 'Tumhi mhanala', clear: 'Pusa', ok: 'Theek',
    send: 'Pathva', disclaimer: 'Ha app upchar sangat nahi. Fakt ANM la suchna.', noiseNote: 'kami khatri', reminder: 'Reminder',
  },
  en: {
    tagline: 'Speak, it gets recorded', tapToTalk: 'Tap and speak', listening: 'Listening…', stop: 'Stop',
    lastEntries: 'Last 5 entries', noEntries: 'No entries yet', demo: 'Demo', demoTitle: 'Demo: tap a phrase (no mic needed)',
    syncPending: 'sync pending', synced: 'All synced', offline: 'Offline', report: 'Report', downloadCsv: 'Download CSV', close: 'Close',
    yes: 'Yes', no: 'No', replay: 'Replay', highRisk: 'HIGH-RISK', saved: 'Saved', bpTitle: 'Pick BP', namesTitle: 'Pick name',
    monthTitle: 'Pick month', quickVisit: 'Log visit', quickVaccine: 'Vaccines due', quickReport: 'Report', smsTitle: 'SMS preview (simulated)',
    simulateOffline: 'Offline test', voiceNotSupported: 'Voice not supported in this browser, use Demo Mode', micDenied: 'Please allow the microphone, didi.',
    reportTitle: 'Monthly report', visits: 'Visits', highRiskCases: 'High-risk', vaccinesDue: 'Vaccines due', date: 'Date', patient: 'Name',
    month: 'Month', bp: 'BP', symptoms: 'Symptoms', vaccineList: 'Vaccine list', village: 'Village', youSaid: 'You said', clear: 'Clear', ok: 'OK',
    send: 'Send', disclaimer: 'This app never diagnoses or prescribes. It only flags for the ANM.', noiseNote: 'low confidence', reminder: 'Reminder',
  },
};

export const ui = (lang, key) => (UI[lang] || UI.hi)[key] ?? UI.en[key] ?? key;
