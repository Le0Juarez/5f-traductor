// POST /api/stats — anonymous burn-event tracker for /trends page.
// Body: { font: string, color: string, animation: string, duration_seconds: number }
// Country derived from CF-IPCountry header. No IP, no user identifier stored.

interface Env {
  DB: D1Database;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body = await request.json() as {
      font?: string;
      color?: string;
      animation?: string;
      duration_seconds?: number;
    };

    const font = String(body.font || '').slice(0, 64);
    const color = String(body.color || '').slice(0, 16);
    const animation = String(body.animation || 'none').slice(0, 32);
    const duration = Number.isFinite(body.duration_seconds) ? Math.min(Math.max(0, Number(body.duration_seconds)), 86400) : 0;
    const country = (request.headers.get('CF-IPCountry') || 'XX').slice(0, 3);

    await env.DB.prepare(
      'INSERT INTO stats (font, color, animation, country, duration_seconds) VALUES (?, ?, ?, ?, ?)'
    ).bind(font, color, animation, country, duration).run();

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
export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    const weekAgo = Math.floor(Date.now() / 1000) - 7 * 86400;
    const total = await env.DB.prepare('SELECT COUNT(*) AS c FROM stats').first<{ c: number }>();
    const week = await env.DB.prepare('SELECT COUNT(*) AS c FROM stats WHERE created_at >= ?')
      .bind(weekAgo).first<{ c: number }>();
    return new Response(JSON.stringify({ total: total?.c ?? 0, last7days: week?.c ?? 0 }), {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=300'
      }
    });
  } catch {
    return new Response(JSON.stringify({ total: 0, last7days: 0 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
};

export const onRequestOptions: PagesFunction<Env> = () => {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
};
