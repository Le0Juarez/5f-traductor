// BurnSub — Style serializer
// Converts SubtitleStyle ↔ URL-safe short string via LZ-String compression.
// Keeps permalinks short enough to share in Discord, Twitter, SMS.

import LZString from 'lz-string';

export interface SubtitleStyle {
  hidden?:boolean;
  /** Slug identifying the preset (or "custom") */
  preset?: string;
  /** Display name shown in editor */
  name?: string;
  /** Font family (Google Fonts name or system stack) */
  font: string;
  /** Font weight (400, 600, 700, 800, 900) */
  weight: number;
  /** Italic? */
  italic?: boolean;
  /** Font size as percentage of video height (0.04–0.12 typical) */
  size: number;
  /** Letter spacing in em (–0.02 to 0.10) */
  tracking?: number;
  /** Line height multiplier (1.0–1.4) */
  leading?: number;
  /** Foreground text color (hex) */
  color: string;
  /** Stroke / outline color (hex) — empty string = no stroke */
  stroke?: string;
  /** Stroke width as percentage of font size (0–0.12) */
  strokeWidth?: number;
  /** Background pill color (hex) — empty = no pill */
  bg?: string;
  /** Background opacity (0–1) */
  bgOpacity?: number;
  /** Background corner radius as percentage of font size */
  bgRadius?: number;
  /** Background horizontal padding as % of font size */
  bgPadX?: number;
  /** Background vertical padding as % of font size */
  bgPadY?: number;
  /** Vertical position: 'top' | 'center' | 'bottom' */
  position: 'top' | 'center' | 'bottom';
  /** Vertical offset from edge as % of video height (0–0.4) */
  offsetY: number;
  /** Horizontal alignment */
  align: 'left' | 'center' | 'right';
  /** Animation type */
  exit?: 'none'|'fade'|'up'|'right';
  exitPercent?: number;
  animation?: 'none' | 'fade' | 'pop' | 'bounce' | 'typewriter' | 'wipe' | 'slide' | 'rise' | 'karaoke' | 'revealWords' | 'spotlight';
  wordTrack?: 'main' | 'second' | 'both';
  /** Active-word color for karaoke animation (hex) */
  highlightColor?: string;
  /** Drop shadow ('soft' | 'hard' | 'none') */
  shadow?: 'soft' | 'hard' | 'none';
  /** Uppercase transform */
  uppercase?: boolean;
  /** Maximum characters per caption line before wrapping */
  maxLineChars?: number;
}

export const DEFAULT_STYLE: SubtitleStyle = {
  font: 'Inter',
  weight: 800,
  italic: false,
  size: 0.05,
  tracking: 0.0,
  leading: 1.2,
  color: '#FFFFFF',
  stroke: '#000000',
  strokeWidth: 0.1,
  bg: '',
  bgOpacity: 0,
  bgRadius: 0.25,
  bgPadX: 0.5,
  bgPadY: 0.25,
  position: 'bottom',
  offsetY: 0.06,
  align: 'center',
  animation: 'none',
  shadow: 'soft',
  uppercase: false,
  maxLineChars: 42,
  preset: 'ys-bilingue-clasico',
  name: 'Bilingüe Clásico'
};

/** Encode a style to a URL-safe short string. */
export function encodeStyle(style: SubtitleStyle): string {
  const json = JSON.stringify(style);
  return LZString.compressToEncodedURIComponent(json);
}

/** Decode a URL-safe short string back to a style. Returns DEFAULT_STYLE on failure. */
export function decodeStyle(s: string): SubtitleStyle {
  try {
    const json = LZString.decompressFromEncodedURIComponent(s);
    if (!json) return DEFAULT_STYLE;
    const parsed = JSON.parse(json) as Partial<SubtitleStyle>;
    return { ...DEFAULT_STYLE, ...parsed };
  } catch {
    return DEFAULT_STYLE;
  }
}

/** Generate a shareable short URL hash from a style. */
export function styleToHash(style: SubtitleStyle): string {
  return `?s=${encodeStyle(style)}`;
}

/** Read style from current URL (?s=…) — returns DEFAULT_STYLE if no param. */
export function styleFromUrl(url: URL | string = window.location.href): SubtitleStyle {
  const u = typeof url === 'string' ? new URL(url) : url;
  const s = u.searchParams.get('s');
  if (!s) return DEFAULT_STYLE;
  return decodeStyle(s);
}
