// Traducción gratis y en el dispositivo con el traductor incorporado de Chrome/Edge
// (API Translator, Chrome 138+ de escritorio). Nada sale de la computadora del usuario.
// Después de traducir se aplica el glosario cristiano (glossary.ts).

import type { CaptionLine } from './captionCleanup';
import { applyGlossary } from './glossary';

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
  stage: 'download' | 'translate';
  /** 0–1 */
  fraction: number;
}

/**
 * Traduce cada línea manteniendo los tiempos. Llamar desde un clic: la primera vez Chrome
 * descarga el paquete de idioma y eso exige un gesto del usuario.
 */
export async function translateLines(
  lines: CaptionLine[],
  source: 'es' | 'en',
  target: 'es' | 'en',
  onProgress?: (p: LocalTranslateProgress) => void,
  signal?: { cancelled?: boolean }
): Promise<CaptionLine[]> {
  const T = self.Translator;
  if (!T) throw new Error('Este navegador no trae el traductor incorporado. Usá Chrome o Edge actualizado en una computadora, o el botón "Traducir con ChatGPT/Claude".');
  const opts = { sourceLanguage: source, targetLanguage: target };
  const avail = await T.availability(opts);
  if (avail === 'unavailable') throw new Error(`Chrome no puede traducir de ${source} a ${target} en este equipo.`);
  const translator = await T.create({
    ...opts,
    monitor(m) {
      m.addEventListener('downloadprogress', (e: any) => onProgress?.({ stage: 'download', fraction: Number(e.loaded) || 0 }));
    }
  });
  const out: CaptionLine[] = [];
  try {
    for (let i = 0; i < lines.length; i++) {
      if (signal?.cancelled) throw new Error('Traducción cancelada.');
      const l = lines[i];
      const text = l.text.replace(/\s*\n\s*/g, ' ').trim();
      const tr = text ? await translator.translate(text) : '';
      out.push({ start: l.start, end: l.end, text: applyGlossary(tr, target) });
      onProgress?.({ stage: 'translate', fraction: (i + 1) / lines.length });
    }
  } finally {
    translator.destroy?.();
  }
  return out;
}
