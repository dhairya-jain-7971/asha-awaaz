// Shared helpers: paths, ffmpeg lookup, media duration.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = path.join(ROOT, 'out');
export const BUILD = path.join(OUT, 'build'); // intermediate files
export const AUDIO = path.join(BUILD, 'audio');
export const VIDEO_W = 1728; // 1080p-class, same 16:10 shape as the 1280x800 recording
export const VIDEO_H = 1080;
export const APP_URL = process.env.APP_URL || 'http://localhost:3000/';
for (const d of [OUT, BUILD, AUDIO]) fs.mkdirSync(d, { recursive: true });

export const narration = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'narration.json'), 'utf8'));
export const readJSON = (f) => JSON.parse(fs.readFileSync(path.join(BUILD, f), 'utf8'));
export const writeJSON = (f, v) => fs.writeFileSync(path.join(BUILD, f), JSON.stringify(v, null, 2));

let ffmpegPath;
/** System ffmpeg if it is on PATH, else the binary from the ffmpeg-static npm package. */
export async function ffmpeg() {
  if (ffmpegPath) return ffmpegPath;
  if (spawnSync('ffmpeg', ['-version']).status === 0) return (ffmpegPath = 'ffmpeg');
  try {
    ffmpegPath = (await import('ffmpeg-static')).default;
    if (ffmpegPath && fs.existsSync(ffmpegPath)) return ffmpegPath;
  } catch { /* fall through */ }
  throw new Error('ffmpeg not found: install ffmpeg or run `npm install` (ffmpeg-static)');
}

export async function run(args, opts = {}) {
  const bin = await ffmpeg();
  const r = spawnSync(bin, ['-hide_banner', '-y', ...args], { encoding: 'utf8', maxBuffer: 1 << 29, ...opts });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${args.join(' ')}\n${String(r.stderr || '').slice(-3000)}`);
  return r;
}

/** Duration in seconds, read from ffmpeg's "Duration:" line (works without ffprobe). */
export async function duration(file) {
  const bin = await ffmpeg();
  const r = spawnSync(bin, ['-hide_banner', '-i', file], { encoding: 'utf8' });
  const m = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(r.stderr || '');
  if (!m) throw new Error(`no duration for ${file}`);
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

export const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' });
