// Parse existing subtitle files into CaptionLine[].
//
// This is the path for users who already have subtitles — they skip Whisper entirely,
// which means no model download at all. Deliberately tolerant: real-world files come with
// BOMs, CRLF, missing indices, HTML tags, overlapping cues, the wrong extension and old
// Windows code pages.
//
// What failed in production (01.10.–27.11.2026, sessions): a video in the subtitle field
// 22, ".txt" 20, no extension 27, "no cues found" 9, .docx 4, .zip 3, .ass 2. Since
// 2026-11-28 the content decides, not the extension; .ass/.ssa and YouTube .sbv are read;
// plain text without timings is spread over the video; legacy code pages are detected.

import type { CaptionLine } from './captionCleanup';

export type SubtitleFormat = 'srt' | 'vtt' | 'ass' | 'sbv' | 'text';

export interface ImportResult {
  captions: CaptionLine[];
  format: SubtitleFormat;
  /** Non-fatal problems worth surfacing to the user. */
  warnings: string[];
  /** Character encoding the file was read with. */
  encoding?: string;
}

export class SubtitleParseError extends Error {}

/** "00:01:02,500" / "00:01:02.500" / "01:02.500" / "0:01:02.50" / "62.5" → seconds */
function parseTimestamp(raw: string): number | null {
  const t = raw.trim().replace(',', '.');
  const m = t.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d{1,3})?)$/);
  if (m) {
    const h = m[1] ? parseInt(m[1], 10) : 0;
    const min = parseInt(m[2], 10);
    const sec = parseFloat(m[3]);
    if (!isFinite(min) || !isFinite(sec)) return null;
    return h * 3600 + min * 60 + sec;
  }
  // Bare seconds — rare, but some tools emit it
  const bare = parseFloat(t);
  return isFinite(bare) ? bare : null;
}

/** Strip the markup subtitle files carry that a canvas renderer cannot show. */
function cleanText(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, '')            // <i>, <b>, <font color=…>, VTT <c.classname>
    .replace(/\{\\[^}]*\}/g, '')        // ASS/SSA override blocks
    .replace(/\\[Nn]/g, '\n')           // ASS line breaks
    .replace(/\\h/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+/g, ' ')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .join(' ')
    .trim();
}

const CUE_LINE = /(-?[\d:.,]+)\s*-->\s*(-?[\d:.,]+)/;
const SBV_LINE = /^\s*(\d+:\d{1,2}:\d{1,2}[.,]\d{1,3})\s*,\s*(\d+:\d{1,2}:\d{1,2}[.,]\d{1,3})\s*$/;

/** What kind of subtitle text this is, judged by content. */
export function sniffFormat(text: string): SubtitleFormat | null {
  const t = text.replace(/^﻿/, '');
  if (/^\s*WEBVTT/i.test(t)) return 'vtt';
  if (/^\s*\[Script Info\]/im.test(t) || /^Dialogue:\s*/m.test(t)) return 'ass';
  if (CUE_LINE.test(t)) return 'srt';
  if (t.split(/\r?\n/).some(l => SBV_LINE.test(l))) return 'sbv';
  return null;
}

function finish(captions: CaptionLine[], format: SubtitleFormat, warnings: string[], skipped: number): ImportResult {
  captions.sort((a, b) => a.start - b.start);
  // Overlapping cues would make captionAt() pick the first match and appear stuck.
  let overlaps = 0;
  for (let i = 1; i < captions.length; i++) {
    if (captions[i].start < captions[i - 1].end) {
      overlaps++;
      captions[i - 1].end = captions[i].start;
      if (captions[i - 1].end <= captions[i - 1].start) captions[i - 1].end = captions[i - 1].start + 0.1;
    }
  }
  if (skipped > 0) warnings.push(`${skipped} block${skipped === 1 ? '' : 's'} skipped (no readable timing or text).`);
  if (overlaps > 0) warnings.push(`${overlaps} overlapping cue${overlaps === 1 ? '' : 's'} trimmed so they display one at a time.`);
  return { captions, format, warnings };
}

function parseSrtVtt(normalised: string, isVtt: boolean): ImportResult {
  const blocks = normalised.split(/\n{2,}/);
  const captions: CaptionLine[] = [];
  let skipped = 0;
  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    if (/^WEBVTT/i.test(trimmed)) continue;
    if (/^(NOTE|STYLE|REGION)\b/i.test(trimmed)) continue;
    const lines = trimmed.split('\n');
    const cueIdx = lines.findIndex(l => CUE_LINE.test(l));
    if (cueIdx === -1) { skipped++; continue; }
    const m = lines[cueIdx].match(CUE_LINE)!;
    const start = parseTimestamp(m[1]);
    const end = parseTimestamp(m[2]);
    if (start === null || end === null) { skipped++; continue; }
    const body = cleanText(lines.slice(cueIdx + 1).join('\n'));
    if (!body) { skipped++; continue; }
    captions.push({ start: Math.max(0, start), end: Math.max(Math.max(0, start) + 0.1, end), text: body });
  }
  return finish(captions, isVtt ? 'vtt' : 'srt', [], skipped);
}

/** Advanced SubStation Alpha / SSA: "Dialogue: layer,start,end,style,name,ml,mr,mv,effect,text". */
function parseAss(normalised: string): ImportResult {
  const captions: CaptionLine[] = [];
  let skipped = 0;
  // The Format line says where Start, End and Text are; default to the ASS v4+ order.
  let idxStart = 1, idxEnd = 2, nFields = 10;
  for (const line of normalised.split('\n')) {
    const f = line.match(/^\s*Format:\s*(.+)$/i);
    if (f && /\bStart\b/i.test(f[1]) && /\bText\b/i.test(f[1])) {
      const cols = f[1].split(',').map(c => c.trim().toLowerCase());
      idxStart = cols.indexOf('start');
      idxEnd = cols.indexOf('end');
      nFields = cols.length;
    }
    const d = line.match(/^\s*Dialogue:\s*(.*)$/i);
    if (!d) continue;
    const parts = d[1].split(',');
    if (parts.length < nFields) { skipped++; continue; }
    const text = parts.slice(nFields - 1).join(',');
    const start = parseTimestamp(parts[idxStart]);
    const end = parseTimestamp(parts[idxEnd]);
    const body = cleanText(text);
    if (start === null || end === null || !body) { skipped++; continue; }
    captions.push({ start: Math.max(0, start), end: Math.max(Math.max(0, start) + 0.1, end), text: body });
  }
  const res = finish(captions, 'ass', [], skipped);
  if (captions.length) res.warnings.push('Styles and positions from the .ass file are not used — pick a BurnSub style instead.');
  return res;
}

/** YouTube .sbv: "0:00:01.000,0:00:03.000" followed by text lines. */
function parseSbv(normalised: string): ImportResult {
  const captions: CaptionLine[] = [];
  let skipped = 0;
  for (const block of normalised.split(/\n{2,}/)) {
    const lines = block.trim().split('\n');
    const m = lines[0]?.match(SBV_LINE);
    if (!m) { if (block.trim()) skipped++; continue; }
    const start = parseTimestamp(m[1]);
    const end = parseTimestamp(m[2]);
    const body = cleanText(lines.slice(1).join('\n'));
    if (start === null || end === null || !body) { skipped++; continue; }
    captions.push({ start, end: Math.max(start + 0.1, end), text: body });
  }
  return finish(captions, 'sbv', [], skipped);
}

/**
 * Plain text without timings (a transcript, a ChatGPT answer): one caption per line or
 * sentence, spread over `durationSec` in proportion to its length. Only a starting point,
 * which the warning says.
 */
export function spreadPlainText(text: string, durationSec: number): ImportResult {
  const raw = text.replace(/\r\n?/g, '\n').split('\n').map(l => cleanText(l)).filter(Boolean);
  // Long paragraphs are cut at sentence ends so a cue stays readable.
  const pieces: string[] = [];
  for (const line of raw) {
    if (line.length <= 84) { pieces.push(line); continue; }
    pieces.push(...line.split(/(?<=[.!?。！？])\s+/).filter(Boolean));
  }
  if (pieces.length === 0) throw new SubtitleParseError('The file has no text.');
  if (!(durationSec > 0)) throw new SubtitleParseError('Load the video first — text without timings is spread over its length.');
  const total = pieces.reduce((n, p) => n + p.length, 0);
  const captions: CaptionLine[] = [];
  let at = 0;
  for (const p of pieces) {
    const d = durationSec * (p.length / total);
    captions.push({ start: at, end: at + d, text: p });
    at += d;
  }
  return {
    captions,
    format: 'text',
    warnings: [`The file has no timings, so ${captions.length} lines were spread evenly over the video. Check where each line starts and adjust.`]
  };
}

/**
 * Parse subtitle text. The content decides the format; the file name is only a hint.
 * `durationSec` allows plain text without timings to be spread over the video.
 */
export function parseSubtitles(text: string, filename = '', durationSec = 0): ImportResult {
  if (typeof text !== 'string' || !text.trim()) {
    throw new SubtitleParseError('The subtitle file is empty.');
  }
  const normalised = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const sniffed = sniffFormat(normalised) ?? (/\.vtt$/i.test(filename) ? 'vtt' : null);
  let res: ImportResult;
  if (sniffed === 'ass') res = parseAss(normalised);
  else if (sniffed === 'sbv') res = parseSbv(normalised);
  else if (sniffed === 'srt' || sniffed === 'vtt') res = parseSrtVtt(normalised, sniffed === 'vtt');
  else if (durationSec > 0) return spreadPlainText(normalised, durationSec);
  else throw new SubtitleParseError('No timings found. Each cue needs a "00:00:01,000 --> 00:00:03,000" line — or load the video first and the text is spread over it.');

  if (res.captions.length === 0) {
    throw new SubtitleParseError('No cues found — the timing lines could not be read.');
  }
  return res;
}

// ── Reading bytes ────────────────────────────────────────────────────────────

/** Legacy code page per spoken-language hint (the caption language picker). */
const LEGACY_BY_LANG: Record<string, string> = {
  ru: 'windows-1251', uk: 'windows-1251',
  ar: 'windows-1256',
  tr: 'windows-1254',
  pl: 'windows-1250',
  el: 'windows-1253',
  vi: 'windows-1258',
  th: 'windows-874'
};

/**
 * Decode subtitle bytes. UTF-8 and UTF-16 are recognised exactly; anything else is an old
 * Windows code page, picked from the language hint, or windows-1251 when most non-ASCII
 * bytes come in runs (Cyrillic text), else windows-1252.
 */
export function decodeSubtitleBytes(bytes: Uint8Array, langHint = ''): { text: string; encoding: string } {
  if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) return { text: new TextDecoder('utf-16le').decode(bytes), encoding: 'utf-16le' };
  if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) return { text: new TextDecoder('utf-16be').decode(bytes), encoding: 'utf-16be' };
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'utf-8' };
  } catch { /* not UTF-8 */ }
  let enc = LEGACY_BY_LANG[langHint];
  if (!enc) {
    let high = 0, highRuns = 0;
    for (let i = 0; i < bytes.length; i++) {
      if (bytes[i] >= 0x80) {
        high++;
        if (i > 0 && bytes[i - 1] >= 0x80) highRuns++;
      }
    }
    enc = high > 0 && highRuns / high > 0.5 ? 'windows-1251' : 'windows-1252';
  }
  return { text: new TextDecoder(enc).decode(bytes), encoding: enc };
}

const VIDEO_EXT = /\.(mp4|mov|m4v|webm|mkv|avi|flv|wmv|3gp|ts|mts|m2ts)$/i;
const AUDIO_EXT = /\.(mp3|wav|m4a|aac|ogg|opus|flac)$/i;
const SUB_EXT = /\.(srt|vtt|ass|ssa|sbv|sub|txt|text)$/i;

/** What a dropped or picked file most likely is. */
export function classifyFile(file: { name: string; type?: string }): 'video' | 'audio' | 'subtitle' | 'document' | 'archive' | 'image' | 'unknown' {
  const n = file.name || '';
  const t = file.type || '';
  if (VIDEO_EXT.test(n) || t.startsWith('video/')) return 'video';
  if (AUDIO_EXT.test(n) || t.startsWith('audio/')) return 'audio';
  if (SUB_EXT.test(n) || t === 'application/x-subrip' || t === 'text/vtt') return 'subtitle';
  if (/\.(docx?|odt|rtf|pdf|pages)$/i.test(n)) return 'document';
  if (/\.(zip|rar|7z|gz)$/i.test(n)) return 'archive';
  if (/\.(jpe?g|png|gif|webp|heic)$/i.test(n) || t.startsWith('image/')) return 'image';
  // No or unknown extension: small files are probably text, large ones media.
  return 'unknown';
}

/** Read a File and parse it. Throws SubtitleParseError with a user-facing message. */
export async function importSubtitleFile(file: File, opts: { durationSec?: number; langHint?: string } = {}): Promise<ImportResult> {
  const kind = classifyFile(file);
  if (kind === 'video' || kind === 'audio') {
    throw new SubtitleParseError(`${file.name} is a ${kind} file, not subtitles.`);
  }
  if (kind === 'document') {
    throw new SubtitleParseError(`${file.name} is a document. Save it as .srt (or plain .txt) and load that.`);
  }
  if (kind === 'archive') {
    throw new SubtitleParseError(`${file.name} is an archive. Unzip it first, then load the .srt inside.`);
  }
  if (kind === 'image') {
    throw new SubtitleParseError(`${file.name} is an image, not subtitles.`);
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new SubtitleParseError('Subtitle file is unexpectedly large (over 5 MB).');
  }
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw new SubtitleParseError('Could not read the subtitle file.');
  }
  // Binary content under a text name: give up early instead of spreading garbage.
  const sample = bytes.subarray(0, 4096);
  let zeros = 0;
  for (const b of sample) if (b === 0) zeros++;
  const utf16 = sample.length >= 2 && ((sample[0] === 0xFF && sample[1] === 0xFE) || (sample[0] === 0xFE && sample[1] === 0xFF));
  if (!utf16 && zeros > sample.length * 0.05) {
    throw new SubtitleParseError(`${file.name} does not look like a text file.`);
  }
  const { text, encoding } = decodeSubtitleBytes(bytes, opts.langHint);
  const res = parseSubtitles(text, file.name, opts.durationSec ?? 0);
  res.encoding = encoding;
  if (encoding !== 'utf-8' && encoding !== 'utf-16le' && encoding !== 'utf-16be') {
    res.warnings.push(`Read as ${encoding}. If letters look wrong, save the file as UTF-8 and load it again.`);
  }
  return res;
}
