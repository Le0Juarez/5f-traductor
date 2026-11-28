// Tests for src/lib/editor/subtitleImport.ts and subtitleTiming.ts.
//
//   node scripts/test-subtitle-import.mjs
//
// Why: 98 sessions in 57 days failed to import subtitles, mostly over the file name
// (".txt", no extension, a video in the subtitle field), not over the content.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'burnsub-import-'));
const load = async (rel, name) => {
  const out = path.join(work, name + '.mjs');
  await build({ entryPoints: [path.join(root, rel)], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' });
  return import(pathToFileURL(out).href);
};
const I = await load('src/lib/editor/subtitleImport.ts', 'imp');
const T = await load('src/lib/editor/subtitleTiming.ts', 'timing');

let passed = 0, failed = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { passed++; console.log(`  ok   ${name}`); }
  else { failed++; console.log(`  FAIL ${name} ${extra}`); }
};
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re ? re.test(String(e.message)) : true; } };
const fileOf = (name, content, type = '') => {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  return { name, type, size: bytes.length, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
};

const SRT = '1\n00:00:01,000 --> 00:00:02,500\nHello\n\n2\n00:00:03,000 --> 00:00:04,000\n<i>World</i>\n';

// ── Format by content ──
ok('srt sniffed', I.sniffFormat(SRT) === 'srt');
ok('vtt sniffed', I.sniffFormat('WEBVTT\n\n00:01.000 --> 00:02.000\nHi') === 'vtt');
ok('ass sniffed', I.sniffFormat('[Script Info]\nTitle: x\n') === 'ass');
ok('sbv sniffed', I.sniffFormat('0:00:01.000,0:00:02.000\nHi\n') === 'sbv');
ok('plain text not sniffed', I.sniffFormat('Just some words.\nMore words.') === null);

const srt = I.parseSubtitles(SRT, 'film.txt');
ok('.txt with SRT inside parses', srt.captions.length === 2 && srt.format === 'srt' && srt.captions[1].text === 'World');

const ass = I.parseSubtitles(`[Script Info]
Title: test

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour
Style: Default,Arial,20,&H00FFFFFF

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,{\\i1}Hello{\\i0}, you\\Nthere
Dialogue: 0,0:00:03.00,0:00:04.00,Default,,0,0,0,,Second line
`, 'a.ass');
ok('ass: two dialogue lines', ass.captions.length === 2, JSON.stringify(ass.captions));
ok('ass: override tags gone, comma in text kept, \\N becomes a space', ass.captions[0].text === 'Hello, you there', ass.captions[0]?.text);
ok('ass: times read', ass.captions[0].start === 1 && ass.captions[0].end === 2.5);

const sbv = I.parseSubtitles('0:00:01.000,0:00:02.000\nFirst\n\n0:00:02.500,0:00:04.000\nSecond\nline\n', 'captions.sbv');
ok('sbv parses', sbv.captions.length === 2 && sbv.captions[1].text === 'Second line');

// ── Plain text ──
const plain = I.parseSubtitles('First short line.\nA second, somewhat longer line of text.\nThird.', 'transcript.txt', 60);
ok('plain text spread over the video', plain.format === 'text' && plain.captions.length === 3 && Math.abs(plain.captions[2].end - 60) < 1e-9);
ok('longer line gets more time', (plain.captions[1].end - plain.captions[1].start) > (plain.captions[0].end - plain.captions[0].start));
ok('plain text warns', plain.warnings.length === 1);
ok('plain text without a video explains why', throws(() => I.parseSubtitles('Words only.', 'x.txt', 0), /load the video first/i));
ok('empty file rejected', throws(() => I.parseSubtitles('  \n', 'x.srt'), /empty/));

// ── Encodings ──
const cp1251 = new Uint8Array([0xCF, 0xF0, 0xE8, 0xE2, 0xE5, 0xF2, 0x20, 0xEC, 0xE8, 0xF0]); // "Привет мир"
ok('cp1251 detected from byte runs', I.decodeSubtitleBytes(cp1251).text === 'Привет мир', I.decodeSubtitleBytes(cp1251).text);
const cp1252 = new Uint8Array([0x43, 0x61, 0x66, 0xE9, 0x20, 0x6F, 0x6B]); // "Café ok"
ok('cp1252 for sparse accents', I.decodeSubtitleBytes(cp1252).text === 'Café ok');
ok('language hint wins (Turkish)', I.decodeSubtitleBytes(new Uint8Array([0xFE, 0x61]), 'tr').encoding === 'windows-1254');
ok('utf-8 read as utf-8', I.decodeSubtitleBytes(new TextEncoder().encode('Grüße')).encoding === 'utf-8');
const u16 = new Uint8Array([0xFF, 0xFE, 0x48, 0x00, 0x69, 0x00]);
ok('utf-16 with BOM', I.decodeSubtitleBytes(u16).text === 'Hi');

// ── File handling ──
ok('classify video', I.classifyFile({ name: 'movie.MP4' }) === 'video');
ok('classify subtitle by type', I.classifyFile({ name: 'x', type: 'application/x-subrip' }) === 'subtitle');
ok('classify no extension', I.classifyFile({ name: 'subs' }) === 'unknown');
const r1 = await I.importSubtitleFile(fileOf('subs', SRT));
ok('file without extension imports', r1.captions.length === 2 && r1.encoding === 'utf-8');
let msg = '';
try { await I.importSubtitleFile(fileOf('clip.mp4', 'x')); } catch (e) { msg = e.message; }
ok('video in the subtitle field: clear message', /is a video file/.test(msg), msg);
try { await I.importSubtitleFile(fileOf('subs.docx', 'x')); } catch (e) { msg = e.message; }
ok('docx: says how to fix it', /Save it as \.srt/.test(msg), msg);
const bin = new Uint8Array(200); bin[0] = 1;
try { await I.importSubtitleFile(fileOf('weird', bin)); } catch (e) { msg = e.message; }
ok('binary content rejected', /does not look like a text file/.test(msg), msg);
const legacy = await I.importSubtitleFile(fileOf('ru.srt', new Uint8Array([...new TextEncoder().encode('1\n00:00:01,000 --> 00:00:02,000\n'), ...cp1251])), { langHint: 'ru' });
ok('legacy encoding imports and warns', legacy.captions[0].text === 'Привет мир' && legacy.warnings.some(w => /windows-1251/.test(w)));

// ── Timing ──
const base = [{ start: 1, end: 2, text: 'a', words: [{ start: 1, end: 1.5, text: 'a' }] }, { start: 10, end: 12, text: 'b' }];
const later = T.shiftCaptions(base, 2.5);
ok('shift later', later[0].start === 3.5 && later[1].end === 14.5 && later[0].words[0].start === 3.5);
const earlier = T.shiftCaptions(base, -1.5);
ok('shift earlier clamps at 0 and keeps the cue', earlier[0].start === 0 && earlier[0].end === 0.5 && earlier.length === 2);
ok('shift drops cues that end before 0', T.shiftCaptions(base, -5).length === 1);
const pal = T.FPS_CONVERSIONS.find(c => c.id === '25to23976');
const scaled = T.scaleCaptions(base, pal.factor);
ok('25 → 23.976 stretches times by 4.27 %', Math.abs(scaled[1].start - 10 * 1.04271) < 1e-3, String(scaled[1].start));
const back = T.scaleCaptions(scaled, T.FPS_CONVERSIONS.find(c => c.id === '23976to25').factor);
ok('the reverse conversion undoes it', Math.abs(back[1].end - 12) < 1e-9);
ok('original captions untouched', base[0].start === 1);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
