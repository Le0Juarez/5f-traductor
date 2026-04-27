// GET /api/permalink/[id] — fetch payload for a permalink ID. Increments hit counter.

interface Env {
  DB: D1Database;
}

export const onRequestGet: PagesFunction<Env> = async ({ params, env }) => {
  const id = params.id as string;
  if (!id || !/^[a-z0-9]{4,12}$/i.test(id)) {
    return new Response(JSON.stringify({ error: 'invalid id' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const row = await env.DB.prepare('SELECT payload FROM permalinks WHERE id = ?').bind(id).first<{ payload: string }>();
  if (!row) {
    return new Response(JSON.stringify({ error: 'not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // Increment hit counter (fire-and-forget, doesn't block response)
  env.DB.prepare('UPDATE permalinks SET hits = hits + 1 WHERE id = ?').bind(id).run().catch(() => {});

  return new Response(JSON.stringify({ id, payload: row.payload }), {
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=3600'
    }
  });
};
