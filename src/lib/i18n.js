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
    lastVisit: (n, date) => `${n} ki last visit ${date} hui thi.`,
    noVisit: (n) => `${n} ki koi visit nahi mili.`,
    askWhoLast: () => 'Kiski visit poochni hai?',
    askWhoRemind: () => 'Kisko yaad dilana hai?',
    askWhenRemind: () => 'Kab yaad dilana hai?',
    reminderConfirm: (n, date, p) => `${n}, ${date}, ${p}. Sahi hai?`,
    reminderSaved: () => 'Reminder ban gaya. SMS taiyaar hai.',
    report: (v, h, d) => `Is mahine ${v} visit, ${h} high-risk, ${d} teeke baaki.`,
    idleYes: () => 'Bolo didi, kya likhun?',
    reportShare: () => 'WhatsApp khol rahi hoon, didi.',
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
    lastVisit: (n, date) => `${n} chi shevatchi bhet: ${date}.`,
    noVisit: (n) => `${n} chi bhet sapadli nahi.`,
    askWhoLast: () => 'Kunachi bhet vicharaychi?',
    askWhoRemind: () => 'Konala aathvan dyaychi?',
    askWhenRemind: () => 'Kadhi aathvan dyaychi?',
    reminderConfirm: (n, date, p) => `${n}, ${date}, ${p}. Barobar aahe?`,
    reminderSaved: () => 'Reminder zala. SMS tayar aahe.',
    report: (v, h, d) => `Ya mahinyat ${v} bheti, ${h} high-risk, ${d} lasi baaki.`,
    idleYes: () => 'Bola tai, kay lihu?',
    reportShare: () => 'WhatsApp ughadte, tai.',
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
    lastVisit: (n, date) => `${n}'s last visit: ${date}.`,
    noVisit: (n) => `No visit found for ${n}.`,
    askWhoLast: () => 'Whose visit do you want?',
    askWhoRemind: () => 'Whom should I remind?',
    askWhenRemind: () => 'When should I remind?',
    reminderConfirm: (n, date, p) => `${n}, ${date}, ${p}. Correct?`,
    reminderSaved: () => 'Reminder set. SMS is ready.',
    report: (v, h, d) => `This month: ${v} visits, ${h} high-risk, ${d} vaccines due.`,
    idleYes: () => 'Tell me, didi. What should I record?',
    reportShare: () => 'Opening WhatsApp, didi.',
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

// ------------------------------------------- redesigned screens (v2 labels)
// Headings are in Devanagari for Hindi/Marathi; the UI shows the English
// label underneath as a small subtitle. Function values take parameters.
const UI2 = {
  hi: {
    // Devanagari versions of the older labels, so screens don't mix scripts
    reportTitle: 'महीने की रिपोर्ट', visits: 'Visits', highRiskCases: 'High-risk', vaccinesDue: 'टीके बाकी', date: 'तारीख', patient: 'नाम',
    month: 'महीना', symptoms: 'लक्षण', downloadCsv: 'Download CSV', saved: 'Save हुआ', replay: 'फिर सुनो', tapToTalk: 'दबाइए और बोलिए',
    listening: 'सुन रही हूँ…', stop: 'रुको', noEntries: 'अभी कोई रिकॉर्ड नहीं', demoTitle: 'Demo: phrase दबाइए (mic की ज़रूरत नहीं)',
    offline: 'Offline', vaccineList: 'टीका सूची', smsTitle: 'SMS preview (simulated)', namesTitle: 'नाम चुनिए', bpTitle: 'BP चुनिए',
    monthTitle: 'महीना चुनिए', quickVisit: 'Visit लिखो', quickVaccine: 'टीका बाकी', quickReport: 'रिपोर्ट', noiseNote: 'कम भरोसा',
    reminder: 'Reminder', disclaimer: 'यह app इलाज नहीं बताता। सिर्फ़ ANM को सूचना के लिए।', micDenied: 'Mic की permission दीजिए, दीदी।',
    voiceNotSupported: 'इस browser में voice नहीं चलेगा, Demo Mode चलाइए।', close: 'बंद करो', ok: 'ठीक',
    fieldUnit: 'ASHA FIELD UNIT', statusOnline: (n) => (n ? `Online · ${n} sync बाकी` : 'Online · सब sync'), statusOffline: (n) => `Offline · ${n} बाकी`,
    navAwaaz: 'आवाज़', navMareez: 'मरीज़', navTeeka: 'टीका', navReport: 'रिपोर्ट',
    greeting: (name) => `नमस्ते, ${name} दीदी!`, greetingSub: 'बोलिए दीदी, मैं लिख लूँगी',
    alertHighRisk: (n) => `${n} high-risk मरीज़ों को follow-up चाहिए`, dekho: 'देखो',
    listeningTitle: 'सुनाई दे रहा है... बोलिए दीदी', idleMic: 'दबाइए और बोलिए', sampleHint: 'जैसे:',
    liveAudio: 'आपकी आवाज़', confirmBtn: 'सही है ✓', correctBtn: 'ठीक करें', high: 'HIGH',
    recent: 'हाल के रिकॉर्ड', justNow: 'अभी', minsAgo: (n) => `${n} मिनट पहले`, hoursAgo: (n) => `${n} घंटे पहले`, daysAgo: (n) => `${n} दिन पहले`,
    statusSavedSynced: 'Sync हो गया', statusPending: 'Sync बाकी', openSession: 'Session खोलो',
    sessionActive: 'Voice Session चालू', logVisit: 'LOG VISIT', pause: 'Pause: 1.5s', back: 'वापस',
    heard: 'आवाज़ पहचानी गई', extracted: 'आपकी आवाज़ से निकाला', match: (n) => `${n}% match`,
    patientL: 'मरीज़', change: 'बदलो', newPatient: 'नया मरीज़', gestation: 'गर्भावस्था', weeks: (n) => `${n} हफ्ते`,
    signs: 'दिखे लक्षण', redFlag: 'Red Flag', none: 'कोई नहीं', notYet: 'अभी नहीं बताया',
    riskAlert: 'HIGH-RISK ALERT', riskYes: 'हाँ, High-Risk मार्क करो', riskYesSub: "बोलिए 'हाँ' या दबाइए", riskNo: 'नहीं, Normal रखो', riskNoSub: "बोलिए 'नहीं'",
    anmAlert: 'ANM supervisor को तुरंत alert जाएगा (simulated)', phcLink: 'PHC Rampur Link', anmRole: 'ANM supervisor',
    presets: 'शोर के लिए Quick Presets', presetsSub: 'आवाज़ न पहुँचे तो दबाइए', presetNormal: 'Normal', presetBorderline: 'थोड़ा ज़्यादा', presetHigh: 'High',
    sayYesNo: "बोलिए 'हाँ' या 'नहीं'", saveTitle: 'Save करने से पहले जाँचें',
    rosterTitle: 'ग्राम रोस्टर', rosterSub: (n, v) => `${v} · ${n} महिलाएं`, statTotal: 'कुल', statHigh: 'High Risk', statDue: 'इस हफ्ते ANC',
    voiceSearch: 'बोलिए दीदी: किसकी जानकारी चाहिए?', searchFor: (q) => `खोज: "${q}"`, clearSearch: 'हटाओ', noMatch: 'कोई नाम नहीं मिला',
    filterAll: 'सभी', filterHigh: 'High Risk', filterThird: 'तीसरी तिमाही',
    age: (n) => `उम्र ${n}`, progress: (p) => `${p}% पूरा`, lastVisitL: 'पिछली visit', nextAnc: 'अगला ANC',
    statusHigh: 'HIGH RISK', statusNormal: 'Normal · स्वस्थ', statusDueSoon: 'Due soon',
    noteHigh: (anm) => `ANM ${anm} को सूचित किया गया`, noteDue: 'डिलीवरी करीब: 108 और birth kit तैयार रखें', noteNormal: (d) => `अगला ANC: ${d}`,
    boliyeVisit: 'बोलिए Visit', profile: 'Profile देखो',
    reason_high_bp: 'BP ज़्यादा', reason_low_hb: (hb) => `Hb कम (${hb})`, reason_swelling: 'सूजन', reason_bleeding: 'खून आना', reason_reduced_movement: 'हलचल कम',
    husband: 'पति', phone: 'फ़ोन', hb: 'Hb', flags: 'Red flags', history: 'Visit history', call: 'Call करो',
    ambulance: 'Ambulance 108', ambulanceSub: 'डिलीवरी करीब है, नंबर तैयार रखें', dial108: 'Dial 108',
    birthKit: 'Birth Kit Check', kitItems: ['साफ़ कपड़े', 'नया ब्लेड', 'धागा', 'साबुन', 'MCP कार्ड'],
    referral: 'Referral Form', referralTitle: 'Referral summary (simulated)', referralTo: (phc, anm) => `To: ${phc}, ANM ${anm}`,
    referralNote: 'सिर्फ़ जानकारी के लिए। जाँच और इलाज ANM/डॉक्टर तय करेंगे।', simulated: 'Simulated: कुछ भेजा नहीं गया',
    tabVaccines: 'टीका', tabReport: 'मासिक रिपोर्ट', vaccineQuery: 'आज कितना टीका बाकी है?', queryHint: 'दबाइए, जवाब बोलकर सुनाएगी',
    urgentTitle: 'ज़रूरी टीके', mother: (n) => `माँ: ${n}`, ageWeeks: (n) => `${n} हफ्ते`, ageMonths: (n) => `${n} महीने`, required: 'ज़रूरी टीके',
    badgeToday: 'आज DUE', badgeLate: (n) => `${n} दिन लेट`, badgeSoon: (n) => `${n} दिन में`,
    callMother: 'माँ को Call', markGiven: 'दे दिया ✓', confirmGiven: 'पक्का? हाँ ✓', smsSend: 'SMS Reminder', smsSent: 'SMS भेजा ✓',
    viewDetails: 'Details', hideDetails: 'छुपाओ', dob: 'जन्म', pastVaccines: 'पिछले टीके', noUrgent: 'इस हफ्ते कोई टीका बाकी नहीं',
    coverage: 'गाँव कवरेज', coverageLine: (c, t) => `${t} में से ${c} बच्चे up to date`,
    vaccinesGiven: 'टीके दिए', whatsapp: 'WhatsApp पर भेजो', whatsappNote: 'WhatsApp खुलेगा, भेजना आप खुद करेंगी', voiceBar: "बोलिए: 'Report WhatsApp par bhejo'",
    shareText: (r, v) => `Asha-Awaaz report ${r.period} (${v}): ${r.visitCount} visit, ${r.highRiskCount} high-risk, ${r.vaccinesDueCount} teeke baaki, ${r.vaccinesGivenCount} teeke diye.`,
    viewPopupTitle: 'यह prototype मोबाइल वेब के लिए बना है',
    viewPopupText: 'ASHA दीदी फ़ोन इस्तेमाल करती हैं, इसलिए यहाँ स्क्रीन मोबाइल फ्रेम जैसी है। मोबाइल फ्रेम में जारी रखें, या वेब लेआउट पर जाएँ।',
    viewContinue: 'मोबाइल फ्रेम में जारी रखें', viewSwitchWebLink: 'वेब लेआउट के लिए यहाँ क्लिक करें', viewCloseLabel: 'बंद करें (मोबाइल फ्रेम)',
    noteBuilt: 'मोबाइल वेब के लिए बना।', noteViewingMobile: 'अभी: मोबाइल फ्रेम।', noteViewingWeb: 'अभी: वेब लेआउट।',
    noteSwitchWeb: 'वेब लेआउट पर जाएँ', noteSwitchMobile: 'मोबाइल फ्रेम पर जाएँ', noteDismiss: 'नोट छुपाएँ',
    viewControl: 'View', viewMobile: 'मोबाइल फ्रेम', viewWeb: 'वेब लेआउट', viewShowNote: 'नोट फिर दिखाएँ', viewMenuLabel: 'View mode चुनें',
    shortcutHint: 'बोलने के लिए M या Space दबाएँ', noSessionTitle: 'अभी कोई visit नहीं चल रही', noSessionText: 'Mic दबाकर visit बोलिए, यहाँ जानकारी दिखेगी।',
    sideNav: 'मुख्य मेनू', speakNow: 'बोलिए',
    demoOpen: 'Demo phrases', avatar: 'ASHA profile', resetDemo: 'Demo data reset करो', voiceSearchSub: 'आवाज़ से खोज',
  },
  mr: {
    reportTitle: 'मासिक अहवाल', visits: 'भेटी', highRiskCases: 'High-risk', vaccinesDue: 'लसी बाकी', date: 'तारीख', patient: 'नाव',
    month: 'महिना', symptoms: 'लक्षणे', downloadCsv: 'Download CSV', saved: 'Save झाले', replay: 'पुन्हा ऐका', tapToTalk: 'दाबा आणि बोला',
    listening: 'ऐकत आहे…', stop: 'थांबा', noEntries: 'अजून नोंद नाही', demoTitle: 'Demo: वाक्य दाबा (mic नको)',
    offline: 'Offline', vaccineList: 'लस यादी', smsTitle: 'SMS preview (simulated)', namesTitle: 'नाव निवडा', bpTitle: 'BP निवडा',
    monthTitle: 'महिना निवडा', quickVisit: 'भेट लिहा', quickVaccine: 'लसी बाकी', quickReport: 'अहवाल', noiseNote: 'कमी खात्री',
    reminder: 'Reminder', disclaimer: 'हा app उपचार सांगत नाही. फक्त ANM ला सूचना.', micDenied: 'Mic ची परवानगी द्या, ताई.',
    voiceNotSupported: 'या browser मध्ये voice चालत नाही, Demo Mode वापरा.', close: 'बंद करा', ok: 'ठीक',
    fieldUnit: 'ASHA FIELD UNIT', statusOnline: (n) => (n ? `Online · ${n} sync बाकी` : 'Online · सर्व sync'), statusOffline: (n) => `Offline · ${n} बाकी`,
    navAwaaz: 'आवाज', navMareez: 'रुग्ण', navTeeka: 'लसीकरण', navReport: 'अहवाल',
    greeting: (name) => `नमस्कार, ${name} ताई!`, greetingSub: 'बोला ताई, मी लिहून घेते',
    alertHighRisk: (n) => `${n} high-risk रुग्णांना follow-up हवा`, dekho: 'पहा',
    listeningTitle: 'ऐकत आहे... बोला ताई', idleMic: 'दाबा आणि बोला', sampleHint: 'उदा:',
    liveAudio: 'तुमचा आवाज', confirmBtn: 'बरोबर ✓', correctBtn: 'दुरुस्त करा', high: 'HIGH',
    recent: 'अलीकडील नोंदी', justNow: 'आत्ताच', minsAgo: (n) => `${n} मिनिटांपूर्वी`, hoursAgo: (n) => `${n} तासांपूर्वी`, daysAgo: (n) => `${n} दिवसांपूर्वी`,
    statusSavedSynced: 'Sync झाले', statusPending: 'Sync बाकी', openSession: 'Session उघडा',
    sessionActive: 'Voice Session चालू', logVisit: 'LOG VISIT', pause: 'Pause: 1.5s', back: 'मागे',
    heard: 'आवाज ओळखला', extracted: 'तुमच्या आवाजातून काढले', match: (n) => `${n}% match`,
    patientL: 'रुग्ण', change: 'बदला', newPatient: 'नवीन रुग्ण', gestation: 'गर्भावस्था', weeks: (n) => `${n} आठवडे`,
    signs: 'दिसलेली लक्षणे', redFlag: 'Red Flag', none: 'काही नाही', notYet: 'अजून सांगितले नाही',
    riskAlert: 'HIGH-RISK ALERT', riskYes: 'हो, High-Risk मार्क करा', riskYesSub: "बोला 'हो' किंवा दाबा", riskNo: 'नाही, Normal ठेवा', riskNoSub: "बोला 'नाही'",
    anmAlert: 'ANM supervisor ला लगेच alert जाईल (simulated)', phcLink: 'PHC Rampur Link', anmRole: 'ANM supervisor',
    presets: 'आवाजासाठी Quick Presets', presetsSub: 'आवाज पोहोचत नसेल तर दाबा', presetNormal: 'Normal', presetBorderline: 'थोडे जास्त', presetHigh: 'High',
    sayYesNo: "बोला 'हो' किंवा 'नाही'", saveTitle: 'Save करण्यापूर्वी तपासा',
    rosterTitle: 'गाव रोस्टर', rosterSub: (n, v) => `${v} · ${n} महिला`, statTotal: 'एकूण', statHigh: 'High Risk', statDue: 'या आठवड्यात ANC',
    voiceSearch: 'बोला ताई: कोणाची माहिती हवी?', searchFor: (q) => `शोध: "${q}"`, clearSearch: 'काढा', noMatch: 'नाव सापडले नाही',
    filterAll: 'सर्व', filterHigh: 'High Risk', filterThird: 'तिसरी तिमाही',
    age: (n) => `वय ${n}`, progress: (p) => `${p}% पूर्ण`, lastVisitL: 'शेवटची भेट', nextAnc: 'पुढील ANC',
    statusHigh: 'HIGH RISK', statusNormal: 'Normal · निरोगी', statusDueSoon: 'Due soon',
    noteHigh: (anm) => `ANM ${anm} यांना कळवले`, noteDue: 'प्रसूती जवळ: 108 आणि birth kit तयार ठेवा', noteNormal: (d) => `पुढील ANC: ${d}`,
    boliyeVisit: 'बोला Visit', profile: 'Profile पहा',
    reason_high_bp: 'BP जास्त', reason_low_hb: (hb) => `Hb कमी (${hb})`, reason_swelling: 'सूज', reason_bleeding: 'रक्तस्राव', reason_reduced_movement: 'हालचाल कमी',
    husband: 'पती', phone: 'फोन', hb: 'Hb', flags: 'Red flags', history: 'भेटींचा इतिहास', call: 'Call करा',
    ambulance: 'Ambulance 108', ambulanceSub: 'प्रसूती जवळ आहे, नंबर तयार ठेवा', dial108: 'Dial 108',
    birthKit: 'Birth Kit Check', kitItems: ['स्वच्छ कपडे', 'नवीन ब्लेड', 'दोरा', 'साबण', 'MCP कार्ड'],
    referral: 'Referral Form', referralTitle: 'Referral summary (simulated)', referralTo: (phc, anm) => `To: ${phc}, ANM ${anm}`,
    referralNote: 'फक्त माहितीसाठी. तपासणी व उपचार ANM/डॉक्टर ठरवतील.', simulated: 'Simulated: काहीही पाठवले नाही',
    tabVaccines: 'लसीकरण', tabReport: 'मासिक अहवाल', vaccineQuery: 'आज किती लसी बाकी आहेत?', queryHint: 'दाबा, उत्तर बोलून सांगेल',
    urgentTitle: 'तातडीच्या लसी', mother: (n) => `आई: ${n}`, ageWeeks: (n) => `${n} आठवडे`, ageMonths: (n) => `${n} महिने`, required: 'आवश्यक लसी',
    badgeToday: 'आज DUE', badgeLate: (n) => `${n} दिवस उशीर`, badgeSoon: (n) => `${n} दिवसांत`,
    callMother: 'आईला Call', markGiven: 'दिली ✓', confirmGiven: 'नक्की? हो ✓', smsSend: 'SMS Reminder', smsSent: 'SMS पाठवला ✓',
    viewDetails: 'तपशील', hideDetails: 'लपवा', dob: 'जन्म', pastVaccines: 'मागील लसी', noUrgent: 'या आठवड्यात लस बाकी नाही',
    coverage: 'गाव कव्हरेज', coverageLine: (c, t) => `${t} पैकी ${c} मुले up to date`,
    vaccinesGiven: 'लसी दिल्या', whatsapp: 'WhatsApp वर पाठवा', whatsappNote: 'WhatsApp उघडेल, पाठवणे तुम्ही कराल', voiceBar: "बोला: 'Report WhatsApp par bhejo'",
    shareText: (r, v) => `Asha-Awaaz ahwal ${r.period} (${v}): ${r.visitCount} bheti, ${r.highRiskCount} high-risk, ${r.vaccinesDueCount} lasi baaki, ${r.vaccinesGivenCount} lasi dilya.`,
    viewPopupTitle: 'हा prototype मोबाइल वेबसाठी बनवला आहे',
    viewPopupText: 'ASHA ताई फोन वापरतात, म्हणून इथे स्क्रीन मोबाइल फ्रेमसारखी आहे. मोबाइल फ्रेममध्ये पुढे चला, किंवा वेब लेआउटवर जा.',
    viewContinue: 'मोबाइल फ्रेममध्ये पुढे चला', viewSwitchWebLink: 'वेब लेआउटसाठी इथे क्लिक करा', viewCloseLabel: 'बंद करा (मोबाइल फ्रेम)',
    noteBuilt: 'मोबाइल वेबसाठी बनवले.', noteViewingMobile: 'आता: मोबाइल फ्रेम.', noteViewingWeb: 'आता: वेब लेआउट.',
    noteSwitchWeb: 'वेब लेआउटवर जा', noteSwitchMobile: 'मोबाइल फ्रेमवर जा', noteDismiss: 'नोट लपवा',
    viewControl: 'View', viewMobile: 'मोबाइल फ्रेम', viewWeb: 'वेब लेआउट', viewShowNote: 'नोट पुन्हा दाखवा', viewMenuLabel: 'View mode निवडा',
    shortcutHint: 'बोलण्यासाठी M किंवा Space दाबा', noSessionTitle: 'आता कोणतीही भेट सुरू नाही', noSessionText: 'Mic दाबून भेट सांगा, इथे माहिती दिसेल.',
    sideNav: 'मुख्य मेनू', speakNow: 'बोला',
    demoOpen: 'Demo phrases', avatar: 'ASHA profile', resetDemo: 'Demo data reset करा', voiceSearchSub: 'आवाजाने शोध',
  },
  en: {
    fieldUnit: 'ASHA FIELD UNIT', statusOnline: (n) => (n ? `Online (${n} sync pending)` : 'Online · all synced'), statusOffline: (n) => `Offline (${n} pending)`,
    navAwaaz: 'Awaaz', navMareez: 'Mareez', navTeeka: 'Teeka', navReport: 'Report',
    greeting: (name) => `Namaste, ${name} didi!`, greetingSub: "Speak, I'll write it down",
    alertHighRisk: (n) => `${n} high-risk patients need follow-up`, dekho: 'Dekho',
    listeningTitle: 'Listening... speak, didi', idleMic: 'Tap and speak', sampleHint: 'e.g.',
    liveAudio: 'Live Audio', confirmBtn: 'Correct ✓', correctBtn: 'Fix it', high: 'HIGH',
    recent: 'Recent records', justNow: 'just now', minsAgo: (n) => `${n} min ago`, hoursAgo: (n) => `${n} h ago`, daysAgo: (n) => `${n} days ago`,
    statusSavedSynced: 'Synced', statusPending: 'Sync pending', openSession: 'Open session',
    sessionActive: 'Voice Session Active', logVisit: 'LOG VISIT', pause: 'Pause: 1.5s', back: 'Back',
    heard: 'Heard', extracted: 'Extracted from your voice', match: (n) => `${n}% match`,
    patientL: 'Patient', change: 'Change', newPatient: 'New patient', gestation: 'Gestation', weeks: (n) => `${n} weeks`,
    signs: 'Observed signs', redFlag: 'Red Flag', none: 'None', notYet: 'Not said yet',
    riskAlert: 'HIGH-RISK ALERT', riskYes: 'Haan, mark High-Risk', riskYesSub: "say 'Haan' or tap", riskNo: 'Nahi, keep Normal', riskNoSub: "say 'Nahi'",
    anmAlert: 'ANM supervisor will be alerted right away (simulated)', phcLink: 'PHC Rampur Link', anmRole: 'ANM supervisor',
    presets: 'Quick presets for noise', presetsSub: 'Tap if noise blocks your voice', presetNormal: 'Normal', presetBorderline: 'Borderline', presetHigh: 'High',
    sayYesNo: "Say 'haan' or 'nahi'", saveTitle: 'Check before saving',
    rosterTitle: 'Gram Roster', rosterSub: (n, v) => `${v} · ${n} women`, statTotal: 'Total', statHigh: 'High Risk', statDue: 'ANC this week',
    voiceSearch: 'Speak, didi: whose details do you need?', searchFor: (q) => `Search: "${q}"`, clearSearch: 'Clear', noMatch: 'No name matched',
    filterAll: 'All', filterHigh: 'High Risk', filterThird: '3rd trimester',
    age: (n) => `Age ${n}`, progress: (p) => `${p}% done`, lastVisitL: 'Last visit', nextAnc: 'Next ANC',
    statusHigh: 'HIGH RISK', statusNormal: 'Normal · Healthy', statusDueSoon: 'Due soon',
    noteHigh: (anm) => `ANM ${anm} informed`, noteDue: 'Delivery near: keep 108 and birth kit ready', noteNormal: (d) => `Next ANC: ${d}`,
    boliyeVisit: 'Speak visit', profile: 'View profile',
    reason_high_bp: 'High BP', reason_low_hb: (hb) => `Low Hb (${hb})`, reason_swelling: 'Swelling', reason_bleeding: 'Bleeding', reason_reduced_movement: 'Less movement',
    husband: 'Husband', phone: 'Phone', hb: 'Hb', flags: 'Red flags', history: 'Visit history', call: 'Call',
    ambulance: 'Ambulance 108', ambulanceSub: 'Delivery is near, keep the number ready', dial108: 'Dial 108',
    birthKit: 'Birth Kit Check', kitItems: ['Clean cloth', 'New blade', 'Thread', 'Soap', 'MCP card'],
    referral: 'Referral Form', referralTitle: 'Referral summary (simulated)', referralTo: (phc, anm) => `To: ${phc}, ANM ${anm}`,
    referralNote: 'For information only. Examination and treatment are decided by the ANM/doctor.', simulated: 'Simulated: nothing was sent',
    tabVaccines: 'Child Vaccines', tabReport: 'Monthly ANM Report', vaccineQuery: 'How many vaccines are due today?', queryHint: 'Tap, the answer is read aloud',
    urgentTitle: 'Urgent Due Children', mother: (n) => `Mother: ${n}`, ageWeeks: (n) => `${n} weeks`, ageMonths: (n) => `${n} months`, required: 'Required vaccines',
    badgeToday: 'DUE TODAY', badgeLate: (n) => `${n} DAYS LATE`, badgeSoon: (n) => `IN ${n} DAYS`,
    callMother: 'Call mother', markGiven: 'Mark given ✓', confirmGiven: 'Sure? Yes ✓', smsSend: 'SMS Reminder', smsSent: 'SMS Reminder Sent ✓',
    viewDetails: 'View details', hideDetails: 'Hide', dob: 'Born', pastVaccines: 'Past vaccines', noUrgent: 'No vaccines due this week',
    coverage: 'Village coverage', coverageLine: (c, t) => `${c} of ${t} children up to date`,
    vaccinesGiven: 'Vaccines given', whatsapp: 'Send on WhatsApp', whatsappNote: 'Opens WhatsApp; you press send yourself', voiceBar: "Say: 'Report WhatsApp par bhejo'",
    shareText: (r, v) => `Asha-Awaaz report ${r.period} (${v}): ${r.visitCount} visits, ${r.highRiskCount} high-risk, ${r.vaccinesDueCount} vaccines due, ${r.vaccinesGivenCount} given.`,
    viewPopupTitle: 'This prototype was built for mobile web',
    viewPopupText: 'ASHA workers use phones, so the screen size here follows a mobile frame. Continue to see the mobile frame, or switch to the web layout.',
    viewContinue: 'Continue with mobile frame', viewSwitchWebLink: 'Click here for web layout', viewCloseLabel: 'Close (continue with mobile frame)',
    noteBuilt: 'Built for mobile web.', noteViewingMobile: 'Viewing: Mobile frame.', noteViewingWeb: 'Viewing: Web layout.',
    noteSwitchWeb: 'Switch to web layout', noteSwitchMobile: 'Switch to mobile frame', noteDismiss: 'Dismiss note',
    viewControl: 'View', viewMobile: 'Mobile frame', viewWeb: 'Web layout', viewShowNote: 'Show the note again', viewMenuLabel: 'Choose view mode',
    shortcutHint: 'Press M or Space to talk', noSessionTitle: 'No visit in progress', noSessionText: 'Tap the mic and speak a visit; the details appear here.',
    sideNav: 'Main menu', speakNow: 'Speak',
    demoOpen: 'Demo phrases', avatar: 'ASHA profile', resetDemo: 'Reset demo data', voiceSearchSub: 'Voice search',
  },
};

/** Label lookup. Function labels receive the extra arguments. */
export function ui(lang, key, ...args) {
  const v = (UI2[lang] || UI2.hi)[key] ?? (UI[lang] || UI.hi)[key] ?? UI2.en[key] ?? UI.en[key];
  if (v === undefined) return key;
  return typeof v === 'function' ? v(...args) : v;
}

/** "BP 140/90 और सूजन, तीसरी तिमाही में" – why the app flags a visit (never a diagnosis). */
export function riskReasonText(lang, reasons = [], draft = {}, tri = null) {
  const parts = reasons.map((r) => (r === 'high_bp' && draft.bp ? `BP ${draft.bp.systolic}/${draft.bp.diastolic}` : symptomLabel(lang, r, draft.feet)));
  const joiner = { hi: ' और ', mr: ' आणि ', en: ' and ' }[lang] || ' + ';
  const list = parts.join(joiner);
  if (tri !== 3) return list;
  return { hi: `${list}, तीसरी तिमाही में`, mr: `${list}, तिसऱ्या तिमाहीत`, en: `${list} reported in 3rd trimester` }[lang] || list;
}

/** "2 घंटे पहले" */
export function timeAgo(lang, ts, now = Date.now()) {
  const mins = Math.max(0, Math.round((now - ts) / 60000));
  if (mins < 1) return ui(lang, 'justNow');
  if (mins < 60) return ui(lang, 'minsAgo', mins);
  const hours = Math.round(mins / 60);
  if (hours < 24) return ui(lang, 'hoursAgo', hours);
  return ui(lang, 'daysAgo', Math.round(hours / 24));
}
