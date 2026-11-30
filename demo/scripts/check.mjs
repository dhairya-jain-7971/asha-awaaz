// Step 5: verify the result: duration, size, audio level, and sample frames to look at.
import fs from 'node:fs';
import path from 'node:path';
import { OUT, BUILD, duration, run } from './lib.mjs';

const FINAL = path.join(OUT, 'asha-awaaz-demo.mp4');
const FRAMES = path.join(OUT, 'frames');
fs.mkdirSync(FRAMES, { recursive: true });
for (const f of fs.readdirSync(FRAMES)) fs.rmSync(path.join(FRAMES, f), { force: true });

const dur = await duration(FINAL);
const mb = fs.statSync(FINAL).size / 1024 / 1024;
const vol = await run(['-i', FINAL, '-af', 'volumedetect', '-f', 'null', '-']);
const mean = Number(/mean_volume: (-?[\d.]+) dB/.exec(vol.stderr)?.[1]);
const max = Number(/max_volume: (-?[\d.]+) dB/.exec(vol.stderr)?.[1]);

// one frame per narration line (1.5 s into it) plus a few fixed points
const { cues } = JSON.parse(fs.readFileSync(path.join(BUILD, 'cues.json'), 'utf8'));
const points = cues.map((c) => ({ name: c.id, t: Math.min(c.start + Math.min(c.duration - 0.2, 2.5), dur - 0.1) }));
for (const p of points) {
  await run(['-ss', p.t.toFixed(2), '-i', FINAL, '-frames:v', '1', '-q:v', '3', path.join(FRAMES, `${p.t.toFixed(1).padStart(5, '0')}s-${p.name}.jpg`)]);
}

const ok = { duration: dur < 170, size: mb < 50, audio: mean > -35 && max > -6 };
console.log(`duration ${dur.toFixed(1)}s (limit 170s) ${ok.duration ? 'OK' : 'TOO LONG'}`);
console.log(`size     ${mb.toFixed(1)} MB (limit 50) ${ok.size ? 'OK' : 'TOO BIG'}`);
console.log(`audio    mean ${mean} dB, peak ${max} dB ${ok.audio ? 'OK' : 'CHECK'}`);
console.log(`frames   ${points.length} written to ${FRAMES}`);
if (!Object.values(ok).every(Boolean)) process.exitCode = 1;
