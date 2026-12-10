// Intent detection for code-mixed Hindi / Marathi / English (and some Bhojpuri).
import { normalizeTokens, hasAny, lightKey, parseBP } from './normalize.js';
import { parseMonth, parseSymptoms, parseMeasures } from './parse.js';
import { parseWeight } from './newborn.js';
import { stockAction } from './stock.js';
import { mentionsLMP } from './lmp.js';

export const INTENTS = [
  'log_visit', 'confirm_yes', 'confirm_no', 'correct_field', 'ask_due_vaccinations',
  'ask_last_visit', 'ask_today_plan', 'record_birth', 'mark_done', 'child_weight', 'ask_stock', 'stock_in', 'stock_out', 'create_reminder', 'generate_report', 'share_report', 'cancel', 'repeat', 'more', 'none', 'unknown',
];

const k = (list) => list.map((p) => p.split(/\s+/).map(lightKey).join(' '));

export const WORDS = {
  yes: k(['haan', 'han', 'ha', 'haa', 'hn', 'haanji', 'hanji', 'ji', 'yes', 'yeah', 'yep', 'ho', 'hoy', 'hau', 'sahi', 'thik', 'theek', 'ok', 'okay', 'bilkul', 'correct', 'right', 'ekdam', 'barobar', 'save', 'daal', 'dalo', 'kar do']),
  no: k(['nahi', 'nahin', 'nai', 'na', 'naa', 'no', 'nope', 'nako', 'galat', 'wrong', 'mat', 'naikhe', 'nahi re', 'chuk', 'chukla']),
  cancel: k(['cancel', 'radd', 'rad', 'rehne do', 'rahne do', 'chhodo', 'chodo', 'band karo', 'stop', 'rahu de', 'rahude', 'jane do', 'cancel karo', 'mat karo']),
  repeat: k(['dobara bolo', 'dobara bolie', 'dobara boliye', 'dobara', 'dubara bolo', 'phir se', 'fir se', 'firse', 'repeat', 'kya bola', 'kya kaha', 'punha sanga', 'punha bola', 'parat sanga', 'again', 'say again', 'say that again', 'phir bolo', 'fir bolo']),
  more: k(['aur', 'aur sunao', 'aur batao', 'aage', 'next', 'more', 'ajun', 'aankhi', 'baaki batao']),
  vaccine: k(['teeka', 'tika', 'vaccine', 'vaccines', 'vaccination', 'vaccinations', 'tikakaran', 'lasikaran', 'lasi', 'las', 'injection', 'immunization', 'tike', 'teeke']),
  due: k(['baki', 'baaki', 'due', 'kiska', 'kisaka', 'kiske', 'kis', 'kaun', 'kon', 'pending', 'kuna', 'konacha', 'konache', 'konachi', 'kitne', 'kitna', 'kitana', 'kiti', 'whose', 'how many', 'list', 'aaj', 'hai kya', 'kab', 'kya']),
  lastVisit: k(['last visit', 'aakhri visit', 'akhri visit', 'pichli visit', 'pichhli visit', 'last bar', 'aakhri bar', 'shevti bhet', 'shevatchi bhet', 'shevatachi bhet', 'akhiri visit', 'aakhiri visit', 'kab aayi', 'kab gayi', 'kab gaye', 'kab mili', 'last checkup']),
  visitWord: k(['visit', 'bhet', 'mulakat', 'checkup']),
  when: k(['kab', 'kadhi', 'when', 'kitne din']),
  remind: k(['yaad', 'yad', 'remind', 'reminder', 'yaad dila', 'yaad dilana', 'aathvan', 'athvan', 'aathavan', 'athavan', 'sms', 'message']),
  whatsapp: k(['whatsapp', 'whatsap', 'watsapp', 'vatsap', 'votsap', 'vhatsaep', 'vhatsep', 'wa']),
  send: k(['bhejo', 'bhej do', 'bhejna', 'send', 'share', 'pathva', 'pathava', 'pathav', 'forward']),
  plan: k(['plan', 'yojana', 'kiske ghar', 'kisake ghar', 'kis ke ghar', 'ghar jana', 'ghar jaana', 'ghar jaun', 'kahan jana', 'kaha jana', 'kahan jaun', 'aaj ka kaam', 'aaj ka kam',
    'konachya ghari', 'kunachya ghari', 'ghari jayache', 'ghari jaycha', 'ghari jaych', 'kuthe jayache', 'kuthe jaych', 'aajachi yadi', 'aajchi yadi', 'aajche kam', 'aajache kam',
    'whom should i visit', 'who should i visit', 'who to visit', 'visit today', 'where should i go', 'todays visits', 'today s visits']),
  birth: k(['beta hua', 'beti hui', 'beta huva', 'bachcha hua', 'bacha hua', 'baby hua', 'baby hui', 'larka hua', 'laraka hua', 'laraki hui', 'ladka hua', 'ladki hui',
    'dilivari ho', 'dilivari hui', 'delivery ho', 'delivery hui', 'janm hua', 'janam hua', 'paida hua', 'paida hui', 'prasav hua', 'prasav ho',
    'mulaga jhala', 'mulagi jhali', 'mulga jhala', 'mulgi jhali', 'bal jhale', 'bal jhala', 'prasuti jhali', 'dilivari jhali', 'delivery jhali',
    'baby boy', 'baby girl', 'had a baby', 'had a boy', 'had a girl', 'had a son', 'had a daughter', 'gave birth', 'delivered', 'was born', 'is born', 'newborn', 'new born']),
  // "teeka lag gaya", "ANC ho gaya", "लस दिली", "vaccine given"
  done: k(['ho gaya', 'ho gayi', 'ho gai', 'ho gya', 'ho gyi', 'ho chuka', 'ho chuki', 'kar diya', 'kar di', 'kar li', 'kar liya', 'de diya', 'de di', 'diya gaya', 'di gayi', 'di gai',
    'lag gaya', 'lag gayi', 'lag gai', 'lag gya', 'laga diya', 'laga di', 'lagaya', 'lagva diya', 'lagwa diya', 'lagva liya', 'lagwa liya',
    'jhala', 'jhali', 'jhale', 'zala', 'zali', 'zale', 'dili', 'dile', 'dilya', 'keli', 'kela', 'kele', 'tochli', 'tochla',
    'done', 'given', 'got', 'gave', 'completed', 'complete', 'finished', 'vaccinated']),
  // phrases that on their own mean a vaccine was given
  vaccineName: k(['bcg', 'penta', 'pentavalent', 'opv', 'polio', 'rota', 'ipv', 'measles', 'khasra', 'dpt', 'booster']),
  vaccineDone: k(['lag gaya', 'lag gayi', 'lag gai', 'lag gya', 'laga diya', 'laga di', 'lagaya', 'lagva diya', 'lagwa diya', 'tochli', 'tochla', 'vaccinated']),
  anc: k(['anc', 'anc checkup', 'prasav purv', 'garbh janch', 'prasavpurv']),
  // newborn home visit (HBNC)
  hbnc: k(['hbnc', 'navjat', 'navajat', 'navjat visit', 'newborn visit', 'new born visit', 'bachche ki visit', 'bache ki visit', 'bachhe ki visit', 'bachche ki bhet',
    'baby ki visit', 'baby visit', 'balachi bhet', 'balachi visit', 'balala bhet', 'navjat bhet', 'navajat bhet']),
  question: k(['kya', 'kab', 'kadhi', 'when', 'kay', 'kiti', 'kitne']),
  // mother's check-up after delivery (PNC)
  pnc: k(['pnc', 'prasav ke baad', 'prasav ke bad', 'delivery ke baad', 'delivery ke bad', 'prasuti nantar', 'prasutinantar', 'prasutinantarachi',
    'maa ki janch', 'ma ki janch', 'maa ka checkup', 'aai chi tapasani', 'aaichi tapasani', 'mother checkup', 'mother s checkup', 'postnatal', 'post natal', 'after delivery']),
  weight: k(['vajan', 'vazan', 'wajan', 'weight', 'kilo', 'kg', 'gram', 'grams']),
  report: k(['report', 'riport', 'hisab', 'hisaab', 'ahwal', 'ahaval', 'summary', 'mahine ka', 'masik']),
};

const firstIs = (tokens, list) => list.some((w) => {
  const parts = w.split(' ');
  return parts.every((p, i) => tokens[i] === p);
});

export const startsWithYes = (tokens) => firstIs(tokens, WORDS.yes) && !firstIs(tokens, WORDS.no) && !tokens.some((t) => WORDS.no.includes(t) && t !== 'na');
export const startsWithNo = (tokens) => firstIs(tokens, WORDS.no);

/**
 * "Aarav ko teeka lag gaya", "Rekha ka ANC ho gaya", "नवजात विज़िट हो गई":
 * something on the list is DONE. Not a question ("teeka ho gaya kya?") and
 * not a visit with a BP (that is logged as a visit).
 */
export function isDoneStatement(tokens) {
  if (!hasAny(tokens, WORDS.done) || parseBP(tokens)) return false;
  const last = tokens[tokens.length - 1];
  if (tokens.some((t) => WORDS.question.includes(t)) || last === 'ka' || ['did', 'has', 'was', 'is'].includes(tokens[0])) return false;
  return hasAny(tokens, WORDS.vaccineDone) || hasAny(tokens, WORDS.vaccine) || hasAny(tokens, WORDS.vaccineName) || hasAny(tokens, WORDS.anc)
    || hasAny(tokens, WORDS.hbnc) || hasAny(tokens, WORDS.pnc);
}

/**
 * Detect the intent of an utterance.
 * `mode` (conversation state) lets short answers like "haan"/"nahi, 130"
 * be read as confirmations instead of new requests.
 * Returns { intent, tokens, rest } where rest = tokens after a leading yes/no.
 */
export function detectIntent(text, mode = 'idle') {
  const tokens = Array.isArray(text) ? text : normalizeTokens(text);
  if (!tokens.length) return { intent: 'none', tokens, rest: [] };

  if (hasAny(tokens, WORDS.cancel)) return { intent: 'cancel', tokens, rest: [] };
  if (hasAny(tokens, WORDS.repeat) && tokens.length <= 4) return { intent: 'repeat', tokens, rest: [] };

  if (startsWithNo(tokens)) {
    let i = 1;
    while (WORDS.no.includes(tokens[i])) i++;
    const rest = tokens.slice(i);
    // "nahi, 130" / "nahi, aathwan mahina" / "nahi Rekha"
    const meaningful = rest.filter((t) => !['hai', 'he', 'ji', 'didi', 'galat', 'sahi', 'theek', 'thik', 'yeh', 'ye', 'vo'].includes(t));
    return { intent: meaningful.length ? 'correct_field' : 'confirm_no', tokens, rest };
  }
  if (startsWithYes(tokens) && tokens.length <= 5) {
    return { intent: 'confirm_yes', tokens, rest: tokens.slice(1) };
  }
  if (mode === 'awaiting_more' && hasAny(tokens, WORDS.more)) return { intent: 'more', tokens, rest: [] };

  const doneSaid = isDoneStatement(tokens);
  if (hasAny(tokens, WORDS.birth) && !parseBP(tokens) && !(doneSaid && (hasAny(tokens, WORDS.hbnc) || hasAny(tokens, WORDS.pnc)))) return { intent: 'record_birth', tokens, rest: [] };
  if (hasAny(tokens, WORDS.whatsapp) || (hasAny(tokens, WORDS.report) && hasAny(tokens, WORDS.send))) {
    return { intent: 'share_report', tokens, rest: [] };
  }
  if (hasAny(tokens, WORDS.report)) return { intent: 'generate_report', tokens, rest: [] };
  // Hindi आठवां ("eighth") normalises to the same token as Marathi आठवण ("reminder"): when it is a month ("aathvan mahina"), it is not a reminder request
  const remindTokens = tokens.filter((t, i) => !(i + 1 < tokens.length && parseMonth([t, tokens[i + 1]]) !== null));
  if (hasAny(remindTokens, WORDS.remind)) return { intent: 'create_reminder', tokens, rest: [] };
  // stock and child weight: only when the sentence is not a visit (no BP, month, Hb, symptoms…)
  const m = parseMeasures(tokens);
  const visitish = parseBP(tokens) || parseMonth(tokens) || parseSymptoms(tokens).length || m.hb !== null || m.weight !== null || mentionsLMP(tokens);
  if (!visitish && !hasAny(tokens, WORDS.vaccine)) {
    const action = stockAction(tokens);
    if (action) return { intent: { ask: 'ask_stock', in: 'stock_in', out: 'stock_out' }[action], tokens, rest: [] };
  }
  // "आरव का वज़न 4.2 किलो": a weight too small for a mother is a child's
  if (!visitish && hasAny(tokens, WORDS.weight) && parseWeight(tokens, { max: 30 })) return { intent: 'child_weight', tokens, rest: [] };
  if (doneSaid) return { intent: 'mark_done', tokens, rest: [] };
  if (hasAny(tokens, WORDS.plan) && !parseBP(tokens)) return { intent: 'ask_today_plan', tokens, rest: [] };
  if (hasAny(tokens, WORDS.lastVisit) || (hasAny(tokens, WORDS.visitWord) && hasAny(tokens, WORDS.when) && !parseBP(tokens))) {
    return { intent: 'ask_last_visit', tokens, rest: [] };
  }
  if (hasAny(tokens, WORDS.vaccine) && (hasAny(tokens, WORDS.due) || tokens.length <= 3)) {
    return { intent: 'ask_due_vaccinations', tokens, rest: [] };
  }
  if (visitish || tokens.includes('bp') || m.ifa !== null) {
    return { intent: 'log_visit', tokens, rest: [] };
  }
  return { intent: 'unknown', tokens, rest: [] };
}
