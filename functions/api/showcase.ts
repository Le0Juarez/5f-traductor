// /api/showcase
// POST  → submit a style + sample text + optional handle.  Returns { id }.
// GET   → list approved entries (most recent 60).

import { sameOrigin, clientKey, withinRateLimit } from '../_lib/guard';

interface Env {
  DB: D1Database;
}

function generateId(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 8);
}

function sanitize(s: any, maxLen: number): string {
  if (typeof s !== 'string') return '';
  return s.replace(/[<>]/g, '').slice(0, maxLen).trim();
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    // A handle plus 80 characters of free text landing straight on a public page was
    // a one-liner to abuse. Same-origin + a per-IP cap, and entries now wait for review.
    if (!sameOrigin(request)) {
      return new Response(JSON.stringify({ error: 'forbidden' }), {
        status: 403, headers: { 'Content-Type': 'application/json' }
      });
    }
    if (!(await withinRateLimit(env, await clientKey(request), 'showcase', 5))) {
      return new Response(JSON.stringify({ error: 'too many submissions — try again later' }), {
        status: 429, headers: { 'Content-Type': 'application/json' }
      });
    }

    const body = await request.json() as {
      style_payload?: string;
      handle?: string;
      sample_text?: string;
      font?: string;
      color?: string;
    };
    const stylePayload = sanitize(body.style_payload, 4096);
    if (!stylePayload) {
      return new Response(JSON.stringify({ error: 'style_payload required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    const handle = sanitize(body.handle, 32);
    const sampleText = sanitize(body.sample_text, 80) || 'YOUR CAPTION HERE';
    const font = sanitize(body.font, 64);
    const color = sanitize(body.color, 16);

    const id = generateId();
    // approved = 0: submissions are held for review rather than published instantly.
    // Approve with: wrangler d1 execute burnsub-db --remote --command "UPDATE showcase SET approved=1 WHERE id='…'"
    await env.DB.prepare(
      'INSERT INTO showcase (id, style_id, clip_url, creator, caption_sample, approved) VALUES (?, ?, ?, ?, ?, 0)'
    ).bind(id, stylePayload, null, handle || null, sampleText).run();

    return new Response(JSON.stringify({ id, url: `/showcase/${id}`, pending: true }), {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: 'server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  try {
    const url = new URL(request.url);
    const limit = Math.min(60, Math.max(1, parseInt(url.searchParams.get('limit') || '60')));
    const rows = await env.DB.prepare(
      'SELECT id, style_id, creator, caption_sample, created_at FROM showcase WHERE approved = 1 ORDER BY created_at DESC LIMIT ?'
    ).bind(limit).all<{ id: string; style_id: string; creator: string | null; caption_sample: string; created_at: number }>();
    return new Response(JSON.stringify({ entries: rows.results || [] }), {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=60'
      }
    });
  } catch {
    return new Response(JSON.stringify({ entries: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};

export const onRequestOptions: PagesFunction<Env> = () => new Response(null, {
  headers: {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  }
});
