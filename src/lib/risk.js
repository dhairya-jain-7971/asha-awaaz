// Risk FLAGGING only (for ANM follow-up). Never a diagnosis or prescription.
import riskConfig from '../config/risk.json' with { type: 'json' };

export const RISK_CONFIG = riskConfig;

export function isHighBP(bp, cfg = riskConfig.bp) {
  if (!bp) return false;
  return bp.systolic >= cfg.systolicHigh || bp.diastolic >= cfg.diastolicHigh;
}

/**
 * Has the BP gone up since the previous reading, by at least the configured rise?
 * Returns { rising, from, to, systolic, diastolic } (rises in mmHg; negative = fell).
 */
export function bpRise(previous, current, cfg = riskConfig.bpRise) {
  if (!previous || !current) return { rising: false, from: previous || null, to: current || null, systolic: 0, diastolic: 0 };
  const systolic = current.systolic - previous.systolic;
  const diastolic = current.diastolic - previous.diastolic;
  return { rising: systolic >= cfg.systolic || diastolic >= cfg.diastolic, from: previous, to: current, systolic, diastolic };
}

/** Hb below the configured level (default 9 g/dL). No Hb recorded = not low. */
export function isLowHb(hb, cfg = riskConfig.hb) {
  return typeof hb === 'number' && hb < (cfg?.low ?? riskConfig.hb.low);
}

/**
 * Returns { flagged, reasons } where reasons are 'high_bp', danger-symptom keys,
 * 'low_hb' or 'bp_rising' (strongest first).
 * Pass the previous visit to also flag a BP that is rising but not yet high.
 */
export function evaluateRisk(visit, cfg = riskConfig, previous = null) {
  const reasons = [];
  if (isHighBP(visit?.bp, cfg.bp)) reasons.push('high_bp');
  for (const s of visit?.symptoms || []) {
    if (cfg.dangerSymptoms.includes(s) && !reasons.includes(s)) reasons.push(s);
  }
  if (isLowHb(visit?.hb, cfg.hb || riskConfig.hb)) reasons.push('low_hb');
  // a rise that is not yet "high" comes last, after the stronger reasons
  if (!reasons.includes('high_bp') && previous && bpRise(previous.bp, visit?.bp, cfg.bpRise || riskConfig.bpRise).rising) reasons.push('bp_rising');
  return { flagged: reasons.length > 0, reasons };
}
