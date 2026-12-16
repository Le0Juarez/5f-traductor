// Second caption language, burned in together with the main captions.
//
// The second track is drawn smaller, in its own colour, stacked next to the main block:
// above it when the main captions sit at the bottom, below it when they sit at the top or
// centre. Pure layout maths, no canvas, so it can be tested in Node
// (scripts/test-second-track.mjs).
//
// Why it exists: two-language subtitle extensions are among the most used subtitle tools
// (Firefox Add-ons, 27.11.2026: Dualsub 5,379, Trancy 5,838, Immersive Translate 113,019
// daily users), and BurnSub could only burn one language.

import type { SubtitleStyle } from '../styleSerializer';
import type { CaptionLine } from './captionCleanup';

export function isWordEffect(animation: SubtitleStyle['animation']) {
  return animation === 'karaoke' || animation === 'revealWords' || animation === 'spotlight';
}

export interface SecondTrack {
  lines: CaptionLine[];
  /** Text colour, hex */
  color: string;
  /** Size relative to the main captions (0.5–1) */
  scale: number;
  /** Desplazamiento propio del 2º subtítulo (fracción del alto del video; lo mueve el usuario arrastrando). */
  dy?: number;
  font?:string;
  stroke?:string;
  strokeWidth?:number;
  hidden?:boolean;
}

export const SECOND_DEFAULTS = { color: '#FFFF00', scale: 0.95 } as const;

/** How many visual lines `text` wraps into — the same rule the renderer uses. */
export function wrappedLineCount(text: string, maxChars: number): number {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 1;
  let lines = 1;
  let cur = 0;
  for (const w of words) {
    if (cur > 0 && cur + 1 + w.length > maxChars) { lines++; cur = w.length; }
    else cur += (cur ? 1 : 0) + w.length;
  }
  return lines;
}

/**
 * The style for the second-language line at this moment. `mainText` is the main caption
 * shown at the same time (null when none: the second line then keeps the place it would
 * have next to a one-line main caption, so it does not jump).
 */
export function secondStyle(style: SubtitleStyle, track: Pick<SecondTrack, 'color' | 'scale' | 'dy' | 'font' | 'stroke' | 'strokeWidth'>, mainText: string | null, secondText: string): SubtitleStyle {
  const scale = Math.min(1, Math.max(0.5, track.scale || SECOND_DEFAULTS.scale));
  const leading = style.leading ?? 1.2;
  const maxChars = style.maxLineChars ?? 32;
  const mainDisplay = mainText == null ? '' : (style.uppercase ? mainText.toUpperCase() : mainText);
  const mainLines = mainText == null ? 1 : wrappedLineCount(mainDisplay, maxChars);
  // Heights as fractions of the video height.
  const mainBlock = mainLines * style.size * leading;
  const size2 = style.size * scale;
  const maxChars2 = Math.round(maxChars / scale);
  const secondLines = wrappedLineCount(style.uppercase ? secondText.toUpperCase() : secondText, maxChars2);
  const secondBlock = secondLines * size2 * leading;
  const gap = style.size * 0.25;

  const out: SubtitleStyle = {
    ...style,
    size: size2,
    font:track.font??style.font,
    stroke:track.stroke??style.stroke,
    strokeWidth:track.strokeWidth??style.strokeWidth,
    color: track.color || SECOND_DEFAULTS.color,
    maxLineChars: maxChars2,
    // Existing projects without a track choice animate the main line only.
    animation: style.animation === 'typewriter' ||
      (isWordEffect(style.animation) && (style.wordTrack ?? 'main') === 'main') ? 'none' : style.animation
  };
  if (style.position === 'bottom') {
    out.offsetY = (style.offsetY || 0.1) + mainBlock + gap;
  } else if (style.position === 'top') {
    out.offsetY = (style.offsetY || 0.05) + mainBlock + gap;
  } else {
    out.offsetY = (style.offsetY || 0) + mainBlock / 2 + gap + secondBlock / 2;
  }
  out.offsetY = (out.offsetY || 0) + (track.dy || 0);
  return out;
}

/** Second track from a translation that shares the main track's timings. */
export function secondFromTexts(main: CaptionLine[], texts: Map<number, string>): CaptionLine[] {
  const out: CaptionLine[] = [];
  main.forEach((c, i) => {
    const t = texts.get(i + 1);
    if (t) out.push({ start: c.start, end: c.end, text: t });
  });
  return out;
}
