// Anonymous, fire-and-forget telemetry.
//
// Two separate things live here:
//   trackBurn — one row per completed burn, feeds /trends and the public counter.
//   trackStep — funnel steps, so we can see WHERE people drop off instead of only
//               that they did. Between landing and burning we were previously blind.
//
// No user identifier, no video content, no caption text. The session id is a random
// value in sessionStorage: it dies with the tab and cannot link two visits.

import type { SubtitleStyle } from '../styleSerializer';

export function trackBurn(style: SubtitleStyle, durationSec: number, extra?: { encodePath?: 'fast' | 'realtime'; preset?: string }): void {
  try {
    fetch('/api/stats', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        font: style.font,
        color: style.color,
        animation: style.animation || 'none',
        duration_seconds: Math.round(durationSec),
        encode_path: extra?.encodePath || '',
        preset: extra?.preset || style.preset || ''
      }),
      keepalive: true
    }).catch(() => {});
  } catch { /* ignore */ }
}

/** Error text for the funnel with the user's file name taken out.
 *
 *  Error messages are written for the person in front of the screen and name their file
 *  ("holiday 2026.srt is not a .srt or .vtt file"). The funnel must never hold that name
 *  (the privacy page says so), and until 2026-11-27 it did: 202 rows. Only the extension
 *  survives, which is the part that says what people try to open. */
export function scrubFileName(message: string, fileName: string | undefined | null): string {
  let out = String(message || 'unknown');
  if (fileName) {
    const ext = (fileName.match(/\.([A-Za-z0-9]{1,8})$/)?.[1] || 'none').toLowerCase();
    out = out.split(fileName).join(`<file>.${ext}`);
  }
  return out.slice(0, 80);
}

const SESSION_KEY = 'burnsub_sid';

function sessionId(): string {
  try {
    let sid = sessionStorage.getItem(SESSION_KEY);
    if (!sid) {
      sid = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
      sessionStorage.setItem(SESSION_KEY, sid);
    }
    return sid;
  } catch {
    return 'nostorage';
  }
}

// Where this tab came from, captured once and kept for the tab's lifetime.
//
// The server used to derive this from the Referer header of the /api/event request —
// but that header is the page making the fetch, so every row said "burnsub.com" and the
// funnel had no traffic attribution at all. document.referrer on the tab's FIRST page
// load is the real external source; on later in-site navigations it points at ourselves,
// which is why the answer is frozen in sessionStorage on first use.
//
// Hostname only, never the path or query: a referring URL can carry search terms or
// private identifiers, and this table is meant to hold none.
const REFERRER_KEY = 'burnsub_ref';

function ownHost(h: string): boolean {
  const strip = (s: string) => s.replace(/^www\./, '').toLowerCase();
  return strip(h) === strip(location.hostname);
}

function referrerHost(): string {
  try {
    const stored = sessionStorage.getItem(REFERRER_KEY);
    if (stored !== null) return stored;
    let host = '';
    try {
      const ref = document.referrer;
      if (ref) {
        const h = new URL(ref).hostname;
        if (h && !ownHost(h)) host = h.slice(0, 64);
      }
    } catch { /* unparseable referrer — treat as direct */ }
    // No referrer: fall back to utm_source. The ChatGPT apps tag links with
    // utm_source=chatgpt.com but often send no Referer, so from Aug 18 to Oct 1 2026
    // those visits landed in "direct" — 3,253 direct sessions against GA4's 470, which
    // reads the tag. The server only keeps values shaped like a hostname, so a tag like
    // "newsletter" is still stored as direct; chatgpt.com, perplexity.ai etc. survive.
    if (!host) {
      try {
        const utm = (new URLSearchParams(location.search).get('utm_source') || '').trim().toLowerCase();
        if (utm && !ownHost(utm)) host = utm.slice(0, 64);
      } catch { /* ignore */ }
    }
    sessionStorage.setItem(REFERRER_KEY, host);
    return host;
  } catch {
    return '';
  }
}

// Each step is reported at most once per tab. The funnel question is "how many
// sessions reached this step", not "how many times did someone click".
const seen = new Set<string>();

export type FunnelStep =
  | 'page_view'
  | 'file_selected'
  | 'sample_clicked'
  | 'video_loaded'
  | 'video_load_failed'
  | 'subtitles_imported'
  | 'subtitles_import_failed'
  | 'caption_clicked'
  | 'caption_mobile_gated'
  | 'caption_long_warned'
  | 'caption_abandoned'
  | 'model_download_start'
  | 'model_download_done'
  | 'transcribe_start'
  | 'transcribe_done'
  | 'transcribe_failed'
  | 'burn_clicked'
  | 'burn_start'
  | 'burn_fast_failed'
  | 'burn_p25'
  | 'burn_p50'
  | 'burn_p75'
  | 'burn_done'
  | 'burn_failed'
  | 'support_shown'
  | 'support_clicked'
  | 'share_style_clicked'
  | 'share_shown'
  | 'share_clicked'
  | 'bridge_opened'
  | 'bridge_copied'
  | 'bridge_applied'
  | 'second_added'
  | 'timing_adjusted';

/** The tag the post-burn "pass it on" link carries. Hostname-shaped on purpose: the
 *  event endpoint stores anything else as direct traffic. */
export const SHARE_TAG = 'shared.burnsub.com';

/** How this tab arrived, read from its own URL: a style link (/s/<id> redirects to
 *  /?s=…), the browser extension (?ext=1), or the post-burn share link. referrer_host
 *  cannot answer this — utm_source only fills it when the browser sends no referrer,
 *  so a share link clicked in Telegram Web or Teams is filed under that host. */
export function arrivalVia(): string {
  try {
    const q = new URLSearchParams(location.search);
    if (q.get('utm_source')?.trim().toLowerCase() === SHARE_TAG) return 'share';
    if (q.has('s')) return 's';
    if (q.get('ext') === '1') return 'ext';
  } catch { /* ignore */ }
  return '';
}

export function trackStep(step: FunnelStep, meta?: Record<string, unknown>): void {
  try {
    if (seen.has(step)) return;
    seen.add(step);
    fetch('/api/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ step, session: sessionId(), ref: referrerHost(), meta: meta ?? {} }),
      keepalive: true
    }).catch(() => {});
  } catch { /* ignore */ }
}
