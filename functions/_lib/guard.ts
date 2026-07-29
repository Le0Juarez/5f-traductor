// Shared write-guard for the D1-backed API routes.
//
// Everything here is best-effort, cheap and fail-open: telemetry must never block a
// user's burn. The goal is to stop casual abuse (a curl loop inflating the public
// burn counter), not to withstand a determined attacker.
//
// Underscore-prefixed directories are not routed by Cloudflare Pages, so this file
// is a plain module rather than an endpoint.

const ALLOWED_HOSTS = ['burnsub.com', 'www.burnsub.com', 'localhost', '127.0.0.1'];

/** True when the request plausibly came from our own pages. */
export function sameOrigin(request: Request): boolean {
  const raw = request.headers.get('Origin') || request.headers.get('Referer');
  if (!raw) return false; // browsers always send one of these on a fetch POST
  try {
    const host = new URL(raw).hostname;
    return ALLOWED_HOSTS.includes(host) || host.endsWith('.burnsub.pages.dev');
  } catch {
    return false;
  }
}

/** Stable, non-reversible bucket key for an IP. Never stored alongside event rows. */
export async function clientKey(request: Request): Promise<string> {
  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
  const data = new TextEncoder().encode('burnsub-rl:' + ip);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest).slice(0, 8)].map(b => b.toString(16).padStart(2, '0')).join('');
}

interface RateEnv { DB: D1Database }

/**
 * Fixed-window counter in D1. One read + one write per call, which is fine at this
 * site's volume. Returns true when the request is within budget.
 * Fails open: a DB problem must not break the endpoint.
 */
export async function withinRateLimit(
  env: RateEnv,
  key: string,
  bucket: string,
  maxPerWindow: number,
  windowSeconds = 3600
): Promise<boolean> {
  try {
    const windowStart = Math.floor(Date.now() / 1000 / windowSeconds) * windowSeconds;
    const id = `${bucket}:${key}:${windowStart}`;
    const row = await env.DB.prepare('SELECT n FROM rate_limits WHERE id = ?').bind(id).first<{ n: number }>();
    const n = row?.n ?? 0;
    if (n >= maxPerWindow) return false;
    await env.DB.prepare(
      'INSERT INTO rate_limits (id, n, created_at) VALUES (?, 1, unixepoch()) ' +
      'ON CONFLICT(id) DO UPDATE SET n = n + 1'
    ).bind(id).run();
    return true;
  } catch {
    return true;
  }
}

/** Uniform rejection that still looks like success to the client. */
export function silentOk(): Response {
  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'Content-Type': 'application/json' }
  });
}
