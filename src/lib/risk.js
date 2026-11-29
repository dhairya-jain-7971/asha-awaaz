// Risk FLAGGING only (for ANM follow-up). Never a diagnosis or prescription.
import riskConfig from '../config/risk.json';

export const RISK_CONFIG = riskConfig;

export function isHighBP(bp, cfg = riskConfig.bp) {
  if (!bp) return false;
  return bp.systolic >= cfg.systolicHigh || bp.diastolic >= cfg.diastolicHigh;
}

/** Returns { flagged, reasons } where reasons are 'high_bp' or symptom keys. */
export function evaluateRisk(visit, cfg = riskConfig) {
  const reasons = [];
  if (isHighBP(visit?.bp, cfg.bp)) reasons.push('high_bp');
  for (const s of visit?.symptoms || []) {
    if (cfg.dangerSymptoms.includes(s) && !reasons.includes(s)) reasons.push(s);
  }
  return { flagged: reasons.length > 0, reasons };
}
