// Traductor neuronal gratis que corre en el navegador (Opus-MT de Helsinki-NLP vía
// Transformers.js, ~75 MB por idioma, se baja una vez y queda en caché). En la prédica de
// prueba saca ES→EN 74 y EN→ES 71 (el Motor Biblia solo: 68 y 68). Los versículos los sigue
// poniendo el Motor Biblia y las palabras de iglesia las corrige glossary.ts.
import { pipeline, env, type TranslationPipeline } from '@huggingface/transformers';
import { applyGlossary, porOraciones, sinVoseo } from './glossary';

env.useBrowserCache = true;
env.allowLocalModels = false;
env.allowRemoteModels = true;

const cache = new Map<string, Promise<TranslationPipeline>>();

export function loadNeural(src: 'es' | 'en', tgt: 'es' | 'en', onProgress?: (fraction: number) => void): Promise<TranslationPipeline> {
  const key = `${src}-${tgt}`;
  if (!cache.has(key)) {
    const files = new Map<string, { loaded: number; total: number }>();
    const p = pipeline('translation', `Xenova/opus-mt-${key}`, {
      dtype: 'q8',
      device: 'wasm', // probado en Chromium: sin esto no crea la sesión
      // Avoid TransposeDQWeightsForMatMulNBits on quantized shared weights in ORT Web.
      ...(typeof window !== 'undefined' || typeof self !== 'undefined' ? { session_options: { graphOptimizationLevel: 'basic' as const } } : {}),
      progress_callback: (e: any) => {
        if (e.status !== 'progress' || !e.total) return;
        files.set(e.file, { loaded: e.loaded, total: e.total });
        let l = 0, t = 0;
        for (const f of files.values()) { l += f.loaded; t += f.total; }
        onProgress?.(t ? l / t : 0);
      },
    }) as Promise<TranslationPipeline>;
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return cache.get(key)!;
}

export async function neuralTranslator(src: 'es' | 'en', tgt: 'es' | 'en', onProgress?: (fraction: number) => void) {
  const t = await loadNeural(src, tgt, onProgress);
  const una = async (text: string): Promise<string> => {
    const out = await t(text, { max_new_tokens: 256 } as any) as any;
    return out[0].translation_text;
  };
  return async (text: string): Promise<string> =>
    applyGlossary(await porOraciones(src === 'es' ? sinVoseo(text) : text, una), tgt);
}
