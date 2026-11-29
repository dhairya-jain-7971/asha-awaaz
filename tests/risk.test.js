import { describe, it, expect } from 'vitest';
import { evaluateRisk, isHighBP, RISK_CONFIG } from '../src/lib/risk.js';

describe('risk thresholds (from config/risk.json)', () => {
  it('uses 140/90 from config', () => {
    expect(RISK_CONFIG.bp).toEqual({ systolicHigh: 140, diastolicHigh: 90 });
  });
  it.each([
    [{ systolic: 140, diastolic: 90 }, true],
    [{ systolic: 140, diastolic: 80 }, true],
    [{ systolic: 130, diastolic: 90 }, true],
    [{ systolic: 139, diastolic: 89 }, false],
    [{ systolic: 120, diastolic: 80 }, false],
  ])('%o high=%s', (bp, expected) => expect(isHighBP(bp)).toBe(expected));

  it('flags danger symptoms even with normal BP', () => {
    expect(evaluateRisk({ bp: { systolic: 110, diastolic: 70 }, symptoms: ['bleeding'] })).toEqual({ flagged: true, reasons: ['bleeding'] });
    expect(evaluateRisk({ bp: { systolic: 110, diastolic: 70 }, symptoms: ['reduced_movement'] }).flagged).toBe(true);
    expect(evaluateRisk({ bp: { systolic: 110, diastolic: 70 }, symptoms: ['swelling'] }).flagged).toBe(true);
  });

  it('does not flag non-danger symptoms', () => {
    expect(evaluateRisk({ bp: { systolic: 110, diastolic: 70 }, symptoms: ['headache'] }).flagged).toBe(false);
  });

  it('lists BP first, then symptoms', () => {
    expect(evaluateRisk({ bp: { systolic: 150, diastolic: 95 }, symptoms: ['swelling'] }).reasons).toEqual(['high_bp', 'swelling']);
  });
});
