// Tests for src/lib/editor/secondTrack.ts: where the second caption language goes.
//
//   node scripts/test-second-track.mjs

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'burnsub-second-'));
const out = path.join(work, 'secondTrack.mjs');
await build({ entryPoints: [path.join(root, 'src/lib/editor/secondTrack.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' });
const S = await import(pathToFileURL(out).href);

let passed = 0, failed = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { passed++; console.log(`  ok   ${name}`); }
  else { failed++; console.log(`  FAIL ${name} ${extra}`); }
};
const base = { font: 'Inter', weight: 800, size: 0.06, leading: 1.2, color: '#FFFFFF', position: 'bottom', offsetY: 0.1, align: 'center', animation: 'karaoke', maxLineChars: 28, uppercase: true };
const track = { color: '#FFE066', scale: 0.75 };

// Mirrors renderCaption's block placement (fractions of the video height).
const block = (st, lines) => {
  const lh = st.size * (st.leading ?? 1.2);
  const h = lines * lh;
  if (st.position === 'bottom') return { top: 1 - st.offsetY - h, bottom: 1 - st.offsetY };
  if (st.position === 'top') return { top: st.offsetY, bottom: st.offsetY + h };
  return { top: 0.5 + st.offsetY - h / 2, bottom: 0.5 + st.offsetY + h / 2 };
};

const one = S.secondStyle(base, track, 'Short line', 'Kurze Zeile');
ok('second line is smaller', Math.abs(one.size - 0.045) < 1e-9);
ok('second line uses its own colour', one.color === '#FFE066');
ok('karaoke stays on the main line only', one.animation === 'none');
ok('second line has room for more characters', one.maxLineChars === Math.round(28 / 0.75));
const mainB = block(base, 1), secB = block(one, 1);
ok('bottom: second sits above the main block, not overlapping', secB.bottom < mainB.top, JSON.stringify({ mainB, secB }));

const twoLineMain = 'This main caption is long enough to wrap onto two lines';
ok('wrap count matches the renderer rule (25 + 23 + 5 chars)', S.wrappedLineCount(twoLineMain.toUpperCase(), 28) === 3);
const two = S.secondStyle(base, track, twoLineMain, 'Kurz');
ok('bottom: second moves up when the main caption wraps', block(two, 1).bottom < block(base, 3).top && two.offsetY > one.offsetY);

const noMain = S.secondStyle(base, track, null, 'Kurz');
ok('no main caption: same place as next to a one-line caption', Math.abs(noMain.offsetY - one.offsetY) < 1e-12);

const top = S.secondStyle({ ...base, position: 'top', offsetY: 0.05 }, track, 'Short', 'Kurz');
ok('top: second sits below the main block', block(top, 1).top > block({ ...base, position: 'top', offsetY: 0.05 }, 1).bottom);
const centre = S.secondStyle({ ...base, position: 'center', offsetY: 0 }, track, 'Short', 'Kurz');
ok('centre: second sits below the main block', block(centre, 1).top > block({ ...base, position: 'center', offsetY: 0 }, 1).bottom);

ok('scale is clamped to 0.5–1', S.secondStyle(base, { color: '', scale: 3 }, 'a', 'b').size === base.size && S.secondStyle(base, { color: '', scale: 0.1 }, 'a', 'b').size === base.size * 0.5);
ok('empty colour falls back to the default', S.secondStyle(base, { color: '', scale: 0.75 }, 'a', 'b').color === S.SECOND_DEFAULTS.color);
ok('fade animation is kept', S.secondStyle({ ...base, animation: 'fade' }, track, 'a', 'b').animation === 'fade');

const main = [{ start: 0, end: 1, text: 'one' }, { start: 1, end: 2, text: 'two' }, { start: 2, end: 3, text: 'three' }];
const sec = S.secondFromTexts(main, new Map([[1, 'eins'], [3, 'drei'], [9, 'neun']]));
ok('second track takes the main timings by number', sec.length === 2 && sec[0].start === 0 && sec[1].start === 2 && sec[1].text === 'drei', JSON.stringify(sec));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
