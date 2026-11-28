// Fix subtitle timing without leaving BurnSub: move everything by a few seconds, or
// convert between frame rates (a subtitle file made for a 25 fps release drifts against
// a 23.976 fps video, and the other way round).

import type { CaptionLine } from './captionCleanup';

/** Move every cue by `sec` (negative = earlier). Cues that end before 0 are dropped;
 *  a cue that would start before 0 starts at 0. Word timings move with their line. */
export function shiftCaptions(lines: CaptionLine[], sec: number): CaptionLine[] {
  const out: CaptionLine[] = [];
  for (const l of lines) {
    const end = l.end + sec;
    if (end <= 0.05) continue;
    const start = Math.max(0, l.start + sec);
    out.push({
      ...l,
      start,
      end: Math.max(start + 0.1, end),
      ...(l.words ? { words: l.words.map(w => ({ ...w, start: Math.max(0, w.start + sec), end: Math.max(0, w.end + sec) })) } : {})
    });
  }
  return out;
}

/** Multiply every time by `factor`. */
export function scaleCaptions(lines: CaptionLine[], factor: number): CaptionLine[] {
  if (!(factor > 0)) return lines.map(l => ({ ...l }));
  return lines.map(l => ({
    ...l,
    start: l.start * factor,
    end: l.end * factor,
    ...(l.words ? { words: l.words.map(w => ({ ...w, start: w.start * factor, end: w.end * factor })) } : {})
  }));
}

/** Frame-rate pairs that cause drift in practice. `factor` multiplies the subtitle times. */
export const FPS_CONVERSIONS = [
  { id: '25to23976', label: 'Subtitles made for 25 fps → video at 23.976 fps', factor: 25 / (24000 / 1001) },
  { id: '23976to25', label: 'Subtitles made for 23.976 fps → video at 25 fps', factor: (24000 / 1001) / 25 },
  { id: '25to24', label: 'Subtitles made for 25 fps → video at 24 fps', factor: 25 / 24 },
  { id: '24to25', label: 'Subtitles made for 24 fps → video at 25 fps', factor: 24 / 25 },
  { id: '23976to24', label: 'Subtitles made for 23.976 fps → video at 24 fps', factor: (24000 / 1001) / 24 },
  { id: '24to23976', label: 'Subtitles made for 24 fps → video at 23.976 fps', factor: 24 / (24000 / 1001) }
] as const;
