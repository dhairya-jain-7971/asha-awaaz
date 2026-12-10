// Speech-to-text through Gnani Vachana. The API key lives only on the server (GNANI_API_KEY);
// the phone sends a short WAV clip here and gets text back. Spec: https://docs.gnani.ai/api/STT/speech-to-text
export const GNANI_URL = 'https://api.vachana.ai/stt/v3';
export const MAX_WAV_BYTES = 1_200_000; // ~35 s of 16 kHz mono 16-bit; Gnani's own limit is 30 s
// Language hints (prisma-v3.0 accepts a comma list). English words inside Hindi/Marathi are common, so always include en-IN.
const LANG_CODES = { hi: 'hi-IN,en-IN', mr: 'mr-IN,en-IN', en: 'en-IN,hi-IN' };
// Generic vocabulary only. Never put patient names or other personal data here: it goes to a third party.
const KEYTERMS = ['BP', 'Hb', 'ANC', 'ANM', 'PHC', 'ASHA', 'HBNC', 'PNC', 'ORS', 'MCP'];

/** Returns { ok:true, text, language } or { ok:false, status, code }. fetchFn is injectable for tests. */
export async function gnaniTranscribe({ wav, lang, key, fetchFn = fetch }) {
  if (!key) return { ok: false, status: 503, code: 'NOT_CONFIGURED' };
  const form = new FormData();
  form.append('audio_file', new Blob([wav], { type: 'audio/wav' }), 'speech.wav'); // format is detected from the extension
  form.append('model', 'prisma-v3.0');
  form.append('language_code', LANG_CODES[lang] || LANG_CODES.hi);
  form.append('format', 'codemix');
  form.append('keyterms', JSON.stringify(KEYTERMS));
  let res;
  try {
    res = await fetchFn(GNANI_URL, { method: 'POST', headers: { 'X-API-Key-ID': key }, body: form, signal: AbortSignal.timeout(15000) });
  } catch {
    return { ok: false, status: 504, code: 'UPSTREAM_UNREACHABLE' };
  }
  let body = null;
  try { body = await res.json(); } catch { /* not JSON */ }
  if (res.status === 429) return { ok: false, status: 429, code: 'RATE_LIMITED' };
  if (!res.ok || body?.success === false) {
    console.error('[gnani]', res.status, body?.error?.type || '', body?.error?.message || '');
    return { ok: false, status: 502, code: 'UPSTREAM_ERROR' };
  }
  return { ok: true, text: String(body?.transcript || '').trim(), language: body?.detected_language_code || null };
}
