// Step 4: title card + trimmed app footage + end card, voice clips placed at the
// exact moments recorded in timeline.json, captions.srt from the same timings.
import fs from 'node:fs';
import path from 'node:path';
import { BUILD, OUT, VIDEO_W, VIDEO_H, readJSON, run } from './lib.mjs';

const tts = readJSON('tts.json');
const tl = readJSON('timeline.json');
const FPS = 30;
const FINAL = path.join(OUT, 'asha-awaaz-demo.mp4');
const SRT = path.join(OUT, 'captions.srt');

// 1. find the magenta sync flash -> offset between recorder clock and video time
const PROBE_FPS = 50;
const probe = await run(['-t', String(tl.tMark + 8), '-i', tl.videoPath, '-vf', `fps=${PROBE_FPS},scale=8:8`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'], { encoding: 'buffer' });
const buf = probe.stdout;
const FRAME = 8 * 8 * 3;
let flashFrame = -1;
for (let i = 0; i * FRAME < buf.length; i++) {
  let r = 0; let g = 0; let b = 0;
  for (let p = i * FRAME; p < (i + 1) * FRAME; p += 3) { r += buf[p]; g += buf[p + 1]; b += buf[p + 2]; }
  const n = 64;
  if (r / n > 150 && g / n < 100 && b / n > 150 && r - g > 90) { flashFrame = i; break; }
}
if (flashFrame < 0) throw new Error('sync flash not found in the recording');
const offset = flashFrame / PROBE_FPS - tl.tMark;
console.log(`sync: flash at ${(flashFrame / PROBE_FPS).toFixed(2)}s in video, recorder ${tl.tMark.toFixed(2)}s -> offset ${offset.toFixed(2)}s`);

// 2. timeline of the final video
const TITLE_LEAD = 0.6;
const titleDur = TITLE_LEAD + tts.title.duration + 0.9;
const appDur = tl.tEnd - tl.tStart;
const END_LEAD = 0.6;
const endDur = END_LEAD + tts.end.duration + 1.4;
const total = titleDur + appDur + endDur;

const cues = [
  { id: 'title', start: TITLE_LEAD, ...pick(tts.title) },
  ...tl.lines.map((l) => ({ id: l.id, start: titleDur + (l.t - tl.tStart), ...pick(tts[l.id]) })),
  { id: 'end', start: titleDur + appDur + END_LEAD, ...pick(tts.end) },
];
function pick(c) { return { file: c.file, duration: c.duration, text: c.text }; }

// 3. ffmpeg graph
const args = [
  '-loop', '1', '-framerate', String(FPS), '-t', titleDur.toFixed(3), '-i', path.join(BUILD, 'card-title.png'),
  '-ss', (tl.tStart + offset).toFixed(3), '-t', appDur.toFixed(3), '-i', tl.videoPath,
  '-loop', '1', '-framerate', String(FPS), '-t', endDur.toFixed(3), '-i', path.join(BUILD, 'card-end.png'),
];
cues.forEach((c) => args.push('-i', c.file));
const norm = `scale=${VIDEO_W}:${VIDEO_H}:flags=lanczos:out_range=tv,setsar=1,fps=${FPS},format=yuv420p`;
const f = [
  `[0:v]${norm},fade=t=in:st=0:d=0.5,fade=t=out:st=${(titleDur - 0.45).toFixed(3)}:d=0.45[v0]`,
  `[1:v]${norm},fade=t=in:st=0:d=0.35,fade=t=out:st=${(appDur - 0.4).toFixed(3)}:d=0.4[v1]`,
  `[2:v]${norm},fade=t=in:st=0:d=0.45[v2]`,
  '[v0][v1][v2]concat=n=3:v=1:a=0[v]',
];
cues.forEach((c, i) => {
  const ms = Math.round(c.start * 1000);
  f.push(`[${i + 3}:a]aresample=48000,adelay=${ms}:all=1[a${i}]`);
});
f.push(`${cues.map((_, i) => `[a${i}]`).join('')}amix=inputs=${cues.length}:normalize=0:dropout_transition=0,apad,atrim=0:${total.toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]`);

await run([
  ...args,
  '-filter_complex', f.join(';'),
  '-map', '[v]', '-map', '[a]',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
  '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-t', total.toFixed(3),
  FINAL,
]);

// 4. captions.srt (same timings as the burned-in captions and the voice)
const ts = (s) => {
  const ms = Math.round(s * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
const srt = cues.map((c, i) => {
  const next = cues[i + 1]?.start ?? total;
  const end = Math.min(c.start + c.duration + 0.4, next - 0.05);
  return `${i + 1}\n${ts(c.start)} --> ${ts(end)}\n${c.text}\n`;
}).join('\n');
fs.writeFileSync(SRT, srt);
fs.writeFileSync(path.join(BUILD, 'cues.json'), JSON.stringify({ total, titleDur, appDur, endDur, offset, cues }, null, 2));

console.log(`video: ${FINAL}\n  title ${titleDur.toFixed(1)}s + app ${appDur.toFixed(1)}s + end ${endDur.toFixed(1)}s = ${total.toFixed(1)}s`);
console.log(`captions: ${SRT}`);
