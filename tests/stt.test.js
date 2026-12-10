import { describe, it, expect } from 'vitest';
import { encodeWav, downsample } from '../src/lib/wav.js';
import { gnaniTranscribe } from '../server/transcribe.js';

describe('wav helpers', () => {
  it('writes a valid 16 kHz mono PCM header', () => {
    const buf = encodeWav(new Float32Array([0, 0.5, -0.5, 1]), 16000);
    const v = new DataView(buf);
    const tag = (o) => String.fromCharCode(...[0, 1, 2, 3].map((i) => v.getUint8(o + i)));
    expect([tag(0), tag(8), tag(12), tag(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect(v.getUint32(24, true)).toBe(16000);
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(40, true)).toBe(8);
    expect(buf.byteLength).toBe(44 + 8);
    expect(v.getInt16(46, true)).toBeGreaterThan(16000);
  });
  it('downsamples 48 kHz to 16 kHz', () => {
    expect(downsample(new Float32Array(4800).fill(0.3), 48000, 16000).length).toBe(1600);
  });
});

describe('gnaniTranscribe', () => {
  const wav = new Uint8Array(200);
  it('is not configured without a key', async () => {
    expect(await gnaniTranscribe({ wav, lang: 'hi', key: '' })).toMatchObject({ ok: false, code: 'NOT_CONFIGURED' });
  });
  it('sends the key header and v3 fields, and returns the transcript', async () => {
    let seen;
    const fetchFn = async (url, init) => { seen = { url, init }; return { ok: true, status: 200, json: async () => ({ success: true, transcript: ' सुनीता देवी BP 140/90 ', detected_language_code: 'hi-IN' }) }; };
    const out = await gnaniTranscribe({ wav, lang: 'mr', key: 'k', fetchFn });
    expect(out).toEqual({ ok: true, text: 'सुनीता देवी BP 140/90', language: 'hi-IN' });
    expect(seen.init.headers['X-API-Key-ID']).toBe('k');
    expect(seen.init.body.get('language_code')).toBe('mr-IN,en-IN');
    expect(seen.init.body.get('model')).toBe('prisma-v3.0');
  });
  it('maps rate limits and upstream errors', async () => {
    const mk = (status, body) => async () => ({ ok: status < 300, status, json: async () => body });
    expect(await gnaniTranscribe({ wav, lang: 'hi', key: 'k', fetchFn: mk(429, {}) })).toMatchObject({ status: 429, code: 'RATE_LIMITED' });
    expect(await gnaniTranscribe({ wav, lang: 'hi', key: 'k', fetchFn: mk(500, { success: false, error: { type: 'X' } }) })).toMatchObject({ status: 502 });
    expect(await gnaniTranscribe({ wav, lang: 'hi', key: 'k', fetchFn: async () => { throw new Error('down'); } })).toMatchObject({ status: 504 });
  });
});
