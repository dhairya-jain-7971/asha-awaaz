// Helpers for the Voice Session screen and BP quick presets.
// They only READ the conversation state; all changes still go through
// handleInput() as ordinary text, exactly like speech.
import { evaluateRisk } from './risk.js';
import { trimester } from './roster.js';
import { findPersonInText } from './fuzzy.js';

export const VISIT_MODES = ['awaiting_missing_field', 'awaiting_field_confirmation', 'awaiting_confirmation', 'awaiting_risk_confirmation'];
export const isVisitSession = (state) => VISIT_MODES.includes(state?.mode) && (state.mode === 'awaiting_risk_confirmation' || !!state.draft);
export const isConfirmMode = (state) => ['awaiting_field_confirmation', 'awaiting_confirmation', 'awaiting_risk_confirmation', 'awaiting_reminder_confirmation', 'awaiting_more', 'awaiting_birth_confirmation', 'awaiting_done_confirmation'].includes(state?.mode);

/** Shor (noise) presets – tap instead of speaking the BP. Labels flag, never diagnose. */
export const BP_PRESETS = [
  { id: 'normal', bp: { systolic: 120, diastolic: 80 }, tone: 'teal' },
  { id: 'borderline', bp: { systolic: 130, diastolic: 85 }, tone: 'amber' },
  { id: 'high', bp: { systolic: 140, diastolic: 90 }, tone: 'red' },
];

/**
 * Turn a preset into the text she would have said, for the current state,
 * or null when a BP doesn't make sense right now.
 *  - BP being asked          -> "BP 120/80"
 *  - full readback / BP check -> "<no>, BP 120/80" (the correction path, in the UI language)
 */
export function presetInput(preset, state, noWord = 'nahi') {
  const bp = `BP ${preset.bp.systolic}/${preset.bp.diastolic}`;
  if (!state) return null;
  if (state.mode === 'awaiting_missing_field' && state.field === 'bp') return bp;
  if (state.mode === 'awaiting_confirmation') return `${noWord}, ${bp}`;
  if (state.mode === 'awaiting_field_confirmation' && state.field === 'bp') return `${noWord}, ${bp}`;
  return null;
}

/**
 * 0–100 "match" score shown on the extraction card: how sure we are about
 * what was heard. Combines recognition confidence, the fuzzy name score and
 * a penalty for each field still waiting for confirmation.
 */
export function extractionScore({ draft, heardText = '', confidence = 1, patients = [] }) {
  if (!draft) return 0;
  let nameScore = 0.6;
  if (draft.patientId) {
    const m = findPersonInText(heardText || draft.name, patients);
    nameScore = m && m.person.id === draft.patientId ? m.score : 0.9;
  }
  const conf = Math.max(0, Math.min(1, confidence || 0));
  const filled = ['name', 'bp', 'month'].filter((f) => draft[f]).length / 3;
  let score = 100 * (0.4 * nameScore + 0.4 * conf + 0.2 * filled);
  score -= 10 * (draft.lowConfidence?.length || 0);
  return Math.max(0, Math.min(100, Math.round(score)));
}

/** Risk reasons for a draft plus trimester (for "BP 140/90 and swelling in 3rd trimester"). */
export function riskSummary(draft) {
  if (!draft) return { flagged: false, reasons: [], trimester: null };
  const { flagged, reasons } = evaluateRisk(draft);
  return { flagged, reasons, trimester: trimester(draft.month) };
}
