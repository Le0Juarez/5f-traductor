// Traducción gratis y en el dispositivo: el traductor incorporado de Chrome/Edge (API
// Translator, Chrome 138+ de escritorio) más el Motor Biblia propio (bibleEngine.ts), que
// reconoce citas de versículos y traduce solo donde Chrome no puede. Nada sale del equipo.
// Después de traducir se aplica el glosario cristiano (glossary.ts).

import { neuralTranslator } from './neuralTranslate';
import type { CaptionLine } from './captionCleanup';
import { applyGlossary } from './glossary';
import { loadBibleEngine, translateText, translateWithVerses, type BibleEngine } from './bibleEngine';

// Only join nearby fragments with a grammatical link. Preserve separate cues
// for speakers, pauses, complete sentences and references containing numbers.
function linked(a:CaptionLine,b:CaptionLine,source:'es'|'en'){
  const left=a.text.trim(), right=b.text.trim();
  if(!left || !right || b.start<a.end || b.start-a.end>.35 || b.end-a.start>8 ||
    a.end-a.start<.6 || b.end-b.start<.6 || left.length+right.length>145 ||
    /[.!?…:;¿¡\d\n]|^[-–—]/u.test(left) || /^[-–—]|[\d\n:¿¡]|[.!?…]\s+\S/u.test(right) ||
    !/^\p{Ll}/u.test(right) || left.split(/\s+/).length<2 || right.split(/\s+/).length<2)return false;
  return source==='es'
    ? /(?:^|\s)(que|de|en|para|con|por|y|la|el|los|las|un|una|a)$/i.test(left) || /^(porque|aunque|pero|cuando|que|para que)\s/i.test(right)
    : /(?:^|\s)(the|a|an|to|of|in|with|that|and|for|was|were|have|has|will|can)$/i.test(left) || /^(because|although|but|when|that|so that)\s/i.test(right);
}

// Prefer clause boundaries near the original split. Fall back to separate
// translations if the result is too short or cannot fit both captions.
function divideTranslation(result:string,a:string,b:string,target:'es'|'en'){
  const words=result.trim().split(/\s+/);
  const n=a.length+b.length;
  if(words.length<4 || result.length<n*.42 || result.length>n*2.1)return;
  const connector=target==='es'?/^(que|porque|aunque|pero|cuando|y)$/i:/^(that|because|although|but|when|and)$/i;
  let best=Infinity, pair:string[]|undefined;
  for(let i=2;i<=words.length-2;i++){
    const left=words.slice(0,i).join(' '), right=words.slice(i).join(' ');
    const distance=Math.abs(left.length/result.length-a.length/n);
    if(distance>.19 || left.length>90 || right.length>90)continue;
    const score=distance-(/[,;:]$/.test(left)||connector.test(words[i]) ? 0.14 : 0);
    if(score<best){best=score;pair=[left,right]}
  }
  return pair;
}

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
  stage: 'download' | 'biblia' | 'neural' | 'translate';
  /** 0–1 */
  fraction: number;
}

/** Motor elegido: auto = Chrome si está (mejor para charla) + Motor Biblia para citas;
 *  biblia = sólo el Motor Biblia (sin internet, cualquier dispositivo). */
export type TranslateEngine = 'auto' | 'biblia';

export interface TranslateInfo {
  engine: 'neural+biblia' | 'neural' | 'chrome+biblia' | 'biblia' | 'chrome';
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
export async function translateLines(
  lines: CaptionLine[],
  source: 'es' | 'en',
  target: 'es' | 'en',
  onProgress?: (p: LocalTranslateProgress) => void,
  signal?: { cancelled?: boolean },
  engine: TranslateEngine = 'auto',
  replaceVerses = true
): Promise<CaptionLine[]> {
  // Traductor neuronal (Opus-MT, el más preciso medido); si no carga, el de Chrome.
  let neural: ((s: string) => Promise<string>) | null = null;
  let translator: Awaited<ReturnType<typeof chromeTranslator>> = null;
  if (engine === 'auto') {
    try { neural = await neuralTranslator(source, target, f => onProgress?.({ stage: 'neural', fraction: f })); }
    catch (e) { console.warn('[Yeshua] Traductor neuronal no disponible:', e); }
    if (!neural) {
      try { translator = await chromeTranslator(source, target, onProgress); } catch (e) { console.warn('[Yeshua] Traductor de Chrome no disponible:', e); }
    }
  }
  // Automatic captions do not replace verses. Avoid materializing the fallback
  // phrase tables and both verse indexes beside the neural model in that case.
  let bible: BibleEngine | null = null;
  if (replaceVerses || (!neural && !translator)) {
    try {
      bible = await loadBibleEngine(p => onProgress?.({ stage: 'biblia', fraction: p.loaded / p.total }));
    } catch (e) {
      if (engine === 'biblia') throw e;
      console.warn('Motor Biblia no disponible', e);
    }
  }
  if (!neural && !translator && !bible) {
    throw new Error('No pude preparar ningún traductor: revisá la conexión para descargar el Motor Biblia (sólo la primera vez), o usá "Traducir con ChatGPT/Claude".');
  }
  const translateOne = async (text: string): Promise<string> => {
    if (neural) return neural(text);
    if (translator) return applyGlossary(await translator.translate(text), target);
    return translateText(bible!, text, source, target);
  };

  // Per job only. Match case and punctuation exactly, keep separate cue timings.
  const recent = new Map<string,string>();
  const base = async (text:string) => {
    const hit=recent.get(text);
    if(hit!==undefined)return hit;
    const result=await translateOne(text);
    if(result && text.length<=512){
      if(recent.size>=256)recent.delete(recent.keys().next().value!);
      recent.set(text,result);
    }
    return result;
  };

  const info: TranslateInfo = { engine: neural ? (bible ? 'neural+biblia' : 'neural') : translator && bible ? 'chrome+biblia' : translator ? 'chrome' : 'biblia', verses: [] };
  const out: CaptionLine[] = [];
  try {
    for (let i = 0; i < lines.length; i++) {
      if (signal?.cancelled) throw new Error('Traducción cancelada.');
      const l = lines[i];
      const text = l.text.replace(/\s*\n\s*/g, ' ').trim();
      const next=lines[i+1];
      if(!replaceVerses && (neural || translator) && next && linked(l,next,source)){
        const tail=next.text.trim();
        const joined=await base(text+' '+tail);
        if(signal?.cancelled)throw Error('Traducción cancelada.');
        const pair=divideTranslation(joined,text,tail,target);
        if(pair){
          out.push({start:l.start,end:l.end,text:pair[0]}, {start:next.start,end:next.end,text:pair[1]});
          i++;
          onProgress?.({stage:'translate',fraction:(i+1)/lines.length});
          if(i%25<2)await new Promise(r=>setTimeout(r,0));
          continue;
        }
      }
      let tr = '';
      if (text) {
        if (bible && replaceVerses) {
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
