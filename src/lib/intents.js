// Intent detection for code-mixed Hindi / Marathi / English (and some Bhojpuri).
import { normalizeTokens, hasAny, lightKey, parseBP } from './normalize.js';
import { parseMonth, parseSymptoms } from './parse.js';

export const INTENTS = [
  'log_visit', 'confirm_yes', 'confirm_no', 'correct_field', 'ask_due_vaccinations',
  'ask_last_visit', 'create_reminder', 'generate_report', 'share_report', 'cancel', 'repeat', 'more', 'none', 'unknown',
];

const k = (list) => list.map((p) => p.split(/\s+/).map(lightKey).join(' '));

export const WORDS = {
  yes: k(['haan', 'han', 'ha', 'haa', 'hn', 'haanji', 'hanji', 'ji', 'yes', 'yeah', 'yep', 'ho', 'hoy', 'hau', 'sahi', 'thik', 'theek', 'ok', 'okay', 'bilkul', 'correct', 'right', 'ekdam', 'barobar', 'save', 'daal', 'dalo', 'kar do']),
  no: k(['nahi', 'nahin', 'nai', 'na', 'naa', 'no', 'nope', 'nako', 'galat', 'wrong', 'mat', 'naikhe', 'nahi re', 'chuk', 'chukla']),
  cancel: k(['cancel', 'radd', 'rad', 'rehne do', 'rahne do', 'chhodo', 'chodo', 'band karo', 'stop', 'rahu de', 'rahude', 'jane do', 'cancel karo', 'mat karo']),
  repeat: k(['dobara bolo', 'dobara bolie', 'dobara boliye', 'dobara', 'dubara bolo', 'phir se', 'fir se', 'firse', 'repeat', 'kya bola', 'kya kaha', 'punha sanga', 'punha bola', 'parat sanga', 'again', 'say again', 'say that again', 'phir bolo', 'fir bolo']),
  more: k(['aur', 'aur sunao', 'aur batao', 'aage', 'next', 'more', 'ajun', 'aankhi', 'baaki batao']),
  vaccine: k(['teeka', 'tika', 'vaccine', 'vaccines', 'vaccination', 'vaccinations', 'tikakaran', 'lasikaran', 'lasi', 'injection', 'immunization', 'tike', 'teeke']),
  due: k(['baki', 'baaki', 'due', 'kiska', 'kisaka', 'kiske', 'kis', 'kaun', 'kon', 'pending', 'kuna', 'konacha', 'konache', 'konachi', 'kitne', 'kitna', 'kitana', 'kiti', 'whose', 'how many', 'list', 'aaj', 'hai kya', 'kab']),
  lastVisit: k(['last visit', 'aakhri visit', 'akhri visit', 'pichli visit', 'pichhli visit', 'last bar', 'aakhri bar', 'shevti bhet', 'shevatchi bhet', 'shevatachi bhet', 'akhiri visit', 'aakhiri visit', 'kab aayi', 'kab gayi', 'kab gaye', 'kab mili', 'last checkup']),
  visitWord: k(['visit', 'bhet', 'mulakat', 'checkup']),
  when: k(['kab', 'kadhi', 'when', 'kitne din']),
  remind: k(['yaad', 'yad', 'remind', 'reminder', 'yaad dila', 'yaad dilana', 'aathvan', 'athvan', 'aathavan', 'athavan', 'sms', 'message']),
  whatsapp: k(['whatsapp', 'whatsap', 'watsapp', 'vatsap', 'votsap', 'vhatsaep', 'vhatsep', 'wa']),
  send: k(['bhejo', 'bhej do', 'bhejna', 'send', 'share', 'pathva', 'pathava', 'pathav', 'forward']),
  report: k(['report', 'riport', 'hisab', 'hisaab', 'ahwal', 'ahaval', 'summary', 'mahine ka', 'masik']),
};

const firstIs = (tokens, list) => list.some((w) => {
  const parts = w.split(' ');
  return parts.every((p, i) => tokens[i] === p);
});

export const startsWithYes = (tokens) => firstIs(tokens, WORDS.yes) && !firstIs(tokens, WORDS.no) && !tokens.some((t) => WORDS.no.includes(t) && t !== 'na');
export const startsWithNo = (tokens) => firstIs(tokens, WORDS.no);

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

  if (hasAny(tokens, WORDS.whatsapp) || (hasAny(tokens, WORDS.report) && hasAny(tokens, WORDS.send))) {
    return { intent: 'share_report', tokens, rest: [] };
  }
  if (hasAny(tokens, WORDS.report)) return { intent: 'generate_report', tokens, rest: [] };
  if (hasAny(tokens, WORDS.remind)) return { intent: 'create_reminder', tokens, rest: [] };
  if (hasAny(tokens, WORDS.lastVisit) || (hasAny(tokens, WORDS.visitWord) && hasAny(tokens, WORDS.when) && !parseBP(tokens))) {
    return { intent: 'ask_last_visit', tokens, rest: [] };
  }
  if (hasAny(tokens, WORDS.vaccine) && (hasAny(tokens, WORDS.due) || tokens.length <= 3)) {
    return { intent: 'ask_due_vaccinations', tokens, rest: [] };
  }
  if (parseBP(tokens) || parseMonth(tokens) || parseSymptoms(tokens).length || tokens.includes('bp')) {
    return { intent: 'log_visit', tokens, rest: [] };
  }
  return { intent: 'unknown', tokens, rest: [] };
}
