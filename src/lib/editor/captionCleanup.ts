// Turning raw Whisper output into display cues: dedupe, hallucination filter, splitting.
//
// Kept free of the transformers.js import so it can be tested in Node
// (scripts/test-caption-cleanup.mjs).
//
// Every text comparison here must be Unicode-aware. Until 2026-11-27 `normalize()` used
// `[^\w]`, which in JavaScript means "not an ASCII letter, digit or underscore". A Russian,
// Arabic, Chinese, Korean or Hindi line therefore normalised to an empty string, every such
// line looked identical to the one before it, and the dedupe pass merged a whole transcript
// into its first line. Production showed it: on the CPU path, Latin-script languages
// averaged 24.5 caption lines per video minute and non-Latin ones 4.5 (01.10.–26.11.2026).

export interface CaptionWord {
  start: number; // seconds
  end: number;
  text: string;
}

export interface CaptionLine {
  start: number; // seconds
  end: number;
  text: string;
  /** Per-word timings (present when Whisper ran with word-level timestamps) — used by karaoke rendering */
  words?: CaptionWord[];
}

/** Letters and digits of any script, lower-cased, everything else collapsed to one space. */
export function normalize(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** End of a sentence: Latin punctuation needs a following space (so "3.5" stays whole);
 *  CJK full stops need none. */
const SENTENCE_BREAK = /(?<=[.!?])\s+|(?<=[。！？])\s*/;

function wordsOf(lower: string): string[] {
  return lower.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
}

/** Scripts written without spaces between words. Word-count rules mean nothing there. */
function isUnspacedScript(text: string): boolean {
  return /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u.test(text);
}

// Stock lines Whisper invents on silence or music, learned from subtitled training data.
// Matched anywhere in the line: they never occur in real speech.
const STOCK_SUBSTRINGS = [
  'thanks for watching',
  'subscribe to my channel',
  'please subscribe',
  'thank you for watching',
  'amara.org',
  'subtitles by',
  'transcript by',
  'subtitles provided',
  'closed captioning',
  'translated by',
  'captions by',
  'dimatorzok',
  'untertitel im auftrag des zdf',
  'untertitelung des zdf',
  'untertitel der amara'
];
// Matched only as the whole line: real speech can contain them, but a cue that is
// nothing else, produced over silence, is the known hallucination.
const STOCK_WHOLE_LINES = new Set([
  'продолжение следует',
  'ご視聴ありがとうございました',
  '시청해주셔서 감사합니다',
  '字幕由amara org社区提供'
].map(normalize));

/**
 * Detects Whisper hallucination patterns on silent / non-speech / music-only audio.
 * Whisper sometimes produces "do do", "la la", "[Music]", or repeated short sentences
 * when given audio without clear speech. Catch these so they don't end up as captions.
 */
export function looksLikeHallucination(text: string, opts: { fragment?: boolean } = {}): boolean {
  if (!text) return true;
  const t = text.trim();
  if (t.length < 2 && !isUnspacedScript(t)) return true;

  const lower = t.toLowerCase();

  // Pattern 1: known stock hallucinations
  for (const h of STOCK_SUBSTRINGS) {
    if (lower.includes(h)) return true;
  }
  if (STOCK_WHOLE_LINES.has(normalize(t))) return true;

  // Pattern 2: sound-effect placeholders, e.g. "[Music]", "(applause)", "♪"
  const soundEffectPattern = /^[\[\(♪♫]?\s*(music|applause|laughter|silence|bell ringing|inaudible|crowd cheering|background noise)\s*[\]\)♪♫]?$/i;
  if (soundEffectPattern.test(t)) return true;
  if (/^[\[\(].{1,30}[\]\)]$/.test(t)) return true; // anything wrapped in brackets
  if (/^[♪♫\s]+$/.test(t)) return true;

  const words = wordsOf(lower);

  // Pattern 3: caption is just onomatopoeia / vocal filler (Latin-script sounds only)
  const onomatopoeic = new Set([
    'do', 'da', 'de', 'di', 'du',
    'la', 'le', 'li', 'lo', 'lu',
    'na', 'ne', 'ni', 'no', 'nu',
    'oh', 'ah', 'eh', 'uh', 'um', 'er',
    'mm', 'hm', 'hmm', 'mmm',
    'yeah', 'yo', 'wow', 'huh',
    'tra', 'ra', 'ba', 'pa',
    'shh', 'oof', 'whoa'
  ]);
  if (words.length > 0 && words.length <= 12) {
    const onomatopoeicCount = words.filter(w => onomatopoeic.has(w)).length;
    if (onomatopoeicCount === words.length) return true;
    if (words.length >= 2 && onomatopoeicCount / words.length >= 0.8) return true;
  }

  // Pattern 3b: text is ≥50% one repeated short token (e.g. "you you you you you")
  if (words.length >= 4) {
    const wordCounts = new Map<string, number>();
    for (const w of words) wordCounts.set(w, (wordCounts.get(w) ?? 0) + 1);
    const topWord = [...wordCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (topWord && topWord[1] / words.length >= 0.5 && topWord[0].length <= 5) return true;
  }

  // Pattern 4: same sentence 3+ times in a row
  const sentences = t.split(SENTENCE_BREAK).filter(Boolean).map(normalize);
  if (sentences.length >= 3) {
    const counts = new Map<string, number>();
    for (const s of sentences) {
      if (s.length < 4) continue;
      counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    for (const c of counts.values()) {
      if (c >= 3) return true;
    }
  }

  // Pattern 5: a very short Latin-script non-word ("DO DO", "MM"). Applies only when the
  // line is Latin script; a two-letter Chinese line or a short Russian answer is real.
  const latinLetters = lower.replace(/[^a-z]/g, '').length;
  const allLetters = lower.replace(/[^\p{L}]/gu, '').length;
  // A cue cut from word timestamps is a fragment by construction ("on", "it."), so this
  // rule would eat the ends of real sentences there.
  if (!opts.fragment && allLetters > 0 && latinLetters === allLetters && latinLetters < 6 && words.length <= 3) {
    const realShortWords = new Set(['yes', 'no', 'ok', 'okay', 'hi', 'hey', 'bye', 'wait', 'stop', 'go', 'now', 'why', 'how', 'who', 'wow']);
    if (!words.every(w => realShortWords.has(w))) return true;
  }

  return false;
}

/**
 * Collapse internal repeats: turns "I will show you. I will show you. I will show you."
 * into "I will show you." (only keeps first occurrence of any repeated sentence).
 */
export function collapseRepeats(text: string): string {
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (sentences.length <= 1) return text;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of sentences) {
    const key = normalize(s);
    if (key.length < 8) { out.push(s); continue; }
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out.join(' ').trim() || text;
}

/** Heuristically split a long line into shorter caption-friendly chunks (≤ maxChars each). */
export function splitForDisplay(line: CaptionLine, maxChars: number): CaptionLine[] {
  if (line.text.length <= maxChars) return [line];
  // Unspaced scripts have no word boundaries to split on: cut by characters instead.
  const pieces = isUnspacedScript(line.text) && !/\s/.test(line.text.trim())
    ? Array.from(line.text)
    : line.text.split(/\s+/);
  const joiner = isUnspacedScript(line.text) && !/\s/.test(line.text.trim()) ? '' : ' ';
  // Aim for chunks of even length instead of filling each to the limit: filling left
  // one-word orphans such as "…the weather in" / "Italy." on the next cue.
  const target = Math.min(maxChars, Math.ceil(line.text.length / Math.ceil(line.text.length / maxChars)) + 4);
  const chunks: string[] = [];
  let cur = '';
  for (const w of pieces) {
    const next = cur ? cur + joiner + w : w;
    if (next.length > target && cur) {
      chunks.push(cur.trim());
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) chunks.push(cur.trim());
  // Time follows the amount of text, not the number of chunks.
  const dur = line.end - line.start;
  const total = chunks.reduce((n, t) => n + t.length, 0) || 1;
  let at = line.start;
  return chunks.map(t => {
    const start = at;
    at += dur * (t.length / total);
    return { start, end: at, text: t };
  });
}

/** Sentence-mode Whisper output ({ chunks: [{ timestamp, text }], text }) → display cues. */
export function cuesFromSentenceResult(result: any, audioSec: number): CaptionLine[] {
  const chunks = result?.chunks ?? [];
  const lines: CaptionLine[] = chunks
    .map((c: any) => ({
      start: c.timestamp?.[0] ?? 0,
      end: c.timestamp?.[1] ?? (c.timestamp?.[0] ?? 0) + 2,
      text: String(c.text ?? '').trim()
    }))
    .filter((l: CaptionLine) => l.text.length > 0);

  // Fallback if Whisper returned only `text` without chunks
  if (lines.length === 0 && result?.text) {
    const text = String(result.text).trim();
    const sentences = text.split(SENTENCE_BREAK).filter(Boolean);
    const dur = audioSec / Math.max(sentences.length, 1);
    sentences.forEach((s, i) => lines.push({ start: i * dur, end: (i + 1) * dur, text: s }));
  }

  // Collapse consecutive duplicate lines ("I will show you." x 30), merging their time.
  // An empty key never counts as a duplicate: that was the non-Latin collapse.
  const deduped: CaptionLine[] = [];
  for (const line of lines) {
    const lastIdx = deduped.length - 1;
    const key = normalize(line.text);
    if (lastIdx >= 0 && key.length > 0 && normalize(deduped[lastIdx].text) === key) {
      deduped[lastIdx].end = Math.max(deduped[lastIdx].end, line.end);
    } else {
      deduped.push({ ...line });
    }
  }
  const cleanedRaw = deduped.map(line => ({ ...line, text: collapseRepeats(line.text) }));
  const cleaned = cleanedRaw.filter(line => !looksLikeHallucination(line.text));

  // Split each chunk into display-friendly cues (~42 chars, proportional time slices).
  const MAX_DISPLAY_CHARS = 42;
  const MIN_CUE_DURATION = 0.6;
  const MAX_CUE_DURATION = 6.0;
  const split: CaptionLine[] = [];
  for (const line of cleaned) {
    const text = line.text.trim();
    if (!text) continue;
    if (text.length <= MAX_DISPLAY_CHARS) {
      split.push({ start: line.start, end: Math.max(line.end, line.start + MIN_CUE_DURATION), text });
      continue;
    }
    for (const chunk of splitForDisplay(line, MAX_DISPLAY_CHARS)) {
      const chunkDur = Math.min(MAX_CUE_DURATION, Math.max(MIN_CUE_DURATION, chunk.end - chunk.start));
      split.push({ start: chunk.start, end: chunk.start + chunkDur, text: chunk.text });
    }
  }

  // Cues must not overlap
  for (let i = 1; i < split.length; i++) {
    if (split[i].start < split[i - 1].end) {
      split[i].start = split[i - 1].end;
      if (split[i].end <= split[i].start) split[i].end = split[i].start + MIN_CUE_DURATION;
    }
  }
  return split;
}

export interface WordCueLimits {
  maxWords: number;
  maxChars: number;
}
/** Short TikTok-style cues for portrait video; sentence-length cues otherwise. */
export const WORD_CUES_PORTRAIT: WordCueLimits = { maxWords: 4, maxChars: 28 };
export const WORD_CUES_LANDSCAPE: WordCueLimits = { maxWords: 12, maxChars: 42 };

/**
 * Group word-level Whisper chunks into display cues, preserving per-word timings for
 * karaoke rendering.
 */
export function buildCuesFromWords(chunks: any[], limits: WordCueLimits = WORD_CUES_PORTRAIT): CaptionLine[] {
  const MAX_GAP_SEC = 0.8;   // silence gap that forces a new cue
  const MIN_CUE_DURATION = 0.5;

  const words: CaptionWord[] = [];
  for (const c of chunks) {
    const text = String(c?.text ?? '').trim();
    if (!text) continue;
    const start = c.timestamp?.[0];
    const end = c.timestamp?.[1];
    if (typeof start !== 'number' || !isFinite(start)) continue;
    words.push({ start, end: typeof end === 'number' && isFinite(end) ? end : start + 0.3, text });
  }
  if (words.length === 0) return [];

  const cues: CaptionLine[] = [];
  let cur: CaptionWord[] = [];
  const flush = () => {
    if (!cur.length) return;
    cues.push({
      start: cur[0].start,
      end: Math.max(cur[cur.length - 1].end, cur[0].start + MIN_CUE_DURATION),
      text: cur.map(w => w.text).join(' '),
      words: cur
    });
    cur = [];
  };
  for (const w of words) {
    const joined = cur.map(x => x.text).join(' ');
    const gap = cur.length ? w.start - cur[cur.length - 1].end : 0;
    const endsSentence = cur.length > 0 && /[.!?]$/.test(cur[cur.length - 1].text) && limits.maxWords > 4;
    if (cur.length >= limits.maxWords || (joined + ' ' + w.text).length > limits.maxChars || gap > MAX_GAP_SEC || endsSentence) {
      flush();
    }
    cur.push(w);
  }
  flush();

  const cleaned = cues.filter(c => !looksLikeHallucination(c.text, { fragment: true }));
  for (let i = 1; i < cleaned.length; i++) {
    if (cleaned[i].start < cleaned[i - 1].end) {
      cleaned[i] = { ...cleaned[i], start: cleaned[i - 1].end };
      if (cleaned[i].end <= cleaned[i].start) {
        cleaned[i] = { ...cleaned[i], end: cleaned[i].start + MIN_CUE_DURATION };
      }
    }
  }
  return cleaned;
}
