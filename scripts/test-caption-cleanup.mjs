// Tests for src/lib/editor/captionCleanup.ts: turning Whisper output into display cues.
//
//   node scripts/test-caption-cleanup.mjs
//
// Why these cases: until 2026-11-27 the dedupe pass compared ASCII-only keys, so every
// Russian, Arabic, Chinese or Korean line looked like the one before it and a whole
// transcript collapsed into its first line (production: 4.5 lines per video minute for
// non-Latin languages against 24.5 for Latin ones, CPU path, 01.10.–26.11.2026).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'burnsub-cleanup-'));
const out = path.join(work, 'captionCleanup.mjs');
await build({ entryPoints: [path.join(root, 'src/lib/editor/captionCleanup.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' });
const C = await import(pathToFileURL(out).href);

let passed = 0, failed = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { passed++; console.log(`  ok   ${name}`); }
  else { failed++; console.log(`  FAIL ${name} ${extra}`); }
};
const sentence = (texts, step = 3) => ({ chunks: texts.map((text, i) => ({ timestamp: [i * step, i * step + step - 0.5], text })) });

// ── The collapse, per script ──────────────────────────────────────────────
const scripts = {
  russian: ['Привет, как дела?', 'Сегодня мы поговорим о погоде.', 'Завтра будет дождь.', 'Спасибо, что смотрите нас.'],
  arabic: ['مرحبا بكم في البرنامج', 'اليوم نتحدث عن الطقس', 'غدا سيكون ممطرا', 'شكرا لكم'],
  chinese: ['大家好', '今天我们来谈谈天气', '明天会下雨', '谢谢大家'],
  korean: ['안녕하세요 여러분', '오늘은 날씨에 대해 이야기합니다', '내일은 비가 옵니다', '감사합니다'],
  hindi: ['नमस्ते दोस्तों', 'आज हम मौसम के बारे में बात करेंगे', 'कल बारिश होगी', 'धन्यवाद'],
  ukrainian: ['Добрий день', 'Сьогодні ми говоримо про погоду', 'Завтра буде дощ', 'Дякую']
};
for (const [name, lines] of Object.entries(scripts)) {
  const cues = C.cuesFromSentenceResult(sentence(lines), 12);
  ok(`${name}: all ${lines.length} lines survive`, cues.length === lines.length, `got ${cues.length}: ${JSON.stringify(cues.map(c => c.text))}`);
  ok(`${name}: text unchanged`, cues.map(c => c.text).join('|') === lines.join('|'));
}

// ── What must still be removed ────────────────────────────────────────────
const dup = C.cuesFromSentenceResult(sentence(['I will show you.', 'I will show you.', 'I will show you.', 'Next topic.']), 12);
ok('identical consecutive English lines merge', dup.length === 2 && dup[0].text === 'I will show you.' && dup[0].end >= 8, JSON.stringify(dup));
const dupRu = C.cuesFromSentenceResult(sentence(['Да, конечно.', 'Да, конечно.', 'Хорошо.']), 9);
ok('identical consecutive Russian lines merge', dupRu.length === 2, JSON.stringify(dupRu));

for (const h of ['[Music]', '♪ ♪', 'la la la la', 'Thanks for watching!', 'Subtitles by the Amara.org community',
  'Субтитры сделал DimaTorzok', 'Untertitel im Auftrag des ZDF, 2021', 'Продолжение следует...', 'ご視聴ありがとうございました', 'you you you you you']) {
  ok(`hallucination dropped: ${h}`, C.looksLikeHallucination(h) === true);
}

// ── What must be kept ─────────────────────────────────────────────────────
for (const real of ['Hi', 'Yes!', 'Да', 'Нет, спасибо', '好', '谢谢', 'Продолжение следует завтра в девять', 'نعم', 'Okay, let us go.', 'Ja, genau.']) {
  ok(`real line kept: ${real}`, C.looksLikeHallucination(real) === false);
}

// ── Splitting ─────────────────────────────────────────────────────────────
const longZh = { start: 0, end: 10, text: '今天我们来谈谈天气然后我们再谈谈明天的计划以及后天会发生什么事情还有很多很多别的事情要讲清楚' };
const zhParts = C.splitForDisplay(longZh, 20);
ok('long Chinese line is split by characters', zhParts.length >= 2 && zhParts.every(p => Array.from(p.text).length <= 20), JSON.stringify(zhParts.map(p => p.text)));
ok('Chinese split inserts no spaces', zhParts.every(p => !/\s/.test(p.text)));
const longEn = { start: 0, end: 6, text: 'This is a fairly long English sentence that should be split into parts' };
ok('long English line is split on words', C.splitForDisplay(longEn, 42).every(p => p.text.length <= 42));

const orphan = C.splitForDisplay({ start: 0, end: 4.8, text: 'Today we are talking about the weather in Italy.' }, 42);
ok('balanced split leaves no one-word orphan', orphan.length === 2 && orphan.every(p => p.text.split(' ').length >= 3), JSON.stringify(orphan.map(p => p.text)));
ok('split time follows text length and covers the line', Math.abs(orphan[orphan.length - 1].end - 4.8) < 1e-9 && orphan[0].start === 0);

const dec = C.cuesFromSentenceResult({ text: 'The price is 3.5 percent. That is all.' }, 6);
ok('decimal number is not a sentence break', dec.length === 2 && dec[0].text === 'The price is 3.5 percent.', JSON.stringify(dec.map(d => d.text)));
const zhs = C.cuesFromSentenceResult({ text: '大家好。今天下雨。' }, 4);
ok('CJK full stop splits without a space', zhs.length === 2, JSON.stringify(zhs.map(d => d.text)));

// ── Word cues ─────────────────────────────────────────────────────────────
const words = 'This is one sentence. And here comes another one that keeps going on'.split(' ')
  .map((w, i) => ({ text: w, timestamp: [i * 0.3, i * 0.3 + 0.25] }));
const portrait = C.buildCuesFromWords(words, C.WORD_CUES_PORTRAIT);
ok('portrait word cues: at most 4 words', portrait.every(c => c.words.length <= 4), JSON.stringify(portrait.map(c => c.text)));
const landscape = C.buildCuesFromWords(words, C.WORD_CUES_LANDSCAPE);
ok("landscape word cues: longer, break after a sentence", landscape.length < portrait.length && landscape[0].text === "This is one sentence.", JSON.stringify({ l: landscape.map(c => c.text), p: portrait.map(c => c.text) }));
ok('landscape word cues: at most 42 chars', landscape.every(c => c.text.length <= 42));
ok('no word lost in portrait cues', portrait.reduce((n, c) => n + c.words.length, 0) === words.length, JSON.stringify(portrait.map(c => c.text)));
ok('no word lost in landscape cues', landscape.reduce((n, c) => n + c.words.length, 0) === words.length);
ok('word timings kept', landscape.every(c => c.words.every(w => typeof w.start === 'number')));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
