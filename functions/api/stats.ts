// POST /api/stats — anonymous burn-event tracker for /trends page.
// Body: { font: string, color: string, animation: string, duration_seconds: number }
// Country derived from CF-IPCountry header. No IP, no user identifier stored.

import { sameOrigin, clientKey, withinRateLimit } from '../_lib/guard';
import { cachedJson } from '../_lib/edgecache';

interface Env {
  DB: D1Database;
  /** Test seam: seconds the cached counter counts as fresh. Unset in production. */
  STATS_FRESH_SECONDS?: string;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    // This table feeds the public "N videos burned" counter, so an unauthenticated
    // write is an unauthenticated way to inflate our own social proof. Reject
    // anything that didn't come from our pages, and cap bursts per IP.
    if (!sameOrigin(request)) {
      return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
    }
    if (!(await withinRateLimit(env, await clientKey(request), 'burn', 30))) {
      return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
    }

    const body = await request.json() as {
      font?: string;
      color?: string;
      animation?: string;
      duration_seconds?: number;
      encode_path?: string;
      preset?: string;
    };

    const font = String(body.font || '').slice(0, 64);
    const color = String(body.color || '').slice(0, 16);
    const animation = String(body.animation || 'none').slice(0, 32);
    const duration = Number.isFinite(body.duration_seconds) ? Math.min(Math.max(0, Number(body.duration_seconds)), 86400) : 0;
    const country = (request.headers.get('CF-IPCountry') || 'XX').slice(0, 3);
    const encodePath = String(body.encode_path || '').slice(0, 16);
    const preset = String(body.preset || '').slice(0, 64);

    await env.DB.prepare(
      'INSERT INTO stats (font, color, animation, country, duration_seconds, encode_path, preset) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).bind(font, color, animation, country, duration, encodePath, preset).run();

    return new Response(JSON.stringify({ ok: true }), {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });
  } catch {
    // Never leak details, never block the user's burn flow
    return new Response(JSON.stringify({ ok: false }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};

// GET /api/stats — aggregate burn counts for the landing-page social-proof counter.
// Returns only totals, no per-event data.
//
// This ran on every landing-page view and scanned the whole table twice, about 1,700 rows
// a call and roughly a million rows a day — a fifth of the free D1 allowance for the whole
// Cloudflare account, which went over its limit on 2026-10-21. Two changes:
//   1. The answer is kept at the edge for an hour (see _lib/edgecache.ts). A counter that
//      is up to an hour old is as good as a live one for social proof, and when D1 is
//      down the last good numbers are shown instead of a zero.
//   2. The total is the highest row id instead of COUNT(*): one row read instead of every
//      row. It equals the count because `stats` only ever has rows inserted, never
//      deleted (nothing in the code deletes from it). If rows were ever removed by hand,
//      the total would read slightly high.
export const onRequestGet: PagesFunction<Env> = ({ request, env, waitUntil }) =>
  cachedJson({
    key: `${new URL(request.url).origin}/api/stats`,
    freshSeconds: Number(env.STATS_FRESH_SECONDS) || 3600,
    cacheControl: 'public, max-age=600',
    cors: true,
    waitUntil,
    compute: async () => {
      const weekAgo = Math.floor(Date.now() / 1000) - 7 * 86400;
      const total = await env.DB.prepare('SELECT MAX(event_id) AS c FROM stats').all<{ c: number | null }>();
      const week = await env.DB.prepare('SELECT COUNT(*) AS c FROM stats WHERE created_at >= ?')
        .bind(weekAgo).all<{ c: number }>();
      return {
        json: { total: total.results?.[0]?.c ?? 0, last7days: week.results?.[0]?.c ?? 0 },
        rowsRead: (total.meta?.rows_read ?? 0) + (week.meta?.rows_read ?? 0)
      };
    },
    fallback: () => ({ total: 0, last7days: 0 })
  });

export const onRequestOptions: PagesFunction<Env> = () => {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
};
