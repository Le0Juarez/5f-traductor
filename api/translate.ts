// POST /api/translate — traducción automática de subtítulos con Claude (Vercel AI Gateway).
//
// La app manda los subtítulos por tandas (hasta 80 líneas) y recibe la misma cantidad de
// líneas traducidas, en el mismo orden: los tiempos no se tocan. La autenticación con el
// AI Gateway es automática en Vercel (token OIDC del proyecto); AI_GATEWAY_API_KEY sólo
// hace falta fuera de Vercel. El gasto va a los créditos del AI Gateway del equipo.

import { CHURCH_CONTEXT } from '../src/lib/editor/glossary';

export const config = { maxDuration: 60 };

const GATEWAY = 'https://ai-gateway.vercel.sh/v1/chat/completions';
const MODELS = ['anthropic/claude-sonnet-5.5', 'anthropic/claude-haiku-5.5'];
const MAX_LINES = 80;
const MAX_CHARS = 24_000;
const LANG: Record<string, string> = { es: 'Spanish (Latin American, neutral)', en: 'English (American)' };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

/** Sólo la propia app: el navegador pone Sec-Fetch-Site y una página no lo puede falsificar. */
function fromOurApp(req: Request): boolean {
  const site = req.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  return !!origin && !!host && new URL(origin).host === host;
}

function parseNumbered(text: string, count: number): (string | null)[] {
  const out: (string | null)[] = new Array(count).fill(null);
  for (const raw of text.replace(/```[a-z]*\n?/gi, '').split('\n')) {
    const m = raw.match(/^\s*(?:[-*]\s*)?(\d{1,4})\s*[.):\-–]\s?(.*)$/);
    if (!m) continue;
    const n = parseInt(m[1], 10) - 1;
    if (n >= 0 && n < count && out[n] === null) out[n] = m[2].trim();
  }
  return out;
}

export async function POST(req: Request): Promise<Response> {
  if (!fromOurApp(req)) return json({ error: 'forbidden' }, 403);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
  const lines: unknown = body?.lines;
  const source = String(body?.source || 'es');
  const target = String(body?.target || 'en');
  const context: string[] = Array.isArray(body?.context) ? body.context.slice(-6).map((s: unknown) => String(s).slice(0, 400)) : [];
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > MAX_LINES || !lines.every(l => typeof l === 'string')) {
    return json({ error: `lines: de 1 a ${MAX_LINES} textos` }, 400);
  }
  if ((lines as string[]).join('\n').length > MAX_CHARS) return json({ error: 'demasiado texto en una tanda' }, 413);
  if (!LANG[source] || !LANG[target] || source === target) return json({ error: 'idiomas: es ↔ en' }, 400);

  const token = process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || req.headers.get('x-vercel-oidc-token');
  if (!token) return json({ error: 'El servidor no tiene acceso al AI Gateway.' }, 503);

  const system = [
    `You translate church-service subtitles from ${LANG[source]} into ${LANG[target]}.`,
    'You receive numbered lines. Answer ONLY with the same numbers, one translated line per number,',
    'in the same order, nothing else: no notes, no quotes, no blank numbers. Never merge or split lines:',
    'if a line is a fragment of a sentence, translate just that fragment so it reads well next to its neighbours.',
    CHURCH_CONTEXT
  ].join('\n');
  const user = [
    context.length ? `Previous lines (context only, do not translate):\n${context.join('\n')}\n` : '',
    'Lines to translate:',
    (lines as string[]).map((l, i) => `${i + 1}. ${l.replace(/\s*\n\s*/g, ' ').trim() || '—'}`).join('\n')
  ].join('\n');

  let lastErr = '';
  for (const model of MODELS) {
    try {
      const r = await fetch(GATEWAY, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_tokens: 8000,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }]
        })
      });
      if (!r.ok) { lastErr = `${model}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`; continue; }
      const data: any = await r.json();
      const text: string = data?.choices?.[0]?.message?.content ?? '';
      const out = parseNumbered(text, lines.length);
      const missing = out.filter(x => x === null).length;
      if (missing > Math.max(2, lines.length * 0.1)) { lastErr = `${model}: faltan ${missing} líneas`; continue; }
      return json({ lines: out, model });
    } catch (e: any) {
      lastErr = `${model}: ${e?.message || e}`;
    }
  }
  console.error('[translate]', lastErr);
  return json({ error: 'No se pudo traducir con la IA', detail: lastErr }, 502);
}
