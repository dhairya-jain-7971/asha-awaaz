// Step 3: record the real running app with Playwright, timed to the voiceover.
// Frames come from Chrome's own screencast (CDP) at device resolution, scaled to
// 1728x1080: Playwright's recordVideo captures at CSS-pixel size only.
// Every on-screen action starts when its narration line starts; the start time
// of each line is written to timeline.json so merge.mjs can place the audio
// exactly there. Overlays (captions, tap rings, section labels) are injected
// here only; no app code is touched.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { APP_URL, BUILD, VIDEO_W, VIDEO_H, readJSON, writeJSON, run } from './lib.mjs';

const tts = readJSON('tts.json');
const FRAMES_DIR = path.join(BUILD, 'screencast');
fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
fs.mkdirSync(FRAMES_DIR, { recursive: true });
fs.rmSync(path.join(BUILD, 'video'), { recursive: true, force: true }); // old recordVideo output

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
  acceptDownloads: true,
});

// ------------------------------------------------------------------ overlay (demo-only)
await context.addInitScript(() => {
  const css = `
    /* demo layout: phone frame on the left, narration panel on the right */
    [data-device="desktop"][data-view="mobile"] { justify-content: flex-start !important; padding-left: 110px !important; }
    #demo-panel { position: fixed; left: 590px; right: 56px; top: 64px; z-index: 2147483000; font-family: "DM Sans", "Segoe UI", Arial, sans-serif; pointer-events: none; }
    #demo-step { display: inline-block; font-size: 17px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #047857; background: #d1fae5; padding: 6px 14px; border-radius: 999px; }
    #demo-title { font-size: 40px; font-weight: 700; color: #0f172a; margin-top: 14px; line-height: 1.15; }
    #demo-sub { font-size: 21px; color: #334155; margin-top: 12px; line-height: 1.4; max-width: 600px; }
    #demo-sub b { color: #0e7490; }
    #demo-caption { position: fixed; left: 590px; right: 56px; bottom: 48px; z-index: 2147483001; pointer-events: none;
      font-family: "DM Sans", "Segoe UI", Arial, sans-serif; font-size: 30px; font-weight: 500; line-height: 1.38; color: #fff;
      background: rgba(15, 23, 42, .93); padding: 22px 30px; border-radius: 20px; box-shadow: 0 18px 40px -18px rgba(0,0,0,.6);
      transition: opacity .25s; }
    #demo-caption:empty { opacity: 0; }
    .demo-ring { position: fixed; z-index: 2147483002; pointer-events: none; border: 4px solid #f59e0b; border-radius: 16px;
      box-shadow: 0 0 0 6px rgba(245, 158, 11, .28); animation: demo-pulse 1s ease-out forwards; }
    .demo-ring.hold { animation: demo-pulse-hold 2.4s ease-out forwards; }
    .demo-ring:not(.hold) { animation-duration: .7s; }
    @keyframes demo-pulse { 0% { transform: scale(1.18); opacity: 0; } 30% { transform: scale(1); opacity: 1; } 70% { opacity: 1; } 100% { opacity: 0; } }
    @keyframes demo-pulse-hold { 0% { transform: scale(1.12); opacity: 0; } 12% { transform: scale(1); opacity: 1; } 85% { opacity: 1; } 100% { opacity: 0; } }
    #demo-toast { position: fixed; left: 590px; top: 330px; z-index: 2147483001; pointer-events: none; font: 600 22px "DM Sans", "Segoe UI", Arial, sans-serif;
      color: #064e3b; background: #ecfdf5; border: 2px solid #6ee7b7; padding: 14px 20px; border-radius: 14px; transition: opacity .3s; }
    #demo-toast:empty { opacity: 0; }
    #demo-flash { position: fixed; inset: 0; z-index: 2147483647; background: #ff00ff; }
  `;
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  const scroller = () => document.querySelector('[data-device="desktop"] .overflow-y-auto') || document.scrollingElement;
  window.__demo = {
    mount() {
      if (document.getElementById('demo-panel')) return;
      const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
      document.body.insertAdjacentHTML('beforeend', '<div id="demo-panel"><span id="demo-step"></span><div id="demo-title"></div><div id="demo-sub"></div></div><div id="demo-caption"></div><div id="demo-toast"></div>');
    },
    caption(t) { this.mount(); document.getElementById('demo-caption').textContent = t || ''; },
    section(step, title, sub) {
      this.mount();
      document.getElementById('demo-step').textContent = step;
      document.getElementById('demo-title').textContent = title;
      document.getElementById('demo-sub').innerHTML = sub || '';
    },
    toast(t) { this.mount(); document.getElementById('demo-toast').textContent = t || ''; },
    flash(on) {
      if (on) document.body.insertAdjacentHTML('beforeend', '<div id="demo-flash"></div>');
      else document.getElementById('demo-flash')?.remove();
    },
    ring(el, hold = false) {
      const r = el.getBoundingClientRect();
      const d = document.createElement('div');
      d.className = `demo-ring${hold ? ' hold' : ''}`;
      Object.assign(d.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
      document.body.appendChild(d);
      setTimeout(() => d.remove(), hold ? 2500 : 720);
    },
    /** Smoothly scroll the phone's scroll area to y over ms. */
    scrollTo(y, ms = 900) {
      const el = scroller();
      const from = el.scrollTop;
      const to = Math.max(0, Math.min(y, el.scrollHeight - el.clientHeight));
      return new Promise((res) => {
        const t0 = performance.now();
        const step = (now) => {
          const p = Math.min(1, (now - t0) / ms);
          el.scrollTop = from + (to - from) * ease(p);
          if (p < 1) requestAnimationFrame(step); else res();
        };
        requestAnimationFrame(step);
      });
    },
    scrollBy(dy, ms) { return this.scrollTo(scroller().scrollTop + dy, ms); },
    /** Bring el into the visible part of the phone (below the sticky header, above the bottom nav). */
    reveal(el, ms = 900, where = 'center') {
      const sc = scroller();
      const box = sc.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const top = box.top + 130; const bottom = box.bottom - 80;
      if (!sc.contains(el) || (where === 'if-needed' && r.top >= top && r.bottom <= bottom)) return Promise.resolve();
      const target = where === 'top'
        ? sc.scrollTop + (r.top - top) - 10
        : sc.scrollTop + (r.top + r.height / 2) - (top + bottom) / 2;
      return this.scrollTo(target, ms);
    },
  };
  document.addEventListener('DOMContentLoaded', () => window.__demo.mount());
});

const page = await context.newPage();
const T0 = Date.now(); // recorder clock origin
const now = () => (Date.now() - T0) / 1000;

// CDP screencast: every changed frame as JPEG with a wall-clock timestamp
const cdp = await context.newCDPSession(page);
const frames = [];
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  const file = path.join(FRAMES_DIR, `${String(frames.length).padStart(6, '0')}.jpg`);
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
  frames.push({ file, t: metadata.timestamp - T0 / 1000 });
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
const startScreencast = () => cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: VIDEO_W, maxHeight: VIDEO_H });
const sleep = (ms) => page.waitForTimeout(ms);
const demo = (fn, ...args) => page.evaluate(fn, ...args);

// ------------------------------------------------------------------ setup (trimmed out of the video)
await page.goto(APP_URL);
await page.evaluate(() => navigator.serviceWorker?.ready);
await page.evaluate(async () => {
  localStorage.clear();
  await new Promise((r) => { const q = indexedDB.deleteDatabase('asha-awaaz'); q.onsuccess = q.onerror = q.onblocked = r; });
});
await page.reload();
await page.waitForLoadState('networkidle');
const popup = page.getByRole('dialog');
if (await popup.isVisible().catch(() => false)) {
  await page.getByRole('button', { name: /Continue with mobile frame|मोबाइल फ्रेम में जारी रखें|मोबाइल फ्रेममध्ये पुढे चला/ }).click();
}
const note = page.getByRole('complementary').getByRole('button').first(); // the sticky note's close button
if (await note.isVisible().catch(() => false)) await note.click();
await page.getByRole('button', { name: 'EN', exact: true }).click();
await page.evaluate(() => document.fonts.ready);
await demo(() => window.__demo.section('', '', ''));
await startScreencast();
await sleep(1500);

// sync marker: a magenta flash whose first frame tells merge.mjs where recorder time sits in the video
const tMark = now();
await demo(() => window.__demo.flash(true));
await sleep(400);
await demo(() => window.__demo.flash(false));
await sleep(500);
const tStart = now();

// ------------------------------------------------------------------ helpers
const timeline = [];
const panel = page.locator('section.border-dashed'); // the Demo panel
const chip = (name) => panel.getByRole('button', { name, exact: true });

async function reveal(locator, ms = 900, where = 'center') {
  const el = await locator.first().elementHandle();
  await page.evaluate(([e, m, w]) => window.__demo.reveal(e, m, w), [el, ms, where]);
}
async function ring(locator, hold = true) {
  const el = await locator.first().elementHandle();
  await page.evaluate(([e, h]) => window.__demo.ring(e, h), [el, hold]);
}
/** Scroll the target into view, pulse a ring on it, then click it (no Playwright auto-scroll). */
async function tap(locator, { scroll = 700, post = 500 } = {}) {
  const loc = locator.first();
  await loc.waitFor({ state: 'visible' });
  await reveal(loc, scroll, 'if-needed');
  await sleep(150);
  await ring(loc, false);
  await sleep(450);
  await loc.evaluate((e) => e.click());
  await sleep(post);
}
const scrollTo = (y, ms) => demo(([a, b]) => window.__demo.scrollTo(a, b), [y, ms]);
const scrollBy = (dy, ms) => demo(([a, b]) => window.__demo.scrollBy(a, b), [dy, ms]);
const section = (step, title, sub) => demo(([a, b, c]) => window.__demo.section(a, b, c), [step, title, sub]);
const toast = (t) => demo((x) => window.__demo.toast(x), t);

/** Speak one narration line: caption + action start together; wait for both, then a short hold. */
async function say(id, action, { hold = 600 } = {}) {
  const clip = tts[id];
  if (!clip) throw new Error(`no clip for ${id}`);
  timeline.push({ id, t: now(), duration: clip.duration, text: clip.text });
  await demo((t) => window.__demo.caption(t), clip.text);
  const started = Date.now();
  await Promise.all([action ? action() : null, sleep(clip.duration * 1000)]);
  const over = (Date.now() - started) / 1000 - clip.duration;
  if (over > 0.3) console.log(`  (actions for ${id} ran ${over.toFixed(1)}s past the voice)`);
  await sleep(hold);
}

const DEMO_NOTE = 'Shown in <b>Demo Mode</b>: sample sentences go through the same pipeline as live speech. Live recognition uses Chrome\'s speech engine and needs internet.';

// ------------------------------------------------------------------ storyboard
// 2 · home in English
await section('The problem', 'Paper registers, every evening', 'About a million ASHA workers in India copy visit notes by hand.');
await say('home1', async () => { await sleep(3500); await scrollBy(260, 2200); await sleep(1200); await scrollTo(0, 1500); });
await say('home2', null, { hold: 900 });

// 3 · Hindi visit
await section('1 · Voice visit', 'A visit, spoken in Hindi', DEMO_NOTE);
await say('hi1', async () => {
  await sleep(600);
  await tap(page.getByRole('button', { name: 'हिं', exact: true }), { post: 1400 });
  await tap(page.locator('header button[aria-pressed]').filter({ hasText: 'डेमो' }), { post: 900 });
});
await say('hi2', async () => { await reveal(panel, 1600, 'top'); });
await say('hi3', async () => {
  await tap(chip('सुनीता देवी, सातवां महीना, BP 140/90, पैर में सूजन है'), { post: 700 });
  await scrollTo(0, 1200);
});
await say('hi4', async () => {
  await sleep(1800);
  await reveal(page.getByText('आपकी आवाज़ से निकाला'), 2200, 'top');
  await sleep(900);
  await ring(page.getByText('140/90').first());
});
await say('hi5', async () => {
  await tap(chip('हाँ'), { scroll: 900, post: 500 });
  await scrollTo(0, 1000);
  await ring(page.getByText('सेव हुआ').first());
}, { hold: 1000 });
await say('hi6', async () => {
  await sleep(800);
  await reveal(page.getByText('हाई-रिस्क चेतावनी'), 1600, 'top');
  await sleep(600);
  await ring(page.getByRole('button', { name: /हाँ, हाई-रिस्क मार्क करो/ }));
});
await say('hi7', async () => {
  await tap(chip('हाँ'), { scroll: 900, post: 600 });
  await scrollTo(0, 900);
  await reveal(page.getByText('हाई-रिस्क', { exact: true }).first(), 1000);
  await ring(page.getByText('हाई-रिस्क', { exact: true }).first());
}, { hold: 1200 });

// 4 · correction
await section('2 · Correction', 'Fix just one field', DEMO_NOTE);
await say('fix1', async () => {
  await tap(chip('सुनीता देवी, सातवां महीना, BP 140/90, पैर में सूजन है'), { post: 600 });
  await reveal(page.getByText('140/90').first(), 1000);
});
await say('fix2', async () => {
  await tap(chip('नहीं, 130'), { post: 600 });
  await reveal(page.getByText('130/90').first(), 1100);
  await ring(page.getByText('130/90').first());
}, { hold: 1000 });
await say('fix3', async () => {
  await tap(chip('रद्द करो'), { post: 500 });
  await scrollTo(0, 900);
});

// 5 · noise
await section('3 · Noisy courtyard', 'Unsure? It asks again', DEMO_NOTE);
await say('noise1', async () => {
  await tap(chip('🔊 शोर टेस्ट'), { post: 600 });
  await scrollTo(0, 900);
  await ring(page.getByText(/सही है\?/).first());
  await sleep(1200);
  await reveal(page.getByText(/% मेल/).first(), 1000);
  await ring(page.getByText(/% मेल/).first());
  await sleep(1300);
  await reveal(page.getByText('शोर के लिए झटपट बटन'), 1100);
}, { hold: 900 });
await say('noise2', async () => {
  await tap(chip('रद्द करो'), { post: 300 });
  await tap(chip('🤫 चुप्पी'), { post: 300 });
  await tap(chip('🤫 चुप्पी'), { post: 400 });
  await reveal(page.getByRole('button', { name: 'विज़िट लिखो' }), 900);
  await ring(page.getByRole('button', { name: 'विज़िट लिखो' }).locator('xpath=..'));
}, { hold: 1200 });

// 6 · languages
await section('4 · Three languages', 'Hindi, Marathi and English', DEMO_NOTE);
await say('lang1', async () => {
  await scrollTo(0, 700);
  await tap(page.getByRole('button', { name: 'MR', exact: true }), { post: 600 });
});
await say('lang2', async () => {
  await tap(chip('आज कोणाचे लसीकरण बाकी आहे?'), { post: 500 });
  await reveal(page.getByText('लसीकरण यादी'), 900, 'top');
  await sleep(1300);
  await tap(chip('उद्या रेखाला आठवण करून द्या, ANC तपासणी आहे'), { post: 500 });
  await reveal(page.getByText(/बरोबर आहे का\?/).first(), 900);
  await sleep(800);
  await tap(chip('हो'), { post: 500 });
  await reveal(page.getByText(/SMS/).first(), 900);
}, { hold: 900 });
await say('lang3', async () => {
  await scrollTo(0, 700);
  await tap(page.getByRole('button', { name: 'EN', exact: true }), { post: 600 });
});

// 7 · roster
await section('5 · Her area at a glance', 'Patients and vaccines', 'Seeded sample data for one village.');
const nav = (name) => page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name });
await say('roster1', async () => {
  await tap(nav(/^Patients/), { post: 1600 });
  await ring(page.getByText('ANM Sangeeta has been informed').first());
  await sleep(1400);
  await scrollBy(520, 3600);
});
await say('roster2', async () => {
  await tap(nav(/^Vaccines/), { post: 1400 });
  await reveal(page.getByText('Call mother').first(), 900);
  await ring(page.getByText('Call mother').first());
  await sleep(1200);
  await ring(page.getByText(/Mark given/).first());
  await sleep(1300);
  await scrollBy(420, 2800);
});

// 8 · report + offline
await section('6 · Report, offline-first', 'Monthly report for the ANM', 'Data lives on the phone (IndexedDB) and syncs later.');
await say('report1', async () => {
  await tap(nav(/^Report/), { post: 1200 });
  await scrollBy(300, 1600);
  const csv = page.getByRole('button', { name: /Download CSV/ });
  await reveal(csv, 1300);
  const dl = page.waitForEvent('download');
  await tap(csv, { post: 200 });
  const file = await dl;
  await toast(`✓ Downloaded ${file.suggestedFilename()}`);
});
await say('report2', async () => {
  await toast('');
  await context.setOffline(true);
  await scrollTo(0, 900);
  await toast('Network off · reloading the page…');
  await sleep(1300);
  await page.reload();
  await page.waitForLoadState('domcontentloaded');
  await page.getByRole('navigation', { name: 'Main' }).waitFor();
  await demo(() => window.__demo.section('6 · Report, offline-first', 'Offline, after a reload', 'Data lives on the phone (IndexedDB) and syncs later.'));
  await demo((t) => window.__demo.caption(t), tts.report2.text);
  await toast('Offline · page reloaded · records still here');
  await sleep(900);
  await ring(page.locator('header span[aria-live]'));
  await sleep(1500);
  const rec = page.getByText('Recent records');
  await reveal(rec, 1800, 'top');
  await sleep(300);
  await ring(page.locator('main').getByText('Sunita Devi').first().locator('xpath=ancestor::*[contains(@class,"rounded")][1]'));
}, { hold: 1300 });

const tEnd = now();
await cdp.send('Page.stopScreencast');
await context.setOffline(false);
await context.close();
await browser.close();

// frames -> constant-frame-rate intermediate video (each frame held until the next one)
const posix = (p) => p.split(path.sep).join('/');
const list = frames.map((f, i) => {
  const next = i + 1 < frames.length ? frames[i + 1].t : tEnd;
  return `file '${posix(f.file)}'\nduration ${Math.max(0.001, next - f.t).toFixed(4)}`;
});
list.push(`file '${posix(frames.at(-1).file)}'`);
fs.writeFileSync(path.join(BUILD, 'frames.txt'), list.join('\n'));
const videoPath = path.join(BUILD, 'screen.mp4');
await run(['-f', 'concat', '-safe', '0', '-i', path.join(BUILD, 'frames.txt'), '-vf', `fps=30,scale=${VIDEO_W}:${VIDEO_H}:flags=lanczos,format=yuv420p`,
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', videoPath]);
console.log(`screencast: ${frames.length} frames, first at ${frames[0].t.toFixed(2)}s`);
writeJSON('timeline.json', { videoPath, videoT0: frames[0].t, tMark, tStart, tEnd, lines: timeline });
console.log(`recorded ${(tEnd - tStart).toFixed(1)}s of app footage -> ${videoPath}`);
