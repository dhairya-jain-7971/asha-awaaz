import { describe, it, expect } from 'vitest';
import { speechOutcome } from '../src/hooks/speechOutcome.js';

const base = { final: '', interim: '', confs: [], error: null, audioStarted: true, heardSound: true };

describe('speech session outcome (why the mic said "I didn\'t hear you")', () => {
  it('recognised words are passed on with their confidence', () => {
    expect(speechOutcome({ ...base, final: 'Sunita Devi', confs: [0.9] })).toEqual({ kind: 'text', text: 'Sunita Devi', confidence: 0.9 });
    expect(speechOutcome({ ...base, interim: 'Sunita' }).confidence).toBeLessThanOrEqual(0.5);
  });

  it('errors are reported as errors, NOT as "I didn\'t hear you"', () => {
    expect(speechOutcome({ ...base, error: 'network' })).toEqual({ kind: 'error', code: 'network' });
    expect(speechOutcome({ ...base, error: 'not-allowed', audioStarted: false })).toEqual({ kind: 'error', code: 'micDenied' });
    expect(speechOutcome({ ...base, error: 'service-not-allowed' })).toEqual({ kind: 'error', code: 'micDenied' });
    expect(speechOutcome({ ...base, error: 'audio-capture' })).toEqual({ kind: 'error', code: 'micBusy' });
    expect(speechOutcome({ ...base, error: 'language-not-supported' })).toEqual({ kind: 'error', code: 'langUnsupported' });
    expect(speechOutcome({ ...base, error: 'unknown-start', audioStarted: false, heardSound: false })).toEqual({ kind: 'error', code: 'unknown' });
  });

  it('mic open but no sound at all = muted / wrong microphone', () => {
    expect(speechOutcome({ ...base, heardSound: false })).toEqual({ kind: 'micSilent' });
    expect(speechOutcome({ ...base, heardSound: false, error: 'no-speech' })).toEqual({ kind: 'micSilent' });
  });

  it('sound but no words = genuinely "say it again"', () => {
    expect(speechOutcome({ ...base, error: 'no-speech' })).toEqual({ kind: 'silence' });
    expect(speechOutcome(base)).toEqual({ kind: 'silence' });
  });

  it('a session the user stopped before audio started is not an error', () => {
    expect(speechOutcome({ ...base, audioStarted: false, heardSound: false, error: null })).toEqual({ kind: 'silence' });
  });
});
