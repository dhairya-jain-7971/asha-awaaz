// Conversation state machine. Pure: (state, input, ctx) -> { state, reply, effects }.
// The UI applies `effects` (save visit, mark high-risk, ...) to storage.
// Nothing is ever saved without a spoken (or tapped) "haan".
import { detectIntent } from './intents.js';
import { parseVisit, parseCorrection, parseMonth, parseReminder, parseDate, parsePurpose, stripMeasures, LOW_INPUT_CONFIDENCE } from './parse.js';
import { normalizeTokens, parseBP } from './normalize.js';
import { findPersonInText, guessNewName } from './fuzzy.js';
import { evaluateRisk, RISK_CONFIG } from './risk.js';
import { reply as makeReply, dateLabel, purposeLabel, t, ui } from './i18n.js';
import { dueVaccinations, lastVisitFor, buildReport, toISODate } from './records.js';
import { todayPlan } from './plan.js';
import { parseBirth, buildNewborn, buildPnc, pendingPnc, parseWeight } from './newborn.js';
import { parseDone, resolveDone, nextAfterDone, findChild } from './done.js';
import { monthFromLMP } from './lmp.js';
import { growthEntry } from './growth.js';
import { childAge } from './immunization.js';
import { stockItem, stockQty, stockAction, normalizeStock, applyStock, isLow } from './stock.js';

export const MODES = [
  'idle', 'awaiting_missing_field', 'awaiting_field_confirmation', 'awaiting_confirmation',
  'awaiting_risk_confirmation', 'awaiting_more', 'awaiting_reminder_field', 'awaiting_reminder_confirmation',
  'awaiting_birth_field', 'awaiting_birth_confirmation', 'awaiting_done_field', 'awaiting_done_confirmation',
  'awaiting_growth_field', 'awaiting_growth_confirmation', 'awaiting_stock_field', 'awaiting_stock_confirmation',
];
export const MAX_FAILS = 2;
const PAGE = 5;

export const initialState = () => ({
  mode: 'idle', draft: null, field: null, fails: 0, lastReply: null, list: null, listKind: null, offset: 0, reminder: null, pendingRisk: null, birth: null, done: null, growth: null, stockOp: null,
});

const emptyDraft = () => ({ name: null, patientId: null, isNew: false, month: null, bp: null, hb: null, weight: null, ifa: null, symptoms: [], feet: false, lowConfidence: [] });
const MEASURES = ['hb', 'weight', 'ifa', 'lmp'];
const defaultId = (prefix) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
const without = (arr, x) => (arr || []).filter((v) => v !== x);
const withItem = (arr, x) => ((arr || []).includes(x) ? arr : [...(arr || []), x]);

/** Which tap-button panel the UI should show for this state (so she is never stuck). */
export function fallbackFor(state) {
  const confirmModes = ['awaiting_field_confirmation', 'awaiting_confirmation', 'awaiting_risk_confirmation', 'awaiting_reminder_confirmation', 'awaiting_more', 'awaiting_birth_confirmation', 'awaiting_done_confirmation', 'awaiting_growth_confirmation', 'awaiting_stock_confirmation'];
  if (confirmModes.includes(state.mode)) return 'yesno';
  if (state.fails < MAX_FAILS) return null;
  if (state.mode === 'awaiting_missing_field') return state.field; // 'name' | 'bp' | 'month'
  if (state.mode === 'awaiting_reminder_field') return state.field === 'name' ? 'name' : 'date';
  if (state.mode === 'awaiting_birth_field') return state.field === 'mother' ? 'name' : state.field; // 'sex' | 'weight'
  if (state.mode === 'awaiting_done_field') return 'name';
  if (state.mode === 'awaiting_growth_field' && state.field === 'child') return 'name';
  if (state.mode === 'awaiting_stock_field' && state.field === 'item') return 'stock';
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
    lang: ctx.lang || 'hi', patients: ctx.patients || [], children: ctx.children || [], visits: ctx.visits || [], reminders: ctx.reminders || [], stock: normalizeStock(ctx.stock),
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
  if (input.action === 'today_plan') return onIdle(state, { intent: 'ask_today_plan', tokens: [] }, '', confidence, ctx);
  if (input.action === 'stock') return onIdle(state, { intent: 'ask_stock', tokens: [] }, '', confidence, ctx);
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
    case 'awaiting_birth_field': return onBirthField(state, detected, text, ctx);
    case 'awaiting_birth_confirmation': return onBirthConfirmation(state, detected, text, ctx);
    case 'awaiting_done_field': return onDoneField(state, detected, text, ctx);
    case 'awaiting_done_confirmation': return onDoneConfirmation(state, detected, text, confidence, ctx);
    case 'awaiting_growth_field': return onGrowthField(state, detected, text, ctx);
    case 'awaiting_growth_confirmation': return onGrowthConfirmation(state, detected, text, ctx);
    case 'awaiting_stock_field': return onStockField(state, detected, text, ctx);
    case 'awaiting_stock_confirmation': return onStockConfirmation(state, detected, text, ctx);
    default: return onIdle(state, detected, text, confidence, ctx);
  }
}

// ------------------------------------------------------------------ idle
function onIdle(state, detected, text, confidence, ctx) {
  const R = (key, args, extra) => makeReply(ctx.lang, key, args, extra);
  const base = { ...initialState(), lastReply: state.lastReply };
  switch (detected.intent) {
    case 'log_visit': {
      const draft = fillFromRecord(parseVisit(text, { patients: ctx.patients, confidence, today: ctx.today }), ctx);
      return advanceVisit({ ...base, draft }, ctx);
    }
    case 'ask_due_vaccinations': {
      const due = dueVaccinations(ctx.children, ctx.today);
      if (!due.length) return { state: base, reply: R('noDue'), effects: [{ type: 'showVaccines', list: [] }] };
      return pageList({ ...base, list: due, listKind: 'vaccines', offset: 0 }, ctx, [{ type: 'showVaccines', list: due }]);
    }
    case 'ask_today_plan': {
      const plan = todayPlan(ctx);
      if (!plan.length) return { state: base, reply: R('planEmpty'), effects: [{ type: 'showPlan', plan }] };
      return pageList({ ...base, list: plan, listKind: 'plan', offset: 0 }, ctx, [{ type: 'showPlan', plan }]);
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
    case 'record_birth': {
      const { motherName, motherId, sex, weight } = parseBirth(text, { patients: ctx.patients });
      return advanceBirth({ ...base, birth: { motherName, motherId, sex, weight } }, ctx);
    }
    case 'child_weight': {
      const tokens = detected.tokens;
      return advanceGrowth({ ...base, growth: { childId: findChild(tokens, ctx), weight: parseWeight(tokens, { max: 30 }) } }, ctx);
    }
    case 'ask_stock': {
      return { state: base, reply: R('stockList', [ctx.stock]), effects: [{ type: 'showStock' }] };
    }
    case 'stock_in':
    case 'stock_out': {
      const op = { dir: detected.intent === 'stock_in' ? 'in' : 'out', item: stockItem(detected.tokens), qty: stockQty(detected.tokens) };
      return advanceStock({ ...base, stockOp: op }, ctx);
    }
    case 'mark_done':
      return advanceDone({ ...base, done: parseDone(detected.tokens, ctx) }, ctx);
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

/**
 * Fill what she didn't say from the record: the pregnancy month (from the
 * LMP if known). A mother who has delivered gets a check-up after delivery
 * (PNC) instead of a pregnancy month.
 */
function fillFromRecord(draft, ctx) {
  const p = draft.patientId ? ctx.patients.find((x) => x.id === draft.patientId) : null;
  if (p?.delivered) return { ...draft, postnatal: true, month: null };
  const d = draft.postnatal ? { ...draft, postnatal: false } : draft;
  if (d.month) return d;
  const lmp = d.lmp || p?.lmp;
  if (lmp) return { ...d, month: monthFromLMP(lmp, ctx.today) };
  if (p?.pregnancyMonth) return { ...d, month: p.pregnancyMonth };
  return d;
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
  if (!d.month && !d.postnatal) return askField(state, 'month', ctx);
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
    const bp = parseBP(stripMeasures(tokens), { lenient: true });
    return bp ? { bp, lowConfidence: low ? ['bp'] : [] } : null;
  }
  if (field === 'month') {
    const month = parseMonth(stripMeasures(tokens), { lenient: true });
    return month && month <= 9 ? { month, lowConfidence: low ? ['month'] : [] } : null;
  }
  return null;
}

function mergeDraft(draft, patch, field) {
  const next = { ...draft };
  for (const k of ['name', 'patientId', 'isNew', 'month', 'bp', 'feet', ...MEASURES]) if (patch[k] !== undefined && patch[k] !== null && patch[k] !== false) next[k] = patch[k];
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
  const extra = parseVisit(text, { patients: ctx.patients, confidence, today: ctx.today });
  if (!patch) {
    const fails = state.fails + 1;
    const prefix = fails >= MAX_FAILS ? 'useButtons' : 'sorry';
    return askField({ ...state, fails }, field, ctx, prefix);
  }
  let draft = mergeDraft(state.draft, patch, field);
  for (const f of ['bp', 'month']) {
    if (f !== field && !draft[f] && extra[f]) draft = mergeDraft(draft, { [f]: extra[f], lowConfidence: extra.lowConfidence.filter((x) => x === f) });
  }
  for (const k of MEASURES) if (extra[k] !== null && extra[k] !== undefined) draft = { ...draft, [k]: extra[k] };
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
    const fresh = parseVisit(text, { patients: ctx.patients, confidence, today: ctx.today });
    if (fresh.name && fresh.bp) return advanceVisit({ ...state, draft: fillFromRecord(fresh, ctx), fails: 0 }, ctx);
  }
  if (detected.intent === 'correct_field' || detected.intent === 'log_visit' || detected.intent === 'unknown') {
    const source = detected.intent === 'correct_field' ? detected.rest.join(' ') : text;
    const { patch, fields } = parseCorrection(source, d, { patients: ctx.patients, confidence, today: ctx.today });
    if (fields.length) {
      let draft = { ...d, ...patch };
      delete draft.nameLow;
      draft.lowConfidence = [...(d.lowConfidence || [])];
      if (patch.nameLow) draft.lowConfidence = withItem(draft.lowConfidence, 'name');
      if (confidence < LOW_INPUT_CONFIDENCE) for (const f of fields) if (['bp', 'month'].includes(f)) draft.lowConfidence = withItem(draft.lowConfidence, f);
      if (patch.patientId && patch.patientId !== d.patientId) draft.month = patch.month || null;
      // a new LMP gives a new month (unless she also said the month)
      if (patch.lmp && !patch.month) draft.month = null;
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
  for (const k of MEASURES) if (d[k] !== null && d[k] !== undefined) visit[k] = d[k];
  // a visit to a mother who has delivered is her check-up after delivery (PNC)
  const patientRec = ctx.patients.find((p) => p.id === patientId);
  const pnc = d.postnatal ? pendingPnc(patientRec, ctx.today) : null;
  if (d.postnatal) { visit.postnatal = true; visit.month = null; }
  if (pnc) visit.pncDay = pnc.day;
  const previous = d.patientId ? lastVisitFor(d.patientId, ctx.visits) : null;
  const risk = evaluateRisk(visit, RISK_CONFIG, previous);
  visit.flagged = risk.flagged;
  if (risk.reasons.includes('bp_rising')) visit.bpRising = { from: previous.bp, fromDate: previous.date };
  effects.push({ type: 'saveVisit', visit });
  if (pnc) effects.push({ type: 'markPncDone', patientId, day: pnc.day });
  // iron tablets handed out at the visit leave her stock
  if (typeof visit.ifa === 'number') effects.push({ type: 'updateStock', item: 'ifa', delta: -visit.ifa });
  if (!risk.flagged) return { state: initialState(), reply: R('saved', [], { saved: true }), effects };
  // only a rise (BP still under 140/90): tell her, don't ask to mark high-risk
  if (risk.reasons.every((r) => r === 'bp_rising')) {
    return { state: initialState(), reply: R('savedBpRising', [previous.bp, visit.bp], { saved: true, watch: true }), effects };
  }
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

// ------------------------------------------- vaccination list / today's plan
function pageList(state, ctx, effects = []) {
  const plan = state.listKind === 'plan';
  const page = state.list.slice(state.offset, state.offset + PAGE);
  const firstName = (n) => (n.startsWith('Baby of ') ? n : n.split(' ')[0]);
  const names = plan ? page.map((x) => x.name) : page.map((x) => firstName(x.childName));
  const offset = state.offset + PAGE;
  const more = offset < state.list.length;
  const reply = plan
    ? makeReply(ctx.lang, 'planList', [names, more, state.offset === 0 ? state.list.length : null])
    : makeReply(ctx.lang, 'dueList', [names, more]);
  return {
    state: more ? { ...state, mode: 'awaiting_more', offset } : { ...initialState() },
    reply,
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

// --------------------------------------------------------------- births
const BIRTH_QUESTION = { mother: 'askMother', sex: 'askSex', weight: 'askWeight' };

function advanceBirth(state, ctx, prefix) {
  const b = state.birth;
  const ask = (field) => ({
    state: { ...state, mode: 'awaiting_birth_field', field },
    reply: makeReply(ctx.lang, prefix ? [[prefix], [BIRTH_QUESTION[field]]] : BIRTH_QUESTION[field]),
  });
  if (!b.motherId) return ask('mother');
  if (!b.sex) return ask('sex');
  if (!b.weight) return ask('weight');
  return { state: { ...state, mode: 'awaiting_birth_confirmation', field: null }, reply: makeReply(ctx.lang, 'birthReadback', [b]) };
}

/** Fill in whatever this sentence says; returns the merged birth and whether anything changed. */
function patchBirth(birth, text, ctx, field = null) {
  const p = parseBirth(text, { patients: ctx.patients, field });
  const next = { ...birth };
  if (p.motherId) { next.motherId = p.motherId; next.motherName = p.motherName; }
  if (p.sex) next.sex = p.sex;
  if (p.weight) next.weight = p.weight;
  const changed = ['motherId', 'sex', 'weight'].some((k) => next[k] !== birth[k]);
  return { next, changed };
}

function onBirthField(state, detected, text, ctx) {
  const source = detected.intent === 'correct_field' ? detected.rest.join(' ') : text;
  const { next } = patchBirth(state.birth, source, ctx, state.field);
  const filled = { mother: next.motherId, sex: next.sex, weight: next.weight }[state.field];
  if (!filled) {
    const fails = state.fails + 1;
    return advanceBirth({ ...state, birth: next, fails }, ctx, fails >= MAX_FAILS ? 'useButtons' : 'sorry');
  }
  return advanceBirth({ ...state, birth: next, fails: 0 }, ctx);
}

function onBirthConfirmation(state, detected, text, ctx) {
  const R = (key, args, extra) => makeReply(ctx.lang, key, args, extra);
  if (detected.intent === 'confirm_yes') return saveBirth(state, ctx);
  if (detected.intent === 'confirm_no') return { state: { ...state, fails: 0 }, reply: R('whatToChange') };
  const source = detected.intent === 'correct_field' ? detected.rest.join(' ') : text;
  const { next, changed } = patchBirth(state.birth, source, ctx, 'weight');
  if (changed) return advanceBirth({ ...state, birth: next, fails: 0 }, ctx);
  return { state: { ...state, fails: state.fails + 1 }, reply: R([['sorry'], ['whatToChange']]) };
}

function saveBirth(state, ctx) {
  const b = state.birth;
  const mother = ctx.patients.find((p) => p.id === b.motherId);
  const child = buildNewborn({ id: ctx.makeId('c'), mother, sex: b.sex, weight: b.weight, today: ctx.today });
  const effects = [{ type: 'recordBirth', motherId: mother.id, child, pnc: buildPnc(ctx.today) }];
  const reply = child.lowBirthWeight
    ? makeReply(ctx.lang, 'birthSavedLow', [], { saved: true, risk: true })
    : makeReply(ctx.lang, 'birthSaved', [], { saved: true });
  return { state: initialState(), reply, effects };
}

// ------------------------------------------- mark done (vaccine / newborn visit / ANC)
// "आरव को टीका लग गया" -> read back the exact vaccine -> "हाँ" -> saved.
function advanceDone(state, ctx, prefix) {
  const R = (key, args, extra) => makeReply(ctx.lang, key, args, extra);
  const task = resolveDone(state.done, ctx);
  if (task.status === 'need_person') {
    return {
      state: { ...state, mode: 'awaiting_done_field', field: 'person' },
      reply: R(prefix ? [[prefix], ['askWhoDone', [task.kind]]] : 'askWhoDone', [task.kind]),
    };
  }
  if (task.status === 'none') {
    const next = task.next ? dateLabel(ctx.lang, task.next, ctx.today) : null;
    const key = { vaccine: 'noVaccineDue', hbnc: 'noHbncDue', anc: 'ancNotNeeded', pnc: 'noPncDue' }[task.kind];
    return { state: initialState(), reply: R(key, [task.name, next]) };
  }
  const key = { vaccine: 'doneConfirmVaccine', hbnc: 'doneConfirmHbnc', anc: 'doneConfirmAnc', pnc: 'doneConfirmPnc' }[task.kind];
  const arg = { vaccine: task.vaccine, hbnc: task.day, anc: null, pnc: task.day }[task.kind];
  return {
    state: { ...state, mode: 'awaiting_done_confirmation', field: null, task },
    reply: R(key, [task.name, arg]),
  };
}

function onDoneField(state, detected, text, ctx) {
  const source = detected.intent === 'correct_field' ? detected.rest.join(' ') : text;
  const p = parseDone(source, ctx, state.done.kind);
  if (!p.personId) {
    const fails = state.fails + 1;
    return advanceDone({ ...state, fails }, ctx, fails >= MAX_FAILS ? 'useButtons' : 'sorry');
  }
  return advanceDone({ ...state, done: { ...state.done, personId: p.personId, hint: p.hint || state.done.hint }, fails: 0 }, ctx);
}

function onDoneConfirmation(state, detected, text, confidence, ctx) {
  const R = (key, args, extra) => makeReply(ctx.lang, key, args, extra);
  const task = state.task;
  if (detected.intent === 'confirm_yes') {
    const effect = {
      vaccine: { type: 'markVaccineGiven', childId: task.personId, vaccine: task.vaccine },
      hbnc: { type: 'markHbncDone', childId: task.personId, day: task.day },
      anc: { type: 'markAncDone', patientId: task.personId, nextANC: task.nextANC },
      pnc: { type: 'markPncDone', patientId: task.personId, day: task.day },
    }[task.kind];
    const next = nextAfterDone(task, ctx);
    return {
      state: initialState(),
      reply: R('doneSaved', [task.kind, next ? dateLabel(ctx.lang, next, ctx.today) : null], { saved: true }),
      effects: [effect],
    };
  }
  if (detected.intent === 'confirm_no') return { state: initialState(), reply: R('doneSkipped') };
  // "nahi, Priya ko" / "nahi, penta 2": same kind, different child or vaccine
  const source = detected.intent === 'correct_field' ? detected.rest.join(' ') : text;
  const p = parseDone(source, ctx, state.done.kind);
  if (p.personId || p.hint) {
    const done = { ...state.done, personId: p.personId || state.done.personId, hint: p.hint || (p.personId ? null : state.done.hint) };
    return advanceDone({ ...state, done, fails: 0 }, ctx);
  }
  return { state: { ...state, fails: state.fails + 1 }, reply: R('sayYesNo') };
}

// ------------------------------------------------------- child growth
// "आरव का वज़न 4.2 किलो" -> read back with age -> "हाँ" -> saved and checked
// against the WHO weight-for-age standard (flag only).
const GROWTH_QUESTION = { child: 'askWhichChild', weight: 'askChildWeight' };

function advanceGrowth(state, ctx, prefix) {
  const g = state.growth;
  const ask = (field) => ({
    state: { ...state, mode: 'awaiting_growth_field', field },
    reply: makeReply(ctx.lang, prefix ? [[prefix], [GROWTH_QUESTION[field]]] : GROWTH_QUESTION[field]),
  });
  if (!g.childId) return ask('child');
  if (!g.weight) return ask('weight');
  const child = ctx.children.find((c) => c.id === g.childId);
  const age = childAge(child.dob, ctx.today);
  const ageText = ui(ctx.lang, age.unit === 'weeks' ? 'ageWeeks' : 'ageMonths', age.value);
  return {
    state: { ...state, mode: 'awaiting_growth_confirmation', field: null },
    reply: makeReply(ctx.lang, 'growthReadback', [child.name, ageText, g.weight]),
  };
}

function patchGrowth(growth, text, ctx, field = null) {
  const tokens = normalizeTokens(text);
  const next = { ...growth };
  const childId = findChild(tokens, ctx);
  if (childId) next.childId = childId;
  const weight = parseWeight(tokens, { max: 30, lenient: field === 'weight' });
  if (weight) next.weight = weight;
  return { next, changed: next.childId !== growth.childId || next.weight !== growth.weight };
}

function onGrowthField(state, detected, text, ctx) {
  const source = detected.intent === 'correct_field' ? detected.rest.join(' ') : text;
  const { next } = patchGrowth(state.growth, source, ctx, state.field);
  const filled = state.field === 'child' ? next.childId : next.weight;
  if (!filled) {
    const fails = state.fails + 1;
    return advanceGrowth({ ...state, growth: next, fails }, ctx, fails >= MAX_FAILS ? 'useButtons' : 'sorry');
  }
  return advanceGrowth({ ...state, growth: next, fails: 0 }, ctx);
}

function onGrowthConfirmation(state, detected, text, ctx) {
  const R = (key, args, extra) => makeReply(ctx.lang, key, args, extra);
  if (detected.intent === 'confirm_yes') {
    const g = state.growth;
    const child = ctx.children.find((c) => c.id === g.childId);
    const entry = growthEntry(child, g.weight, ctx.today);
    const key = { under: 'growthUnder', severe: 'growthSevere', normal: 'growthSaved' }[entry.status] || 'growthNoRef';
    return {
      state: initialState(),
      reply: R(key, [], { saved: true, risk: entry.status === 'under' || entry.status === 'severe' }),
      effects: [{ type: 'saveGrowth', childId: g.childId, entry }],
    };
  }
  if (detected.intent === 'confirm_no') return { state: { ...state, fails: 0 }, reply: R('whatToChange') };
  const source = detected.intent === 'correct_field' ? detected.rest.join(' ') : text;
  const { next, changed } = patchGrowth(state.growth, source, ctx, 'weight');
  if (changed) return advanceGrowth({ ...state, growth: next, fails: 0 }, ctx);
  return { state: { ...state, fails: state.fails + 1 }, reply: R([['sorry'], ['whatToChange']]) };
}

// ------------------------------------------------------- medicine stock
// "ANM से 50 ORS मिले" / "सुनीता को 2 ORS दिए" -> read back -> "हाँ" -> stock updated.
function advanceStock(state, ctx, prefix) {
  const op = state.stockOp;
  const ask = (field) => ({
    state: { ...state, mode: 'awaiting_stock_field', field },
    reply: makeReply(ctx.lang, prefix ? [[prefix], [field === 'item' ? 'askStockItem' : 'askStockQty', [op.item]]] : field === 'item' ? 'askStockItem' : 'askStockQty', [op.item]),
  });
  if (!op.item) return ask('item');
  if (!op.qty) return ask('qty');
  return {
    state: { ...state, mode: 'awaiting_stock_confirmation', field: null },
    reply: makeReply(ctx.lang, 'stockConfirm', [op.item, op.qty, op.dir]),
  };
}

function patchStock(op, text, field = null) {
  const tokens = normalizeTokens(text);
  const next = { ...op };
  const item = stockItem(tokens);
  if (item) next.item = item;
  const qty = stockQty(tokens);
  if (qty) next.qty = qty;
  // "नहीं, मिले थे" / "no, received": the direction can be corrected too
  const action = stockAction(tokens);
  if (action === 'in' || action === 'out') next.dir = action;
  return { next, changed: ['item', 'qty', 'dir'].some((k) => next[k] !== op[k]), filled: field ? !!next[field] : true };
}

function onStockField(state, detected, text, ctx) {
  const source = detected.intent === 'correct_field' ? detected.rest.join(' ') : text;
  const { next, filled } = patchStock(state.stockOp, source, state.field);
  if (!filled) {
    const fails = state.fails + 1;
    return advanceStock({ ...state, stockOp: next, fails }, ctx, fails >= MAX_FAILS ? 'useButtons' : 'sorry');
  }
  return advanceStock({ ...state, stockOp: next, fails: 0 }, ctx);
}

function onStockConfirmation(state, detected, text, ctx) {
  const R = (key, args, extra) => makeReply(ctx.lang, key, args, extra);
  const op = state.stockOp;
  if (detected.intent === 'confirm_yes') {
    const delta = op.dir === 'in' ? op.qty : -op.qty;
    const after = applyStock(ctx.stock, op.item, delta);
    return {
      state: initialState(),
      reply: R('stockSaved', [op.item, after[op.item], isLow(after, op.item)], { saved: true }),
      effects: [{ type: 'updateStock', item: op.item, delta }],
    };
  }
  if (detected.intent === 'confirm_no') return { state: { ...state, fails: 0 }, reply: R('whatToChange') };
  const source = detected.intent === 'correct_field' ? detected.rest.join(' ') : text;
  const { next, changed } = patchStock(op, source);
  if (changed) return advanceStock({ ...state, stockOp: next, fails: 0 }, ctx);
  return { state: { ...state, fails: state.fails + 1 }, reply: R([['sorry'], ['whatToChange']]) };
}

