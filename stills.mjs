// node stills.mjs              → one frame per beat (sampled 40% into the beat) → out/contact.png
// node stills.mjs --at 4.2,6.6 → full-res frames at exact times → out/stills/at_<t>.png
// Seeks directly, no video render needed: this is the fast critique gate.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const TL = createRequire(import.meta.url)('./film/timeline.js');
const i = process.argv.indexOf('--at');
const at = i > 0 ? process.argv[i + 1].split(',').map(Number) : null;

rmSync('out/stills', { recursive: true, force: true });
mkdirSync('out/stills', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: TL.width, height: TL.height }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL('index.html').href);
await page.evaluate(() => document.fonts.ready.then(() => true));
await page.evaluate(() => window.ready ?? true);   // films with images expose a promise that resolves once they load

const times = at ?? Array.from({ length: Math.round(TL.dur / TL.beat) }, (_, n) => (n + 0.4) * TL.beat);
for (const [n, t] of times.entries()) {
  await page.evaluate((t) => window.seek(t), t);
  const name = at ? `at_${t}.png` : `f_${String(n).padStart(3, '0')}.png`;
  await page.locator('#c').screenshot({ path: `out/stills/${name}` });
}
await browser.close();

if (!at) {
  const rows = Math.ceil(times.length / 6);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '1', '-i', 'out/stills/f_%03d.png',
    '-vf', `scale=270:-1,tile=6x${rows}:padding=6:color=0x333333`, '-frames:v', '1', 'out/contact.png']);
  console.log(`wrote out/contact.png (${times.length} frames, 1 per beat)`);
} else console.log(`wrote ${times.length} frames to out/stills/`);
