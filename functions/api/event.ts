// POST /api/event — first-party funnel telemetry.
//
// Why first-party rather than GA4: BurnSub's audience is privacy-motivated by
// construction (three landing pages sell "no upload"), so the share of visitors who
// block googletagmanager.com is exactly the share we most need to see.
//
// Stored: a step name from a fixed allowlist, an ephemeral per-tab session id,
// device class, referrer host and country. No IP, no persistent identifier, no video
// or caption content. The IP is hashed transiently for rate limiting only.

import { sameOrigin, clientKey, withinRateLimit, silentOk } from '../_lib/guard';
import { cachedJson } from '../_lib/edgecache';

interface Env {
  DB: D1Database;
  /** Test seam: seconds a cached readout counts as fresh. Unset in production. */
  EVENT_FRESH_SECONDS?: string;
}

// Fixed allowlist — an unknown step name is dropped rather than stored, so the table
// can't be used as free-form storage.
const STEPS = new Set([
  'page_view',
  'file_selected',
  'sample_clicked',
  'video_loaded',
  'video_load_failed',
  'subtitles_imported',
  'subtitles_import_failed',
  'caption_clicked',
  'caption_mobile_gated',
  'caption_long_warned',
  'caption_abandoned',
  'model_download_start',
  'model_download_done',
  'transcribe_start',
  'transcribe_done',
  'transcribe_failed',
  'burn_clicked',
  'burn_start',
  'burn_fast_failed',
  'burn_p25',
  'burn_p50',
  'burn_p75',
  'burn_done',
  'burn_failed',
  'support_shown',
  'support_clicked',
  'share_style_clicked',
  'share_shown',
  'share_clicked',
  'bridge_opened',
  'bridge_copied',
  'bridge_applied',
  'second_added',
  'timing_adjusted'
]);

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!sameOrigin(request)) return silentOk();

    const key = await clientKey(request);
    // Generous: a full funnel run is ~10 events, so this allows dozens of sessions
    // per hour from one IP (shared NATs are common in our top countries).
    if (!(await withinRateLimit(env, key, 'event', 300))) return silentOk();

    const body = await request.json() as { step?: string; session?: string; ref?: string; meta?: Record<string, unknown> };
    const step = String(body.step || '');
    if (!STEPS.has(step)) return silentOk();

    const session = String(body.session || '').replace(/[^a-z0-9]/gi, '').slice(0, 16);
    const country = (request.headers.get('CF-IPCountry') || 'XX').slice(0, 3);

    // The traffic source, supplied by the client from document.referrer on the tab's
    // first page load. It is NOT taken from this request's Referer header: that header
    // is the page performing the fetch, so it always said "burnsub.com" and every row
    // between 2026-07-29 and 2026-08-18 carries that useless value. Rows written from
    // here on hold the real external host, or '' for direct traffic.
    //
    // Client-supplied and therefore untrusted. Anything that is not a well-formed
    // hostname is stored as '' rather than sanitised into a fragment: this column is
    // grouped over for attribution, and a mangled leftover would show up as its own
    // bogus traffic source.
    const claimedRef = String(body.ref || '').toLowerCase().slice(0, 64);
    const referrerHost = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(claimedRef)
      ? claimedRef
      : '';

    const ua = request.headers.get('User-Agent') || '';
    const device = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) ? 'mobile' : 'desktop';

    // Cap the meta blob hard — it is developer-supplied, but this endpoint is public.
    let meta = '';
    try {
      meta = JSON.stringify(body.meta ?? {}).slice(0, 300);
    } catch { meta = ''; }

    await env.DB.prepare(
      'INSERT INTO events (step, session_id, device, referrer_host, country, meta) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(step, session, device, referrerHost, country, meta).run();

    return silentOk();
  } catch {
    // Telemetry must never surface an error to the user.
    return silentOk();
  }
};

// GET /api/event?days=14 — aggregated funnel, for the owner. Counts only.
//
// Each call scans the whole window four times (tens of thousands of rows), and the URL is
// public, so a crawler or a polling script could burn through the account's free D1 read
// allowance. The readout is therefore kept at the edge for ten minutes per `days` value
// (see _lib/edgecache.ts); `X-Cache` and `X-Rows-Read` in the response say what happened.
export const onRequestGet: PagesFunction<Env> = ({ request, env, waitUntil }) => {
  const url = new URL(request.url);
  const days = Math.min(90, Math.max(1, parseInt(url.searchParams.get('days') || '14', 10) || 14));
  return cachedJson({
    key: `${url.origin}/api/event?days=${days}`,
    freshSeconds: Number(env.EVENT_FRESH_SECONDS) || 600,
    cacheControl: 'private, max-age=60',
    space: 1,
    waitUntil,
    compute: () => readFunnel(env, days),
    fallback: (e: any) => ({ error: String(e?.message || 'query failed') })
  });
};

async function readFunnel(env: Env, days: number) {
  const since = Math.floor(Date.now() / 1000) - days * 86400;

  const byStep = await env.DB.prepare(
    'SELECT step, COUNT(*) AS n, COUNT(DISTINCT session_id) AS sessions FROM events WHERE created_at >= ? GROUP BY step ORDER BY n DESC'
  ).bind(since).all();

  const byDevice = await env.DB.prepare(
    'SELECT device, step, COUNT(DISTINCT session_id) AS sessions FROM events WHERE created_at >= ? GROUP BY device, step'
  ).bind(since).all();

  const byReferrer = await env.DB.prepare(
    'SELECT referrer_host, COUNT(DISTINCT session_id) AS sessions FROM events WHERE created_at >= ? AND referrer_host != "" GROUP BY referrer_host ORDER BY sessions DESC LIMIT 15'
  ).bind(since).all();

  // Speech-model A/B (phones try whisper-base against whisper-small). Rows carry the
  // arm as meta.model. json_valid() guards the extraction: meta is capped at 300
  // characters, so a long one can be cut mid-JSON, and json_extract on that throws.
  // Sessions that forced a model through ?model= (meta.forced) are left out.
  const byModel = await env.DB.prepare(
    'SELECT model, device, step, COUNT(DISTINCT session_id) AS sessions FROM (' +
    '  SELECT step, session_id, device,' +
    '    CASE WHEN json_valid(meta) THEN json_extract(meta, \'$.model\') END AS model,' +
    '    CASE WHEN json_valid(meta) THEN json_extract(meta, \'$.forced\') END AS forced' +
    '  FROM events WHERE created_at >= ?' +
    ') WHERE model IS NOT NULL AND forced IS NULL GROUP BY model, device, step'
  ).bind(since).all();

  return {
    json: {
      days,
      byStep: byStep.results ?? [],
      byDevice: byDevice.results ?? [],
      byReferrer: byReferrer.results ?? [],
      byModel: byModel.results ?? []
    },
    rowsRead: [byStep, byDevice, byReferrer, byModel].reduce((n, r) => n + (r.meta?.rows_read ?? 0), 0)
  };
}
