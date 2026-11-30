// Step 2: render the title and end cards (HTML) to PNG through Playwright.
import { chromium } from 'playwright';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, BUILD, VIDEO_W } from './lib.mjs';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: VIDEO_W / 1280 });
for (const name of ['title', 'end']) {
  await page.goto(pathToFileURL(path.join(ROOT, 'cards', `${name}.html`)).href);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(BUILD, `card-${name}.png`) });
  console.log(`card: ${name}`);
}
await browser.close();
