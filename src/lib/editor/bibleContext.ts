// Paquete de contexto bíblico/iglesia para Whisper.
//
// 1. Un "prompt" (texto previo) que se le da a Whisper antes de cada bloque de 30 s: el
//    modelo lo toma como lo que se dijo justo antes y prefiere ese vocabulario y esa
//    ortografía ("Espíritu Santo", "unción", "Efesios", "Jehová"). Es la misma técnica
//    que el initial_prompt de OpenAI; transformers.js no la trae, así que se arma a mano
//    con los tokens <|startofprev|> … <|startoftranscript|> <|es|> <|transcribe|>.
// 2. Correcciones después de transcribir: nombres de libros mal escritos, citas
//    ("Juan 3 16" → "Juan 3:16"), términos de iglesia.
// 3. Un filtro: en silencio Whisper a veces "repite" el prompt; esas líneas se descartan.
//
// `?biblectx=0` en la URL lo apaga (para comparar antes/después).

import { BOOKS, fold, rewriteReferences } from './bibleBooks';

/** Vocabulario que más falla en cultos (va en el prompt). Corto a propósito: el prompt le
 *  quita lugar a la transcripción (Whisper tiene 448 tokens por bloque) y uno largo hace
 *  que el modelo lo repita en los silencios. Los 66 libros se corrigen después. */
const PROMPT_ES =
  'Prédica y ministración en la iglesia con la Apóstol Kathryn Krick y el Profeta GeorDavie. Gloria a Dios, aleluya. Alabemos al Señor, alabanza y adoración. Jesús, Cristo, Espíritu Santo, Jehová, Yeshúa. ' +
  'Esta unción poderosa, ungidos, avivamiento, liberación, echar fuera demonios en el nombre de Jesús, santidad, arrepentimiento, gracia, ' +
  'misericordia, la sangre de Cristo, la Palabra, profecía, el llamado, el Reino de Dios. ' +
  'Génesis, Éxodo, Salmos, Proverbios, Isaías, Mateo, Marcos, Lucas, Juan, Hechos, Romanos, Corintios, Gálatas, ' +
  'Efesios, Filipenses, Hebreos, Santiago, Pedro, Apocalipsis.';

const PROMPT_EN =
  'Preaching and ministry at church with Apostle Kathryn Krick and Prophet GeorDavie. Glory to God, hallelujah. Praise the Lord, praise and worship. Jesus, Christ, the Holy Spirit, the Lord, Yeshua. ' +
  "This powerful anointing, anointed, revival, deliverance, casting out demons in Jesus' name, holiness, repentance, grace, mercy, " +
  'the blood of Jesus, the Word, prophecy, the calling, the Kingdom of God. ' +
  'Genesis, Exodus, Psalms, Proverbs, Isaiah, Matthew, Mark, Luke, John, Acts, Romans, Corinthians, Galatians, ' +
  'Ephesians, Philippians, Hebrews, James, Peter, Revelation.';

export function bibleContextEnabled(): boolean {
  try { return new URLSearchParams(location.search).get('biblectx') !== '0'; } catch { return true; }
}

/** Texto previo para Whisper en ese idioma, o null si no hay paquete para él. */
export function whisperPromptText(language: string): string | null {
  if (!bibleContextEnabled()) return null;
  if (language === 'es') return PROMPT_ES;
  if (language === 'en') return PROMPT_EN;
  return null;
}

/** Máximo de tokens de prompt: Whisper usa la mitad de su contexto (224) como tope; con
 *  menos queda más lugar para el habla rápida de una prédica. */
const MAX_PROMPT_TOKENS = 160;

/**
 * Convierte `promptText` (si viene en las opciones) en `decoder_input_ids` para el
 * pipeline de transformers.js. Se llama donde vive el modelo (página o worker), porque
 * hacen falta su tokenizador y su generation_config. Si algo falla, devuelve las opciones
 * sin prompt: la transcripción sigue igual que antes.
 */
export function withWhisperPrompt(transcriber: any, opts: Record<string, any>): Record<string, any> {
  const { promptText, ...rest } = opts;
  // Una sola pasada (max_new_tokens) devuelve la secuencia con el prefijo incluido y el
  // texto del prompt se colaría en los subtítulos: ahí no se usa.
  if (!promptText || rest.max_new_tokens != null) return rest;
  try {
    const tok = transcriber.tokenizer;
    const model = transcriber.model;
    const prev = tok.convert_tokens_to_ids?.(['<|startofprev|>'])?.[0] ?? tok.model?.tokens_to_ids?.get?.('<|startofprev|>');
    if (prev == null || typeof model?._retrieve_init_tokens !== 'function') return rest;
    const init: number[] = model._retrieve_init_tokens({
      ...model.generation_config,
      language: rest.language,
      task: rest.task ?? 'transcribe',
      return_timestamps: rest.return_timestamps !== false,
    });
    let ids: number[] = tok.encode(' ' + String(promptText).trim(), { add_special_tokens: false }).map(Number);
    if (ids.length > MAX_PROMPT_TOKENS) ids = ids.slice(-MAX_PROMPT_TOKENS);
    return { ...rest, decoder_input_ids: [Number(prev), ...ids, ...init.map(Number)] };
  } catch (e) {
    console.warn('[Yeshua] Contexto bíblico para Whisper no disponible:', e);
    return rest;
  }
}

// ── Correcciones después de transcribir ──────────────────────────────

type Rule = [RegExp, string];
const w = (s: string, flags = 'gi') => new RegExp(`(?<![\\p{L}])${s}(?![\\p{L}])`, flags + 'u');

/** Lo que Whisper suele escribir mal en una prédica en español. */
const ASR_ES: Rule[] = [
  // Profeta GeorDavie (así se escribe): se oye George David, Geor Davi, Jorge Davi, Yordavi.
  [w('geor ?dav(?:i|ie|y|e)|yor ?dav(?:i|ie|y)|(?<=(?:profeta|prophet|padre espiritual|spiritual father) )(?:george|jorge|yorch|geor) ?dav(?:id|i|ie|y|e)'), 'GeorDavie'],
  // Apóstol Kathryn Krick: Whisper la escribe Catherine/Katherine/Kathrin Crick/Krik/Kric.
  [w('(?:c|k)ath?(?:e|a)?r(?:i|y)n(?:e)? (?:c|k)ri(?:c|k|ck)k?'), 'Kathryn Krick'],
  [w('ap[oó]stol(?= Kathryn Krick)'), 'Apóstol'],
  [w('administraci[oó]n(?= (?:de|del|en|y) (?:liberaci[oó]n|sanidad|esp[ií]ritu))'), 'ministración'],
  [w('esp[ií]ritu santo'), 'Espíritu Santo'],
  [w('jehov[aá]'), 'Jehová'],
  [w('yesh[uú]a'), 'Yeshúa'],
  [w('aleluia|aleluyah|haleluya'), 'aleluya'],
  [w('jes[uú]s'), 'Jesús'],
  [w('cristo'), 'Cristo'],
  [w('getseman[ií]'), 'Getsemaní'],
  [w('g[oó]lgota'), 'Gólgota'],
  [w('pentecost[eé]s'), 'Pentecostés'],
  [w('sion'), 'Sion'],
  [w('unsi[oó]n|uncion'), 'unción'],
  // "unción" mal oída: fusión, función, canción (antes de poderosa/del Espíritu), estunción
  [w('(?:fusi[oó]n|funci[oó]n|canci[oó]n|un si[oó]n)(?= (?:poderosa|del esp[ií]ritu|del se[ñn]or|de dios|mayor|que porta))'), 'unción'],
  [w('la fusi[oó]n'), 'la unción'],
  [w('estunci[oó]n|esta funci[oó]n(?= poderosa)'), 'esta unción'],
  // "alabar" mal oída: a la bemos, ala vemos, a la banza, a la bar
  [w('a la bemos|ala vemos|a la vemos(?= al se[ñn]or)|alab[eé]mos'), 'alabemos'],
  [w('a la banza|ala banza'), 'alabanza'],
  [w('a la bar(?= al se[ñn]or| a dios| su nombre)'), 'alabar'],
  [w('a la bado sea'), 'alabado sea'],
  [w('a vivamiento|abivamiento'), 'avivamiento'],
  [w('arrepentimento'), 'arrepentimiento'],
  [w('la palabra de dios'), 'la Palabra de Dios'],
  [w('el reino de dios'), 'el Reino de Dios'],
  [w('padre nuestro'), 'Padre nuestro'],
  [w('(?<=(?:al|del|el|oh|mi|gracias,?) )se[ñn]or'), 'Señor'],
  [w('se[ñn]or(?= jes[uú]s)'), 'Señor'],
  [w('dios'), 'Dios'],
];

const ASR_EN: Rule[] = [
  // Profeta GeorDavie (así se escribe): se oye George David, Geor Davi, Jorge Davi, Yordavi.
  [w('geor ?dav(?:i|ie|y|e)|yor ?dav(?:i|ie|y)|(?<=(?:profeta|prophet|padre espiritual|spiritual father) )(?:george|jorge|yorch|geor) ?dav(?:id|i|ie|y|e)'), 'GeorDavie'],
  // Apóstol Kathryn Krick: Whisper la escribe Catherine/Katherine/Kathrin Crick/Krik/Kric.
  [w('(?:c|k)ath?(?:e|a)?r(?:i|y)n(?:e)? (?:c|k)ri(?:c|k|ck)k?'), 'Kathryn Krick'],
  [w('apostle(?= Kathryn Krick)'), 'Apostle'],
  [w('holy spirit'), 'Holy Spirit'],
  [w('holy ghost'), 'Holy Ghost'],
  [w('jehovah'), 'Jehovah'],
  [w('yeshua'), 'Yeshua'],
  [w('halleluyah|hallelujah|alleluia'), 'hallelujah'],
  [w('jesus'), 'Jesus'],
  [w('christ'), 'Christ'],
  [w('gethsemane'), 'Gethsemane'],
  [w('golgotha'), 'Golgotha'],
  [w('pentecost'), 'Pentecost'],
  [w('the word of god'), 'the Word of God'],
  [w('kingdom of god'), 'Kingdom of God'],
  [w('god'), 'God'],
];

/** Nombres de libros con ortografía corregida ("efesios" → "Efesios", "genesis" → "Génesis")
 *  sólo cuando van seguidos de un número: así "hechos" o "números" sueltos no se tocan. */
function bookCasing(text: string, lang: 'es' | 'en'): string {
  let out = text;
  for (const bk of BOOKS) {
    const name = lang === 'es' ? bk.es : bk.en;
    if (/^\d/.test(name)) continue; // "1 Juan" lo maneja rewriteReferences
    const plain = fold(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = plain.replace(/[aeiou]/g, ch => `[${ch}${{ a: 'á', e: 'é', i: 'í', o: 'ó', u: 'úü' }[ch as 'a']}]`);
    out = out.replace(new RegExp(`(?<![\\p{L}])${pattern}(?=\\s+\\d)`, 'giu'), name);
  }
  return out;
}

/** Arregla una línea recién transcripta. */
export function fixTranscript(text: string, lang: string): string {
  if (lang !== 'es' && lang !== 'en') return text;
  let out = text;
  for (const [re, rep] of lang === 'es' ? ASR_ES : ASR_EN) out = out.replace(re, rep);
  out = bookCasing(out, lang);
  out = rewriteReferences(out, lang, lang);
  return out;
}

const normForCompare = (s: string) => fold(s).replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();

/** ¿La línea es un pedazo del prompt? (Whisper lo "repite" en silencios o música.) */
export function isPromptEcho(text: string, promptText: string | null): boolean {
  if (!promptText) return false;
  const t = normForCompare(text);
  if (t.split(' ').length < 3) return false;
  return normForCompare(promptText).includes(t);
}

/** Aplica las correcciones a todas las líneas y quita los ecos del prompt. */
export function cleanBibleTranscript<T extends { text: string }>(lines: T[], lang: string): T[] {
  const prompt = whisperPromptText(lang);
  const out: T[] = [];
  for (const l of lines) {
    if (isPromptEcho(l.text, prompt)) continue;
    const fixed = fixTranscript(l.text, lang);
    // Si cambió el texto, los tiempos por palabra ya no corresponden: se conservan sólo
    // si la cantidad de palabras no cambió.
    const words = (l as any).words;
    if (fixed === l.text || !Array.isArray(words)) { out.push({ ...l, text: fixed }); continue; }
    const parts = fixed.trim().split(/\s+/);
    if (parts.length === words.length) {
      out.push({ ...l, text: fixed, words: words.map((wd: any, i: number) => ({ ...wd, text: parts[i] })) });
    } else {
      const { words: _drop, ...rest } = l as any;
      out.push({ ...rest, text: fixed });
    }
  }
  return out;
}
