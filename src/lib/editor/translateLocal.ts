// Traducción gratis y en el dispositivo: el traductor incorporado de Chrome/Edge (API
// Translator, Chrome 138+ de escritorio) más el Motor Biblia propio (bibleEngine.ts), que
// reconoce citas de versículos y traduce solo donde Chrome no puede. Nada sale del equipo.
// Después de traducir se aplica el glosario cristiano (glossary.ts).

import type { CaptionLine } from './captionCleanup';
import { applyGlossary } from './glossary';
import { loadBibleEngine, translateText, translateWithVerses, type BibleEngine } from './bibleEngine';

declare global {
  // eslint-disable-next-line no-var
  var Translator: {
    availability(o: { sourceLanguage: string; targetLanguage: string }): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>;
    create(o: {
      sourceLanguage: string;
      targetLanguage: string;
      monitor?: (m: EventTarget) => void;
    }): Promise<{ translate(text: string): Promise<string>; destroy?: () => void }>;
  } | undefined;
}

export function localTranslatorSupported(): boolean {
  return typeof self !== 'undefined' && 'Translator' in self;
}

export interface LocalTranslateProgress {
  /** download = paquete de idioma de Chrome · biblia = descarga del Motor Biblia */
  stage: 'download' | 'biblia' | 'translate' | 'ia';
  /** 0–1 */
  fraction: number;
}

/** Motor elegido: auto = Chrome si está (mejor para charla) + Motor Biblia para citas;
 *  biblia = sólo el Motor Biblia (sin internet, cualquier dispositivo). */
export type TranslateEngine = 'ia' | 'auto' | 'biblia';

export interface TranslateInfo {
  engine: 'ia' | 'chrome+biblia' | 'biblia' | 'chrome';
  /** Si se pidió la IA y no respondió, por qué se usó el traductor local. */
  iaFallback?: string;
  /** líneas en las que se reconoció un versículo y se usó el texto paralelo */
  verses: { line: number; ref: string }[];
}
let lastInfo: TranslateInfo | null = null;
export function lastTranslateInfo(): TranslateInfo | null { return lastInfo; }

async function chromeTranslator(source: 'es' | 'en', target: 'es' | 'en', onProgress?: (p: LocalTranslateProgress) => void) {
  const T = self.Translator;
  if (!T) return null;
  const opts = { sourceLanguage: source, targetLanguage: target };
  const avail = await T.availability(opts);
  if (avail === 'unavailable') return null;
  return T.create({
    ...opts,
    monitor(m) {
      m.addEventListener('downloadprogress', (e: any) => onProgress?.({ stage: 'download', fraction: Number(e.loaded) || 0 }));
    }
  });
}

/**
 * Traduce cada línea manteniendo los tiempos. Llamar desde un clic: la primera vez Chrome
 * descarga el paquete de idioma y eso exige un gesto del usuario.
 *
 * Con el Motor Biblia (bibleEngine.ts): si una línea cita un versículo se usa el texto de
 * la otra Biblia (RV1909 ↔ KJV); lo demás lo traduce Chrome o, donde Chrome no tiene
 * traductor (tablets, celulares, Firefox, Safari), el propio Motor Biblia, sin internet.
 */
// ── IA (Claude por el AI Gateway de Vercel, /api/translate) ─────────
const IA_BATCH = 60;
const IA_PARALLEL = 3;

async function iaTranslateAll(texts: string[], source: 'es' | 'en', target: 'es' | 'en',
  onProgress?: (p: LocalTranslateProgress) => void, signal?: { cancelled?: boolean }): Promise<string[]> {
  const out: (string | null)[] = new Array(texts.length).fill(null);
  const batches: number[] = [];
  for (let i = 0; i < texts.length; i += IA_BATCH) batches.push(i);
  let done = 0;
  const run = async (from: number) => {
    const slice = texts.slice(from, from + IA_BATCH);
    const context = texts.slice(Math.max(0, from - 5), from);
    let lastErr = '';
    for (let attempt = 0; attempt < 3; attempt++) {
      if (signal?.cancelled) throw new Error('Traducción cancelada.');
      try {
        const r = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lines: slice, source, target, context })
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data?.error || `HTTP ${r.status}`);
        (data.lines as (string | null)[]).forEach((t, k) => { out[from + k] = t; });
        done += slice.length;
        onProgress?.({ stage: 'ia', fraction: done / texts.length });
        return;
      } catch (e: any) {
        lastErr = e?.message || String(e);
        if (/HTTP 4|forbidden|idiomas|lines:/.test(lastErr)) break;
        await new Promise(res => setTimeout(res, 1200 * (attempt + 1)));
      }
    }
    throw new Error(lastErr);
  };
  const queue = [...batches];
  await Promise.all(Array.from({ length: Math.min(IA_PARALLEL, queue.length) }, async () => {
    while (queue.length) await run(queue.shift()!);
  }));
  return out.map((t, i) => t ?? '');
}

export async function translateLines(
  lines: CaptionLine[],
  source: 'es' | 'en',
  target: 'es' | 'en',
  onProgress?: (p: LocalTranslateProgress) => void,
  signal?: { cancelled?: boolean },
  engine: TranslateEngine = 'auto'
): Promise<CaptionLine[]> {
  // 1. Motor Biblia (5 MB, una sola vez; después queda en la caché del navegador).
  let bible: BibleEngine | null = null;
  try {
    bible = await loadBibleEngine(p => onProgress?.({ stage: 'biblia', fraction: p.loaded / p.total }));
  } catch (e) {
    if (engine === 'biblia') throw e;
    console.warn('[Yeshua] Motor Biblia no disponible, sigo sólo con Chrome:', e);
  }
  // 2. IA (máxima calidad): todo el texto por tandas; las citas igual salen exactas del Motor Biblia.
  let iaFallback: string | undefined;
  if (engine === 'ia') {
    const texts = lines.map(l => l.text.replace(/\s*\n\s*/g, ' ').trim());
    try {
      const ia = await iaTranslateAll(texts, source, target, onProgress, signal);
      const blanks = ia.filter((t, i) => texts[i] && !t).length;
      if (blanks > texts.length * 0.2) throw new Error(`la IA dejó ${blanks} líneas sin traducir`);
      const info: TranslateInfo = { engine: 'ia', verses: [] };
      const out: CaptionLine[] = [];
      for (let i = 0; i < lines.length; i++) {
        let tr = ia[i];
        if (texts[i] && bible) {
          const r = await translateWithVerses(bible, texts[i], source, target, async t => (t === texts[i] && ia[i]) ? ia[i] : translateText(bible!, t, source, target));
          tr = r.text;
          if (r.verse) info.verses.push({ line: i, ref: r.verse.ref });
        } else if (texts[i] && !tr && bible) {
          tr = translateText(bible, texts[i], source, target);
        }
        out.push({ start: lines[i].start, end: lines[i].end, text: tr });
      }
      lastInfo = info;
      return out;
    } catch (e: any) {
      if (signal?.cancelled) throw e;
      iaFallback = e?.message || String(e);
      console.warn('[Yeshua] IA no disponible, uso el traductor local:', e);
    }
  }
  // 3. Traductor de Chrome, si hay y si no se pidió sólo el Motor Biblia.
  let translator: Awaited<ReturnType<typeof chromeTranslator>> = null;
  if (engine === 'auto' || engine === 'ia') {
    try { translator = await chromeTranslator(source, target, onProgress); } catch (e) { console.warn('[Yeshua] Traductor de Chrome no disponible:', e); }
  }
  if (!translator && !bible) {
    throw new Error('No pude preparar ningún traductor: revisá la conexión para descargar el Motor Biblia (sólo la primera vez), o usá "Traducir con ChatGPT/Claude".');
  }
  const base = async (text: string): Promise<string> => {
    if (translator) return applyGlossary(await translator.translate(text), target);
    return translateText(bible!, text, source, target);
  };

  const info: TranslateInfo = { engine: translator && bible ? 'chrome+biblia' : translator ? 'chrome' : 'biblia', verses: [], ...(iaFallback ? { iaFallback } : {}) };
  const out: CaptionLine[] = [];
  try {
    for (let i = 0; i < lines.length; i++) {
      if (signal?.cancelled) throw new Error('Traducción cancelada.');
      const l = lines[i];
      const text = l.text.replace(/\s*\n\s*/g, ' ').trim();
      let tr = '';
      if (text) {
        if (bible) {
          const r = await translateWithVerses(bible, text, source, target, base);
          tr = r.text;
          if (r.verse) info.verses.push({ line: i, ref: r.verse.ref });
        } else {
          tr = await base(text);
        }
      }
      out.push({ start: l.start, end: l.end, text: tr });
      onProgress?.({ stage: 'translate', fraction: (i + 1) / lines.length });
      // Que la página respire en textos largos (el motor corre en este hilo).
      if (i % 25 === 24) await new Promise(r => setTimeout(r, 0));
    }
  } finally {
    translator?.destroy?.();
  }
  lastInfo = info;
  return out;
}
