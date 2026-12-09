import { describe, it, expect } from 'vitest';
import { evaluateRisk, isHighBP, bpRise, RISK_CONFIG } from '../src/lib/risk.js';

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

describe('BP rising between visits (config/risk.json bpRise)', () => {
  const prev = { bp: { systolic: 118, diastolic: 76 } };
  it('uses +15 systolic / +10 diastolic from config', () => {
    expect(RISK_CONFIG.bpRise).toMatchObject({ systolic: 15, diastolic: 10 });
  });
  it.each([
    [{ systolic: 134, diastolic: 80 }, true], // +16
    [{ systolic: 125, diastolic: 86 }, true], // diastolic +10
    [{ systolic: 130, diastolic: 84 }, false], // +12 / +8
    [{ systolic: 110, diastolic: 70 }, false],
  ])('%o rising=%s', (bp, rising) => {
    expect(bpRise(prev.bp, bp).rising).toBe(rising);
  });
  it('flags a rise below 140/90 as bp_rising, after any danger sign', () => {
    expect(evaluateRisk({ bp: { systolic: 134, diastolic: 86 } }, RISK_CONFIG, prev)).toEqual({ flagged: true, reasons: ['bp_rising'] });
    expect(evaluateRisk({ bp: { systolic: 134, diastolic: 86 }, symptoms: ['bleeding'] }, RISK_CONFIG, prev).reasons).toEqual(['bleeding', 'bp_rising']);
  });
  it('a high BP is just high_bp; no previous visit means no trend', () => {
    expect(evaluateRisk({ bp: { systolic: 150, diastolic: 96 } }, RISK_CONFIG, prev).reasons).toEqual(['high_bp']);
    expect(evaluateRisk({ bp: { systolic: 134, diastolic: 86 } }).flagged).toBe(false);
  });
});
