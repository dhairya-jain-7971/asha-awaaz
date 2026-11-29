// Guards the typography spec: bundled DM Sans + Noto Sans Devanagari,
// weights 400/500/700 only, no external font requests.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import tailwindConfig from '../tailwind.config.js';

const root = join(__dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const walk = (dir) => readdirSync(join(root, dir)).flatMap((f) => {
  const p = join(dir, f);
  return statSync(join(root, p)).isDirectory() ? walk(p) : [p];
});
const sources = walk('src').filter((f) => /\.(jsx?|css)$/.test(f));

describe('typography', () => {
  it('uses only the 400 / 500 / 700 weight classes', () => {
    const offenders = sources.flatMap((f) => {
      const hits = read(f).match(/\bfont-(thin|extralight|light|semibold|extrabold|black)\b|fontWeight\s*:\s*['"]?(?!400|500|700)\d+/g);
      return hits ? [`${f}: ${hits.join(', ')}`] : [];
    });
    expect(offenders).toEqual([]);
  });

  it('Tailwind only knows three weights and the DM Sans → Noto stack', () => {
    expect(tailwindConfig.theme.fontWeight).toEqual({ normal: '400', medium: '500', bold: '700' });
    expect(tailwindConfig.theme.fontFamily.sans).toEqual(['"DM Sans"', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif']);
  });

  it('imports exactly the six bundled font files (latin DM Sans, devanagari Noto, 400/500/700)', () => {
    const imports = read('src/main.jsx').match(/@fontsource\/[^'"]+/g);
    expect(imports.sort()).toEqual([
      '@fontsource/dm-sans/latin-400.css', '@fontsource/dm-sans/latin-500.css', '@fontsource/dm-sans/latin-700.css',
      '@fontsource/noto-sans-devanagari/devanagari-400.css', '@fontsource/noto-sans-devanagari/devanagari-500.css', '@fontsource/noto-sans-devanagari/devanagari-700.css',
    ]);
  });

  it('bundled font CSS uses font-display: swap', () => {
    for (const f of ['dm-sans/latin-500.css', 'noto-sans-devanagari/devanagari-500.css']) {
      expect(read(`node_modules/@fontsource/${f}`)).toContain('font-display: swap');
    }
  });

  it('puts Noto Sans Devanagari first, with taller lines, for Hindi and Marathi', () => {
    const css = read('src/index.css');
    expect(css).toMatch(/html:lang\(hi\),\s*html:lang\(mr\)\s*\{\s*font-family: 'Noto Sans Devanagari', 'DM Sans'/);
    expect(css).toMatch(/line-height: 1\.6/);
    expect(css).toMatch(/textarea,[\s\S]*font-family: inherit/);
  });

  it('never loads fonts from Google Fonts or a CDN', () => {
    for (const f of ['index.html', ...sources]) {
      expect(read(f)).not.toMatch(/fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|unpkg\.com|cdnjs/);
    }
  });

  it('service worker precaches the build manifest (fonts included)', () => {
    expect(read('public/sw.js')).toContain("fetch('/precache-manifest.json'");
    expect(read('vite.config.js')).toMatch(/woff2/);
  });
});
