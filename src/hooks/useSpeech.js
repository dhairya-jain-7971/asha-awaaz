// Web Speech API wrapper: recognition (hi-IN / mr-IN / en-IN) + speech output.
import { useCallback, useEffect, useRef, useState } from 'react';
import { speechLang } from '../lib/i18n.js';

const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
export const recognitionSupported = !!SR;
export const synthesisSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

const SILENCE_MS = 1500; // stop after a 1.5 s pause
const NO_SPEECH_MS = 7000; // give up if nothing is heard at all
const MIC_CONSTRAINTS = { audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true } };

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

export function useSpeech({ lang, onFinal, onError }) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [level, setLevel] = useState(0);
  const recRef = useRef(null);
  const streamRef = useRef(null);
  const timers = useRef({ silence: null, noSpeech: null });
  const session = useRef(null);
  const meter = useRef({ ctx: null, raf: 0 });
  const cb = useRef({ onFinal, onError });
  cb.current = { onFinal, onError };

  const clearTimers = () => { clearTimeout(timers.current.silence); clearTimeout(timers.current.noSpeech); };

  const releaseMic = useCallback(() => {
    cancelAnimationFrame(meter.current.raf);
    meter.current.ctx?.close?.().catch(() => {});
    meter.current.ctx = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setLevel(0);
  }, []);

  const startMeter = (stream) => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
        setLevel(Math.min(1, peak / 64));
        meter.current.raf = requestAnimationFrame(tick);
      };
      meter.current = { ctx, raf: requestAnimationFrame(tick) };
    } catch { /* meter is optional */ }
  };

  const finish = useCallback(() => {
    const s = session.current;
    if (!s || s.done) return;
    s.done = true;
    clearTimers();
    releaseMic();
    setListening(false);
    const text = (s.final || s.interim || '').trim();
    const confs = s.confs.filter((c) => c > 0);
    // Chrome on Android often reports 0 (= unknown); interim-only text is less reliable
    let confidence = confs.length ? confs.reduce((a, b) => a + b, 0) / confs.length : 0.8;
    if (!s.final && s.interim) confidence = Math.min(confidence, 0.5);
    if (!text) confidence = 0;
    cb.current.onFinal?.(text, confidence);
  }, [releaseMic]);

  const stop = useCallback(() => {
    try { recRef.current?.stop(); } catch { finish(); }
  }, [finish]);

  const start = useCallback(async () => {
    if (!SR || listening) return;
    if (synthesisSupported) window.speechSynthesis.cancel();
    setInterim('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS);
      streamRef.current = stream;
      startMeter(stream);
    } catch (e) {
      if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') { cb.current.onError?.('micDenied'); return; }
      // no getUserMedia (e.g. http) – recognition may still work
    }

    const rec = new SR();
    rec.lang = speechLang(lang);
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 1;
    const s = { final: '', interim: '', confs: [], done: false, retried: false };
    session.current = s;

    const armSilence = () => {
      clearTimeout(timers.current.silence);
      timers.current.silence = setTimeout(() => { try { rec.stop(); } catch { finish(); } }, SILENCE_MS);
    };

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
      setInterim(`${s.final} ${s.interim}`.trim());
      armSilence();
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') cb.current.onError?.('micDenied');
      else if (e.error === 'network') cb.current.onError?.('network');
      else if (e.error === 'audio-capture' && streamRef.current && !s.retried) {
        // some phones can't share the mic: release our stream and retry once
        s.retried = true;
        s.restart = true;
        releaseMic();
      }
    };
    rec.onend = () => {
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
      timers.current.noSpeech = setTimeout(() => { try { rec.stop(); } catch { finish(); } }, NO_SPEECH_MS);
    } catch {
      finish();
    }
  }, [lang, listening, finish, releaseMic]);

  useEffect(() => () => { clearTimers(); try { recRef.current?.abort(); } catch { /* ignore */ } releaseMic(); }, [releaseMic]);

  return { supported: recognitionSupported, listening, interim, level, start, stop };
}
