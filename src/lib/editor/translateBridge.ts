// "Translate with ChatGPT" bridge: copy only the caption text out, paste the translation
// back, keep every timing. Nothing is sent anywhere by BurnSub; the user carries the text
// to the chatbot of their choice.
//
// Why: chatbots translate text well but break subtitle timings, and long SRT files stall
// half-way (OpenAI forum report, 17.11.2026: a 3,270-line file stopped at 180–1,500 lines).
// Numbered plain lines in parts of PART_SIZE avoid both problems.

import type { CaptionLine } from './captionCleanup';
import { CHURCH_CONTEXT } from './glossary';

export const PART_SIZE = 150;

export function partCount(total: number): number {
  return Math.max(1, Math.ceil(total / PART_SIZE));
}

/** The text to paste into the chatbot for part `index` (0-based). Numbers are global. */
export function buildPart(captions: CaptionLine[], targetLanguage: string, index: number): string {
  const parts = partCount(captions.length);
  const from = index * PART_SIZE;
  const slice = captions.slice(from, from + PART_SIZE);
  const lang = targetLanguage.trim() || 'English';
  const header = [
    `Translate the numbered subtitle lines below into ${lang}.`,
    'Rules: keep every number exactly as it is, one line per number, the same number of lines,',
    'no notes, no explanations, nothing else.',
    CHURCH_CONTEXT,
    parts > 1 ? `This is part ${index + 1} of ${parts}.` : ''
  ].filter(Boolean).join('\n');
  const body = slice
    .map((c, i) => `${from + i + 1}. ${c.text.replace(/\s*\n\s*/g, ' ').trim()}`)
    .join('\n');
  return `${header}\n\n${body}`;
}

/** Numbered lines from a chatbot answer. Tolerates "12.", "12)", "12:", "12 -", markdown
 *  list markers and code fences; ignores anything without a leading number. */
export function parseAnswer(text: string): Map<number, string> {
  const out = new Map<number, string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^\s*(?:[-*>]\s+)?(?:\*\*)?/, '');
    const m = line.match(/^(\d{1,5})(?:\*\*)?\s*[.):：\-–—](?:\*\*)?\s*(.*)$/);
    if (!m) continue;
    const n = Number(m[1]);
    const t = m[2].replace(/\*\*$/, '').trim();
    if (n > 0 && t && !out.has(n)) out.set(n, t);
  }
  return out;
}

export interface ApplyResult {
  captions: CaptionLine[];
  replaced: number;
  /** Numbers inside the answered range that the answer skipped. */
  missing: number[];
  /** Numbers in the answer that do not exist in the captions. */
  unknown: number[];
}

/** Replace caption text by number; timings untouched. Word timings are dropped for the
 *  replaced lines because they belong to the original words. */
export function applyTranslation(captions: CaptionLine[], answer: Map<number, string>): ApplyResult {
  const next = captions.map(c => ({ ...c }));
  let replaced = 0;
  const unknown: number[] = [];
  for (const [n, text] of answer) {
    const c = next[n - 1];
    if (!c) { unknown.push(n); continue; }
    next[n - 1] = { start: c.start, end: c.end, text };
    replaced++;
  }
  const known = [...answer.keys()].filter(n => n >= 1 && n <= captions.length);
  const missing: number[] = [];
  if (known.length) {
    const lo = Math.min(...known), hi = Math.max(...known);
    for (let n = lo; n <= hi; n++) if (!answer.has(n)) missing.push(n);
  }
  return { captions: next, replaced, missing, unknown };
}
