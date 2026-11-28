// Edge cache for read-heavy, D1-backed JSON endpoints.
//
// Why this exists: the Cloudflare account's free D1 tier allows 5 million rows read per
// day for ALL databases on the account together. On 2026-10-21 the account went over it
// (9bench alone read 7.8 M rows in 24 h) and every D1 query on the account failed until
// 00:00 UTC, BurnSub's included. BurnSub's own share was about 1.0 M rows a day, almost
// all of it GET /api/stats scanning the whole `stats` table twice per page view.
//
// How it works: an answer that was computed successfully is stored in the data centre's
// Cache API for a day and served as-is while it is "fresh" (minutes to an hour, chosen
// per endpoint). When it has gone stale, the next request recomputes it. If that fails
// (D1 down, daily limit hit), the stale copy is served instead of an error or a made-up
// zero. Failures are never stored, so a bad moment cannot linger after D1 recovers.
//
// Limits worth knowing:
//   - The Cache API is per data centre, not global. With little traffic spread over many
//     centres, a short freshness window saves little; make the query itself cheap too.
//   - It does nothing on *.pages.dev hostnames (production is on burnsub.com), so preview
//     deployments always compute.
//   - Cache problems are swallowed on purpose: the endpoint must still answer.
//
// Underscore-prefixed folders are not routed by Pages, so this is a plain module.

export interface Computed {
  json: unknown;
  /** Rows D1 reports as read for this computation (sum of `meta.rows_read`). */
  rowsRead: number;
}

export interface CachedJsonOptions {
  /** Cache key: a URL on our own origin, normalised by the caller (e.g. query params clamped). */
  key: string;
  /** Seconds a stored answer counts as fresh. */
  freshSeconds: number;
  /** Cache-Control sent to the visitor. Independent of how long the edge keeps the answer. */
  cacheControl: string;
  /** Add `Access-Control-Allow-Origin: *`. */
  cors?: boolean;
  /** Pretty-print the JSON with this indent (for endpoints people open by hand). */
  space?: number;
  compute: () => Promise<Computed>;
  /** Body to send when nothing is stored and computing failed. Never cached. */
  fallback: (error: unknown) => unknown;
  waitUntil: (promise: Promise<unknown>) => void;
}

const STORE_SECONDS = 86400;
const STALE_BROWSER_CACHE = 'public, max-age=60';

export async function cachedJson(o: CachedJsonOptions): Promise<Response> {
  const cache = (caches as unknown as { default: Cache }).default;
  const key = new Request(o.key, { method: 'GET' });

  // X-Cache says what happened (hit | miss | refreshed | stale | error); X-Rows-Read is
  // what the computation cost D1, 0 when it was served from the cache.
  const reply = (body: string, state: string, rows: number, cacheControl = o.cacheControl): Response =>
    new Response(body, {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': cacheControl,
        'X-Cache': state,
        'X-Rows-Read': String(rows),
        ...(o.cors ? { 'Access-Control-Allow-Origin': '*' } : {})
      }
    });

  let stale: string | null = null;
  try {
    const hit = await cache.match(key);
    if (hit) {
      const body = await hit.text();
      const generatedAt = Number(hit.headers.get('X-Generated-At') || 0);
      const age = Math.floor(Date.now() / 1000) - generatedAt;
      if (age >= 0 && age < o.freshSeconds) return reply(body, 'hit', 0);
      stale = body;
    }
  } catch {
    /* a cache problem must never break the endpoint */
  }

  try {
    const { json, rowsRead } = await o.compute();
    const body = JSON.stringify(json, null, o.space);
    try {
      o.waitUntil(
        cache
          .put(
            key,
            new Response(body, {
              headers: {
                'Content-Type': 'application/json',
                'Cache-Control': `public, max-age=${STORE_SECONDS}`,
                'X-Generated-At': String(Math.floor(Date.now() / 1000))
              }
            })
          )
          .catch(() => {})
      );
    } catch {
      /* storing is best-effort */
    }
    return reply(body, stale === null ? 'miss' : 'refreshed', rowsRead);
  } catch (e) {
    // Stale numbers beat an error page, and beat a zero that looks like a real answer.
    // The short browser lifetime makes the visitor ask again soon.
    if (stale !== null) return reply(stale, 'stale', 0, STALE_BROWSER_CACHE);
    return new Response(JSON.stringify(o.fallback(e), null, o.space), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'X-Cache': 'error',
        ...(o.cors ? { 'Access-Control-Allow-Origin': '*' } : {})
      }
    });
  }
}
