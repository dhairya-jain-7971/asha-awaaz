// Web Speech API wrapper: recognition (hi-IN / mr-IN / en-IN) + speech output.
import { useCallback, useEffect, useRef, useState } from 'react';
import { speechLang } from '../lib/i18n.js';
import { speechOutcome } from './speechOutcome.js';
import { cloudSttUsable, startRecording, transcribe } from '../lib/cloudStt.js';

const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
// Voice works with the browser recogniser (Chrome) or with our cloud recogniser (any browser that can record audio).
export const recognitionSupported = !!SR || (typeof window !== 'undefined' && typeof window.AudioContext !== 'undefined' && !!navigator.mediaDevices?.getUserMedia);
export const synthesisSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

const SILENCE_MS = 1500; // stop after a 1.5 s pause
const NO_SPEECH_MS = 8000; // give up if nothing is recognised (counted from when audio capture starts)
const MIC_CONSTRAINTS = { audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true } };
const debug = (...a) => { try { if (typeof console !== 'undefined') console.debug('[speech]', ...a); } catch { /* ignore */ } };

/** Speak a reply. Falls back to a Hindi voice for Marathi if no mr-IN voice exists. */
export function speak(text, lang = 'hi') {
  if (!synthesisSupported || !text) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const tag = speechLang(lang);
  u.lang = tag;
  const voices = synth.getVoices();
  const voice = voices.find((v) => v.lang === tag)
    || voices.find((v) => v.lang?.startsWith(tag.slice(0, 2)))
    || (lang === 'mr' ? voices.find((v) => v.lang?.startsWith('hi')) : null)
    || voices.find((v) => v.lang?.endsWith('-IN'));
  if (voice) u.voice = voice;
  u.rate = 0.9;
  synth.speak(u);
}

/**
 * onFinal(text, confidence) – recognised text, or ('', 0) when sound came in but no words.
 * onError(code) – 'micDenied' | 'network' | 'micBusy' | 'micSilent' | 'langUnsupported' | 'unknown'
 */
export function useSpeech({ lang, onFinal, onError }) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [level, setLevel] = useState(0);
  const recRef = useRef(null);
  const timers = useRef({ silence: null, noSpeech: null });
  const session = useRef(null);
  const cb = useRef({ onFinal, onError });
  cb.current = { onFinal, onError };

  const clearTimers = () => { clearTimeout(timers.current.silence); clearTimeout(timers.current.noSpeech); };

  const finish = useCallback(() => {
    const s = session.current;
    if (!s || s.done) return;
    s.done = true;
    clearTimers();
    setListening(false);
    setLevel(0);
    const out = speechOutcome(s);
    debug('finished', out, { error: s.error, audioStarted: s.audioStarted, heardSound: s.heardSound });
    if (out.kind === 'text') cb.current.onFinal?.(out.text, out.confidence);
    else if (out.kind === 'silence') cb.current.onFinal?.('', 0);
    else if (out.kind === 'micSilent') cb.current.onError?.('micSilent');
    else cb.current.onError?.(out.code);
  }, []);

  const stop = useCallback(() => {
    try { recRef.current?.stop(); } catch { finish(); }
  }, [finish]);

  const cloudRec = useRef(null);

  // Browser recogniser (Web Speech API): Chrome only, audio goes to Google.
  const startWebSpeech = useCallback(async () => {
    if (!SR || listening) { if (!SR) cb.current.onError?.('langUnsupported'); return; }
    if (synthesisSupported) window.speechSynthesis.cancel();
    setInterim('');

    // Ask for the mic (permission prompt + noise-suppression constraints), then
    // RELEASE it straight away. Chrome's recogniser opens the mic itself; keeping a
    // second capture open made it receive silence on some Windows audio drivers,
    // which looked like "I didn't hear you" every time.
    try {
      const stream = await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS);
      stream.getTracks().forEach((t) => t.stop());
    } catch (e) {
      debug('getUserMedia failed', e?.name);
      if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') { cb.current.onError?.('micDenied'); return; }
      if (e?.name === 'NotFoundError') { cb.current.onError?.('micBusy'); return; }
      // no getUserMedia (e.g. plain http) – recognition may still work
    }

    const rec = new SR();
    rec.lang = speechLang(lang);
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 1;
    const s = { final: '', interim: '', confs: [], done: false, retried: false, error: null, audioStarted: false, heardSound: false };
    session.current = s;

    const armSilence = () => {
      clearTimeout(timers.current.silence);
      timers.current.silence = setTimeout(() => { try { rec.stop(); } catch { finish(); } }, SILENCE_MS);
    };

    rec.onaudiostart = () => {
      debug('audiostart', rec.lang);
      s.audioStarted = true;
      clearTimeout(timers.current.noSpeech);
      timers.current.noSpeech = setTimeout(() => { try { rec.stop(); } catch { finish(); } }, NO_SPEECH_MS);
    };
    rec.onsoundstart = () => { debug('soundstart'); s.heardSound = true; setLevel(0.5); };
    rec.onspeechstart = () => { debug('speechstart'); s.heardSound = true; setLevel(0.8); };
    rec.onsoundend = () => setLevel(0.1);
    rec.onresult = (e) => {
      clearTimeout(timers.current.noSpeech);
      let fin = '';
      let inter = '';
      const confs = [];
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) { fin += `${r[0].transcript} `; confs.push(r[0].confidence); } else inter += r[0].transcript;
      }
      s.final = fin.trim();
      s.interim = inter.trim();
      s.confs = confs;
      s.heardSound = true;
      setInterim(`${s.final} ${s.interim}`.trim());
      setLevel((l) => (l > 0.6 ? 0.45 : 0.85)); // pulse the ring while words arrive
      armSilence();
    };
    rec.onerror = (e) => {
      debug('error', e.error, e.message);
      if (e.error === 'audio-capture' && !s.retried) { s.retried = true; s.restart = true; return; }
      if (e.error !== 'aborted') s.error = e.error;
    };
    rec.onend = () => {
      debug('end');
      if (s.restart) {
        s.restart = false;
        try { rec.start(); return; } catch { /* fall through */ }
      }
      finish();
    };
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
      // safety net if audio never starts at all
      timers.current.noSpeech = setTimeout(() => { try { rec.stop(); } catch { finish(); } }, NO_SPEECH_MS + 4000);
    } catch (err) {
      debug('start threw', err?.name);
      s.error = 'unknown-start';
      finish();
    }
  }, [lang, listening, finish]);

  // Cloud recogniser (Gnani through our server). Falls back to the browser recogniser if the server has no key or is unreachable.
  const startCloud = useCallback(async () => {
    if (listening) return;
    if (synthesisSupported) window.speechSynthesis.cancel();
    setInterim('');
    let rec;
    try {
      rec = await startRecording({ onLevel: (l) => setLevel(Math.max(0.1, l)), onAutoStop: () => stopCloud() });
    } catch (e) {
      debug('cloud mic failed', e?.name);
      if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') cb.current.onError?.('micDenied');
      else cb.current.onError?.('micBusy');
      return;
    }
    cloudRec.current = rec;
    setListening(true);
    // eslint-disable-next-line no-use-before-define
    function stopCloud() { void finishCloud(); }
    async function finishCloud() {
      const r = cloudRec.current;
      if (!r) return;
      cloudRec.current = null;
      setListening(false); setLevel(0);
      const { wav, heardSpeech } = await r.stop();
      if (!heardSpeech) { cb.current.onFinal?.('', 0); return; } // nothing but silence: "I didn't hear you"
      setInterim('…');
      try {
        const { text } = await transcribe(wav, lang);
        setInterim('');
        debug('cloud text', text);
        cb.current.onFinal?.(text, text ? 0.85 : 0); // Gnani gives no confidence score
      } catch (err) {
        setInterim('');
        debug('cloud failed', err?.code);
        if (SR && (err.code === 'NOT_CONFIGURED' || err.code === 'NETWORK' || err.code === 'UPSTREAM')) { startWebSpeech(); return; }
        cb.current.onError?.(err.code === 'NETWORK' ? 'network' : 'unknown');
      }
    }
    cloudRec.current.finish = finishCloud;
  }, [lang, listening, startWebSpeech]);

  const start = useCallback(() => (cloudSttUsable() ? startCloud() : startWebSpeech()), [startCloud, startWebSpeech]);
  const stopAny = useCallback(() => { if (cloudRec.current?.finish) cloudRec.current.finish(); else stop(); }, [stop]);

  useEffect(() => () => { clearTimers(); try { recRef.current?.abort(); } catch { /* ignore */ } cloudRec.current?.cancel?.(); }, []);

  return { supported: recognitionSupported, listening, interim, level, start, stop: stopAny };
}
