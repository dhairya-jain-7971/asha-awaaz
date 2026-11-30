// `npm run record`: make sure the app is up, then voice -> cards -> screen -> merge -> check.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { ROOT, APP_URL } from './lib.mjs';

async function appUp() {
  try { return (await fetch(APP_URL)).ok; } catch { return false; }
}

if (!(await appUp())) {
  console.log(`App not reachable at ${APP_URL}; starting it with docker compose (left running afterwards)…`);
  const r = spawnSync('docker', ['compose', 'up', '--build', '-d'], { cwd: path.resolve(ROOT, '..'), stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status || 1);
  for (let i = 0; i < 60 && !(await appUp()); i++) await new Promise((res) => setTimeout(res, 1000));
  if (!(await appUp())) { console.error('App did not come up.'); process.exit(1); }
}

for (const step of ['tts', 'cards', 'record', 'merge', 'check']) {
  console.log(`\n=== ${step} ===`);
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', `${step}.mjs`)], { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) { console.error(`step "${step}" failed`); process.exit(r.status || 1); }
}
console.log('\nDone: out/asha-awaaz-demo.mp4 and out/captions.srt');
