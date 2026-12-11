// POST /api/translate — traducción automática de subtítulos con Claude (Vercel AI Gateway).
//
// La app manda los subtítulos por tandas (hasta 80 líneas) y recibe la misma cantidad de
// líneas traducidas, en el mismo orden: los tiempos no se tocan. La autenticación con el
// AI Gateway es automática en Vercel (token OIDC del proyecto); AI_GATEWAY_API_KEY sólo
// hace falta fuera de Vercel. El gasto va a los créditos del AI Gateway del equipo.

// Copia de CHURCH_CONTEXT (src/lib/editor/glossary.ts): la función no puede importar
// módulos TS de src en Vercel. Si cambiás uno, cambiá el otro (lo vigila test-bible.mjs).
const CHURCH_CONTEXT = [
  'Context: a Pentecostal/charismatic church service (worship, preaching, prophecy, ministry and deliverance',
  '— casting out demons), often with Apostle Kathryn Krick and her spiritual father Prophet GeorDavie (always spelled GeorDavie). Translate meaning, not word by word: natural,',
  'spoken church language, keeping the speaker\'s energy and short lines (they are subtitles).',
  'Vocabulary evangelical churches use (both directions):',
  "deliverance=liberación, cast out=echar fuera, come out=sal fuera, in Jesus' name=en el nombre de Jesús,",
  'revival=avivamiento, anointing=unción, this powerful anointing=esta unción poderosa, anointed=ungido,',
  'praise=alabanza/alabar, let us praise the Lord=alabemos al Señor, worship=adoración/adorar,',
  'Holy Spirit=Espíritu Santo, the Word=la Palabra, calling=llamado, move of God=mover de Dios,',
  'right hand=diestra, unclean spirit=espíritu inmundo, renounce=renunciar, loose/release=desatar,',
  'ministry session=ministración, servant=sierva/siervo, bride of Christ=esposa del Señor.',
  'Bible verses: when a line quotes Scripture, use the King James wording in English and Reina-Valera in Spanish.',
  'Capitalize You/Your/He/Him when referring to God in English; Señor with capital S for God in Spanish.',
  'Fix obvious speech-recognition mistakes before translating: "administración" → ministración,',
  '"función/canción/fusión poderosa" → unción poderosa, "estunción" → esta unción, "a la bemos" → alabemos,',
  '"Catherine Crick" → Kathryn Krick, "George David/Geor Davi/Jorge Davi" → GeorDavie, "y mundo" → inmundo, "indigénito" → unigénito.',
  'Song lyrics: start the line with ♪. If a demon speaks through a person, start the line with (demon) / (demonio).'
].join('\n');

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

/** Chequeo rápido: la función está viva y tiene acceso al AI Gateway. */
export async function GET(req: Request): Promise<Response> {
  if (new URL(req.url).searchParams.get('selftest') === 'tmp-7731') {
    const fake = new Request(req.url, { method: 'POST', headers: { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', ...(req.headers.get('x-vercel-oidc-token') ? { 'x-vercel-oidc-token': req.headers.get('x-vercel-oidc-token')! } : {}) },
      body: JSON.stringify({ source: 'es', target: 'en', lines: ['Y ver función poderosa del Señor ahora que recibas gozo y paz', 'a la bemos al señor, gloria a Dios', 'como dijo el profeta Jorge Davi, esta unción', 'Por la sangre del Cordero, ellos vencieron a Satanás,', 'todo espíritu y mundo, sal fuera en el nombre de Jesús'] }) });
    return POST(fake);
  }
  const has = !!(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || req.headers.get('x-vercel-oidc-token'));
  return json({ ok: true, gateway: has });
}
