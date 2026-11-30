// Step 1: one voice clip per narration line, with its measured duration.
// Uses the free edge-tts Python package (no key). If it cannot connect, falls
// back to Windows' built-in System.Speech and says so loudly.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AUDIO, narration, writeJSON, duration, run } from './lib.mjs';

const { voice, rate, lines } = narration();
const manifestFile = path.join(AUDIO, 'manifest.json');
const old = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : {};
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

function edgeTts(text, mp3) {
  const r = spawnSync(python, ['-m', 'edge_tts', '--voice', voice, `--rate=${rate}`, '--text', text, '--write-media', mp3], { encoding: 'utf8' });
  return r.status === 0 && fs.existsSync(mp3) && fs.statSync(mp3).size > 1000;
}

function windowsTts(text, wav) {
  const ps = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer;
    $v = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like 'en-IN' } | Select-Object -First 1;
    if ($v) { $s.SelectVoice($v.VoiceInfo.Name) }; $s.Rate = -1;
    $s.SetOutputToWaveFile('${wav.replace(/'/g, "''")}'); $s.Speak([Console]::In.ReadToEnd()); $s.Dispose()`;
  const r = spawnSync('powershell', ['-NoProfile', '-Command', ps], { input: text, encoding: 'utf8' });
  return r.status === 0 && fs.existsSync(wav);
}

const manifest = {};
let fallbackUsed = false;
for (const line of lines) {
  const hash = crypto.createHash('sha1').update(`${voice}|${rate}|${line.text}`).digest('hex').slice(0, 12);
  const wav = path.join(AUDIO, `${line.id}.wav`);
  const prev = old[line.id];
  if (prev && prev.hash === hash && fs.existsSync(wav)) {
    manifest[line.id] = prev;
    continue;
  }
  const mp3 = path.join(AUDIO, `${line.id}.mp3`);
  let engine = 'edge-tts';
  if (!edgeTts(line.text, mp3)) {
    engine = 'windows-system-speech';
    fallbackUsed = true;
    const raw = path.join(AUDIO, `${line.id}.raw.wav`);
    if (!windowsTts(line.text, raw)) throw new Error(`Both edge-tts and Windows speech failed for "${line.id}"`);
    fs.renameSync(raw, mp3);
  }
  // normalise to 48 kHz mono WAV and trim edge silence so timings are tight
  await run(['-i', mp3, '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse', '-ar', '48000', '-ac', '1', wav]);
  fs.rmSync(mp3, { force: true });
  manifest[line.id] = { id: line.id, text: line.text, file: wav, duration: await duration(wav), engine, hash };
  console.log(`${engine.padEnd(22)} ${line.id.padEnd(8)} ${manifest[line.id].duration.toFixed(2)}s`);
}
fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
writeJSON('tts.json', manifest);
const total = Object.values(manifest).reduce((s, c) => s + c.duration, 0);
console.log(`voiceover: ${lines.length} clips, ${total.toFixed(1)}s of speech`);
if (fallbackUsed) console.warn('\n*** WARNING: edge-tts could not connect; some clips use Windows System.Speech instead. ***\n');
