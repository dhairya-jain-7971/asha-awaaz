// "आरव को टीका लग गया" / "सावित्री बाई के बच्चे की नवजात विज़िट हो गई" / "रेखा का ANC हो गया"
// Work out WHAT is done: which child + vaccine, which newborn (HBNC) visit,
// or which mother's ANC check-up. Pure: the conversation confirms, the UI saves.
import { normalizeTokens, hasAny, lightKey } from './normalize.js';
import { findPersonInText } from './fuzzy.js';
import { WORDS } from './intents.js';
import { addDaysISO, toISODate } from './records.js';
import { pendingPnc } from './newborn.js';

export const DONE_KINDS = ['vaccine', 'hbnc', 'anc', 'pnc'];
/** A vaccine counts as "due now" up to this many days before its date. */
export const VACCINE_EARLY_DAYS = 7;

/** Days to the next ANC check-up by pregnancy month: monthly, then every 2 weeks (8th), weekly (9th). */
export const ancGapDays = (month) => (month >= 9 ? 7 : month >= 8 ? 14 : 28);

// "penta 2", "BCG", "खसरा" -> which pending vaccine she means
const VACCINE_ALIASES = [
  [['bcg', 'bisiji', 'bcj'], ['bcg']],
  [['penta', 'pentavalent', 'panta'], ['pentavalent']],
  [['opv', 'polio', 'poliyo'], ['opv']],
  [['rota', 'rotavirus'], ['rota']],
  [['ipv'], ['ipv']],
  [['mr', 'measles', 'khasra', 'khasara', 'govar', 'gover'], ['measles', 'mr-']],
  [['hepatitis', 'hep'], ['hep-b']],
  [['dpt', 'booster'], ['dpt']],
  [['vitamin'], ['vitamin']],
].map(([words, parts]) => [new Set(words.map(lightKey)), parts]);

/** { parts: ['pentavalent'], dose: 2 } from the spoken words, or null. */
export function vaccineHint(tokens) {
  const i = tokens.findIndex((t) => VACCINE_ALIASES.some(([w]) => w.has(t)));
  if (i === -1) return null;
  const parts = VACCINE_ALIASES.find(([w]) => w.has(tokens[i]))[1];
  const dose = /^\d$/.test(tokens[i + 1] || '') ? Number(tokens[i + 1]) : null;
  return { parts, dose };
}

const matchesHint = (name, hint) => {
  const n = name.toLowerCase();
  return hint.parts.some((p) => {
    const at = n.indexOf(p);
    if (at === -1) return false;
    if (!hint.dose) return true;
    // "Pentavalent-2" for "penta 2"
    return new RegExp(`^${p.replace(/[-]/g, '\\-')}[a-z]*-?${hint.dose}\\b`).test(n.slice(at));
  });
};

/** Which kind of task the sentence is about, if it says so. */
export function doneKind(tokens) {
  if (hasAny(tokens, WORDS.pnc)) return 'pnc';
  if (hasAny(tokens, WORDS.hbnc)) return 'hbnc';
  if (hasAny(tokens, WORDS.anc)) return 'anc';
  if (hasAny(tokens, WORDS.vaccine) || hasAny(tokens, WORDS.vaccineDone)) return 'vaccine';
  return null;
}

/**
 * People she may mean. Children can also be named by their mother
 * ("सावित्री बाई के बच्चे का टीका"); those entries point at the child.
 */
function candidates(kind, { patients = [], children = [] }) {
  if (kind === 'anc') return patients.filter((p) => !p.delivered).map((p) => ({ id: p.id, name: p.name, ref: { kind: 'patient', id: p.id } }));
  if (kind === 'pnc') return patients.filter((p) => p.delivered).map((p) => ({ id: p.id, name: p.name, ref: { kind: 'patient', id: p.id } }));
  const list = children.map((c) => ({ id: c.id, name: c.name, ref: { kind: 'child', id: c.id } }));
  for (const c of children) if (c.motherName) list.push({ id: `m:${c.id}`, name: c.motherName, ref: { kind: 'child', id: c.id } });
  return list;
}

/** A child named by name or by the mother ("सावित्री बाई का बच्चा"), or null. */
export function findChild(tokens, ctx) {
  const match = findPersonInText(tokens, candidates('vaccine', ctx));
  return match ? match.person.ref.id : null;
}

/** Parse a "done" sentence: { kind, personId, hint }. personId is null when no one was recognised. */
export function parseDone(text, ctx, kindOverride = null) {
  const tokens = Array.isArray(text) ? text : normalizeTokens(text);
  const kind = kindOverride || doneKind(tokens) || 'vaccine';
  const match = findPersonInText(tokens, candidates(kind, ctx));
  return { kind, personId: match ? match.person.ref.id : null, hint: kind === 'vaccine' ? vaccineHint(tokens) : null };
}

/**
 * Turn a parsed "done" into one concrete task, or say why not.
 * Returns
 *  { status: 'need_person', kind }
 *  { status: 'ok', kind, personId, name, vaccine? , day?, nextANC? }
 *  { status: 'none', kind, personId, name, next? }   (nothing pending)
 */
export function resolveDone(done, { patients = [], children = [], today = new Date() }) {
  const { kind, personId, hint } = done;
  if (!personId) return { status: 'need_person', kind };
  const todayISO = toISODate(today);

  if (kind === 'anc') {
    const p = patients.find((x) => x.id === personId);
    if (!p || p.delivered) return { status: 'none', kind, personId, name: p?.name || '' };
    return { status: 'ok', kind, personId, name: p.name, nextANC: addDaysISO(today, ancGapDays(p.pregnancyMonth || 0)) };
  }

  if (kind === 'pnc') {
    const p = patients.find((x) => x.id === personId);
    const due = pendingPnc(p, today);
    if (!due) return { status: 'none', kind, personId, name: p?.name || '' };
    return { status: 'ok', kind, personId, name: p.name, day: due.day };
  }

  const c = children.find((x) => x.id === personId);
  if (!c) return { status: 'need_person', kind };

  if (kind === 'hbnc') {
    // same rule as today's plan: the latest scheduled visit that is due by today
    const h = (c.hbnc || []).filter((x) => x.due <= todayISO).at(-1);
    if (!h || h.done) return { status: 'none', kind, personId, name: c.name };
    return { status: 'ok', kind, personId, name: c.name, day: h.day };
  }

  const pending = (c.vaccines || []).filter((v) => !v.given).sort((a, b) => a.due.localeCompare(b.due));
  const limit = addDaysISO(today, VACCINE_EARLY_DAYS);
  const named = hint ? pending.find((v) => matchesHint(v.name, hint)) : null;
  const pick = named || pending.find((v) => v.due <= limit);
  if (!pick) return { status: 'none', kind, personId, name: c.name, next: pending[0]?.due || null };
  return { status: 'ok', kind, personId, name: c.name, vaccine: pick.name };
}

/** After saving: the next date to tell her about (next vaccine / newborn visit / ANC), or null. */
export function nextAfterDone(task, { children = [], patients = [] }) {
  if (task.kind === 'anc') return task.nextANC;
  if (task.kind === 'pnc') return (patients.find((p) => p.id === task.personId)?.pnc || []).find((x) => !x.done && x.day > task.day)?.due || null;
  const c = children.find((x) => x.id === task.personId);
  if (!c) return null;
  if (task.kind === 'hbnc') return (c.hbnc || []).find((h) => !h.done && h.day > task.day)?.due || null;
  return (c.vaccines || []).filter((v) => !v.given && v.name !== task.vaccine).sort((a, b) => a.due.localeCompare(b.due))[0]?.due || null;
}

/** Return a NEW patient with the ANC check-up done today and the next one booked (pure). */
export function markAncDone(patient, nextANC, today = new Date()) {
  return { ...patient, lastANC: toISODate(today), nextANC };
}
