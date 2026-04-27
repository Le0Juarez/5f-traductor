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

export const onRequestOptions: PagesFunction<Env> = () => {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
};
