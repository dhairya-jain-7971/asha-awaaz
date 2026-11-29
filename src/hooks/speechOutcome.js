// What a finished recognition session means. Pure, so it can be unit-tested.
// Before this existed, every way a session could end without text (network
// error, blocked mic, muted mic…) was reported as "I didn't hear you".

const ERROR_CODES = {
  'not-allowed': 'micDenied',
  'service-not-allowed': 'micDenied',
  network: 'network',
  'audio-capture': 'micBusy',
  'language-not-supported': 'langUnsupported',
};

/**
 * session: { final, interim, confs, error, audioStarted, heardSound }
 * Returns one of:
 *   { kind: 'text', text, confidence }   – something was recognised
 *   { kind: 'error', code }              – a real problem; show a specific message
 *   { kind: 'silence' }                  – sound reached the mic but no words (say it again)
 *   { kind: 'micSilent' }                – the mic was open but captured no sound at all
 */
export function speechOutcome(s) {
  const text = String(s.final || s.interim || '').trim();
  if (text) {
    const confs = (s.confs || []).filter((c) => c > 0);
    // Chrome on Android often reports 0 (= unknown); interim-only text is less reliable
    let confidence = confs.length ? confs.reduce((a, b) => a + b, 0) / confs.length : 0.8;
    if (!s.final && s.interim) confidence = Math.min(confidence, 0.5);
    return { kind: 'text', text, confidence };
  }
  if (s.error && ERROR_CODES[s.error]) return { kind: 'error', code: ERROR_CODES[s.error] };
  if (s.audioStarted && !s.heardSound) return { kind: 'micSilent' };
  if (!s.audioStarted && s.error && s.error !== 'no-speech' && s.error !== 'aborted') return { kind: 'error', code: 'unknown' };
  return { kind: 'silence' };
}
