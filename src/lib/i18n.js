// Every string the app says or shows, in three separate languages:
//   hi: Hindi in Devanagari   mr: Marathi in Devanagari   en: plain English
// Technical terms (BP, ANC, ANM, PHC, SMS, WhatsApp, CSV, Hb, MCP) stay in Latin.
// The parser still accepts Roman-script Hindi, but it is never shown.
import namesConfig from '../config/names.json' with { type: 'json' };
import { eddFromLMP } from './lmp.js';
import { normalizeStock, lowItems } from './stock.js';

export const LANGS = [
  { code: 'hi', label: 'हिंदी', speech: 'hi-IN' },
  { code: 'mr', label: 'मराठी', speech: 'mr-IN' },
  { code: 'en', label: 'English', speech: 'en-IN' },
];
export const speechLang = (code) => LANGS.find((l) => l.code === code)?.speech || 'hi-IN';
const pick = (table, lang) => table[lang] || table.hi;

// ------------------------------------------------------------------ names
const NAMES = namesConfig.names;
const WORD_MAP = { hi: {}, mr: {} };
for (const [latin, v] of Object.entries(NAMES)) {
  for (const lang of ['hi', 'mr']) {
    const deva = (lang === 'mr' && v.mr) || v.deva;
    const lw = latin.split(/\s+/);
    const dw = deva.split(/\s+/);
    if (lw.length === dw.length) lw.forEach((w, i) => { if (!WORD_MAP[lang][w]) WORD_MAP[lang][w] = dw[i]; });
  }
}

/** Personal / place name in the script of the language ("Sunita Devi" -> "सुनीता देवी"). */
export function localName(lang, name) {
  if (!name) return name;
  // a newborn without a name yet: "Baby of Savitri Bai" -> "सावित्री बाई का बच्चा"
  const baby = /^Baby of (.+)$/.exec(name);
  if (baby) return { hi: `${localName('hi', baby[1])} का बच्चा`, mr: `${localName('mr', baby[1])} यांचे बाळ` }[lang] || name;
  if (lang === 'en') return name;
  const e = NAMES[name];
  if (e) return (lang === 'mr' && e.mr) || e.deva;
  const words = String(name).split(/\s+/);
  const mapped = words.map((w) => WORD_MAP[lang]?.[w]);
  return mapped.every(Boolean) ? mapped.join(' ') : name;
}

// ------------------------------------------------------------ vocabulary
const MONTH_NAMES = {
  hi: ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'],
  mr: ['जानेवारी', 'फेब्रुवारी', 'मार्च', 'एप्रिल', 'मे', 'जून', 'जुलै', 'ऑगस्ट', 'सप्टेंबर', 'ऑक्टोबर', 'नोव्हेंबर', 'डिसेंबर'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

const ORDINAL = {
  hi: ['पहला', 'दूसरा', 'तीसरा', 'चौथा', 'पांचवां', 'छठा', 'सातवां', 'आठवां', 'नौवां'],
  mr: ['पहिला', 'दुसरा', 'तिसरा', 'चौथा', 'पाचवा', 'सहावा', 'सातवा', 'आठवा', 'नववा'],
  en: ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'],
};
const MONTH_WORD = { hi: 'महीना', mr: 'महिना', en: 'month' };

const SYMPTOM = {
  hi: { swelling: 'सूजन', swelling_feet: 'पैर में सूजन', bleeding: 'खून आना', reduced_movement: 'बच्चे की हलचल कम', headache: 'सिर दर्द', fever: 'बुखार', vomiting: 'उल्टी', convulsions: 'झटके / दौरा', blurred_vision: 'धुंधला दिखना', foul_discharge: 'बदबूदार पानी आना' },
  mr: { swelling: 'सूज', swelling_feet: 'पायाला सूज', bleeding: 'रक्तस्राव', reduced_movement: 'बाळाची हालचाल कमी', headache: 'डोकेदुखी', fever: 'ताप', vomiting: 'उलटी', convulsions: 'झटके / आकडी', blurred_vision: 'अंधुक दिसणे', foul_discharge: 'दुर्गंधीयुक्त स्राव' },
  en: { swelling: 'swelling', swelling_feet: 'swelling in feet', bleeding: 'bleeding', reduced_movement: 'less baby movement', headache: 'headache', fever: 'fever', vomiting: 'vomiting', convulsions: 'fits', blurred_vision: 'blurred vision', foul_discharge: 'foul-smelling discharge' },
};

const RISK_REASON = {
  hi: { bp_rising: 'BP बढ़ रहा है।', high_bp: 'BP ज़्यादा है।', swelling: 'सूजन है।', bleeding: 'खून आ रहा है।', reduced_movement: 'बच्चा कम हिल रहा है।', convulsions: 'झटके आए हैं।', blurred_vision: 'धुंधला दिख रहा है।', fever: 'बुखार है।', low_hb: 'Hb कम है।', foul_discharge: 'बदबूदार पानी आ रहा है।' },
  mr: { bp_rising: 'BP वाढत आहे.', high_bp: 'BP जास्त आहे.', swelling: 'सूज आहे.', bleeding: 'रक्तस्राव होत आहे.', reduced_movement: 'बाळाची हालचाल कमी आहे.', convulsions: 'झटके आले आहेत.', blurred_vision: 'अंधुक दिसत आहे.', fever: 'ताप आहे.', low_hb: 'Hb कमी आहे.', foul_discharge: 'दुर्गंधीयुक्त स्राव होत आहे.' },
  en: { bp_rising: 'BP is rising.', high_bp: 'BP is high.', swelling: 'There is swelling.', bleeding: 'There is bleeding.', reduced_movement: 'The baby is moving less.', convulsions: 'She has had fits.', blurred_vision: 'Her vision is blurred.', fever: 'She has fever.', low_hb: 'Hb is low.', foul_discharge: 'There is a foul-smelling discharge.' },
};

const PURPOSE = {
  hi: { anc: 'ANC चेकअप', vaccine: 'टीका', medicine: 'दवाई', checkup: 'जाँच', visit: 'घर विज़िट' },
  mr: { anc: 'ANC तपासणी', vaccine: 'लसीकरण', medicine: 'औषध', checkup: 'तपासणी', visit: 'गृहभेट' },
  en: { anc: 'ANC checkup', vaccine: 'vaccination', medicine: 'medicine', checkup: 'checkup', visit: 'home visit' },
};

const REL_DAY = {
  hi: ['आज', 'कल', 'परसों'],
  mr: ['आज', 'उद्या', 'परवा'],
  en: ['today', 'tomorrow', 'the day after tomorrow'],
};

const BP_JOIN = { hi: 'बटा', mr: 'बाय', en: 'over' };
const POINT = { hi: 'दशमलव', mr: 'दशांश', en: 'point' };
const DIGIT_WORDS = {
  hi: ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ'],
  mr: ['शून्य', 'एक', 'दोन', 'तीन', 'चार', 'पाच', 'सहा', 'सात', 'आठ', 'नऊ'],
  en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
};

export const monthLabel = (lang, m) => {
  if (!m || m < 1 || m > 9) return '';
  return `${pick(ORDINAL, lang)[m - 1]} ${pick(MONTH_WORD, lang)}`;
};

export const symptomLabel = (lang, key, feet = false) => {
  const s = pick(SYMPTOM, lang);
  return key === 'swelling' && feet ? s.swelling_feet : s[key] || key;
};

export const purposeLabel = (lang, key) => pick(PURPOSE, lang)[key] || key;

const parseISO = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, m - 1, d); };

/** "17 Nov" / "17 नवंबर" / "17 नोव्हेंबर" */
export const shortDate = (iso, lang = 'en') => {
  const d = parseISO(iso);
  return `${d.getDate()} ${pick(MONTH_NAMES, lang)[d.getMonth()]}`;
};

/** "आज" / "कल" / "17 नवंबर" */
export function dateLabel(lang, iso, today = new Date()) {
  const d = parseISO(iso);
  const t = new Date(today); t.setHours(0, 0, 0, 0);
  const diff = Math.round((d - t) / 86400000);
  if (diff >= 0 && diff <= 2) return pick(REL_DAY, lang)[diff];
  return shortDate(iso, lang);
}

const SEX = { hi: { boy: 'बेटा', girl: 'बेटी' }, mr: { boy: 'मुलगा', girl: 'मुलगी' }, en: { boy: 'baby boy', girl: 'baby girl' } };
export const sexLabel = (lang, sex) => pick(SEX, lang)[sex] || '';
const KG_WORD = { hi: 'किलो', mr: 'किलो', en: 'kg' };
export const weightText = (lang, kg) => `${kg} ${pick(KG_WORD, lang)}`;

const bpText = (lang, bp) => `BP ${bp.systolic} ${pick(BP_JOIN, lang)} ${bp.diastolic}`;

const WEIGHT_WORD = { hi: 'वज़न', mr: 'वजन', en: 'weight' };
const IFA = {
  hi: (n) => (n === true ? 'आयरन की गोली दी' : `आयरन की ${n} गोली`),
  mr: (n) => (n === true ? 'लोहाच्या गोळ्या दिल्या' : `लोहाच्या ${n} गोळ्या`),
  en: (n) => (n === true ? 'iron tablets given' : `${n} iron tablets`),
};
/** "आयरन की 30 गोली" – iron (IFA) tablets given at a visit. */
export const ifaText = (lang, n) => pick(IFA, lang)(n);
export const motherWeightText = (lang, kg) => `${pick(WEIGHT_WORD, lang)} ${weightText(lang, kg)}`;

const POSTNATAL = { hi: 'प्रसव के बाद जाँच', mr: 'प्रसूतीनंतर तपासणी', en: 'check-up after delivery' };
const LMP_TEXT = {
  hi: (lmp, edd) => `आखिरी माहवारी ${shortDate(lmp, 'hi')}, डिलीवरी की तारीख ${shortDate(edd, 'hi')}`,
  mr: (lmp, edd) => `शेवटची पाळी ${shortDate(lmp, 'mr')}, प्रसूतीची तारीख ${shortDate(edd, 'mr')}`,
  en: (lmp, edd) => `last period ${shortDate(lmp, 'en')}, due date ${shortDate(edd, 'en')}`,
};
/** "आखिरी माहवारी 10 जून, डिलीवरी की तारीख 17 मार्च" */
export const lmpText = (lang, lmp) => pick(LMP_TEXT, lang)(lmp, eddFromLMP(lmp));

// medicine stock items, with the unit she counts in
const STOCK_LABEL = {
  hi: { ifa: 'आयरन की गोली', ors: 'ORS पैकेट', condom: 'कंडोम', pill: 'गर्भनिरोधक गोली के पत्ते' },
  mr: { ifa: 'लोहाच्या गोळ्या', ors: 'ORS पाकिटे', condom: 'कंडोम', pill: 'गर्भनिरोधक गोळ्यांची पाकिटे' },
  en: { ifa: 'iron tablets', ors: 'ORS packets', condom: 'condoms', pill: 'pill strips' },
};
export const stockLabel = (lang, item) => pick(STOCK_LABEL, lang)[item] || '';
const stockParts = (lang, stock) => Object.entries(normalizeStock(stock)).map(([k, n]) => `${stockLabel(lang, k)} ${n}`).join(', ');
const lowNames = (lang, stock) => lowItems(normalizeStock(stock)).map((k) => stockLabel(lang, k));

function readbackParts(lang, d) {
  const parts = [localName(lang, d.name)];
  if (d.postnatal) parts.push(pick(POSTNATAL, lang));
  else if (d.month) parts.push(monthLabel(lang, d.month));
  if (d.bp) parts.push(bpText(lang, d.bp));
  if (d.hb) parts.push(`Hb ${d.hb}`);
  if (d.weight) parts.push(motherWeightText(lang, d.weight));
  if (d.ifa) parts.push(ifaText(lang, d.ifa));
  if (d.lmp) parts.push(lmpText(lang, d.lmp));
  for (const s of d.symptoms || []) parts.push(symptomLabel(lang, s, d.feet));
  return parts.join(', ');
}

const firstWord = (name) => String(name).split(/\s+/)[0];
const names = (lang, list) => list.map((n) => localName(lang, n));

// ----------------------------------------------------- spoken replies
const STRINGS = {
  hi: {
    welcome: () => 'नमस्ते दीदी! माइक दबाइए और बोलिए।',
    notHeard: () => 'सुनाई नहीं दिया, दोबारा बोलिए।',
    notUnderstood: () => 'समझ नहीं आया, दीदी। दोबारा बोलिए।',
    sorry: () => 'समझ नहीं आया।',
    useButtons: () => 'बटन से चुनिए, दीदी।',
    sayYesNo: () => 'हाँ या नहीं बोलिए, दीदी।',
    askName: () => 'किसकी विज़िट है?',
    askBP: () => 'BP कितना है?',
    askMonth: () => 'कौन सा महीना है?',
    confirmName: (n) => `नाम ${localName('hi', n)}? सही है?`,
    confirmNewName: (n) => `नया नाम ${localName('hi', n)}। सही है?`,
    confirmBP: (bp) => `${bpText('hi', bp)}? सही है?`,
    confirmMonth: (m) => `${monthLabel('hi', m)}? सही है?`,
    readback: (d) => `${readbackParts('hi', d)}। सही है?`,
    whatToChange: () => 'क्या बदलना है, दीदी?',
    saved: () => 'सेव हो गया, दीदी।',
    riskAsk: (r) => `${RISK_REASON.hi[r] || RISK_REASON.hi.high_bp} इसे हाई-रिस्क में डालूँ?`,
    riskMarked: () => 'हाई-रिस्क में डाल दिया। ANM को बताना ज़रूरी है।',
    alreadyHighRisk: () => 'सेव हुआ। पहले से हाई-रिस्क है। ANM को बताना ज़रूरी है।',
    riskSkipped: () => 'ठीक है, सिर्फ़ विज़िट सेव हुई।',
    cancelled: () => 'ठीक है, रद्द कर दिया।',
    ok: () => 'ठीक है, दीदी।',
    dueList: (list, more) => `टीका बाकी: ${names('hi', list).join(', ')}।${more ? ' और सुनेंगी?' : ''}`,
    noDue: () => 'इस हफ़्ते कोई टीका बाकी नहीं, दीदी।',
    noMore: () => 'बस इतने ही, दीदी।',
    lastVisit: (n, date) => `${localName('hi', n)} की आखिरी विज़िट ${date} हुई थी।`,
    noVisit: (n) => `${localName('hi', n)} की कोई विज़िट नहीं मिली।`,
    askWhoLast: () => 'किसकी विज़िट पूछनी है?',
    askWhoRemind: () => 'किसको याद दिलाना है?',
    askWhenRemind: () => 'कब याद दिलाना है?',
    reminderConfirm: (n, date, p) => `${localName('hi', n)}, ${date}, ${p}। सही है?`,
    reminderSaved: () => 'रिमाइंडर बन गया। SMS तैयार है।',
    report: (v, h, d) => `इस महीने ${v} विज़िट, ${h} हाई-रिस्क, ${d} टीके बाकी।`,
    idleYes: () => 'बोलिए दीदी, क्या लिखूँ?',
    sms: (n, date, p) => `नमस्ते ${firstWord(localName('hi', n))} जी, ${date} ${p} है। ज़रूर आइए। - आशा दीदी`,
    reportShare: () => 'WhatsApp खोल रही हूँ, दीदी।',
    planList: (list, more, total) => `${total ? `आज ${total} घर जाना है। ` : ''}${names('hi', list).join(', ')}।${more ? ' और सुनेंगी?' : ''}`,
    planEmpty: () => 'आज कोई ज़रूरी विज़िट नहीं, दीदी।',
    savedBpRising: (from, to) => `सेव हो गया। पिछली बार ${bpText('hi', from)} था, अब ${bpText('hi', to)}। BP बढ़ रहा है, ANM को बताइए।`,
    askMother: () => 'किसकी डिलीवरी हुई है?',
    askSex: () => 'बेटा या बेटी?',
    askWeight: () => 'बच्चे का वज़न कितना है?',
    birthReadback: (b) => `${localName('hi', b.motherName)}, ${sexLabel('hi', b.sex)}, वज़न ${weightText('hi', b.weight)}। सही है?`,
    birthSaved: () => 'बधाई हो! बच्चा दर्ज हो गया। टीके और घर विज़िट की तारीखें बन गईं।',
    birthSavedLow: () => 'बच्चा दर्ज हो गया। वज़न 2.5 किलो से कम है। ANM को बताना ज़रूरी है।',
    askWhoDone: (kind) => ({ hbnc: 'किसके बच्चे की विज़िट हुई?', anc: 'किसका ANC हुआ?', pnc: 'किसकी प्रसव के बाद जाँच हुई?' }[kind] || 'किसको टीका लगा?'),
    doneConfirmPnc: (n, day) => `${localName('hi', n)}, प्रसव के बाद जाँच दिन ${day} हो गई। सही है?`,
    noPncDue: (n) => `${localName('hi', n)} की अभी कोई प्रसव के बाद जाँच बाकी नहीं।`,
    askWhichChild: () => 'किस बच्चे का वज़न?',
    askChildWeight: () => 'बच्चे का वज़न कितना है?',
    growthReadback: (n, age, w) => `${localName('hi', n)}, ${age}, वज़न ${weightText('hi', w)}। सही है?`,
    growthSaved: () => 'सेव हो गया। वज़न उम्र के हिसाब से ठीक है।',
    growthUnder: () => 'सेव हो गया। वज़न उम्र के हिसाब से कम है। ANM को बताइए।',
    growthSevere: () => 'सेव हो गया। वज़न उम्र के हिसाब से बहुत कम है। ANM को तुरंत बताइए।',
    growthNoRef: () => 'सेव हो गया, दीदी।',
    stockList: (stock) => `${stockParts('hi', stock)}।${lowNames('hi', stock).length ? ` ${lowNames('hi', stock).join(', ')} कम है, ANM से माँगिए।` : ''}`,
    askStockItem: () => 'कौन सी दवा?',
    askStockQty: (item) => (stockLabel('hi', item) ? `${stockLabel('hi', item)}, कितने?` : 'कितने?'),
    stockConfirm: (item, qty, dir) => `${stockLabel('hi', item)} ${qty} ${dir === 'in' ? 'मिले' : 'दिए'}। सही है?`,
    stockSaved: (item, n, low) => `सेव हो गया। अब ${stockLabel('hi', item)} ${n}।${low === true ? ' स्टॉक कम है, ANM से माँगिए।' : ''}`,
    doneConfirmVaccine: (n, v) => `${localName('hi', n)}, ${v} टीका लग गया। सही है?`,
    doneConfirmHbnc: (n, day) => `${localName('hi', n)}, नवजात विज़िट दिन ${day} हो गई। सही है?`,
    doneConfirmAnc: (n) => `${localName('hi', n)} का ANC चेकअप हो गया। सही है?`,
    doneSaved: (kind, next) => {
      if (!next) return 'दर्ज हो गया, दीदी।';
      return { pnc: `दर्ज हो गया। अगली जाँच ${next}।`, vaccine: `दर्ज हो गया। अगला टीका ${next}।`, hbnc: `दर्ज हो गया। अगली नवजात विज़िट ${next}।`, anc: `दर्ज हो गया। अगला ANC ${next}।` }[kind] || 'दर्ज हो गया, दीदी।';
    },
    noVaccineDue: (n, next) => `${localName('hi', n)} का अभी कोई टीका बाकी नहीं।${next ? ` अगला टीका ${next}।` : ''}`,
    noHbncDue: (n) => `${localName('hi', n)} की अभी कोई नवजात विज़िट बाकी नहीं।`,
    ancNotNeeded: (n) => `${localName('hi', n)} की डिलीवरी हो चुकी है, ANC बाकी नहीं।`,
    doneSkipped: () => 'ठीक है, कुछ नहीं बदला।',
  },
  mr: {
    welcome: () => 'नमस्कार ताई! माइक दाबा आणि बोला.',
    notHeard: () => 'ऐकू आले नाही, पुन्हा बोला.',
    notUnderstood: () => 'समजले नाही, ताई. पुन्हा बोला.',
    sorry: () => 'समजले नाही.',
    useButtons: () => 'बटण दाबून निवडा, ताई.',
    sayYesNo: () => 'हो किंवा नाही म्हणा, ताई.',
    askName: () => 'कोणाची भेट आहे?',
    askBP: () => 'BP किती आहे?',
    askMonth: () => 'कितवा महिना आहे?',
    confirmName: (n) => `नाव ${localName('mr', n)}? बरोबर आहे का?`,
    confirmNewName: (n) => `नवीन नाव ${localName('mr', n)}. बरोबर आहे का?`,
    confirmBP: (bp) => `${bpText('mr', bp)}? बरोबर आहे का?`,
    confirmMonth: (m) => `${monthLabel('mr', m)}? बरोबर आहे का?`,
    readback: (d) => `${readbackParts('mr', d)}. बरोबर आहे का?`,
    whatToChange: () => 'काय बदलायचे आहे, ताई?',
    saved: () => 'सेव्ह झाले, ताई.',
    riskAsk: (r) => `${RISK_REASON.mr[r] || RISK_REASON.mr.high_bp} हाय-रिस्कमध्ये टाकू का?`,
    riskMarked: () => 'हाय-रिस्कमध्ये टाकले. ANM ला सांगणे गरजेचे आहे.',
    alreadyHighRisk: () => 'सेव्ह झाले. आधीच हाय-रिस्क आहे. ANM ला सांगणे गरजेचे आहे.',
    riskSkipped: () => 'ठीक आहे, फक्त भेट सेव्ह झाली.',
    cancelled: () => 'ठीक आहे, रद्द केले.',
    ok: () => 'ठीक आहे, ताई.',
    dueList: (list, more) => `लसीकरण बाकी: ${names('mr', list).join(', ')}.${more ? ' अजून ऐकायचे का?' : ''}`,
    noDue: () => 'या आठवड्यात कोणाचेही लसीकरण बाकी नाही.',
    noMore: () => 'एवढेच, ताई.',
    lastVisit: (n, date) => `${localName('mr', n)} यांची शेवटची भेट: ${date}.`,
    noVisit: (n) => `${localName('mr', n)} यांची भेट सापडली नाही.`,
    askWhoLast: () => 'कोणाची भेट विचारायची आहे?',
    askWhoRemind: () => 'कोणाला आठवण करून द्यायची?',
    askWhenRemind: () => 'कधी आठवण करून द्यायची?',
    reminderConfirm: (n, date, p) => `${localName('mr', n)}, ${date}, ${p}. बरोबर आहे का?`,
    reminderSaved: () => 'आठवण तयार झाली. SMS तयार आहे.',
    report: (v, h, d) => `या महिन्यात ${v} भेटी, ${h} हाय-रिस्क, ${d} लसीकरण बाकी.`,
    idleYes: () => 'बोला ताई, काय लिहू?',
    sms: (n, date, p) => `नमस्कार ${firstWord(localName('mr', n))} ताई, ${date} ${p} आहे. नक्की या. - आशा ताई`,
    reportShare: () => 'WhatsApp उघडत आहे, ताई.',
    planList: (list, more, total) => `${total ? `आज ${total} घरी भेट द्यायची आहे. ` : ''}${names('mr', list).join(', ')}.${more ? ' अजून ऐकायचे का?' : ''}`,
    planEmpty: () => 'आज कोणतीही तातडीची भेट नाही, ताई.',
    savedBpRising: (from, to) => `सेव्ह झाले. मागच्या वेळी ${bpText('mr', from)} होता, आता ${bpText('mr', to)}. BP वाढत आहे, ANM ला कळवा.`,
    askMother: () => 'कोणाची प्रसूती झाली?',
    askSex: () => 'मुलगा की मुलगी?',
    askWeight: () => 'बाळाचे वजन किती आहे?',
    birthReadback: (b) => `${localName('mr', b.motherName)}, ${sexLabel('mr', b.sex)}, वजन ${weightText('mr', b.weight)}. बरोबर आहे का?`,
    birthSaved: () => 'अभिनंदन! बाळाची नोंद झाली. लसीकरण आणि गृहभेटींच्या तारखा तयार झाल्या.',
    birthSavedLow: () => 'बाळाची नोंद झाली. वजन 2.5 किलोपेक्षा कमी आहे. ANM ला सांगणे गरजेचे आहे.',
    askWhoDone: (kind) => ({ hbnc: 'कोणाच्या बाळाची भेट झाली?', anc: 'कोणाची ANC तपासणी झाली?', pnc: 'कोणाची प्रसूतीनंतर तपासणी झाली?' }[kind] || 'कोणाला लस दिली?'),
    doneConfirmPnc: (n, day) => `${localName('mr', n)}, प्रसूतीनंतर तपासणी दिवस ${day} झाली. बरोबर आहे का?`,
    noPncDue: (n) => `${localName('mr', n)}: आता कोणतीही प्रसूतीनंतर तपासणी बाकी नाही.`,
    askWhichChild: () => 'कोणत्या बाळाचे वजन?',
    askChildWeight: () => 'बाळाचे वजन किती आहे?',
    growthReadback: (n, age, w) => `${localName('mr', n)}, ${age}, वजन ${weightText('mr', w)}. बरोबर आहे का?`,
    growthSaved: () => 'सेव्ह झाले. वयानुसार वजन ठीक आहे.',
    growthUnder: () => 'सेव्ह झाले. वयानुसार वजन कमी आहे. ANM ला कळवा.',
    growthSevere: () => 'सेव्ह झाले. वयानुसार वजन खूप कमी आहे. ANM ला लगेच कळवा.',
    growthNoRef: () => 'सेव्ह झाले, ताई.',
    stockList: (stock) => `${stockParts('mr', stock)}.${lowNames('mr', stock).length ? ` ${lowNames('mr', stock).join(', ')} कमी आहे, ANM कडून मागवा.` : ''}`,
    askStockItem: () => 'कोणते औषध?',
    askStockQty: (item) => (stockLabel('mr', item) ? `${stockLabel('mr', item)}, किती?` : 'किती?'),
    stockConfirm: (item, qty, dir) => `${stockLabel('mr', item)} ${qty} ${dir === 'in' ? 'मिळाले' : 'दिले'}. बरोबर आहे का?`,
    stockSaved: (item, n, low) => `सेव्ह झाले. आता ${stockLabel('mr', item)} ${n}.${low === true ? ' साठा कमी आहे, ANM कडून मागवा.' : ''}`,
    doneConfirmVaccine: (n, v) => `${localName('mr', n)}, ${v} लस दिली. बरोबर आहे का?`,
    doneConfirmHbnc: (n, day) => `${localName('mr', n)}, नवजात भेट दिवस ${day} झाली. बरोबर आहे का?`,
    doneConfirmAnc: (n) => `${localName('mr', n)} यांची ANC तपासणी झाली. बरोबर आहे का?`,
    doneSaved: (kind, next) => {
      if (!next) return 'नोंद झाली, ताई.';
      return { pnc: `नोंद झाली. पुढची तपासणी ${next}.`, vaccine: `नोंद झाली. पुढची लस ${next}.`, hbnc: `नोंद झाली. पुढची नवजात भेट ${next}.`, anc: `नोंद झाली. पुढची ANC तपासणी ${next}.` }[kind] || 'नोंद झाली, ताई.';
    },
    noVaccineDue: (n, next) => `${localName('mr', n)}: आता कोणतीही लस बाकी नाही.${next ? ` पुढची लस ${next}.` : ''}`,
    noHbncDue: (n) => `${localName('mr', n)}: आता कोणतीही नवजात भेट बाकी नाही.`,
    ancNotNeeded: (n) => `${localName('mr', n)} यांची प्रसूती झाली आहे, ANC बाकी नाही.`,
    doneSkipped: () => 'ठीक आहे, काहीही बदलले नाही.',
  },
  en: {
    welcome: () => 'Hello! Tap the mic and speak.',
    notHeard: () => "I didn't hear you. Please say it again.",
    notUnderstood: () => "I didn't understand. Please say it again.",
    sorry: () => "I didn't understand.",
    useButtons: () => 'Please tap a button.',
    sayYesNo: () => 'Please say yes or no.',
    askName: () => 'Whose visit is this?',
    askBP: () => 'What is the BP?',
    askMonth: () => 'Which month of pregnancy?',
    confirmName: (n) => `Name: ${n}. Is that correct?`,
    confirmNewName: (n) => `New name: ${n}. Is that correct?`,
    confirmBP: (bp) => `${bpText('en', bp)}. Is that correct?`,
    confirmMonth: (m) => `${monthLabel('en', m)}. Is that correct?`,
    readback: (d) => `${readbackParts('en', d)}. Is that correct?`,
    whatToChange: () => 'What should I change?',
    saved: () => 'Saved.',
    riskAsk: (r) => `${RISK_REASON.en[r] || RISK_REASON.en.high_bp} Mark as high-risk?`,
    riskMarked: () => 'Marked high-risk. Please inform the ANM.',
    alreadyHighRisk: () => 'Saved. Already high-risk. Please inform the ANM.',
    riskSkipped: () => 'Okay, only the visit is saved.',
    cancelled: () => 'Okay, cancelled.',
    ok: () => 'Okay.',
    dueList: (list, more) => `Vaccinations due: ${list.join(', ')}.${more ? ' Hear more?' : ''}`,
    noDue: () => 'No vaccinations are due this week.',
    noMore: () => "That's all.",
    lastVisit: (n, date) => `${n}'s last visit: ${date}.`,
    noVisit: (n) => `No visit found for ${n}.`,
    askWhoLast: () => 'Whose visit do you want to check?',
    askWhoRemind: () => 'Whom should I remind?',
    askWhenRemind: () => 'When should I remind them?',
    reminderConfirm: (n, date, p) => `${n}, ${date}, ${p}. Is that correct?`,
    reminderSaved: () => 'Reminder set. The SMS is ready.',
    report: (v, h, d) => `This month: ${v} visits, ${h} high-risk, ${d} vaccinations due.`,
    idleYes: () => 'Go ahead. What should I record?',
    sms: (n, date, p) => `Hello ${firstWord(n)}, your ${p} is ${date}. Please come. - Your ASHA worker`,
    reportShare: () => 'Opening WhatsApp.',
    planList: (list, more, total) => `${total ? `${total} home visits today. ` : ''}${list.join(', ')}.${more ? ' Hear more?' : ''}`,
    planEmpty: () => 'No urgent home visits today.',
    savedBpRising: (from, to) => `Saved. Last time ${bpText('en', from)}, now ${bpText('en', to)}. The BP is rising; please inform the ANM.`,
    askMother: () => 'Who is the mother?',
    askSex: () => 'Boy or girl?',
    askWeight: () => "What is the baby's weight?",
    birthReadback: (b) => `${b.motherName}, ${sexLabel('en', b.sex)}, weight ${weightText('en', b.weight)}. Is that correct?`,
    birthSaved: () => 'Congratulations! The baby is registered. Vaccine and home-visit dates are set.',
    birthSavedLow: () => 'The baby is registered. The weight is under 2.5 kg. Please inform the ANM.',
    askWhoDone: (kind) => ({ hbnc: "Whose baby's home visit was done?", anc: 'Whose ANC checkup was done?', pnc: "Whose check-up after delivery was done?" }[kind] || 'Who got the vaccine?'),
    doneConfirmPnc: (n, day) => `${n}: check-up after delivery, day ${day}, done. Is that correct?`,
    noPncDue: (n) => `${n} has no check-up after delivery due now.`,
    askWhichChild: () => "Which child's weight?",
    askChildWeight: () => "What is the child's weight?",
    growthReadback: (n, age, w) => `${localName('en', n)}, ${age}, weight ${weightText('en', w)}. Is that correct?`,
    growthSaved: () => 'Saved. The weight is normal for the age.',
    growthUnder: () => 'Saved. The weight is low for the age. Please inform the ANM.',
    growthSevere: () => 'Saved. The weight is very low for the age. Please inform the ANM now.',
    growthNoRef: () => 'Saved.',
    stockList: (stock) => `${stockParts('en', stock)}.${lowNames('en', stock).length ? ` Running low: ${lowNames('en', stock).join(', ')}. Ask the ANM for more.` : ''}`,
    askStockItem: () => 'Which medicine?',
    askStockQty: (item) => (stockLabel('en', item) ? `How many ${stockLabel('en', item)}?` : 'How many?'),
    stockConfirm: (item, qty, dir) => `${qty} ${stockLabel('en', item)} ${dir === 'in' ? 'received' : 'given out'}. Is that correct?`,
    stockSaved: (item, n, low) => `Saved. Now ${n} ${stockLabel('en', item)}.${low === true ? ' Stock is low; ask the ANM for more.' : ''}`,
    doneConfirmVaccine: (n, v) => `${localName('en', n)}: ${v} given. Is that correct?`,
    doneConfirmHbnc: (n, day) => `${localName('en', n)}: newborn visit, day ${day}, done. Is that correct?`,
    doneConfirmAnc: (n) => `${n}: ANC checkup done. Is that correct?`,
    doneSaved: (kind, next) => {
      if (!next) return 'Recorded.';
      return { pnc: `Recorded. Next check-up: ${next}.`, vaccine: `Recorded. Next vaccine: ${next}.`, hbnc: `Recorded. Next newborn visit: ${next}.`, anc: `Recorded. Next ANC: ${next}.` }[kind] || 'Recorded.';
    },
    noVaccineDue: (n, next) => `${localName('en', n)} has no vaccine due now.${next ? ` Next vaccine: ${next}.` : ''}`,
    noHbncDue: (n) => `${localName('en', n)} has no newborn visit due now.`,
    ancNotNeeded: (n) => `${n} has already delivered; no ANC is due.`,
    doneSkipped: () => 'Okay, nothing changed.',
  },
};

/** Text for a reply key in a language. */
export function t(lang, key, ...args) {
  const fn = pick(STRINGS, lang)[key] || STRINGS.en[key];
  return fn ? fn(...args) : key;
}

/** For speech: every number read digit by digit in the reply's language. */
export function speakable(lang, text) {
  const words = pick(DIGIT_WORDS, lang);
  const digits = (n) => n.split('').map((d) => words[d]).join(' ');
  return String(text)
    .replace(/(\d+)\.(\d+)/g, (_, a, b) => `${digits(a)} ${pick(POINT, lang)} ${digits(b)}`)
    .replace(/\d+/g, digits);
}

/** Build a reply: same words on screen and in speech (numbers digit by digit). */
export function reply(lang, key, args = [], extra = {}) {
  const text = Array.isArray(key)
    ? key.map(([k, a = []]) => t(lang, k, ...a)).join(' ')
    : t(lang, key, ...args);
  return { key: Array.isArray(key) ? key.map((k) => k[0]).join('+') : key, text, speech: speakable(lang, text), lang, src: { key, args }, ...extra };
}

// -------------------------------------------------------------- UI labels
const UI = {
  hi: {
    fieldUnit: 'आशा फ़ील्ड यूनिट', place: 'रामपुर सेक्टर 4', villageName: 'रामपुर',
    statusOnline: (n) => (n ? `ऑनलाइन · ${n} सिंक बाकी` : 'ऑनलाइन · सब सिंक'), statusOffline: (n) => `ऑफ़लाइन · ${n} बाकी`,
    navAwaaz: 'आवाज़', navMareez: 'मरीज़', navTeeka: 'टीका', navReport: 'रिपोर्ट',
    greeting: (name) => `नमस्ते, ${name} दीदी!`, greetingSub: 'बोलिए दीदी, मैं लिख लूँगी',
    alertHighRisk: (n) => `${n} हाई-रिस्क मरीज़ों को फ़ॉलो-अप चाहिए`, dekho: 'देखो',
    listeningTitle: 'सुनाई दे रहा है... बोलिए दीदी', idleMic: 'दबाइए और बोलिए', sampleHint: 'जैसे:',
    liveAudio: 'आपकी आवाज़', confirmBtn: 'सही है ✓', correctBtn: 'ठीक करें', high: 'ज़्यादा',
    recent: 'हाल के रिकॉर्ड', justNow: 'अभी', minsAgo: (n) => `${n} मिनट पहले`, hoursAgo: (n) => `${n} घंटे पहले`, daysAgo: (n) => `${n} दिन पहले`,
    statusSavedSynced: 'सिंक हो गया', statusPending: 'सिंक बाकी', openSession: 'सेशन खोलो',
    sessionActive: 'आवाज़ सेशन चालू', logVisit: 'विज़िट दर्ज करें', pause: 'रुकने पर: 1.5 सेकंड', back: 'वापस',
    heard: 'आवाज़ पहचानी गई', extracted: 'आपकी आवाज़ से निकाला', match: (n) => `${n}% मेल`,
    patientL: 'मरीज़', change: 'बदलो', newPatient: 'नया मरीज़', gestation: 'गर्भावस्था', weeks: (n) => `${n} हफ़्ते`,
    signs: 'दिखे लक्षण', redFlag: 'ख़तरे का संकेत', none: 'कोई नहीं', notYet: 'अभी नहीं बताया',
    riskAlert: 'हाई-रिस्क चेतावनी', riskYes: 'हाँ, हाई-रिस्क मार्क करो', riskYesSub: "बोलिए 'हाँ' या दबाइए", riskNo: 'नहीं, सामान्य रखो', riskNoSub: "बोलिए 'नहीं'",
    anmAlert: 'ANM सुपरवाइज़र को तुरंत सूचना जाएगी (सिम्युलेटेड)', phcLink: 'PHC रामपुर संपर्क', anmRole: 'ANM सुपरवाइज़र',
    presets: 'शोर के लिए झटपट बटन', presetsSub: 'आवाज़ न पहुँचे तो दबाइए', presetNormal: 'सामान्य', presetBorderline: 'थोड़ा ज़्यादा', presetHigh: 'ज़्यादा',
    sayYesNo: "बोलिए 'हाँ' या 'नहीं'",
    rosterTitle: 'गाँव की सूची', rosterSub: (n, v) => `${v} · ${n} महिलाएँ`, statTotal: 'कुल', statHigh: 'हाई-रिस्क', statDue: 'इस हफ़्ते ANC',
    voiceSearch: 'बोलिए दीदी: किसकी जानकारी चाहिए?', voiceSearchSub: 'आवाज़ से खोज', searchFor: (q) => `खोज: "${q}"`, clearSearch: 'हटाओ', noMatch: 'कोई नाम नहीं मिला',
    filterAll: 'सभी', filterHigh: 'हाई-रिस्क', filterThird: 'तीसरी तिमाही',
    age: (n) => `उम्र ${n}`, progress: (p) => `${p}% पूरा`, lastVisitL: 'पिछली विज़िट', nextAnc: 'अगला ANC',
    statusHigh: 'हाई-रिस्क', statusNormal: 'सामान्य · स्वस्थ', statusDueSoon: 'डिलीवरी करीब',
    noteHigh: (anm) => `ANM ${anm} को सूचित किया गया`, noteDue: 'डिलीवरी करीब: 108 और बर्थ किट तैयार रखें', noteNormal: (d) => `अगला ANC: ${d}`,
    boliyeVisit: 'बोलकर विज़िट', profile: 'प्रोफ़ाइल देखो',
    reason_high_bp: 'BP ज़्यादा', reason_low_hb: (hb) => `Hb कम (${hb})`, reason_swelling: 'सूजन', reason_bleeding: 'खून आना', reason_reduced_movement: 'हलचल कम',
    reason_convulsions: 'झटके / दौरा', reason_blurred_vision: 'धुंधला दिखना', reason_fever: 'बुखार', reason_bp_rising: 'BP बढ़ रहा है',
    motherWeight: 'वज़न', lowHb: 'Hb कम', edd: 'डिलीवरी की तारीख', lmp: 'आखिरी माहवारी', postnatal: 'प्रसव के बाद जाँच',
    planPnc: 'प्रसव के बाद जाँच', underweight: 'वज़न कम', severeUnderweight: 'वज़न बहुत कम', childWeight: 'वज़न',
    stockTitle: 'दवा का स्टॉक', stockSub: 'कम होने पर ANM से माँगिए', stockLow: 'कम है', stockHear: 'सुनाओ', stockQuery: 'स्टॉक कितना है?', stockPick: 'दवा चुनिए',
    reason_foul_discharge: 'बदबूदार पानी', ifaGiven: 'आयरन की गोली दी', ifa: 'आयरन की गोली', optional: 'बोलें तो', lastAnc: 'पिछला ANC',
    husband: 'पति', phone: 'फ़ोन', hb: 'Hb', flags: 'ख़तरे के संकेत', history: 'विज़िट का इतिहास', call: 'कॉल करो',
    ambulance: 'एम्बुलेंस 108', ambulanceSub: 'डिलीवरी करीब है, नंबर तैयार रखें', dial108: '108 डायल करें',
    birthKit: 'बर्थ किट जाँच', kitItems: ['साफ़ कपड़े', 'नया ब्लेड', 'धागा', 'साबुन', 'MCP कार्ड'],
    referral: 'रेफ़रल फ़ॉर्म', referralTitle: 'रेफ़रल सारांश (सिम्युलेटेड)', referralTo: (phc, anm) => `किसको: ${phc}, ANM ${anm}`,
    referralNote: 'सिर्फ़ जानकारी के लिए। जाँच और इलाज ANM या डॉक्टर तय करेंगे।', simulated: 'सिम्युलेटेड: कुछ भेजा नहीं गया',
    tabVaccines: 'बच्चों के टीके', tabReport: 'मासिक ANM रिपोर्ट', vaccineQuery: 'आज कितना टीका बाकी है?', queryHint: 'दबाइए, जवाब बोलकर सुनाएगी',
    urgentTitle: 'ज़रूरी टीके', mother: (n) => `माँ: ${n}`, ageWeeks: (n) => `${n} हफ़्ते`, ageMonths: (n) => `${n} महीने`, required: 'ज़रूरी टीके',
    badgeToday: 'आज बाकी', badgeLate: (n) => `${n} दिन देर`, badgeSoon: (n) => `${n} दिन में`,
    callMother: 'माँ को कॉल', markGiven: 'लग गया ✓', confirmGiven: 'पक्का? हाँ ✓', smsSend: 'SMS रिमाइंडर', smsSent: 'SMS भेजा ✓',
    viewDetails: 'विवरण', hideDetails: 'छुपाओ', dob: 'जन्म', pastVaccines: 'पिछले टीके', noUrgent: 'इस हफ़्ते कोई टीका बाकी नहीं',
    coverage: 'गाँव में टीकाकरण', coverageLine: (c, n) => `${n} में से ${c} बच्चों के टीके पूरे`,
    vaccinesGiven: 'टीके दिए', whatsapp: 'WhatsApp पर भेजो', whatsappNote: 'WhatsApp खुलेगा, भेजना आप खुद करेंगी', voiceBar: 'बोलिए: "रिपोर्ट WhatsApp पर भेजो"',
    shareText: (r, v) => `Asha-Awaaz रिपोर्ट ${r.period} (${v}): ${r.visitCount} विज़िट, ${r.highRiskCount} हाई-रिस्क, ${r.vaccinesDueCount} टीके बाकी, ${r.vaccinesGivenCount} टीके दिए।`,
    avatar: 'आशा प्रोफ़ाइल', resetDemo: 'डेमो डेटा रीसेट करें',
    viewPopupTitle: 'यह प्रोटोटाइप मोबाइल वेब के लिए बना है',
    viewPopupText: 'आशा दीदी फ़ोन इस्तेमाल करती हैं, इसलिए यहाँ स्क्रीन मोबाइल फ्रेम जैसी है। मोबाइल फ्रेम में जारी रखें, या वेब लेआउट पर जाएँ।',
    viewContinue: 'मोबाइल फ्रेम में जारी रखें', viewSwitchWebLink: 'वेब लेआउट के लिए यहाँ क्लिक करें', viewCloseLabel: 'बंद करें (मोबाइल फ्रेम)',
    noteBuilt: 'मोबाइल वेब के लिए बना।', noteViewingMobile: 'अभी: मोबाइल फ्रेम।', noteViewingWeb: 'अभी: वेब लेआउट।',
    noteSwitchWeb: 'वेब लेआउट पर जाएँ', noteSwitchMobile: 'मोबाइल फ्रेम पर जाएँ', noteDismiss: 'नोट छुपाएँ',
    viewControl: 'व्यू', viewMobile: 'मोबाइल फ्रेम', viewWeb: 'वेब लेआउट', viewShowNote: 'नोट फिर दिखाएँ', viewMenuLabel: 'व्यू चुनें',
    shortcutHint: 'बोलने के लिए M या Space दबाएँ', noSessionTitle: 'अभी कोई विज़िट नहीं चल रही', noSessionText: 'माइक दबाकर विज़िट बोलिए, यहाँ जानकारी दिखेगी।',
    sideNav: 'मुख्य मेनू', speakNow: 'बोलिए',
    tapToTalk: 'दबाइए और बोलिए', listening: 'सुन रही हूँ…', stop: 'रुको', noEntries: 'अभी कोई रिकॉर्ड नहीं',
    demo: 'डेमो', demoTitle: 'डेमो वाक्य (माइक की ज़रूरत नहीं)', demoHint: 'हर वाक्य असली आवाज़ वाले रास्ते से ही चलता है।',
    online: 'ऑनलाइन', offline: 'ऑफ़लाइन', report: 'रिपोर्ट', downloadCsv: 'CSV डाउनलोड करें', close: 'बंद करो', yes: 'हाँ', no: 'नहीं', replay: 'फिर सुनो',
    highRisk: 'हाई-रिस्क', saved: 'सेव हुआ', bpTitle: 'BP चुनिए', namesTitle: 'नाम चुनिए', typeNameHint: 'या नाम लिखिए', useTypedName: 'यह नाम लें', monthTitle: 'महीना चुनिए',
    quickVisit: 'विज़िट लिखो', quickVaccine: 'टीका बाकी', quickReport: 'रिपोर्ट', smsTitle: 'SMS झलक (सिम्युलेटेड)', smsTo: 'किसको',
    simulateOffline: 'ऑफ़लाइन टेस्ट', voiceNotSupported: 'इस ब्राउज़र में आवाज़ नहीं चलेगी, डेमो मोड चलाइए।',
    micDenied: 'माइक की अनुमति दीजिए, दीदी। ब्राउज़र के पता-बार में माइक आइकन दबाकर अनुमति दें।', networkError: 'आवाज़ पहचानने की सेवा से जुड़ नहीं पाए। इंटरनेट जाँचिए, या डेमो और बटन इस्तेमाल कीजिए।',
    micBusy: 'माइक नहीं मिला या कोई दूसरा ऐप उसे इस्तेमाल कर रहा है। माइक जाँचकर फिर दबाइए।', micSilent: 'माइक से कोई आवाज़ नहीं आई। देखिए माइक म्यूट तो नहीं है और सही माइक चुना है।',
    langUnsupported: 'यह ब्राउज़र इस भाषा में आवाज़ नहीं पहचानता। Chrome इस्तेमाल कीजिए।', speechUnknown: 'आवाज़ पहचान शुरू नहीं हुई। पेज दोबारा खोलकर फिर कोशिश कीजिए।',
    reportTitle: 'महीने की रिपोर्ट', visits: 'विज़िट', highRiskCases: 'हाई-रिस्क', vaccinesDue: 'टीके बाकी', date: 'तारीख', patient: 'नाम',
    month: 'महीना', bp: 'BP', symptoms: 'लक्षण', vaccineList: 'टीका सूची', youSaid: 'आपने कहा', ok: 'ठीक',
    disclaimer: 'यह ऐप इलाज नहीं बताता। सिर्फ़ ANM को सूचना देने के लिए है।', noiseNote: 'कम भरोसा', reminder: 'रिमाइंडर',
    notHeard: 'सुनाई नहीं दिया, दोबारा बोलिए।',
    yesWord: 'हाँ', noWord: 'नहीं', monthPhrase: (m) => `${m} महीना`,
    quickDates: [['आज', 'आज'], ['कल', 'कल'], ['परसों', 'परसों']],
    searchChips: ['सुनीता की जानकारी', 'मीना', 'लक्ष्मी'],
    planTitle: 'आज का प्लान', planSub: (n) => `${n} घर, ज़रूरी वाले पहले`, planHear: 'सुनाओ', planMore: (n) => `और ${n} घर देखो`, planLess: 'कम दिखाओ', planQuery: 'आज किसके घर जाना है?',
    planNone: 'आज कोई ज़रूरी विज़िट नहीं', planAncLate: (n) => `ANC ${n} दिन देर`, planAncToday: 'ANC आज', planVaccine: 'टीका', seeVaccines: 'टीका देखो',
    birthTitle: 'जन्म दर्ज हुआ', sexBoy: 'बेटा', sexGirl: 'बेटी', sexTitle: 'बेटा या बेटी?', weightTitle: 'वज़न चुनिए', weightKg: (n) => `${n} किलो`,
    lowBirthWeight: 'कम वज़न', birthWeight: 'जन्म का वज़न', hbncTitle: 'नवजात की घर विज़िट', hbncShort: 'नवजात विज़िट', hbncDay: (n) => `दिन ${n}`,
    hbncDone: 'विज़िट हो गई ✓', statusDelivered: 'डिलीवरी हो गई', births: 'जन्म',
    bpRising: 'BP बढ़ रहा है', prevBP: (bp) => `पिछली बार: ${bp}`, bpTrend: 'BP का रुझान', systolic: 'ऊपर वाला', diastolic: 'नीचे वाला', bpLimit: '140/90 सीमा',
  },
  mr: {
    fieldUnit: 'आशा फील्ड युनिट', place: 'रामपूर सेक्टर 4', villageName: 'रामपूर',
    statusOnline: (n) => (n ? `ऑनलाइन · ${n} सिंक बाकी` : 'ऑनलाइन · सर्व सिंक'), statusOffline: (n) => `ऑफलाइन · ${n} बाकी`,
    navAwaaz: 'आवाज', navMareez: 'रुग्ण', navTeeka: 'लसीकरण', navReport: 'अहवाल',
    greeting: (name) => `नमस्कार, ${name} ताई!`, greetingSub: 'बोला ताई, मी लिहून घेते',
    alertHighRisk: (n) => `${n} हाय-रिस्क रुग्णांचा पाठपुरावा करायचा आहे`, dekho: 'पहा',
    listeningTitle: 'ऐकत आहे... बोला ताई', idleMic: 'दाबा आणि बोला', sampleHint: 'उदा.:',
    liveAudio: 'तुमचा आवाज', confirmBtn: 'बरोबर ✓', correctBtn: 'दुरुस्त करा', high: 'जास्त',
    recent: 'अलीकडील नोंदी', justNow: 'आत्ताच', minsAgo: (n) => `${n} मिनिटांपूर्वी`, hoursAgo: (n) => `${n} तासांपूर्वी`, daysAgo: (n) => `${n} दिवसांपूर्वी`,
    statusSavedSynced: 'सिंक झाले', statusPending: 'सिंक बाकी', openSession: 'सत्र उघडा',
    sessionActive: 'आवाज सत्र सुरू', logVisit: 'भेट नोंदवा', pause: 'थांबल्यावर: 1.5 सेकंद', back: 'मागे',
    heard: 'आवाज ओळखला', extracted: 'तुमच्या आवाजातून काढलेले', match: (n) => `${n}% जुळले`,
    patientL: 'रुग्ण', change: 'बदला', newPatient: 'नवीन रुग्ण', gestation: 'गर्भावस्था', weeks: (n) => `${n} आठवडे`,
    signs: 'दिसलेली लक्षणे', redFlag: 'धोक्याचे चिन्ह', none: 'काही नाही', notYet: 'अजून सांगितले नाही',
    riskAlert: 'हाय-रिस्क सूचना', riskYes: 'हो, हाय-रिस्क म्हणून नोंदवा', riskYesSub: "'हो' म्हणा किंवा दाबा", riskNo: 'नाही, सामान्य ठेवा', riskNoSub: "'नाही' म्हणा",
    anmAlert: 'ANM पर्यवेक्षकांना लगेच कळवले जाईल (सिम्युलेटेड)', phcLink: 'PHC रामपूर संपर्क', anmRole: 'ANM पर्यवेक्षक',
    presets: 'गोंगाटासाठी झटपट बटणे', presetsSub: 'आवाज पोहोचत नसेल तर दाबा', presetNormal: 'सामान्य', presetBorderline: 'थोडे जास्त', presetHigh: 'जास्त',
    sayYesNo: "'हो' किंवा 'नाही' म्हणा",
    rosterTitle: 'गावातील यादी', rosterSub: (n, v) => `${v} · ${n} महिला`, statTotal: 'एकूण', statHigh: 'हाय-रिस्क', statDue: 'या आठवड्यात ANC',
    voiceSearch: 'बोला ताई: कोणाची माहिती हवी?', voiceSearchSub: 'आवाजाने शोध', searchFor: (q) => `शोध: "${q}"`, clearSearch: 'काढा', noMatch: 'नाव सापडले नाही',
    filterAll: 'सर्व', filterHigh: 'हाय-रिस्क', filterThird: 'तिसरी तिमाही',
    age: (n) => `वय ${n}`, progress: (p) => `${p}% पूर्ण`, lastVisitL: 'शेवटची भेट', nextAnc: 'पुढील ANC',
    statusHigh: 'हाय-रिस्क', statusNormal: 'सामान्य · निरोगी', statusDueSoon: 'प्रसूती जवळ',
    noteHigh: (anm) => `ANM ${anm} यांना कळवले`, noteDue: 'प्रसूती जवळ: 108 आणि प्रसूती किट तयार ठेवा', noteNormal: (d) => `पुढील ANC: ${d}`,
    boliyeVisit: 'बोलून भेट', profile: 'प्रोफाइल पहा',
    reason_high_bp: 'BP जास्त', reason_low_hb: (hb) => `Hb कमी (${hb})`, reason_swelling: 'सूज', reason_bleeding: 'रक्तस्राव', reason_reduced_movement: 'हालचाल कमी',
    reason_convulsions: 'झटके / आकडी', reason_blurred_vision: 'अंधुक दिसणे', reason_fever: 'ताप', reason_bp_rising: 'BP वाढत आहे',
    motherWeight: 'वजन', lowHb: 'Hb कमी', edd: 'प्रसूतीची तारीख', lmp: 'शेवटची पाळी', postnatal: 'प्रसूतीनंतर तपासणी',
    planPnc: 'प्रसूतीनंतर तपासणी', underweight: 'वजन कमी', severeUnderweight: 'वजन खूप कमी', childWeight: 'वजन',
    stockTitle: 'औषधांचा साठा', stockSub: 'कमी झाल्यास ANM कडून मागवा', stockLow: 'कमी', stockHear: 'ऐका', stockQuery: 'साठा किती शिल्लक आहे?', stockPick: 'औषध निवडा',
    reason_foul_discharge: 'दुर्गंधीयुक्त स्राव', ifaGiven: 'लोहाच्या गोळ्या दिल्या', ifa: 'लोहाच्या गोळ्या', optional: 'सांगितल्यास', lastAnc: 'मागील ANC',
    husband: 'पती', phone: 'फोन', hb: 'Hb', flags: 'धोक्याची चिन्हे', history: 'भेटींचा इतिहास', call: 'कॉल करा',
    ambulance: 'रुग्णवाहिका 108', ambulanceSub: 'प्रसूती जवळ आहे, नंबर तयार ठेवा', dial108: '108 डायल करा',
    birthKit: 'प्रसूती किट तपासणी', kitItems: ['स्वच्छ कपडे', 'नवीन ब्लेड', 'दोरा', 'साबण', 'MCP कार्ड'],
    referral: 'संदर्भ फॉर्म', referralTitle: 'संदर्भ सारांश (सिम्युलेटेड)', referralTo: (phc, anm) => `प्रति: ${phc}, ANM ${anm}`,
    referralNote: 'फक्त माहितीसाठी. तपासणी व उपचार ANM किंवा डॉक्टर ठरवतील.', simulated: 'सिम्युलेटेड: काहीही पाठवले नाही',
    tabVaccines: 'मुलांचे लसीकरण', tabReport: 'मासिक ANM अहवाल', vaccineQuery: 'आज किती लसीकरण बाकी आहे?', queryHint: 'दाबा, उत्तर बोलून सांगेल',
    urgentTitle: 'तातडीचे लसीकरण', mother: (n) => `आई: ${n}`, ageWeeks: (n) => `${n} आठवडे`, ageMonths: (n) => `${n} महिने`, required: 'आवश्यक लसी',
    badgeToday: 'आज बाकी', badgeLate: (n) => `${n} दिवस उशीर`, badgeSoon: (n) => `${n} दिवसांत`,
    callMother: 'आईला कॉल', markGiven: 'दिली ✓', confirmGiven: 'नक्की? हो ✓', smsSend: 'SMS आठवण', smsSent: 'SMS पाठवला ✓',
    viewDetails: 'तपशील', hideDetails: 'लपवा', dob: 'जन्म', pastVaccines: 'मागील लसी', noUrgent: 'या आठवड्यात लसीकरण बाकी नाही',
    coverage: 'गावातील लसीकरण', coverageLine: (c, n) => `${n} पैकी ${c} मुलांचे लसीकरण पूर्ण`,
    vaccinesGiven: 'दिलेल्या लसी', whatsapp: 'WhatsApp वर पाठवा', whatsappNote: 'WhatsApp उघडेल, पाठवणे तुम्ही कराल', voiceBar: 'बोला: "अहवाल WhatsApp वर पाठवा"',
    shareText: (r, v) => `Asha-Awaaz अहवाल ${r.period} (${v}): ${r.visitCount} भेटी, ${r.highRiskCount} हाय-रिस्क, ${r.vaccinesDueCount} लसीकरण बाकी, ${r.vaccinesGivenCount} लसी दिल्या.`,
    avatar: 'आशा प्रोफाइल', resetDemo: 'डेमो डेटा रीसेट करा',
    viewPopupTitle: 'हा प्रोटोटाइप मोबाइल वेबसाठी बनवला आहे',
    viewPopupText: 'आशा ताई फोन वापरतात, म्हणून इथे स्क्रीन मोबाइल फ्रेमसारखी आहे. मोबाइल फ्रेममध्ये पुढे चला, किंवा वेब लेआउटवर जा.',
    viewContinue: 'मोबाइल फ्रेममध्ये पुढे चला', viewSwitchWebLink: 'वेब लेआउटसाठी इथे क्लिक करा', viewCloseLabel: 'बंद करा (मोबाइल फ्रेम)',
    noteBuilt: 'मोबाइल वेबसाठी बनवले.', noteViewingMobile: 'आता: मोबाइल फ्रेम.', noteViewingWeb: 'आता: वेब लेआउट.',
    noteSwitchWeb: 'वेब लेआउटवर जा', noteSwitchMobile: 'मोबाइल फ्रेमवर जा', noteDismiss: 'नोट लपवा',
    viewControl: 'दृश्य', viewMobile: 'मोबाइल फ्रेम', viewWeb: 'वेब लेआउट', viewShowNote: 'नोट पुन्हा दाखवा', viewMenuLabel: 'दृश्य निवडा',
    shortcutHint: 'बोलण्यासाठी M किंवा Space दाबा', noSessionTitle: 'आता कोणतीही भेट सुरू नाही', noSessionText: 'माइक दाबून भेट सांगा, इथे माहिती दिसेल.',
    sideNav: 'मुख्य मेनू', speakNow: 'बोला',
    tapToTalk: 'दाबा आणि बोला', listening: 'ऐकत आहे…', stop: 'थांबा', noEntries: 'अजून नोंद नाही',
    demo: 'डेमो', demoTitle: 'डेमो वाक्ये (माइकची गरज नाही)', demoHint: 'प्रत्येक वाक्य खऱ्या आवाजाप्रमाणेच तपासले जाते.',
    online: 'ऑनलाइन', offline: 'ऑफलाइन', report: 'अहवाल', downloadCsv: 'CSV डाउनलोड करा', close: 'बंद करा', yes: 'हो', no: 'नाही', replay: 'पुन्हा ऐका',
    highRisk: 'हाय-रिस्क', saved: 'सेव्ह झाले', bpTitle: 'BP निवडा', namesTitle: 'नाव निवडा', typeNameHint: 'किंवा नाव लिहा', useTypedName: 'हे नाव घ्या', monthTitle: 'महिना निवडा',
    quickVisit: 'भेट लिहा', quickVaccine: 'लसीकरण बाकी', quickReport: 'अहवाल', smsTitle: 'SMS झलक (सिम्युलेटेड)', smsTo: 'प्रति',
    simulateOffline: 'ऑफलाइन चाचणी', voiceNotSupported: 'या ब्राउझरमध्ये आवाज चालत नाही, डेमो मोड वापरा.',
    micDenied: 'माइकची परवानगी द्या, ताई. ब्राउझरच्या पत्त्याच्या पट्टीतील माइक चिन्ह दाबून परवानगी द्या.', networkError: 'आवाज ओळखणाऱ्या सेवेशी जोडता आले नाही. इंटरनेट तपासा, किंवा डेमो आणि बटणे वापरा.',
    micBusy: 'माइक सापडला नाही किंवा दुसरे ॲप तो वापरत आहे. माइक तपासून पुन्हा दाबा.', micSilent: 'माइकमधून कोणताही आवाज आला नाही. माइक म्यूट नाही ना आणि योग्य माइक निवडला आहे ना ते पहा.',
    langUnsupported: 'हा ब्राउझर या भाषेत आवाज ओळखत नाही. Chrome वापरा.', speechUnknown: 'आवाज ओळख सुरू झाली नाही. पान पुन्हा उघडून प्रयत्न करा.',
    reportTitle: 'मासिक अहवाल', visits: 'भेटी', highRiskCases: 'हाय-रिस्क', vaccinesDue: 'लसीकरण बाकी', date: 'तारीख', patient: 'नाव',
    month: 'महिना', bp: 'BP', symptoms: 'लक्षणे', vaccineList: 'लसीकरण यादी', youSaid: 'तुम्ही म्हणालात', ok: 'ठीक',
    disclaimer: 'हे ॲप उपचार सांगत नाही. फक्त ANM ला कळवण्यासाठी आहे.', noiseNote: 'कमी खात्री', reminder: 'आठवण',
    notHeard: 'ऐकू आले नाही, पुन्हा बोला.',
    yesWord: 'हो', noWord: 'नाही', monthPhrase: (m) => `${m} महिना`,
    quickDates: [['आज', 'आज'], ['उद्या', 'उद्या'], ['परवा', 'परवा']],
    searchChips: ['सुनीताची माहिती', 'मीना', 'लक्ष्मी'],
    planTitle: 'आजचे नियोजन', planSub: (n) => `${n} घरे, तातडीची आधी`, planHear: 'ऐकवा', planMore: (n) => `आणखी ${n} घरे पहा`, planLess: 'कमी दाखवा', planQuery: 'आज कोणाच्या घरी जायचे आहे?',
    planNone: 'आज कोणतीही तातडीची भेट नाही', planAncLate: (n) => `ANC ${n} दिवस उशीर`, planAncToday: 'ANC आज', planVaccine: 'लसीकरण', seeVaccines: 'लसीकरण पहा',
    birthTitle: 'जन्माची नोंद झाली', sexBoy: 'मुलगा', sexGirl: 'मुलगी', sexTitle: 'मुलगा की मुलगी?', weightTitle: 'वजन निवडा', weightKg: (n) => `${n} किलो`,
    lowBirthWeight: 'कमी वजन', birthWeight: 'जन्माचे वजन', hbncTitle: 'नवजात गृहभेटी', hbncShort: 'नवजात भेट', hbncDay: (n) => `दिवस ${n}`,
    hbncDone: 'भेट झाली ✓', statusDelivered: 'प्रसूती झाली', births: 'जन्म',
    bpRising: 'BP वाढत आहे', prevBP: (bp) => `मागच्या वेळी: ${bp}`, bpTrend: 'BP चा कल', systolic: 'वरचा', diastolic: 'खालचा', bpLimit: '140/90 मर्यादा',
  },
  en: {
    fieldUnit: 'ASHA FIELD UNIT', place: 'Rampur Sector 4', villageName: 'Rampur',
    statusOnline: (n) => (n ? `Online (${n} sync pending)` : 'Online · all synced'), statusOffline: (n) => `Offline (${n} pending)`,
    navAwaaz: 'Voice', navMareez: 'Patients', navTeeka: 'Vaccines', navReport: 'Report',
    greeting: (name) => `Hello, ${name}!`, greetingSub: "Speak, and I'll write it down",
    alertHighRisk: (n) => `${n} high-risk patients need follow-up`, dekho: 'View',
    listeningTitle: 'Listening… please speak', idleMic: 'Tap the mic and speak', sampleHint: 'For example:',
    liveAudio: 'Live audio', confirmBtn: 'Correct ✓', correctBtn: 'Fix it', high: 'HIGH',
    recent: 'Recent records', justNow: 'just now', minsAgo: (n) => `${n} min ago`, hoursAgo: (n) => `${n} h ago`, daysAgo: (n) => `${n} days ago`,
    statusSavedSynced: 'Synced', statusPending: 'Sync pending', openSession: 'Open session',
    sessionActive: 'Voice session active', logVisit: 'LOG VISIT', pause: 'Pause: 1.5 s', back: 'Back',
    heard: 'Heard', extracted: 'Extracted from your voice', match: (n) => `${n}% match`,
    patientL: 'Patient', change: 'Change', newPatient: 'New patient', gestation: 'Gestation', weeks: (n) => `${n} weeks`,
    signs: 'Observed signs', redFlag: 'Red flag', none: 'None', notYet: 'Not said yet',
    riskAlert: 'HIGH-RISK ALERT', riskYes: 'Yes, mark as high-risk', riskYesSub: "say 'Yes' or tap", riskNo: 'No, keep as normal', riskNoSub: "say 'No'",
    anmAlert: 'The ANM supervisor will be alerted right away (simulated)', phcLink: 'PHC Rampur link', anmRole: 'ANM supervisor',
    presets: 'Quick presets for noisy places', presetsSub: 'Tap if noise blocks your voice', presetNormal: 'Normal', presetBorderline: 'Borderline', presetHigh: 'High',
    sayYesNo: "Say 'yes' or 'no'",
    rosterTitle: 'Village roster', rosterSub: (n, v) => `${v} · ${n} women`, statTotal: 'Total', statHigh: 'High risk', statDue: 'ANC this week',
    voiceSearch: 'Whose details do you need? Say a name', voiceSearchSub: 'Voice search', searchFor: (q) => `Search: "${q}"`, clearSearch: 'Clear', noMatch: 'No name matched',
    filterAll: 'All', filterHigh: 'High risk', filterThird: '3rd trimester',
    age: (n) => `Age ${n}`, progress: (p) => `${p}% done`, lastVisitL: 'Last visit', nextAnc: 'Next ANC',
    statusHigh: 'HIGH RISK', statusNormal: 'Normal · Healthy', statusDueSoon: 'Due soon',
    noteHigh: (anm) => `ANM ${anm} has been informed`, noteDue: 'Delivery is near: keep 108 and the birth kit ready', noteNormal: (d) => `Next ANC: ${d}`,
    boliyeVisit: 'Speak a visit', profile: 'View profile',
    reason_high_bp: 'High BP', reason_low_hb: (hb) => `Low Hb (${hb})`, reason_swelling: 'Swelling', reason_bleeding: 'Bleeding', reason_reduced_movement: 'Less baby movement',
    reason_convulsions: 'Fits', reason_blurred_vision: 'Blurred vision', reason_fever: 'Fever', reason_bp_rising: 'BP rising',
    motherWeight: 'Weight', lowHb: 'Low Hb', edd: 'Due date', lmp: 'Last period', postnatal: 'Check-up after delivery',
    planPnc: 'Check-up after delivery', underweight: 'Underweight', severeUnderweight: 'Severely underweight', childWeight: 'Weight',
    stockTitle: 'Medicine stock', stockSub: 'Ask the ANM when it runs low', stockLow: 'Low', stockHear: 'Listen', stockQuery: 'How much stock is left?', stockPick: 'Choose the medicine',
    reason_foul_discharge: 'Foul-smelling discharge', ifaGiven: 'Iron tablets given', ifa: 'Iron tablets', optional: 'if said', lastAnc: 'Last ANC',
    husband: 'Husband', phone: 'Phone', hb: 'Hb', flags: 'Red flags', history: 'Visit history', call: 'Call',
    ambulance: 'Ambulance 108', ambulanceSub: 'Delivery is near; keep the number ready', dial108: 'Dial 108',
    birthKit: 'Birth kit check', kitItems: ['Clean cloth', 'New blade', 'Thread', 'Soap', 'MCP card'],
    referral: 'Referral form', referralTitle: 'Referral summary (simulated)', referralTo: (phc, anm) => `To: ${phc}, ANM ${anm}`,
    referralNote: 'For information only. Examination and treatment are decided by the ANM or a doctor.', simulated: 'Simulated: nothing was sent',
    tabVaccines: 'Child vaccines', tabReport: 'Monthly ANM report', vaccineQuery: 'How many vaccinations are due today?', queryHint: 'Tap, and the answer is read aloud',
    urgentTitle: 'Urgent due children', mother: (n) => `Mother: ${n}`, ageWeeks: (n) => `${n} weeks`, ageMonths: (n) => `${n} months`, required: 'Required vaccines',
    badgeToday: 'DUE TODAY', badgeLate: (n) => `${n} DAYS LATE`, badgeSoon: (n) => `IN ${n} DAYS`,
    callMother: 'Call mother', markGiven: 'Mark given ✓', confirmGiven: 'Sure? Yes ✓', smsSend: 'SMS reminder', smsSent: 'SMS reminder sent ✓',
    viewDetails: 'View details', hideDetails: 'Hide', dob: 'Born', pastVaccines: 'Past vaccines', noUrgent: 'No vaccinations due this week',
    coverage: 'Village coverage', coverageLine: (c, n) => `${c} of ${n} children up to date`,
    vaccinesGiven: 'Vaccines given', whatsapp: 'Send on WhatsApp', whatsappNote: 'Opens WhatsApp; you press send yourself', voiceBar: 'Say: "Send the report on WhatsApp"',
    shareText: (r, v) => `Asha-Awaaz report ${r.period} (${v}): ${r.visitCount} visits, ${r.highRiskCount} high-risk, ${r.vaccinesDueCount} vaccinations due, ${r.vaccinesGivenCount} given.`,
    avatar: 'ASHA profile', resetDemo: 'Reset demo data',
    viewPopupTitle: 'This prototype was built for mobile web',
    viewPopupText: 'ASHA workers use phones, so the screen size here follows a mobile frame. Continue to see the mobile frame, or switch to the web layout.',
    viewContinue: 'Continue with mobile frame', viewSwitchWebLink: 'Click here for web layout', viewCloseLabel: 'Close (continue with mobile frame)',
    noteBuilt: 'Built for mobile web.', noteViewingMobile: 'Viewing: Mobile frame.', noteViewingWeb: 'Viewing: Web layout.',
    noteSwitchWeb: 'Switch to web layout', noteSwitchMobile: 'Switch to mobile frame', noteDismiss: 'Dismiss note',
    viewControl: 'View', viewMobile: 'Mobile frame', viewWeb: 'Web layout', viewShowNote: 'Show the note again', viewMenuLabel: 'Choose view mode',
    shortcutHint: 'Press M or Space to talk', noSessionTitle: 'No visit in progress', noSessionText: 'Tap the mic and speak a visit; the details appear here.',
    sideNav: 'Main menu', speakNow: 'Speak',
    tapToTalk: 'Tap and speak', listening: 'Listening…', stop: 'Stop', noEntries: 'No records yet',
    demo: 'Demo', demoTitle: 'Demo phrases (no microphone needed)', demoHint: 'Each phrase goes through the same steps as real speech.',
    online: 'Online', offline: 'Offline', report: 'Report', downloadCsv: 'Download CSV', close: 'Close', yes: 'Yes', no: 'No', replay: 'Replay',
    highRisk: 'HIGH-RISK', saved: 'Saved', bpTitle: 'Choose the BP', namesTitle: 'Choose a name', typeNameHint: 'Or type the name', useTypedName: 'Use this name', monthTitle: 'Choose the month',
    quickVisit: 'Log a visit', quickVaccine: 'Vaccines due', quickReport: 'Report', smsTitle: 'SMS preview (simulated)', smsTo: 'To',
    simulateOffline: 'Offline test', voiceNotSupported: 'Voice not supported in this browser, use Demo Mode',
    micDenied: 'Please allow the microphone: click the mic icon in the address bar and choose Allow.', networkError: "Couldn't reach the speech recognition service. Check the internet, or use Demo Mode and the buttons.",
    micBusy: 'No microphone found, or another app is using it. Check the mic and tap again.', micSilent: 'No sound reached the microphone. Check it is not muted and the right mic is selected.',
    langUnsupported: 'This browser cannot recognise speech in this language. Please use Chrome.', speechUnknown: "Speech recognition didn't start. Reload the page and try again.",
    reportTitle: 'Monthly report', visits: 'Visits', highRiskCases: 'High-risk', vaccinesDue: 'Vaccinations due', date: 'Date', patient: 'Name',
    month: 'Month', bp: 'BP', symptoms: 'Symptoms', vaccineList: 'Vaccination list', youSaid: 'You said', ok: 'OK',
    disclaimer: 'This app never diagnoses or prescribes. It only flags cases for the ANM.', noiseNote: 'low confidence', reminder: 'Reminder',
    notHeard: "I didn't hear you. Please say it again.",
    yesWord: 'Yes', noWord: 'No', monthPhrase: (m) => `month ${m}`,
    quickDates: [['today', 'Today'], ['tomorrow', 'Tomorrow'], ['next week', 'Next week']],
    searchChips: ['Sunita', 'Meena', 'Lakshmi'],
    planTitle: "Today's plan", planSub: (n) => `${n} homes, most urgent first`, planHear: 'Read aloud', planMore: (n) => `Show ${n} more homes`, planLess: 'Show fewer', planQuery: 'Whom should I visit today?',
    planNone: 'No urgent home visits today', planAncLate: (n) => `ANC ${n} days late`, planAncToday: 'ANC today', planVaccine: 'Vaccine', seeVaccines: 'See vaccines',
    birthTitle: 'Birth registered', sexBoy: 'Boy', sexGirl: 'Girl', sexTitle: 'Boy or girl?', weightTitle: 'Choose the weight', weightKg: (n) => `${n} kg`,
    lowBirthWeight: 'Low birth weight', birthWeight: 'Birth weight', hbncTitle: 'Newborn home visits', hbncShort: 'Newborn visit', hbncDay: (n) => `Day ${n}`,
    hbncDone: 'Visit done ✓', statusDelivered: 'Delivered', births: 'Births',
    bpRising: 'BP rising', prevBP: (bp) => `Last time: ${bp}`, bpTrend: 'BP trend', systolic: 'Systolic', diastolic: 'Diastolic', bpLimit: '140/90 limit',
  },
};

/** Label lookup. Function labels receive the extra arguments. */
export function ui(lang, key, ...args) {
  const v = pick(UI, lang)[key] ?? UI.en[key];
  if (v === undefined) return key;
  return typeof v === 'function' ? v(...args) : v;
}

// ------------------------------------------------------------ demo chips
// Shown in the selected language; each runs through the same pipeline as speech.
// tone: '' (default) | 'green' | 'neutral' | 'cyan'
const DEMO = {
  hi: [
    { id: 'visit', text: 'सुनीता देवी, सातवां महीना, BP 140/90, पैर में सूजन है', confidence: 0.93 },
    { id: 'yes', text: 'हाँ', confidence: 0.95, tone: 'green' },
    { id: 'no', text: 'नहीं', confidence: 0.95, tone: 'neutral' },
    { id: 'fix', text: 'नहीं, 130', confidence: 0.92, tone: 'neutral' },
    { id: 'plan', text: 'आज किसके घर जाना है?', confidence: 0.9 },
    { id: 'birth', text: 'सावित्री बाई को बेटा हुआ, वज़न 2.3 किलो', confidence: 0.9 },
    { id: 'trend', text: 'रेखा कुमारी, पाँचवां महीना, BP 134/86', confidence: 0.92 },
    { id: 'vacc', text: 'आज किसका टीका बाकी है?', confidence: 0.9 },
    { id: 'last', text: 'सुनीता देवी की आखिरी विज़िट कब थी?', confidence: 0.9 },
    { id: 'remind', text: 'कल रेखा को याद दिला देना, ANC चेकअप है', confidence: 0.9 },
    { id: 'report', text: 'इस महीने की रिपोर्ट बना दो', confidence: 0.92 },
    { id: 'share', text: 'रिपोर्ट WhatsApp पर भेजो', confidence: 0.9 },
    { id: 'anemia', text: 'प्रियंका सिंह, सातवां महीना, BP 120/80, Hb 8, आयरन की 30 गोली दी', confidence: 0.92 },
    { id: 'danger', text: 'गीता देवी, चौथा महीना, BP 118/76, झटके आए और धुंधला दिख रहा है', confidence: 0.92 },
    { id: 'done', text: 'आरव को टीका लग गया', confidence: 0.92 },
    { id: 'lmp', text: 'राधा शर्मा, BP 118/76, आखिरी माहवारी 10 जून', confidence: 0.92 },
    { id: 'growth', text: 'कबीर का वज़न 3.6 किलो', confidence: 0.92 },
    { id: 'stock', text: 'ANM से 50 ORS मिले', confidence: 0.92 },
    { id: 'mixed', label: '🔀 मिली-जुली भाषा', text: 'सुनीता देवी का BP 140/90 है और पैर में swelling है', confidence: 0.88, tone: 'cyan' },
    { id: 'noise', label: '🔊 शोर टेस्ट', text: 'अं... सुनेता देबी... सात महीना... बीपी एक सौ चालीस बटा... नब्बे', confidence: 0.38, tone: 'cyan' },
    { id: 'silence', label: '🤫 चुप्पी', text: '', confidence: 0, tone: 'neutral' },
    { id: 'repeat', text: 'दोबारा बोलिए', confidence: 0.9, tone: 'neutral' },
    { id: 'cancel', text: 'रद्द करो', confidence: 0.95, tone: 'neutral' },
  ],
  mr: [
    { id: 'visit', text: 'सुनीता देवी, सातवा महिना, BP 140/90, पायाला सूज आहे', confidence: 0.93 },
    { id: 'yes', text: 'हो', confidence: 0.95, tone: 'green' },
    { id: 'no', text: 'नाही', confidence: 0.95, tone: 'neutral' },
    { id: 'fix', text: 'नाही, 130', confidence: 0.92, tone: 'neutral' },
    { id: 'plan', text: 'आज कोणाच्या घरी जायचे आहे?', confidence: 0.9 },
    { id: 'birth', text: 'सावित्री बाईंना मुलगा झाला, वजन 2.3 किलो', confidence: 0.9 },
    { id: 'trend', text: 'रेखा कुमारी, पाचवा महिना, BP 134/86', confidence: 0.92 },
    { id: 'vacc', text: 'आज कोणाचे लसीकरण बाकी आहे?', confidence: 0.9 },
    { id: 'last', text: 'सुनीता देवी यांची शेवटची भेट कधी झाली?', confidence: 0.9 },
    { id: 'remind', text: 'उद्या रेखाला आठवण करून द्या, ANC तपासणी आहे', confidence: 0.9 },
    { id: 'report', text: 'या महिन्याचा अहवाल तयार करा', confidence: 0.92 },
    { id: 'share', text: 'अहवाल WhatsApp वर पाठवा', confidence: 0.9 },
    { id: 'anemia', text: 'प्रियंका सिंह, सातवा महिना, BP 120/80, Hb 8, लोहाच्या 30 गोळ्या दिल्या', confidence: 0.92 },
    { id: 'danger', text: 'गीता देवी, चौथा महिना, BP 118/76, झटके आले आणि अंधुक दिसत आहे', confidence: 0.92 },
    { id: 'done', text: 'आरवला लस दिली', confidence: 0.92 },
    { id: 'lmp', text: 'राधा शर्मा, BP 118/76, शेवटची पाळी 10 जून', confidence: 0.92 },
    { id: 'growth', text: 'कबीरचे वजन 3.6 किलो', confidence: 0.92 },
    { id: 'stock', text: 'ANM कडून 50 ORS मिळाले', confidence: 0.92 },
    { id: 'mixed', label: '🔀 मिश्र भाषा', text: 'सुनीता देवींचा BP 140/90 आहे आणि पायाला swelling आहे', confidence: 0.88, tone: 'cyan' },
    { id: 'noise', label: '🔊 गोंगाट चाचणी', text: 'अं... सुनेता देबी... सात महिना... बीपी एकशे चाळीस बाय... नव्वद', confidence: 0.38, tone: 'cyan' },
    { id: 'silence', label: '🤫 शांतता', text: '', confidence: 0, tone: 'neutral' },
    { id: 'repeat', text: 'पुन्हा सांगा', confidence: 0.9, tone: 'neutral' },
    { id: 'cancel', text: 'रद्द करा', confidence: 0.95, tone: 'neutral' },
  ],
  en: [
    { id: 'visit', text: 'Sunita Devi, 7th month, BP 140/90, swelling in feet', confidence: 0.93 },
    { id: 'yes', text: 'Yes', confidence: 0.95, tone: 'green' },
    { id: 'no', text: 'No', confidence: 0.95, tone: 'neutral' },
    { id: 'fix', text: 'No, 130', confidence: 0.92, tone: 'neutral' },
    { id: 'plan', text: 'Whom should I visit today?', confidence: 0.9 },
    { id: 'birth', text: 'Savitri Bai had a baby boy, weight 2.3 kg', confidence: 0.9 },
    { id: 'trend', text: 'Rekha Kumari, 5th month, BP 134/86', confidence: 0.92 },
    { id: 'vacc', text: 'Whose vaccinations are due today?', confidence: 0.9 },
    { id: 'last', text: "When was Sunita Devi's last visit?", confidence: 0.9 },
    { id: 'remind', text: 'Remind Rekha tomorrow, ANC checkup', confidence: 0.9 },
    { id: 'report', text: "Generate this month's report", confidence: 0.92 },
    { id: 'share', text: 'Send the report on WhatsApp', confidence: 0.9 },
    { id: 'anemia', text: 'Priyanka Singh, 7th month, BP 120/80, Hb 8, gave 30 iron tablets', confidence: 0.92 },
    { id: 'danger', text: 'Geeta Devi, 4th month, BP 118/76, she had fits and blurred vision', confidence: 0.92 },
    { id: 'done', text: 'Aarav got his vaccine', confidence: 0.92 },
    { id: 'lmp', text: 'Radha Sharma, BP 118/76, last period 10 June', confidence: 0.92 },
    { id: 'growth', text: "Kabir's weight is 3.6 kg", confidence: 0.92 },
    { id: 'stock', text: 'Received 50 ORS packets from the ANM', confidence: 0.92 },
    { id: 'mixed', label: '🗣 Accent test', text: 'Sunita Devi seven month BP one forty by ninety swelling feet', confidence: 0.85, tone: 'cyan' },
    { id: 'noise', label: '🔊 Noise test', text: 'uh... suneta debi... seven month... b p one forty by... ninety', confidence: 0.38, tone: 'cyan' },
    { id: 'silence', label: '🤫 Silence', text: '', confidence: 0, tone: 'neutral' },
    { id: 'repeat', text: 'Say that again', confidence: 0.9, tone: 'neutral' },
    { id: 'cancel', text: 'Cancel', confidence: 0.95, tone: 'neutral' },
  ],
};

export const demoChips = (lang) => pick(DEMO, lang);
/** The text of one demo phrase (used by the vaccine card, the WhatsApp bar and the sample hint). */
export const demoPhrase = (lang, id) => demoChips(lang).find((c) => c.id === id)?.text || '';

// ------------------------------------------------------------- helpers
/** "BP 140/90 और सूजन, तीसरी तिमाही में" – why the app flags a visit (never a diagnosis). */
export function riskReasonText(lang, reasons = [], draft = {}, tri = null) {
  const parts = reasons.map((r) => {
    if (r === 'high_bp' && draft.bp) return `BP ${draft.bp.systolic}/${draft.bp.diastolic}`;
    if (r === 'low_hb') return draft.hb ? `Hb ${draft.hb}` : ui(lang, 'lowHb');
    if (pick(SYMPTOM, lang)[r]) return symptomLabel(lang, r, draft.feet);
    return ui(lang, `reason_${r}`);
  });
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

/** For tests: raw tables. */
export const __TABLES = { STRINGS, UI, DEMO };
