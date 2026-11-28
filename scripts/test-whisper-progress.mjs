// Tests for src/lib/editor/whisperProgress.ts: the progress arithmetic for auto-captions.
//
//   node scripts/test-whisper-progress.mjs
//
// Why these cases: the first version counted generate() calls as "windows" and, on a
// 70 s clip, reported the work as finished at 60% (2026-11-27). The tracker replays the
// library's own seek rule on the token stream instead; these cases pin that rule down.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'burnsub-progress-'));
const out = path.join(work, 'whisperProgress.mjs');
await build({ entryPoints: [path.join(root, 'src/lib/editor/whisperProgress.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' });
const { createWindowTracker, windowCount } = await import(pathToFileURL(out).href);

let passed = 0, failed = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { passed++; console.log(`  ok   ${name}`); }
  else { failed++; console.log(`  FAIL ${name} ${extra}`); }
};
const near = (a, b) => Math.abs(a - b) < 1e-6;

const TS = 50364;   // first timestamp token (0.00 s) in multilingual Whisper
const EOS = 50257;
const ts = sec => TS + Math.round(sec / 0.02);
const W = 1000;     // any ordinary text token

console.log('windowCount');
ok('30 s is one window', windowCount(30) === 1);
ok('31 s needs two', windowCount(31) === 2);
ok('70 s needs three', windowCount(70) === 3);
ok('189 s needs nine', windowCount(189) === 9);
ok('zero length is one window', windowCount(0) === 1);

const feed = (t, tokens) => { for (const x of tokens) t.token(x); t.generateEnded(); };
const mk = (audioSec, onProgress) => createWindowTracker({ audioSec, timestampBegin: TS, eosId: EOS, onProgress });

console.log('one window, finished in one pass (ends on a single timestamp)');
{
  const t = mk(20);
  feed(t, [ts(0), W, W, ts(4), ts(4), W, ts(9), EOS]);
  ok('window done', t.windowsDone() === 1);
  ok('fraction is 1', near(t.fraction(), 1));
}

console.log('window cut mid-sentence: seek, then a second pass finishes it');
{
  let calls = 0;
  const t = mk(70, () => calls++);
  // Sentences end at 12 s and 21 s, then the model starts a third it cannot finish.
  feed(t, [ts(0), W, ts(12), ts(12), W, ts(21), ts(21), W, W, EOS]);
  ok('window not done after first pass', t.windowsDone() === 0);
  ok('fraction = 21/30 of one of three windows', near(t.fraction(), (21 / 30) / 3), String(t.fraction()));
  // Second pass covers the remaining 9 s and ends cleanly.
  feed(t, [ts(0), W, ts(8), EOS]);
  ok('window done after second pass', t.windowsDone() === 1);
  ok('fraction = 1/3', near(t.fraction(), 1 / 3));
  ok('progress reported twice', calls === 2);
}

console.log('three passes inside one window add up');
{
  const t = mk(40);
  feed(t, [ts(0), W, ts(10), ts(10), W, EOS]);
  feed(t, [ts(0), W, ts(8), ts(8), W, EOS]);
  ok('seek is 18 s into window 1 of 2', near(t.fraction(), (18 / 30) / 2), String(t.fraction()));
  feed(t, [ts(0), W, ts(12), EOS]);
  ok('third pass closes the window', t.windowsDone() === 1);
}

console.log('no tokens at all closes the window (silence)');
{
  const t = mk(40);
  feed(t, [EOS]);
  ok('window done', t.windowsDone() === 1);
  ok('fraction = 1/2', near(t.fraction(), 0.5));
}

console.log('no sentence boundary closes the window');
{
  const t = mk(40);
  feed(t, [ts(0), W, W, W, EOS]);
  ok('window done', t.windowsDone() === 1);
}

console.log('never exceeds the total');
{
  const t = mk(20);
  feed(t, [ts(0), W, ts(5), EOS]);
  feed(t, [ts(0), W, ts(5), EOS]);
  feed(t, [EOS]);
  ok('windows capped at total', t.windowsDone() === 1);
  ok('fraction capped at 1', near(t.fraction(), 1));
}

console.log('seek reaching the end of the window closes it');
{
  const t = mk(70);
  feed(t, [ts(0), W, ts(30), ts(30), W, EOS]);
  ok('window done', t.windowsDone() === 1);
}

console.log('fraction never goes backwards across a run');
{
  const t = mk(189);
  let last = 0, mono = true;
  const step = tokens => { feed(t, tokens); const f = t.fraction(); if (f < last - 1e-9) mono = false; last = f; };
  for (let w = 0; w < 9; w++) {
    step([ts(0), W, ts(14), ts(14), W, ts(22), ts(22), W, EOS]);
    step([ts(0), W, ts(7), EOS]);
  }
  ok('monotonic', mono);
  ok('ends at 1', near(last, 1), String(last));
}

fs.rmSync(work, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
