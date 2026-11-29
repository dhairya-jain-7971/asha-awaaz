// Conversation state machine. Pure: (state, input, ctx) -> { state, reply, effects }.
// The UI applies `effects` (save visit, mark high-risk, ...) to storage.
// Nothing is ever saved without a spoken (or tapped) "haan".
import { detectIntent } from './intents.js';
import { parseVisit, parseCorrection, parseMonth, parseReminder, parseDate, parsePurpose, LOW_INPUT_CONFIDENCE } from './parse.js';
import { normalizeTokens, parseBP } from './normalize.js';
import { findPersonInText, guessNewName } from './fuzzy.js';
import { evaluateRisk } from './risk.js';
import { reply as makeReply, dateLabel, purposeLabel, t } from './i18n.js';
import { dueVaccinations, lastVisitFor, buildReport, toISODate } from './records.js';

export const MODES = [
  'idle', 'awaiting_missing_field', 'awaiting_field_confirmation', 'awaiting_confirmation',
  'awaiting_risk_confirmation', 'awaiting_more', 'awaiting_reminder_field', 'awaiting_reminder_confirmation',
];
export const MAX_FAILS = 2;
const PAGE = 5;

export const initialState = () => ({
  mode: 'idle', draft: null, field: null, fails: 0, lastReply: null, list: null, offset: 0, reminder: null, pendingRisk: null,
});

const emptyDraft = () => ({ name: null, patientId: null, isNew: false, month: null, bp: null, symptoms: [], feet: false, lowConfidence: [] });
const defaultId = (prefix) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
const without = (arr, x) => (arr || []).filter((v) => v !== x);
const withItem = (arr, x) => ((arr || []).includes(x) ? arr : [...(arr || []), x]);

/** Which tap-button panel the UI should show for this state (so she is never stuck). */
export function fallbackFor(state) {
  const confirmModes = ['awaiting_field_confirmation', 'awaiting_confirmation', 'awaiting_risk_confirmation', 'awaiting_reminder_confirmation', 'awaiting_more'];
  if (confirmModes.includes(state.mode)) return 'yesno';
  if (state.fails < MAX_FAILS) return null;
  if (state.mode === 'awaiting_missing_field') return state.field; // 'name' | 'bp' | 'month'
  if (state.mode === 'awaiting_reminder_field') return state.field === 'name' ? 'name' : 'date';
  return 'quick';
}

/** Main entry point. input = { text, confidence?, action? } */
export function handleInput(state, input, ctx) {
  const result = route(state || initialState(), input || {}, normalizeCtx(ctx));
  if (!result.repeat) result.state = { ...result.state, lastReply: result.reply };
  result.effects = result.effects || [];
  result.fallback = fallbackFor(result.state);
  return result;
}

function normalizeCtx(ctx = {}) {
  return {
    lang: ctx.lang || 'hi', patients: ctx.patients || [], children: ctx.children || [], visits: ctx.visits || [],
    today: ctx.today ? new Date(ctx.today) : new Date(), makeId: ctx.makeId || defaultId,
  };
}

function route(state, input, ctx) {
  const R = (key, args, extra) => makeReply(ctx.lang, key, args, extra);
  const text = String(input.text || '').trim();
  const confidence = typeof input.confidence === 'number' ? input.confidence : 1;

  // tap shortcuts from the quick-action buttons
  if (input.action === 'start_visit') return askField({ ...initialState(), draft: emptyDraft() }, 'name', ctx);
  if (input.action === 'ask_vaccines') return onIdle(state, { intent: 'ask_due_vaccinations', tokens: [] }, '', confidence, ctx);
  if (input.action === 'share_report') return onIdle(state, { intent: 'share_report', tokens: [] }, '', confidence, ctx);
  if (input.action === 'report') return onIdle(state, { intent: 'generate_report', tokens: [] }, '', confidence, ctx);

  if (!text) {
    return { state: { ...state, fails: state.fails + 1 }, reply: R('notHeard') };
  }

  const detected = detectIntent(text, state.mode);
  if (detected.intent === 'cancel') return { state: initialState(), reply: R('cancelled') };
  if (detected.intent === 'repeat') {
    return { state, reply: state.lastReply || R('welcome'), repeat: true };
  }

  switch (state.mode) {
    case 'awaiting_missing_field': return onMissingField(state, detected, text, confidence, ctx);
    case 'awaiting_field_confirmation': return onFieldConfirmation(state, detected, text, confidence, ctx);
    case 'awaiting_confirmation': return onVisitConfirmation(state, detected, text, confidence, ctx);
    case 'awaiting_risk_confirmation': return onRiskConfirmation(state, detected, ctx);
    case 'awaiting_more': return onMore(state, detected, text, confidence, ctx);
    case 'awaiting_reminder_field': return onReminderField(state, detected, text, confidence, ctx);
    case 'awaiting_reminder_confirmation': return onReminderConfirmation(state, detected, text, confidence, ctx);
    default: return onIdle(state, detected, text, confidence, ctx);
  }
}

// ------------------------------------------------------------------ idle
function onIdle(state, detected, text, confidence, ctx) {
  const R = (key, args, extra) => makeReply(ctx.lang, key, args, extra);
  const base = { ...initialState(), lastReply: state.lastReply };
  switch (detected.intent) {
    case 'log_visit': {
      const draft = fillFromRecord(parseVisit(text, { patients: ctx.patients, confidence }), ctx);
      return advanceVisit({ ...base, draft }, ctx);
    }
    case 'ask_due_vaccinations': {
      const due = dueVaccinations(ctx.children, ctx.today);
      if (!due.length) return { state: base, reply: R('noDue'), effects: [{ type: 'showVaccines', list: [] }] };
      return pageList({ ...base, list: due, offset: 0 }, ctx, [{ type: 'showVaccines', list: due }]);
    }
    case 'ask_last_visit': {
      const match = findPersonInText(detected.tokens, ctx.patients);
      if (!match) return { state: { ...base, fails: state.fails + 1 }, reply: R([['sorry'], ['askWhoLast']]) };
      const last = lastVisitFor(match.person.id, ctx.visits);
      if (!last) return { state: base, reply: R('noVisit', [match.person.name]) };
      return {
        state: base,
        reply: R('lastVisit', [match.person.name, dateLabel(ctx.lang, last.date, ctx.today)]),
        effects: [{ type: 'showLastVisit', visit: last }],
      };
    }
    case 'create_reminder': {
      const people = [...ctx.patients, ...ctx.children];
      const r = parseReminder(text, { people, today: ctx.today, confidence });
      const reminder = { name: r.name, personId: r.personId, date: r.date ? toISODate(r.date) : null, purpose: r.purpose };
      return advanceReminder({ ...base, reminder }, ctx);
    }
    case 'generate_report': {
      const report = buildReport(ctx);
      return {
        state: base,
        reply: R('report', [report.visitCount, report.highRiskCount, report.vaccinesDueCount]),
        effects: [{ type: 'showReport', report }],
      };
    }
    case 'share_report': {
      // opens a wa.me share link in the UI; nothing is sent by the app itself
      const report = buildReport(ctx);
      return { state: base, reply: R('reportShare'), effects: [{ type: 'shareReport', report }] };
    }
    case 'confirm_yes':
    case 'confirm_no':
      return { state: base, reply: R('idleYes') };
    default: {
      // Just a name? Start a visit for that person.
      const match = findPersonInText(detected.tokens, ctx.patients);
      const mentionsVisit = ['visit', 'bhet', 'checkup', 'mulakat'].some((w) => detected.tokens.includes(w));
      if (match && (detected.tokens.length <= 3 || mentionsVisit)) {
        const draft = fillFromRecord({ ...emptyDraft(), ...visitFromMatch(match, confidence) }, ctx);
        return advanceVisit({ ...base, draft }, ctx);
      }
      const fails = state.fails + 1;
      return { state: { ...base, fails }, reply: R(fails >= MAX_FAILS ? [['sorry'], ['useButtons']] : 'notUnderstood') };
    }
  }
}

function visitFromMatch(match, confidence) {
  return {
    name: match.person.name, patientId: match.person.id, isNew: false,
    lowConfidence: !match.confident || confidence < LOW_INPUT_CONFIDENCE ? ['name'] : [],
  };
}

/** Use the patient's recorded pregnancy month when she didn't say it. */
function fillFromRecord(draft, ctx) {
  if (!draft.month && draft.patientId) {
    const p = ctx.patients.find((x) => x.id === draft.patientId);
    if (p?.pregnancyMonth) return { ...draft, month: p.pregnancyMonth };
  }
  return draft;
}

// ----------------------------------------------------------- visit flow
const QUESTION = { name: 'askName', bp: 'askBP', month: 'askMonth' };

function askField(state, field, ctx, prefix) {
  const keys = prefix ? [[prefix], [QUESTION[field]]] : QUESTION[field];
  return { state: { ...state, mode: 'awaiting_missing_field', field }, reply: makeReply(ctx.lang, keys) };
}

/** Decide the next step: ask a missing field, confirm a low-confidence field, or read everything back. */
function advanceVisit(state, ctx) {
  const d = state.draft;
  const R = (key, args) => makeReply(ctx.lang, key, args);
  const confirm = (field, key, arg) => ({ state: { ...state, mode: 'awaiting_field_confirmation', field }, reply: R(key, [arg]) });
  if (!d.name) return askField(state, 'name', ctx);
  if (d.lowConfidence.includes('name')) return confirm('name', d.isNew ? 'confirmNewName' : 'confirmName', d.name);
  if (!d.bp) return askField(state, 'bp', ctx);
  if (d.lowConfidence.includes('bp')) return confirm('bp', 'confirmBP', d.bp);
  if (!d.month) return askField(state, 'month', ctx);
  if (d.lowConfidence.includes('month')) return confirm('month', 'confirmMonth', d.month);
  return { state: { ...state, mode: 'awaiting_confirmation', field: null }, reply: R('readback', [d]) };
}

function fieldFromText(field, text, confidence, ctx) {
  const tokens = normalizeTokens(text);
  const low = confidence < LOW_INPUT_CONFIDENCE;
  if (field === 'name') {
    const match = findPersonInText(tokens, ctx.patients);
    if (match) return visitFromMatch(match, confidence);
    const guess = guessNewName(text);
    return guess ? { name: guess, patientId: null, isNew: true, lowConfidence: ['name'] } : null;
  }
  if (field === 'bp') {
    const bp = parseBP(tokens, { lenient: true });
    return bp ? { bp, lowConfidence: low ? ['bp'] : [] } : null;
  }
  if (field === 'month') {
    const month = parseMonth(tokens, { lenient: true });
    return month && month <= 9 ? { month, lowConfidence: low ? ['month'] : [] } : null;
  }
  return null;
}

function mergeDraft(draft, patch, field) {
  const next = { ...draft };
  for (const k of ['name', 'patientId', 'isNew', 'month', 'bp', 'feet']) if (patch[k] !== undefined && patch[k] !== null && patch[k] !== false) next[k] = patch[k];
  if (patch.isNew === false && patch.patientId) next.isNew = false;
  if (patch.symptoms?.length) next.symptoms = [...new Set([...(draft.symptoms || []), ...patch.symptoms])];
  let low = field ? without(next.lowConfidence, field) : [...(next.lowConfidence || [])];
  for (const f of patch.lowConfidence || []) low = withItem(low, f);
  next.lowConfidence = low;
  return next;
}

function onMissingField(state, detected, text, confidence, ctx) {
  const field = state.field;
  let patch = fieldFromText(field, detected.intent === 'correct_field' ? detected.rest.join(' ') : text, confidence, ctx);
  // she may say more than asked ("Sunita Devi, BP 140/90") – keep the extras too
  const extra = parseVisit(text, { patients: ctx.patients, confidence });
  if (!patch) {
    const fails = state.fails + 1;
    const prefix = fails >= MAX_FAILS ? 'useButtons' : 'sorry';
    return askField({ ...state, fails }, field, ctx, prefix);
  }
  let draft = mergeDraft(state.draft, patch, field);
  for (const f of ['bp', 'month']) {
    if (f !== field && !draft[f] && extra[f]) draft = mergeDraft(draft, { [f]: extra[f], lowConfidence: extra.lowConfidence.filter((x) => x === f) });
  }
  if (extra.symptoms.length) draft = { ...draft, symptoms: [...new Set([...draft.symptoms, ...extra.symptoms])], feet: draft.feet || extra.feet };
  draft = fillFromRecord(draft, ctx);
  return advanceVisit({ ...state, draft, fails: 0 }, ctx);
}

function onFieldConfirmation(state, detected, text, confidence, ctx) {
  const field = state.field;
  if (detected.intent === 'confirm_yes') {
    const draft = { ...state.draft, lowConfidence: without(state.draft.lowConfidence, field) };
    return advanceVisit({ ...state, draft: fillFromRecord(draft, ctx), fails: 0 }, ctx);
  }
  if (detected.intent === 'confirm_no') {
    const cleared = { ...state.draft, lowConfidence: without(state.draft.lowConfidence, field) };
    cleared[field] = null;
    if (field === 'name') { cleared.patientId = null; cleared.isNew = false; }
    return askField({ ...state, draft: cleared, fails: 0 }, field, ctx);
  }
  if (detected.intent === 'correct_field' || detected.intent === 'log_visit' || detected.intent === 'unknown') {
    const source = detected.intent === 'correct_field' ? detected.rest.join(' ') : text;
    const patch = fieldFromText(field, source, confidence, ctx);
    if (patch) return advanceVisit({ ...state, draft: fillFromRecord(mergeDraft(state.draft, patch, field), ctx), fails: 0 }, ctx);
  }
  return { state: { ...state, fails: state.fails + 1 }, reply: makeReply(ctx.lang, 'sayYesNo') };
}

function onVisitConfirmation(state, detected, text, confidence, ctx) {
  const R = (key, args, extra) => makeReply(ctx.lang, key, args, extra);
  const d = state.draft;
  if (detected.intent === 'confirm_yes') return saveVisit(state, ctx);
  if (detected.intent === 'confirm_no') return { state: { ...state, fails: 0 }, reply: R('whatToChange') };
  if (detected.intent === 'log_visit') {
    // a complete new sentence (name + BP) starts over instead of merging
    const fresh = parseVisit(text, { patients: ctx.patients, confidence });
    if (fresh.name && fresh.bp) return advanceVisit({ ...state, draft: fillFromRecord(fresh, ctx), fails: 0 }, ctx);
  }
  if (detected.intent === 'correct_field' || detected.intent === 'log_visit' || detected.intent === 'unknown') {
    const source = detected.intent === 'correct_field' ? detected.rest.join(' ') : text;
    const { patch, fields } = parseCorrection(source, d, { patients: ctx.patients, confidence });
    if (fields.length) {
      let draft = { ...d, ...patch };
      delete draft.nameLow;
      draft.lowConfidence = [...(d.lowConfidence || [])];
      if (patch.nameLow) draft.lowConfidence = withItem(draft.lowConfidence, 'name');
      if (confidence < LOW_INPUT_CONFIDENCE) for (const f of fields) if (['bp', 'month'].includes(f)) draft.lowConfidence = withItem(draft.lowConfidence, f);
      if (patch.patientId && patch.patientId !== d.patientId) draft.month = patch.month || null;
      draft = fillFromRecord(draft, ctx);
      return advanceVisit({ ...state, draft, fails: 0 }, ctx);
    }
    const fails = state.fails + 1;
    return { state: { ...state, fails }, reply: R([['sorry'], ['whatToChange']]) };
  }
  return { state: { ...state, fails: state.fails + 1 }, reply: R('sayYesNo') };
}

function saveVisit(state, ctx) {
  const R = (key, args, extra) => makeReply(ctx.lang, key, args, extra);
  const d = state.draft;
  const effects = [];
  let patientId = d.patientId;
  if (!patientId) {
    patientId = ctx.makeId('p');
    effects.push({ type: 'addPatient', patient: { id: patientId, name: d.name, pregnancyMonth: d.month, highRisk: false, isNew: true } });
  }
  const visit = {
    id: ctx.makeId('v'), patientId, name: d.name, date: toISODate(ctx.today), month: d.month, bp: d.bp,
    symptoms: d.symptoms || [], createdAt: Date.now(),
  };
  const risk = evaluateRisk(visit);
  visit.flagged = risk.flagged;
  effects.push({ type: 'saveVisit', visit });
  if (!risk.flagged) return { state: initialState(), reply: R('saved', [], { saved: true }), effects };
  const patient = ctx.patients.find((p) => p.id === patientId);
  if (patient?.highRisk) {
    return { state: initialState(), reply: R('alreadyHighRisk', [], { saved: true, risk: true }), effects };
  }
  return {
    state: { ...initialState(), mode: 'awaiting_risk_confirmation', pendingRisk: { patientId, visitId: visit.id, reasons: risk.reasons } },
    reply: R('riskAsk', [risk.reasons[0]], { saved: true }),
    effects,
  };
}

function onRiskConfirmation(state, detected, ctx) {
  const R = (key, args, extra) => makeReply(ctx.lang, key, args, extra);
  const pr = state.pendingRisk;
  if (detected.intent === 'confirm_yes') {
    return {
      state: initialState(),
      reply: R('riskMarked', [], { risk: true }),
      effects: [{ type: 'markHighRisk', patientId: pr.patientId, visitId: pr.visitId, reasons: pr.reasons }],
    };
  }
  if (detected.intent === 'confirm_no' || detected.intent === 'correct_field') return { state: initialState(), reply: R('riskSkipped') };
  return { state: { ...state, fails: state.fails + 1 }, reply: R([['sayYesNo'], ['riskAsk', [pr.reasons[0]]]]) };
}

// ----------------------------------------------------- vaccination list
function pageList(state, ctx, effects = []) {
  const names = state.list.slice(state.offset, state.offset + PAGE).map((x) => x.childName.split(' ')[0]);
  const offset = state.offset + PAGE;
  const more = offset < state.list.length;
  return {
    state: more ? { ...state, mode: 'awaiting_more', offset } : { ...initialState() },
    reply: makeReply(ctx.lang, 'dueList', [names, more]),
    effects,
  };
}

function onMore(state, detected, text, confidence, ctx) {
  if (detected.intent === 'confirm_yes' || detected.intent === 'more') return pageList(state, ctx);
  if (detected.intent === 'confirm_no') return { state: initialState(), reply: makeReply(ctx.lang, 'ok') };
  return onIdle({ ...initialState(), lastReply: state.lastReply }, detected, text, confidence, ctx);
}

// ------------------------------------------------------------ reminders
function advanceReminder(state, ctx) {
  const r = state.reminder;
  const R = (key, args) => makeReply(ctx.lang, key, args);
  if (!r.name) return { state: { ...state, mode: 'awaiting_reminder_field', field: 'name' }, reply: R('askWhoRemind') };
  if (!r.date) return { state: { ...state, mode: 'awaiting_reminder_field', field: 'date' }, reply: R('askWhenRemind') };
  return {
    state: { ...state, mode: 'awaiting_reminder_confirmation', field: null },
    reply: R('reminderConfirm', [r.name, dateLabel(ctx.lang, r.date, ctx.today), purposeLabel(ctx.lang, r.purpose)]),
  };
}

function patchReminder(reminder, text, ctx) {
  const tokens = normalizeTokens(text);
  const next = { ...reminder };
  const match = findPersonInText(tokens, [...ctx.patients, ...ctx.children]);
  if (match) { next.name = match.person.name; next.personId = match.person.id; }
  const date = parseDate(tokens, ctx.today);
  if (date) next.date = toISODate(date);
  const purpose = parsePurpose(tokens);
  if (purpose) next.purpose = purpose;
  const changed = ['name', 'date', 'purpose'].some((k) => next[k] !== reminder[k]);
  return { next, changed };
}

function onReminderField(state, detected, text, confidence, ctx) {
  const { next, changed } = patchReminder(state.reminder, text, ctx);
  if (!changed || !next[state.field]) {
    const fails = state.fails + 1;
    const q = state.field === 'name' ? 'askWhoRemind' : 'askWhenRemind';
    return { state: { ...state, fails }, reply: makeReply(ctx.lang, [[fails >= MAX_FAILS ? 'useButtons' : 'sorry'], [q]]) };
  }
  return advanceReminder({ ...state, reminder: next, fails: 0 }, ctx);
}

function onReminderConfirmation(state, detected, text, confidence, ctx) {
  const R = (key, args, extra) => makeReply(ctx.lang, key, args, extra);
  const r = state.reminder;
  if (detected.intent === 'confirm_yes') {
    const dl = dateLabel(ctx.lang, r.date, ctx.today);
    const reminder = {
      id: ctx.makeId('r'), personId: r.personId, name: r.name, date: r.date, purpose: r.purpose,
      sms: t(ctx.lang, 'sms', r.name, dl, purposeLabel(ctx.lang, r.purpose)), createdAt: Date.now(),
    };
    return { state: initialState(), reply: R('reminderSaved', [], { saved: true }), effects: [{ type: 'saveReminder', reminder }] };
  }
  if (detected.intent === 'confirm_no') return { state: { ...state, fails: 0 }, reply: R('whatToChange') };
  const source = detected.intent === 'correct_field' ? detected.rest.join(' ') : text;
  const { next, changed } = patchReminder(r, source, ctx);
  if (changed) return advanceReminder({ ...state, reminder: next, fails: 0 }, ctx);
  return { state: { ...state, fails: state.fails + 1 }, reply: R('sayYesNo') };
}
