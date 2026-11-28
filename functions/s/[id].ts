// GET /s/[id] — Cloudflare Function that resolves a permalink to the editor with pre-loaded style.
// Looks up the encoded payload in D1, returns 302 → /?s=<payload>#tool

interface Env {
  DB: D1Database;
}

const NOT_FOUND_HTML = (id: string) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width" />
<meta name="robots" content="noindex" />
<title>Style not found — BurnSub</title>
<style>
  body { font-family: system-ui, sans-serif; background: #0B1120; color: #E2E8F0; margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 2rem; text-align: center; }
  h1 { font-size: 1.75rem; margin: 0 0 .75rem; color: #fff; }
  p { color: #94a3b8; max-width: 28rem; margin: 0 auto 1.5rem; }
  code { background: #1e293b; color: #fb923c; padding: 0.15rem 0.4rem; border-radius: 0.25rem; font-family: ui-monospace, monospace; }
  a { display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.75rem 1.5rem; background: linear-gradient(135deg, #F97316, #EF4444); color: white; border-radius: 0.5rem; text-decoration: none; font-weight: 600; }
</style>
</head>
<body>
  <div>
    <div style="font-size: 3rem; margin-bottom: 1rem;">🔥</div>
    <h1>Style not found</h1>
    <p>Permalink <code>/s/${id}</code> doesn't exist or has expired. Maybe a typo?</p>
    <a href="/">Open BurnSub</a>
  </div>
</body>
</html>`;

export const onRequestGet: PagesFunction<Env> = async ({ params, env, waitUntil }) => {
  const id = params.id as string;
  if (!id || !/^[a-z0-9]{4,12}$/i.test(id)) {
    return new Response(NOT_FOUND_HTML(id || '?'), {
      status: 404,
      headers: { 'Content-Type': 'text/html' }
    });
  }

  const row = await env.DB.prepare('SELECT payload FROM permalinks WHERE id = ?').bind(id).first<{ payload: string }>();
  if (!row) {
    return new Response(NOT_FOUND_HTML(id), {
      status: 404,
      headers: { 'Content-Type': 'text/html' }
    });
  }

  // Increment the hit counter without delaying the redirect. It must be handed to
  // waitUntil: a bare un-awaited promise may be cancelled once the response is sent,
  // and on 2026-11-27 a real visit to /s/4w582f6g was observed not to count.
  waitUntil(env.DB.prepare('UPDATE permalinks SET hits = hits + 1 WHERE id = ?').bind(id).run().catch(() => {}));

  return new Response(null, {
    status: 302,
    headers: {
      Location: `/?s=${row.payload}#tool`,
      'Cache-Control': 'private, max-age=300'
    }
  });
};
