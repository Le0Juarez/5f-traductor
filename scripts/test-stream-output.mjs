// Tests for src/lib/editor/streamOutput.ts (muxer output collected as Blob parts).
//
//   node scripts/test-stream-output.mjs

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'burnsub-sink-'));
const out = path.join(work, 'streamOutput.mjs');
await build({ entryPoints: [path.join(root, 'src/lib/editor/streamOutput.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' });
const { BlobSink } = await import(pathToFileURL(out).href);

let passed = 0, failed = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { passed++; console.log(`  ok   ${name}`); }
  else { failed++; console.log(`  FAIL ${name} ${extra}`); }
};
const bytes = (n, v) => new Uint8Array(n).fill(v);

// What mp4-muxer does with fastStart:false: header, media front to back, patch the
// mdat size inside the header, moov at the end.
const sink = new BlobSink(10);           // tiny group size so several parts form
sink.write(bytes(32, 1), 0);             // ftyp + mdat header
for (let i = 0; i < 7; i++) sink.write(bytes(6, 10 + i), 32 + i * 6);
sink.write(new Uint8Array([9, 9, 9, 9]), 24);   // patch inside the header
sink.write(bytes(5, 7), 32 + 42);        // moov at the end
const blob = sink.finish('video/mp4');
const all = new Uint8Array(await blob.arrayBuffer());
ok('size is the sum of all sequential writes', blob.size === 32 + 42 + 5 && sink.size === 79, String(blob.size));
ok('header kept and patched in place', all[0] === 1 && all[23] === 1 && all[24] === 9 && all[27] === 9 && all[28] === 1);
ok('media bytes in order', all[32] === 10 && all[37] === 10 && all[38] === 11 && all[73] === 16);
ok('tail written last', all[74] === 7 && all[78] === 7);
ok('blob type set', blob.type === 'video/mp4');
let threw = false;
try { sink.write(bytes(4, 1), 40); } catch { threw = true; }
ok('a write into already flushed media is refused, not silently lost', threw);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
