// POST /api/permalink — store a style permalink and return short ID.
// Body: { payload: string }   (LZ-String-encoded style)
// Returns: { id: string, url: string }

interface Env {
  DB: D1Database;
}

function generateId(): string {
  // 8-char base36 — ~3 trillion combinations, collision-resistant for our scale
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 8);
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body = await request.json() as { payload?: string };
    if (!body.payload || typeof body.payload !== 'string') {
      return new Response(JSON.stringify({ error: 'payload required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (body.payload.length > 4096) {
      return new Response(JSON.stringify({ error: 'payload too large' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    let id = generateId();
    // Retry on collision (extremely rare)
    for (let i = 0; i < 3; i++) {
      const exists = await env.DB.prepare('SELECT 1 FROM permalinks WHERE id = ?').bind(id).first();
      if (!exists) break;
      id = generateId();
    }

    await env.DB.prepare('INSERT INTO permalinks (id, payload) VALUES (?, ?)').bind(id, body.payload).run();

    return new Response(JSON.stringify({ id, url: `/s/${id}` }), {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: 'server error', message: err?.message }), {
      status: 500,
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
