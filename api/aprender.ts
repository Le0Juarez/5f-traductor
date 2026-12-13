// /api/aprender — memoria de traducciones para el agente del motor.
//
// POST (sólo la propia app): al exportar un video con subtítulos en español e inglés, la app
//   manda los pares de frases. Se guardan en un depósito PRIVADO de Vercel Blob (nunca en el
//   repositorio, que es público): pueden ser testimonios personales.
// GET (sólo el agente de GitHub): devuelve todos los pares guardados. Se identifica con el
//   token OIDC de GitHub Actions de este repositorio: no hay ninguna clave que copiar.

import { put, list, get } from '@vercel/blob';
import { createRemoteJWKSet, jwtVerify } from 'jose';

export const config = { maxDuration: 60 };

const REPO = 'Le0Juarez/5f-traductor';
const AUD = 'yeshua-aprender';
const GITHUB_ISSUER = 'https://token.actions.githubusercontent.com';
const JWKS = createRemoteJWKSet(new URL(`${GITHUB_ISSUER}/.well-known/jwks`));
const MAX_PARES = 4000;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

function fromOurApp(req: Request): boolean {
  const site = req.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  return !!origin && !!host && new URL(origin).host === host;
}

export async function POST(req: Request): Promise<Response> {
  if (!fromOurApp(req)) return json({ error: 'forbidden' }, 403);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
  const pares = Array.isArray(body?.pares) ? body.pares : null;
  if (!pares || !pares.length || pares.length > MAX_PARES) return json({ error: `pares: de 1 a ${MAX_PARES}` }, 400);
  const limpios: [string, string][] = [];
  for (const p of pares) {
    if (!Array.isArray(p) || p.length !== 2) continue;
    const es = String(p[0]).replace(/\s+/g, ' ').trim().slice(0, 400);
    const en = String(p[1]).replace(/\s+/g, ' ').trim().slice(0, 400);
    if (es && en && es !== en) limpios.push([es, en]);
  }
  if (!limpios.length) return json({ error: 'sin pares válidos' }, 400);
  const dia = new Date().toISOString().slice(0, 10);
  const id = typeof body?.id === 'string' && /^[a-z0-9]{6,20}$/.test(body.id) ? body.id : null;
  // Con id, el mismo video se guarda siempre en el mismo archivo: la última corrección pisa a la anterior.
  await put(id ? `aprender/v/${id}.json` : `aprender/${dia}/video.json`, JSON.stringify({ fecha: new Date().toISOString(), pares: limpios }), {
    access: 'private', contentType: 'application/json', addRandomSuffix: !id, allowOverwrite: !!id
  });
  return json({ ok: true, guardados: limpios.length });
}

export async function GET(req: Request): Promise<Response> {
  const auth = req.headers.get('authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'falta el token del agente' }, 401);
  try {
    const { payload } = await jwtVerify(token, JWKS, { issuer: GITHUB_ISSUER, audience: AUD });
    if (payload.repository !== REPO) return json({ error: 'repositorio no autorizado' }, 403);
  } catch {
    return json({ error: 'token inválido' }, 401);
  }
  const pares: [string, string][] = [];
  let videos = 0;
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: 'aprender/', cursor, limit: 1000 });
    for (const b of page.blobs) {
      const r = await get(b.pathname, { access: 'private' });
      if (!r) continue;
      const data = JSON.parse(await new Response(r.stream).text());
      if (Array.isArray(data?.pares)) { pares.push(...data.pares); videos++; }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  const vistos = new Set<string>();
  const unicos = pares.filter(p => { const k = p.join('\t'); if (vistos.has(k)) return false; vistos.add(k); return true; });
  return json({ videos, pares: unicos });
}
