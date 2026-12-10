// Cloud speech-to-text (Gnani, via our own server). Records raw mic audio, detects when the speaker stops,
// encodes a 16 kHz WAV and posts it to /api/transcribe. The Gnani key never reaches the phone.
import { getAuth } from './cloud.js';
import { downsample, encodeWav, rms } from './wav.js';

const SPEECH_RMS = 0.015; // above this counts as speech
const SILENCE_MS = 1400; // stop this long after speech ends
const NO_SPEECH_MS = 8000;
const MAX_MS = 25000; // Gnani accepts up to 30 s per request

let disabled = false; // set when the server says it has no key, so we stop trying
export const cloudSttDisabled = () => disabled;
export const cloudSttUsable = () => !disabled && !!getAuth()?.token && (typeof navigator === 'undefined' || navigator.onLine !== false)
  && typeof AudioContext !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

/**
 * Start recording. Returns { stop() -> Promise<{ wav, heardSpeech }>, cancel() }.
 * onLevel(0..1) drives the mic ring; onAutoStop() fires when silence or the time limit ends the clip.
 * Throws the getUserMedia error (name NotAllowedError etc.) if the mic is unavailable.
 */
export async function startRecording({ onLevel, onAutoStop } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true, channelCount: 1 } });
  const ctx = new AudioContext();
  if (ctx.state === 'suspended') await ctx.resume();
  const src = ctx.createMediaStreamSource(stream);
  const proc = ctx.createScriptProcessor(4096, 1, 1);
  const mute = ctx.createGain(); mute.gain.value = 0; // keep the node alive without playing the mic back
  const chunks = [];
  let heardSpeech = false; let lastSpeech = 0; let finished = false;
  const t0 = Date.now();
  const closeAll = () => { try { proc.disconnect(); src.disconnect(); mute.disconnect(); } catch { /* ignore */ } stream.getTracks().forEach((t) => t.stop()); ctx.close().catch(() => {}); };
  const auto = () => { if (!finished) { finished = true; onAutoStop?.(); } };
  proc.onaudioprocess = (e) => {
    if (finished) return;
    const data = new Float32Array(e.inputBuffer.getChannelData(0));
    chunks.push(data);
    const level = rms(data);
    onLevel?.(Math.min(1, level * 12));
    const now = Date.now();
    if (level > SPEECH_RMS) { heardSpeech = true; lastSpeech = now; }
    if (heardSpeech && now - lastSpeech > SILENCE_MS) auto();
    else if (!heardSpeech && now - t0 > NO_SPEECH_MS) auto();
    else if (now - t0 > MAX_MS) auto();
  };
  src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
  const rate = ctx.sampleRate;
  return {
    stop: async () => {
      finished = true;
      closeAll();
      const total = chunks.reduce((n, c) => n + c.length, 0);
      const all = new Float32Array(total);
      let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
      return { wav: encodeWav(downsample(all, rate, 16000), Math.min(rate, 16000)), heardSpeech };
    },
    cancel: () => { finished = true; closeAll(); },
  };
}

/** Send a WAV to the server. Returns { text } or throws Error with .code ('NOT_CONFIGURED' | 'NETWORK' | 'AUTH' | 'UPSTREAM'). */
export async function transcribe(wav, lang, { fetchFn = fetch } = {}) {
  const token = getAuth()?.token;
  const fail = (code) => Object.assign(new Error(code), { code });
  let res;
  try {
    res = await fetchFn(`/api/transcribe?lang=${encodeURIComponent(lang)}`, { method: 'POST', headers: { 'content-type': 'audio/wav', authorization: `Bearer ${token}` }, body: wav });
  } catch { throw fail('NETWORK'); }
  if (res.status === 401 || res.status === 403) throw fail('AUTH');
  let body = null; try { body = await res.json(); } catch { /* ignore */ }
  if (res.status === 503 && body?.code === 'NOT_CONFIGURED') { disabled = true; throw fail('NOT_CONFIGURED'); }
  if (!res.ok) throw fail('UPSTREAM');
  return { text: String(body?.text || '').trim() };
}
