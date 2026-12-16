// Motor Biblia: traductor ES↔EN propio, entrenado con la Reina-Valera 1909 y la King James
// (scripts/build-bible-engine.mjs). Corre entero en el navegador, sin internet una vez
// descargado y en cualquier dispositivo (también en tablets y celulares Android, donde
// Chrome no trae su traductor incorporado).
//
// Hace dos cosas:
//   1. Citas: si una línea cita un versículo (o un pedazo), devuelve el texto paralelo
//      exacto de la otra Biblia. "Porque de tal manera amó Dios al mundo…" → "For God so
//      loved the world…". Esto se aplica también encima del traductor de Chrome.
//   2. Traducción general: decodificador estadístico por frases (tabla de frases +
//      bigramas, búsqueda en haz, orden monótono). Entiende muy bien el vocabulario
//      bíblico y de iglesia; con charla cotidiana es más literal que Chrome o un chatbot.

import { applyGlossary } from './glossary';
import { BOOKS, fold, findReferences, formatReference } from './bibleBooks';

type Lang = 'es' | 'en';
type Table = Record<string, [string, number][]>;
interface LM { total: number; uni: Record<string, number>; bi: Record<string, number> }
interface Motor {
  v: number;
  es2en: Table;
  en2es: Table;
  lex: { es2en: Table; en2es: Table };
  lm: { es: LM; en: LM };
  mayus: { es: Record<string, string>; en: Record<string, string> };
}

export interface BibleEngine {
  motor: Motor;
  verses: { es: string[]; en: string[] };
  /** Para cada versículo (índice global): [libro, capítulo, versículo] */
  refs: [number, number, number][];
  /** Índice de cada (libro, capítulo, versículo) → posición global */
  refIndex: Map<string, number>;
  index: Partial<Record<Lang, VerseIndex>>;
}

export interface LoadProgress { loaded: number; total: number }

let enginePromise: Promise<BibleEngine> | null = null;

const FILES = ['motor.json', 'rv1909.txt', 'kjv.txt', 'libros.json'];
/** Tamaño aproximado (comprimido) para la barra de progreso. */
export const ENGINE_DOWNLOAD_MB = 5.5;

export function loadBibleEngine(onProgress?: (p: LoadProgress) => void, base = '/biblia/'): Promise<BibleEngine> {
  if (enginePromise) return enginePromise;
  enginePromise = (async () => {
    let done = 0;
    const get = async (f: string) => {
      const r = await fetch(base + f);
      if (!r.ok) throw new Error(`No pude descargar el Motor Biblia (${f}: ${r.status}).`);
      const t = await r.text();
      onProgress?.({ loaded: ++done, total: FILES.length });
      return t;
    };
    const [motorTxt, esTxt, enTxt, librosTxt] = await Promise.all(FILES.map(get));
    return buildEngine(JSON.parse(motorTxt), esTxt, enTxt, JSON.parse(librosTxt));
  })();
  enginePromise.catch(() => { enginePromise = null; });
  return enginePromise;
}

/** Arma el motor con los datos ya cargados (lo usan los tests en Node). */
export function buildEngine(motor: Motor, esTxt: string, enTxt: string, libros: number[][]): BibleEngine {
  const es = esTxt.split('\n'), en = enTxt.split('\n');
  const refs: [number, number, number][] = [];
  const refIndex = new Map<string, number>();
  libros.forEach((chs, b) => chs.forEach((n, c) => {
    for (let v = 1; v <= n; v++) { refIndex.set(`${b}:${c + 1}:${v}`, refs.length); refs.push([b, c + 1, v]); }
  }));
  return { motor, verses: { es: es.slice(0, refs.length), en: en.slice(0, refs.length) }, refs, refIndex, index: {} };
}

// ── Texto ────────────────────────────────────────────────────────────

/** Misma tokenización que el entrenamiento. */
const WORD_RE = /[\p{L}\p{N}]+(?:'[\p{L}]+)?/gu;
const words = (s: string) => (s.toLowerCase().match(WORD_RE) || []);

/** Palabras con su posición en el texto original (para recortar versículos). */
function wordSpans(s: string): { w: string; start: number; end: number }[] {
  return [...s.matchAll(WORD_RE)].map(m => ({ w: m[0].toLowerCase(), start: m.index!, end: m.index! + m[0].length }));
}

// ── Modelo de lenguaje (bigramas, "stupid backoff") ──────────────────

function lmScore(lm: LM, prev: string, w: string): number {
  const b = lm.bi[prev + ' ' + w];
  const cp = lm.uni[prev];
  if (b && cp) return Math.log(b / cp);
  const u = lm.uni[w];
  // Palabra que la Biblia no tiene ("bigger", "tonight"): castigo fijo y moderado; si no,
  // el modelo preferiría siempre palabras bíblicas aunque digan otra cosa.
  if (!u) return -7;
  return Math.log(0.4) + Math.log(u / lm.total);
}

// ── Glosario de iglesia dentro del motor ─────────────────────────────
// Frases que la Biblia no trae (o trae con otra palabra) y que en un culto tienen una sola
// traducción correcta. Se prueban antes que la tabla aprendida.

const CHURCH: Record<'es2en' | 'en2es', Record<string, string>> = {
  es2en: {
    'hace flotar el hacha': 'makes the axe float',
    'hizo flotar el hacha': 'made the axe float', 'el hacha': 'the axe',
    'derribaba un árbol': 'was cutting down a tree', 'mientras uno': 'while one',
    'y aconteció que': 'and it came to pass that', 'flotar': 'float',
    'en el nombre de jesús': "in Jesus' name", 'en el nombre de jesucristo': "in the name of Jesus Christ",
    'espíritu santo': 'Holy Spirit', 'gloria a dios': 'glory to God', 'aleluya': 'hallelujah', 'amén': 'amen',
    'liberación': 'deliverance', 'ministración': 'ministry', 'unción': 'anointing', 'avivamiento': 'revival',
    'echar fuera': 'cast out', 'echa fuera': 'cast out', 'sal fuera': 'come out', 'sal': 'come out',
    'fuera': 'out', 'iglesia': 'church', 'pastor': 'pastor', 'pastora': 'pastor', 'hermanos': 'brothers',
    'hermanas': 'sisters', 'alabanza': 'praise', 'adoración': 'worship', 'culto': 'service', 'profeta': 'prophet',
    'profecía': 'prophecy', 'llamado': 'calling', 'sanidad': 'healing', 'milagro': 'miracle', 'milagros': 'miracles',
    'señor': 'Lord', 'dios': 'God', 'jesús': 'Jesus', 'cristo': 'Christ', 'jesucristo': 'Jesus Christ',
    'padre': 'Father', 'yeshúa': 'Yeshua', 'jehová': 'the Lord', 'gracias': 'thank you', 'hoy': 'today',
    'ahora': 'now', 'mucho': 'much', 'muy': 'very', 'porque': 'because', 'que': 'that', 'quiero': 'I want',
    'vamos a': "let's", 'vamos': "let's go", 'tenemos que': 'we have to', 'tienes que': 'you have to',
    'no hay': 'there is no', 'hay': 'there is', 'es': 'is', 'está': 'is', 'estás': 'you are', 'eres': 'you are',
    'soy': 'I am', 'estoy': 'I am', 'somos': 'we are', 'estamos': 'we are', 'libre': 'free', 'libres': 'free',
    'demonio': 'demon', 'demonios': 'demons', 'espíritu inmundo': 'unclean spirit', 'arrepiéntete': 'repent',
    // Habla de todos los días que la Biblia no trae (o trae con otro sentido)
    'quiere': 'wants', 'quieres': 'want', 'queremos': 'want', 'necesitas': 'you need', 'necesito': 'I need',
    'sanar': 'heal', 'sana': 'heals', 'levanta': 'lift up', 'levanten': 'lift up', 'alaba': 'praise',
    'alaben': 'praise', 'esta noche': 'tonight', 'esta mañana': 'this morning', 'mañana': 'tomorrow',
    'más grande que': 'bigger than', 'más fuerte que': 'stronger than', 'más que': 'more than',
    'recibir': 'receive', 'recibe': 'receive', 'cree': 'believe', 'creer': 'believe', 'juntos': 'together',
    'todos': 'everyone', 'familia': 'family', 'problema': 'problem', 'problemas': 'problems',
    'ahora mismo': 'right now', 'de verdad': 'really', 'tal vez': 'maybe', 'quizás': 'maybe',
    'leer': 'read', 'vamos a leer': "let's read", 'abran': 'open', 'biblia': 'Bible', 'biblias': 'Bibles',
    'hermano': 'brother', 'hermana': 'sister', 'amigo': 'friend', 'amigos': 'friends', 'trabajo': 'job',
    'dinero': 'money', 'enfermedad': 'sickness', 'depresión': 'depression', 'ansiedad': 'anxiety',
    'miedo': 'fear', 'olvidado': 'forgotten', 'se ha olvidado': 'has forgotten', 'tu vida': 'your life',
    'tu corazón': 'your heart', 'tu casa': 'your house', 'te ama': 'loves you', 'te amo': 'I love you',
    'mira': 'look', 'escucha': 'listen', 'ven': 'come', 'vengan': 'come', 'dale': 'come on',
    // Ministración: renuncias, desatar, echar fuera (formas que la Biblia no trae así)
    'renuncio': 'I renounce', 'renunciás': 'do you renounce', 'renuncias': 'do you renounce', 'renunciar': 'renounce',
    'renunciando': 'renouncing', 'renunciaste': 'you renounced', 'renunciá': 'renounce', 'renuncia': 'renounce',
    'quiero renunciar': 'I want to renounce', 'te desato': 'I loose you', 'desato': 'I loose', 'desatar': 'loose',
    'te libero': 'I set you free', 'libero': 'I release', 'te echo fuera': 'I cast you out', 'lo echo fuera': 'I cast it out',
    'echo fuera': 'I cast out', 'le ordeno': 'I command it', 'te ordeno': 'I command you', 'ordeno': 'I command',
    'cae ahora': 'falls now', 'caen ahora': 'fall now', 'caiga': 'fall', 'cae': 'falls', 'caen': 'fall',
    'a la cuenta de tres': 'on the count of three', 'uno': 'one', 'dos': 'two', 'tres': 'three',
    'retenerte': 'hold you back', 'atormentarte': 'torment you', 'pasaste': 'did you go through',
    'falsa identidad': 'false identity', 'falsas identidades': 'false identities', 'espíritu añadido': 'added spirit',
    'espíritus añadidos': 'added spirits', 'falta de perdón': 'unforgiveness', 'línea generacional': 'generational line',
    'maldición': 'curse', 'maldiciones': 'curses', 'brujería': 'witchcraft', 'pacto': 'covenant', 'pactos': 'covenants',
    'sos libre': 'you are free', 'sos': 'you are', 'vos': 'you', 'a vos': 'to you', 'en vos': 'in you', 'sobre vos': 'on you',
    'tenés': 'you have', 'querés': 'do you want', 'podés': 'you can', 'mirame': 'look at me',
    'nueva criatura': 'new creation', 'sangre del cordero': 'blood of the Lamb', 'la sangre de cristo': 'the blood of Christ',
    'gracias señor': 'thank You Lord', 'gracias, señor': 'thank You, Lord',
    // Alabanza y unción (todas las formas que se dicen en un culto)
    'alabar': 'praise', 'alabemos': "let's praise", 'alabemos al señor': "let's praise the Lord", 'vamos a alabar': "let's praise",
    'alabamos': 'we praise', 'alabo': 'I praise', 'alabando': 'praising', 'alabándolo': 'praising Him', 'alabanzas': 'praises',
    'alabado sea dios': 'praise God', 'alabado sea el señor': 'praise the Lord', 'alabado': 'praised', 'alabadle': 'praise Him',
    'alaben al señor': 'praise the Lord', 'adoremos': "let's worship", 'adorar': 'worship', 'adoramos': 'we worship', 'adorando': 'worshiping',
    'el profeta geordavie': 'Prophet GeorDavie', 'profeta geordavie': 'Prophet GeorDavie', 'geordavie': 'GeorDavie', 'kathryn krick': 'Kathryn Krick',
    'la unción': 'the anointing', 'esta unción': 'this anointing', 'unción poderosa': 'powerful anointing',
    'esta unción poderosa': 'this powerful anointing', 'unción del espíritu santo': 'anointing of the Holy Spirit',
    'ungido': 'anointed', 'ungida': 'anointed', 'ungidos': 'anointed', 'ungidas': 'anointed', 'ungir': 'anoint', 'unge': 'anoints',
    'un llamado': 'a calling', 'el llamado': 'the calling', 'gracia de dios': 'grace of God', 'presencia de dios': 'presence of God', 'esta': 'this', 'este': 'this',
  },
  en2es: {
    'makes the axe float': 'hace flotar el hacha', 'made the axe float': 'hizo flotar el hacha',
    'the axe': 'el hacha', 'cutting down a tree': 'derribando un árbol',
    'in the name of jesus': 'en el nombre de Jesús',
    'in the name of jesus christ': 'en el nombre de Jesucristo',
    "in jesus' name": 'en el nombre de Jesús', "in jesus name": 'en el nombre de Jesús',
    'holy spirit': 'Espíritu Santo', 'holy ghost': 'Espíritu Santo', 'glory to god': 'gloria a Dios',
    'hallelujah': 'aleluya', 'amen': 'amén', 'deliverance': 'liberación', 'ministry': 'ministración',
    'anointing': 'unción', 'revival': 'avivamiento',
    'prophet geordavie': 'el Profeta GeorDavie', 'geordavie': 'GeorDavie', 'kathryn krick': 'Kathryn Krick', 'apostle kathryn krick': 'la Apóstol Kathryn Krick',
    "let's praise": 'alabemos', "let's praise the lord": 'alabemos al Señor',
    'praise god': 'alabado sea Dios', 'we praise': 'alabamos', 'praising': 'alabando', 'praises': 'alabanzas',
    'praise and worship': 'alabanza y adoración', "let's worship": 'adoremos', 'worshiping': 'adorando',
    'the anointing': 'la unción', 'this anointing': 'esta unción', 'powerful anointing': 'unción poderosa',
    'anointed': 'ungido', 'anoint': 'ungir', 'anoints': 'unge', 'cast out': 'echar fuera', 'come out': 'sal fuera',
    'church': 'iglesia', 'pastor': 'pastor', 'worship': 'adoración', 'healing': 'sanidad',
    'calling': 'llamado', 'prophecy': 'profecía', 'miracle': 'milagro', 'miracles': 'milagros',
    'lord': 'Señor', 'god': 'Dios', 'jesus': 'Jesús', 'christ': 'Cristo', 'yeshua': 'Yeshúa',
    'demon': 'demonio', 'demons': 'demonios', 'thank you': 'gracias', 'today': 'hoy', 'now': 'ahora',
    'you are': 'eres', "you're": 'eres', 'i am': 'yo soy', "i'm": 'estoy', 'we are': 'somos', 'is': 'es',
    'free': 'libre', 'very': 'muy', 'because': 'porque', 'want': 'quiero', 'repent': 'arrepiéntete',
    'the lord': 'el Señor', 'wants': 'quiere', 'wants to': 'quiere', 'need': 'necesitas', 'heal': 'sanar',
    'lift': 'levanta', 'lift up': 'levanta', 'tonight': 'esta noche', 'this morning': 'esta mañana',
    'tomorrow': 'mañana', 'bigger than': 'más grande que', 'stronger than': 'más fuerte que',
    'bigger': 'más grande', 'receive': 'recibir', 'believe': 'cree', 'together': 'juntos', 'everyone': 'todos',
    'everybody': 'todos', 'family': 'familia', 'problem': 'problema', 'problems': 'problemas',
    'right now': 'ahora mismo', 'really': 'de verdad', 'maybe': 'tal vez', 'read': 'leer', "let's read": 'vamos a leer',
    "let's": 'vamos a', 'open': 'abran', 'bible': 'Biblia', 'brother': 'hermano', 'sister': 'hermana',
    'friend': 'amigo', 'friends': 'amigos', 'job': 'trabajo', 'money': 'dinero', 'sickness': 'enfermedad',
    'depression': 'depresión', 'anxiety': 'ansiedad', 'fear': 'miedo', 'forgotten': 'olvidado',
    'your life': 'tu vida', 'your heart': 'tu corazón', 'your house': 'tu casa', 'loves you': 'te ama',
    'i love you': 'te amo', 'look': 'mira', 'listen': 'escucha', 'come': 'ven', 'your': 'tu', 'you': 'tú',
    'grace': 'la gracia', 'sin': 'pecado', 'praise the lord': 'alaba al Señor', 'come out in': 'sal fuera en', 'praise': 'alaba', 'presence of god': 'presencia de Dios', 'this': 'este', 'hands': 'manos',
  },
};

// ── Decodificador ────────────────────────────────────────────────────

interface Hyp { score: number; last: string; out: string[] }
const KEY_TERMS: Record<Lang, Record<string, string[]>> = {
  es: { dios: ['god'], jesús: ['jesus'], jesus: ['jesus'], cristo: ['christ'], señor: ['lord'], espíritu: ['spirit'], santo: ['holy'] },
  en: { god: ['dios'], jesus: ['jesús'], christ: ['cristo','jesucristo'], lord: ['señor', 'jehová'], spirit: ['espíritu'], ghost: ['espíritu'], holy: ['santo', 'santa'] },
};
function keepsKeyTerms(srcWs: string[], tgtWs: string[], src: Lang): boolean {
  const lower = tgtWs.map(w => w.toLowerCase());
  for (const w of srcWs) {
    const need = KEY_TERMS[src][w];
    if (need && !need.some(n => lower.some(t => t.startsWith(n)))) return false;
  }
  return true;
}
const NEG: Record<Lang, Set<string>> = {
  es: new Set(['no', 'nunca', 'jamás', 'ni', 'nadie', 'nada', 'tampoco', 'ninguno', 'ninguna', 'sin']),
  en: new Set(['no', 'not', "n't", 'never', 'nor', 'neither', 'none', 'nothing', 'nobody', 'without', "don't", "doesn't", "didn't", "can't", "won't", 'cannot', "isn't", "aren't", "shall not", 'nay']),
};
// The trained model uses at most four words. Longer glossary phrases must
// still be reachable, without looking up longer phrases in the model.
const BEAM = 12;
const glossaryLimit = (table:Record<string,string>)=>Math.max(4,...Object.keys(table).map(s=>s.split(' ').length));
const limits={es2en:glossaryLimit(CHURCH.es2en),en2es:glossaryLimit(CHURCH.en2es)};
const W_TM = 1.0, W_LM = 0.45, W_WORD = 0.35, UNK = -7;

function options(eng: BibleEngine, dir: 'es2en' | 'en2es', src: string): [string, number][] | null {
  const church = CHURCH[dir][src];
  const learned = eng.motor[dir][src] ?? [];
  // El glosario gana, y más cuanto más larga la frase ("esta noche" antes que "esta" + "noche").
  if (church) { const n = src.split(' ').length; return [[church, 1.0 * n + 0.8 * (n - 1)], ...learned.filter(([t]) => t !== church.toLowerCase())]; }
  return learned.length ? learned : null;
}

/** Traduce una secuencia de palabras (sin signos) con búsqueda en haz monótona. */
function decodeWords(eng: BibleEngine, ws: string[], src: Lang, tgt: Lang): string[] {
  if (ws.length === 0) return [];
  const dir = src === 'es' ? 'es2en' : 'en2es';
  const lm = eng.motor.lm[tgt];
  const beams: Map<string, Hyp>[] = Array.from({ length: ws.length + 1 }, () => new Map());
  beams[0].set('<s>', { score: 0, last: '<s>', out: [] });
  for (let pos = 0; pos < ws.length; pos++) {
    const hyps = [...beams[pos].values()].sort((a, b) => b.score - a.score).slice(0, BEAM);
    if (hyps.length === 0) continue;
    for (let len = 1; len <= limits[dir] && pos + len <= ws.length; len++) {
      const srcPhrase = ws.slice(pos, pos + len).join(' ');
      if(len>4 && !CHURCH[dir][srcPhrase])continue;
      let opts = options(eng, dir, srcPhrase);
      if (opts && len === 1 && NEG[src].has(ws[pos])) opts = [[tgt === 'en' ? 'not' : 'no', 0], ...opts];
      if (!opts) {
        if (len > 1) continue;
        // Palabra desconocida (nombre propio, palabra moderna): pasa tal cual.
        opts = [[ws[pos], UNK]];
      }
      const srcNeg = ws.slice(pos, pos + len).some(w => NEG[src].has(w));
      for (const [tgtPhrase, logp] of opts) {
        const tw = tgtPhrase.split(' ').filter(Boolean);
        // Una negación nunca se pierde: "no se ha olvidado" no puede salir "has forgotten".
        if (srcNeg && !tw.some(w => NEG[tgt].has(w.toLowerCase()))) continue;
        // Tampoco se pierden Dios, Jesús, Cristo, Señor, Espíritu (frases aprendidas que los "tragan").
        if (!keepsKeyTerms(ws.slice(pos, pos + len), tw, src)) continue;
        for (const h of hyps) {
          let s = h.score + W_TM * logp + W_WORD * tw.length;
          let prev = h.last;
          for (const w of tw) { s += W_LM * lmScore(lm, prev.toLowerCase(), w.toLowerCase()); prev = w; }
          const key = prev.toLowerCase();
          const tgtBeam = beams[pos + len];
          const cur = tgtBeam.get(key);
          if (!cur || cur.score < s) tgtBeam.set(key, { score: s, last: prev, out: [...h.out, ...tw] });
        }
      }
    }
  }
  let best: Hyp | null = null;
  for (const h of beams[ws.length].values()) {
    const s = h.score + W_LM * lmScore(lm, h.last.toLowerCase(), '</s>');
    if (!best || s > best.score) best = { ...h, score: s };
  }
  return best?.out ?? ws;
}

// Inglés de la King James → inglés actual (sólo en traducción general; las citas exactas
// de versículos quedan como en la KJV, que es como se citan en las iglesias).
const MODERN_EN: [RegExp, string][] = [
  [/\bthou art\b/gi, 'you are'], [/\bye are\b/gi, 'you are'], [/\bthou hast\b/gi, 'you have'],
  [/\bthee\b/gi, 'you'], [/\bthou\b/gi, 'you'], [/\bye\b/gi, 'you'], [/\bthy\b/gi, 'your'], [/\bthine\b/gi, 'your'],
  [/\bhath\b/gi, 'has'], [/\bdoth\b/gi, 'does'], [/\bsaith\b/gi, 'says'], [/\bunto\b/gi, 'to'],
  [/\bshalt\b/gi, 'shall'], [/\bwilt\b/gi, 'will'], [/\bcanst\b/gi, 'can'], [/\bhast\b/gi, 'have'],
  [/\bart\b/gi, 'are'], [/\bbrethren\b/gi, 'brothers'], [/\bwherefore\b/gi, 'therefore'], [/\bspake\b/gi, 'spoke'],
  [/\bbegat\b/gi, 'fathered'], [/\bverily\b/gi, 'truly'], [/\bwhosoever\b/gi, 'whoever'], [/\bdevils\b/gi, 'demons'],
  [/\bgoeth\b/gi, 'goes'], [/\bcometh\b/gi, 'comes'], [/\bknoweth\b/gi, 'knows'], [/\bbelieveth\b/gi, 'believes'],
  [/\bloveth\b/gi, 'loves'], [/\bmaketh\b/gi, 'makes'], [/\bgiveth\b/gi, 'gives'], [/\bseeth\b/gi, 'sees'],
  [/\bsheweth\b/gi, 'shows'], [/\bshew\b/gi, 'show'], [/\b(\w{3,})eth\b/gi, '$1s'],
];
// "-eth" que no son verbos
// Orden de la negación después del decodificador monótono: "not has" → "has not".
const NEG_ORDER_EN: [RegExp, string][] = [
  [/\bnot (has|have|is|are|was|were|will|shall|can|could|would|should|did|does|do)\b/gi, '$1 not'],
  [/\bcan not\b/gi, 'cannot'],
];
const ETH_KEEP = /\b(nazareth|elizabeth|teeth|seth|japheth|beth|bethlehem|ashtoreth|tabeth|heth|kenneth)\b/i;

function modernizeEn(s: string): string {
  let out = s;
  for (const [re, rep] of NEG_ORDER_EN) out = out.replace(re, rep);
  for (const [re, rep] of MODERN_EN) {
    out = out.replace(re, (m, ...g) => {
      if (rep === '$1s' && ETH_KEEP.test(m)) return m;
      const r = rep.replace('$1', g[0] ?? '');
      return m[0] === m[0].toUpperCase() ? r[0].toUpperCase() + r.slice(1) : r;
    });
  }
  return out;
}

// Español de la RV1909 → español de una prédica actual (tuteo, "ustedes").
const MODERN_ES: [RegExp, string][] = [
  // "alabar/adorar a alguien" lleva "a": alabemos al Señor, no "alabemos el Señor"
  [/(?<![\p{L}])((?:alab|ador|bendig|exalt|glorific)\p{L}*) el Señor(?![\p{L}])/giu, '$1 al Señor'],
  [/(?<![\p{L}])vosotros(?![\p{L}])/giu, 'ustedes'], [/(?<![\p{L}])vosotras(?![\p{L}])/giu, 'ustedes'],
  [/(?<![\p{L}])vuestros(?![\p{L}])/giu, 'tus'], [/(?<![\p{L}])vuestras(?![\p{L}])/giu, 'tus'],
  [/(?<![\p{L}])vuestro(?![\p{L}])/giu, 'tu'], [/(?<![\p{L}])vuestra(?![\p{L}])/giu, 'tu'],
  [/(?<![\p{L}])crió(?![\p{L}])/giu, 'creó'],
  // "tu manos" → "tus manos" (el inglés no marca el plural en "your")
  [/(?<![\p{L}])tu (?=(?!dios\b|jes[uú]s\b)[\p{L}]{3,}[^\sáéíóú]*s(?![\p{L}]))/giu, 'tus '],
  [/(?<![\p{L}])(alaba|alaben|clama|clamen|sirve|sirvan|busca|busquen|bendice|bendigan) el Señor/giu, '$1 al Señor'],
  [/(?<![\p{L}])a el(?![\p{L}])/giu, 'al'], [/(?<![\p{L}])de el(?![\p{L}])/giu, 'del'],
];
function modernizeEs(s: string): string {
  let out = s;
  for (const [re, rep] of MODERN_ES) {
    out = out.replace(re, (m, ...g) => {
      const r = rep.replace('$1', typeof g[0] === 'string' ? g[0] : '');
      return m[0] === m[0].toUpperCase() ? r[0].toUpperCase() + r.slice(1) : r;
    });
  }
  return out;
}

function recase(eng: BibleEngine, ws: string[], tgt: Lang): string[] {
  const caps = eng.motor.mayus[tgt];
  return ws.map(w => (w === 'i' && tgt === 'en' ? 'I' : caps[w] ?? w));
}

/** Traducción general de un texto (sin buscar citas). Respeta signos y citas "Juan 3:16". */
export function translateText(eng: BibleEngine, text: string, src: Lang, tgt: Lang): string {
  if (src === tgt) return text;
  // 1. Citas bíblicas: se traducen aparte y quedan fijas.
  const refs = findReferences(text, src);
  const pieces: { text: string; ref?: string }[] = [];
  let last = 0;
  for (const r of refs) {
    pieces.push({ text: text.slice(last, r.index) });
    pieces.push({ text: '', ref: formatReference(r, tgt) });
    last = r.index + r.length;
  }
  pieces.push({ text: text.slice(last) });

  // 2. Cada pedazo se corta en los signos de puntuación y se traduce por segmentos.
  let out = '';
  for (const p of pieces) {
    if (p.ref) { out += (out && !/\s$/.test(out) ? ' ' : '') + p.ref; continue; }
    for (const seg of p.text.split(/([.,;:!?¿¡"“”«»()—–…-]+)/)) {
      if (!seg) continue;
      if (!/[\p{L}\p{N}]/u.test(seg)) {
        // Los signos de apertura del español no existen en inglés.
        const punct = tgt === 'en' ? seg.replace(/[¿¡]/g, '') : seg;
        out += punct.trim() ? (/^[¿¡"“«(]/.test(punct) ? ' ' + punct : punct) : '';
        continue;
      }
      const tokens=words(seg);
      const dir=src==='es'?'es2en':'en2es';
      const phrase=tokens.length>4 && tokens.length<=limits[dir] ? CHURCH[dir][tokens.join(' ')] : null;
      const ws = phrase ? phrase.split(' ') : decodeWords(eng, tokens, src, tgt);
      const txt = recase(eng, ws, tgt).join(' ');
      out += (out && !/[\s(¿¡"“«]$/.test(out) ? ' ' : '') + txt;
    }
  }
  out = out.replace(/\s+([.,;:!?])/g, '$1').replace(/\s+/g, ' ').trim();
  if (tgt === 'en') out = modernizeEn(out);
  else out = modernizeEs(out);
  // ¿…? y ¡…! en español si la frase original era pregunta/exclamación.
  if (tgt === 'es') {
    if (/\?\s*$/.test(out) && !/^¿/.test(out)) out = '¿' + out;
    if (/!\s*$/.test(out) && !/^¡/.test(out)) out = '¡' + out;
  }
  out = out.charAt(0).toUpperCase() + out.slice(1);
  return applyGlossary(out, tgt);
}

// ── Citas de versículos ──────────────────────────────────────────────

interface VerseIndex {
  /** Palabras sin acentos de cada versículo */
  toks: string[][];
  /** palabra → versículos donde aparece (sólo palabras no demasiado comunes) */
  inv: Map<string, number[]>;
  df: Map<string, number>;
}

const MAX_DF = 2500;

function verseIndex(eng: BibleEngine, lang: Lang): VerseIndex {
  const cached = eng.index[lang];
  if (cached) return cached;
  const toks = eng.verses[lang].map(v => words(fold(v)));
  const inv = new Map<string, number[]>();
  toks.forEach((ws, i) => {
    for (const w of new Set(ws)) {
      let arr = inv.get(w);
      if (!arr) inv.set(w, (arr = []));
      arr.push(i);
    }
  });
  const df = new Map<string, number>();
  for (const [w, arr] of inv) { df.set(w, arr.length); if (arr.length > MAX_DF) inv.delete(w); }
  return (eng.index[lang] = { toks, inv, df });
}

export interface VerseMatch {
  /** índice global del versículo */
  verse: number;
  ref: string;
  /** palabras de la línea cubiertas por la cita: [desde, hasta] (inclusive) */
  lineSpan: [number, number];
  /** parte del versículo citada: [desde, hasta] en palabras del versículo origen */
  verseSpan: [number, number];
  /** palabras coincidentes */
  matched: number;
  /** texto paralelo en el otro idioma (completo o recortado) */
  text: string;
  whole: boolean;
}

/** Alineación por subsecuencia común más larga, con huecos chicos (errores de Whisper). */
function bestRun(q: string[], v: string[]): { qi: [number, number]; vi: [number, number]; n: number } | null {
  const n = q.length, m = v.length;
  const L: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    L[i][j] = q[i] === v[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  }
  const pairs: [number, number][] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (q[i] === v[j]) { pairs.push([i, j]); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) i++;
    else j++;
  }
  // El tramo más largo con huecos de hasta 2 palabras de cada lado.
  let best: { qi: [number, number]; vi: [number, number]; n: number } | null = null;
  let start = 0;
  for (let k = 1; k <= pairs.length; k++) {
    const gap = k < pairs.length && (pairs[k][0] - pairs[k - 1][0] > 2 || pairs[k][1] - pairs[k - 1][1] > 2);
    if (k === pairs.length || gap) {
      const cnt = k - start;
      if (!best || cnt > best.n) best = { qi: [pairs[start][0], pairs[k - 1][0]], vi: [pairs[start][1], pairs[k - 1][1]], n: cnt };
      start = k;
    }
  }
  return best;
}

/** Busca si `line` cita un versículo. Devuelve el texto paralelo o null. */
export function findVerse(eng: BibleEngine, line: string, src: Lang, tgt: Lang): VerseMatch | null {
  const q = words(fold(line));
  if (q.length < 5) return null;
  const idx = verseIndex(eng, src);
  // Candidatos: versículos que comparten más peso (idf) con la línea.
  const score = new Map<number, number>();
  for (const w of new Set(q)) {
    const arr = idx.inv.get(w);
    if (!arr) continue;
    const idf = Math.log(eng.refs.length / arr.length);
    for (const v of arr) score.set(v, (score.get(v) || 0) + idf);
  }
  const cands = [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  let best: { v: number; run: NonNullable<ReturnType<typeof bestRun>> } | null = null;
  for (const [v] of cands) {
    const run = bestRun(q, idx.toks[v]);
    if (run && (!best || run.n > best.run.n)) best = { v, run };
  }
  if (!best) return null;
  const { v, run } = best;
  const lineLen = run.qi[1] - run.qi[0] + 1;
  const vLen = idx.toks[v].length;
  const verseRunLen = run.vi[1] - run.vi[0] + 1;
  // Cita real: al menos 5 palabras coincidentes, casi seguidas en la línea Y en el versículo.
  if (run.n < 5 || run.n / lineLen < 0.75 || run.n / verseRunLen < 0.75) return null;
  // Palabras comunes solas no alcanzan ("en el nombre de", "y dijo el señor"): hacen falta
  // al menos 3 palabras poco frecuentes dentro de la parte citada.
  const informative = new Set(q.slice(run.qi[0], run.qi[1] + 1).filter(w => (idx.df.get(w) ?? 0) < 800)).size;
  if (informative < 3 && !(informative >= 2 && run.n >= 7)) return null;

  const [b, c, n] = eng.refs[v];
  const ref = formatReference({ book: b, chapter: c, verse: n }, tgt);
  const target = eng.verses[tgt][v];
  // Cita parcial (o completa): se alinea con el léxico para recortar la parte paralela.
  const srcToks = words(eng.verses[src][v]);
  const spans = wordSpans(target);
  const lex = eng.motor.lex[src === 'es' ? 'es2en' : 'en2es'];
  const js: number[] = [];
  for (let i = run.vi[0]; i <= run.vi[1]; i++) {
    const cand = lex[srcToks[i]];
    if (!cand) continue;
    let bj = -1, bp = 0;
    spans.forEach((sp, j) => {
      const hit = cand.find(([w, pr]) => w === sp.w && pr >= 0.25); // sólo alineaciones seguras
      // A igual probabilidad gana la posición más cercana en proporción.
      const p = hit ? hit[1] - Math.abs(j / spans.length - i / srcToks.length) * 0.05 : 0;
      if (p > bp) { bp = p; bj = j; }
    });
    if (bj >= 0) js.push(bj);
  }
  if (js.length < 3) return null;
  js.sort((x, y) => x - y);
  // Fuera las alineaciones sueltas lejos del grupo (una "the" que cayó en otra "de").
  while (js.length > 3 && js[1] - js[0] > 2) js.shift();
  while (js.length > 3 && js[js.length - 1] - js[js.length - 2] > 2) js.pop();
  let lo = js[0], hi = js[js.length - 1];
  // Bordes: si la cita empieza/termina donde el versículo, se toma desde/hasta el borde; si
  // no, se estira hasta el signo de puntuación más cercano (máx. 3 palabras), para no
  // dejar "For" o "begotten Son" afuera por una palabra mal alineada.
  if (run.vi[0] <= 1) lo = 0;
  if (run.vi[1] >= vLen - 2) hi = spans.length - 1;
  const punctBetween = (a: number, b: number) => /[.,;:!?]/.test(target.slice(spans[a].end, spans[b].start));
  const lo0 = lo, hi0 = hi;
  for (let k = 0; k < 3 && lo > 0 && !punctBetween(lo - 1, lo); k++) lo--;
  if (lo > 0 && !punctBetween(lo - 1, lo)) lo = lo0;
  for (let k = 0; k < 3 && hi < spans.length - 1 && !punctBetween(hi, hi + 1); k++) hi++;
  if (hi < spans.length - 1 && !punctBetween(hi, hi + 1)) hi = hi0;
  // Los títulos de los Salmos ("Salmo de David.") son parte del versículo 1 en la RV1909
  // pero no en la KJV: si el origen no lo trae, no se agrega.
  const psalmTitle = b === 18 && n === 1 && tgt === 'es' && !/^(A Psalm|To the chief|Maschil|Michtam|A Song|A Prayer)/i.test(eng.verses.en[v]);
  if (psalmTitle) {
    const end = target.indexOf('. ');
    if (end > 0 && end < 80) { const cut = spans.findIndex(sp => sp.start > end); if (cut > lo) lo = cut; }
  }
  if (lo === 0 && hi === spans.length - 1) {
    return { verse: v, ref, lineSpan: run.qi, verseSpan: run.vi, matched: run.n, text: target, whole: true };
  }
  let piece = target.slice(spans[lo].start, spans[hi].end);
  // Un signo de cierre pegado al final se conserva.
  const tail = target.slice(spans[hi].end).match(/^[.,;:!?]/);
  if (tail) piece += tail[0];
  return { verse: v, ref, lineSpan: run.qi, verseSpan: run.vi, matched: run.n, text: piece, whole: false };
}

/**
 * Traduce una línea usando las citas bíblicas donde las haya y `translateFn` (Chrome o el
 * motor) para el resto. Lo que va antes y después de la cita se traduce aparte.
 */
export async function translateWithVerses(
  eng: BibleEngine,
  line: string,
  src: Lang,
  tgt: Lang,
  translateFn: (s: string) => Promise<string> | string
): Promise<{ text: string; verse?: VerseMatch }> {
  const m = findVerse(eng, line, src, tgt);
  if (!m) return { text: await translateFn(line) };
  const spans = wordSpans(line);
  const before = line.slice(0, spans[m.lineSpan[0]].start).trim();
  const after = line.slice(spans[m.lineSpan[1]].end).replace(/^[.,;:!?"”»]+/, '').trim();
  const parts: string[] = [];
  if (/[\p{L}\p{N}]/u.test(before)) parts.push((await translateFn(before)).replace(/[.]$/, ''));
  parts.push(m.text);
  if (/[\p{L}\p{N}]/u.test(after)) parts.push(await translateFn(after));
  else parts[parts.length - 1] = parts[parts.length - 1].replace(/[,;:]\s*$/, '');
  let text = parts.join(' ').replace(/\s+/g, ' ').trim();
  text = text.charAt(0).toUpperCase() + text.slice(1);
  return { text, verse: m };
}

/** Busca el versículo por cita ("Juan 3:16") — útil para mostrarlo o insertarlo. */
export function verseByRef(eng: BibleEngine, book: number, chapter: number, verse: number, lang: Lang): string | null {
  const i = eng.refIndex.get(`${book}:${chapter}:${verse}`);
  return i == null ? null : eng.verses[lang][i];
}

export { BOOKS };
