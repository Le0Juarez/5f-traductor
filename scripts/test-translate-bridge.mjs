// Tests for src/lib/editor/translateBridge.ts (copy caption text out, paste a chatbot
// translation back, keep the timings).
//
//   node scripts/test-translate-bridge.mjs

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'burnsub-bridge-'));
const out = path.join(work, 'translateBridge.mjs');
await build({ entryPoints: [path.join(root, 'src/lib/editor/translateBridge.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' });
const B = await import(pathToFileURL(out).href);

let passed = 0, failed = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { passed++; console.log(`  ok   ${name}`); }
  else { failed++; console.log(`  FAIL ${name} ${extra}`); }
};

const caps = n => Array.from({ length: n }, (_, i) => ({ start: i * 2, end: i * 2 + 1.5, text: `Line ${i + 1}`, words: [{ start: i * 2, end: i * 2 + 1, text: 'Line' }] }));

// Building
const three = caps(3);
const p = B.buildPart(three, 'Spanish', 0);
ok('prompt names the language', p.includes('into Spanish'));
ok('prompt has numbered lines', p.includes('1. Line 1') && p.includes('3. Line 3'));
ok('single part says no part count', !/part \d+ of/.test(p));
ok('empty language falls back to English', B.buildPart(three, '  ', 0).includes('into English'));
const multi = caps(320);
ok('320 lines → 3 parts', B.partCount(320) === 3);
const p2 = B.buildPart(multi, 'German', 1);
ok('part 2 is numbered globally (151..300)', p2.includes('151. Line 151') && p2.includes('300. Line 300') && !p2.includes('301.'), p2.slice(0, 200));
ok('part 2 says part 2 of 3', p2.includes('part 2 of 3'));
const nl = B.buildPart([{ start: 0, end: 1, text: 'two\nlines' }], 'French', 0);
ok('newline inside a caption becomes a space', nl.includes('1. two lines'));

// Parsing
const ans = B.parseAnswer('Here you go:\n```\n1. Línea uno\n2) Línea dos\n**3.** Línea tres\n- 4: cuatro\n```\nHope this helps!');
ok('parses ".", ")", bold and list markers', ans.get(1) === 'Línea uno' && ans.get(2) === 'Línea dos' && ans.get(3) === 'Línea tres' && ans.get(4) === 'cuatro', JSON.stringify([...ans]));
ok('ignores chatter lines', ans.size === 4);
const cjk = B.parseAnswer('1. 你好\n2： 谢谢');
ok('parses CJK and full-width colon', cjk.get(1) === '你好' && cjk.get(2) === '谢谢', JSON.stringify([...cjk]));

// Applying
const r = B.applyTranslation(three, B.parseAnswer('1. Uno\n3. Tres\n7. Siete'));
ok('replaces by number', r.captions[0].text === 'Uno' && r.captions[2].text === 'Tres' && r.captions[1].text === 'Line 2');
ok('keeps timings', r.captions.every((c, i) => c.start === three[i].start && c.end === three[i].end));
ok('drops word timings of replaced lines only', r.captions[0].words === undefined && Array.isArray(r.captions[1].words));
ok('reports skipped number 2', JSON.stringify(r.missing) === '[2]', JSON.stringify(r.missing));
ok('reports unknown number 7', JSON.stringify(r.unknown) === '[7]');
ok('counts replacements', r.replaced === 2);
ok('original captions untouched', three[0].text === 'Line 1');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
