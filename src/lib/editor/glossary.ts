// Glosario cristiano: corrige lo que un traductor genérico traduce mal en cultos de
// alabanza, prédica, ministración y liberación. Se aplica DESPUÉS de traducir.
// Cada regla: patrón (sin distinguir mayúsculas) → reemplazo. Agregá reglas acá.

import { rewriteReferences } from './bibleBooks';

type Rule = [RegExp, string];

const w = (s: string) => new RegExp(`\\b${s}\\b`, 'gi');

/** Correcciones sobre texto ya traducido al ESPAÑOL. */
const TO_ES: Rule[] = [
  [/\b(?:george|jorge|yorch|geor|yor|jor) ?dav(?:id|i|ie|y|e|ies?)\b/gi, 'GeorDavie'],
  [/\b(?:c|k)ath?(?:e|a)?r(?:i|y)n(?:e)? (?:c|k)ri(?:c|k|ck)k?\b/gi, 'Kathryn Krick'],
  [/\bap[oó]stola? (?=Kathryn Krick)/gi, 'la Apóstol '],
  [w('salir fuera'), 'sal fuera'],
  [w('expulsar'), 'echar fuera'],
  [w('expulsa'), 'echa fuera'],
  [w('expulsado'), 'echado fuera'],
  [w("en el nombre de Jesus"), 'en el nombre de Jesús'],
  [w('renacimiento'), 'avivamiento'],
  [w('resurgimiento'), 'avivamiento'],
  [w('ungimiento'), 'unción'],
  [w('ungüento(?= (?:del|de) (?:Señor|Espíritu|Dios))'), 'unción'],
  [w('elogiemos'), 'alabemos'],
  [w('elogiar a Dios'), 'alabar a Dios'],
  [w('elogiar al Señor'), 'alabar al Señor'],
  [w('alabanza y culto'), 'alabanza y adoración'],
  [w('Espíritu santo'), 'Espíritu Santo'],
  [w('el espíritu santo'), 'el Espíritu Santo'],
  [w('la palabra de Dios'), 'la Palabra de Dios'],
  [w('predicar la palabra'), 'predicar la Palabra'],
  [w('mano derecha de Dios'), 'diestra de Dios'],
  [w('alabado sea dios'), 'alabado sea Dios'],
  [w('señor'), 'Señor'],
  [w('mover de dios'), 'mover de Dios'],
  [w('movimiento de Dios'), 'mover de Dios'],
  [w('ser liberado'), 'ser libre'],
  [w('te suelto'), 'te desato'], [w('te despojo'), 'te desato'], [w('soltando'), 'desatando'],
  [w('entrega(?= (?:y|de|del|en|total))'), 'liberación'],
  [w('ella está libre'), 'ella es libre'],
  [w('él está libre'), 'él es libre'],
  [w('estás libre'), 'eres libre'],
  [w('llamada sobre tu vida'), 'llamado sobre tu vida'],
  [w('llamada especial'), 'llamado especial'],
  // Libros que un traductor genérico traduce como palabras comunes (sólo seguidos de capítulo)
  [/\b(?:Jaime|Diego)(?= \d)/g, 'Santiago'],
  [/\bActos(?= \d)/g, 'Hechos'],
  [/\bRevelaci[oó]n(?:es)?(?= \d)/g, 'Apocalipsis'],
  [/\bCanci[oó]n de (?:Salom[oó]n|las canciones|los cantares)(?= \d)/gi, 'Cantares'],
  [/\bEclesi[aá]stico(?= \d)/g, 'Eclesiastés'],
];

/** Correcciones sobre texto ya traducido al INGLÉS. */
const TO_EN: Rule[] = [
  [/\b(?:george|jorge|yorch|geor|yor|jor) ?dav(?:id|i|ie|y|e|ies?)\b/gi, 'GeorDavie'],
  [/\b(?:c|k)ath?(?:e|a)?r(?:i|y)n(?:e)? (?:c|k)ri(?:c|k|ck)k?\b/gi, 'Kathryn Krick'],
  [/\b(?:the )?apostle (?=Kathryn Krick)/gi, 'Apostle '],
  [w('liberation'), 'deliverance'],
  [w('get out'), 'come out'],
  [w('go out'), 'come out'],
  [/\bin the name of Jesus\b(?!\s+Christ\b)/gi, "in Jesus' name"],
  [w('rebirth'), 'revival'],
  [w('awakening'), 'revival'],
  [w('unction'), 'anointing'],
  [w('ointment(?= of the (?:Lord|Holy Spirit|Spirit))'), 'anointing'],
  [w('let us praise'), "let's praise"],
  [w('we praise you'), 'we praise You'],
  [w('praised be the lord'), 'praise the Lord'],
  [w('holy spirit'), 'Holy Spirit'],
  [w('the word of god'), 'the Word of God'],
  [w('preach the word'), 'preach the Word'],
  [w('right hand of god'), 'right hand of God'],
  [w('praised be god'), 'praise God'],
  [w('lord'), 'Lord'],
  [w('move of god'), 'move of God'],
  [w('ministration'), 'ministry'],
  [/\bI(?:'ll| will)? drive (you|him|her|them) (?:out )?(?:of|from)\b/gi, 'I loose $1 from'],
  [w('untie'), 'loose'], [w('untying'), 'loosing'], [w('unleash'), 'loose'],
  [w('give up'), 'renounce'], [w('giving up'), 'renouncing'], [w('gave up'), 'renounced'], [w('gives up'), 'renounces'],
  [w('throw (it|them|him|her) out'), 'cast $1 out'], [w('throw out'), 'cast out'], [w('expel'), 'cast out'],
  [w('impure spirit'), 'unclean spirit'], [w('filthy spirit'), 'unclean spirit'],
  [w('you are released'), 'you are free'],
  // Libros que un traductor genérico traduce como palabras comunes (sólo seguidos de capítulo)
  [/\b(?:Facts|Deeds|Acts of the Apostles)(?= \d)/g, 'Acts'],
  [/\bSantiago(?= \d)/g, 'James'],
  [/\bApocalypse(?= \d)/g, 'Revelation'],
  [/\bRevelations(?= \d)/g, 'Revelation'],
  [/\b(?:Songs|Song of Songs|Canticles)(?= \d)/g, 'Song of Solomon'],
  [/\bEcclesiastic(?= \d)/g, 'Ecclesiastes'],
  [/\bHebrew(?= \d)/g, 'Hebrews'],
  [/\bPhilippines(?= \d)/g, 'Philippians'],
];

/** Texto de contexto para el puente a ChatGPT/Claude (traducción de máxima calidad). */
export const CHURCH_CONTEXT = [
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

export function applyGlossary(text: string, target: 'es' | 'en'): string {
  let out = text;
  for (const [re, rep] of target === 'es' ? TO_ES : TO_EN) out = out.replace(re, rep);
  // Citas con formato uniforme: "Juan 3 16" / "John 3, 16" → "Juan 3:16" / "John 3:16".
  return rewriteReferences(out, target, target);
}


/** Voseo → tú, sólo para que el traductor neuronal (entrenado con español neutro) entienda.
 *  No toca lo que se muestra: es la entrada del traductor. */
const VOSEO: Record<string, string> = {
  sos: 'eres', tenés: 'tienes', podés: 'puedes', querés: 'quieres', sabés: 'sabes', venís: 'vienes',
  decís: 'dices', hacés: 'haces', sentís: 'sientes', creés: 'crees', vivís: 'vives', recibís: 'recibes',
  estás: 'estás', mirá: 'mira', vení: 'ven', decí: 'di', hacé: 'haz', andá: 've', poné: 'pon', salí: 'sal',
  tené: 'ten', levantá: 'levanta', recibí: 'recibe', escuchá: 'escucha', cerrá: 'cierra', abrí: 'abre',
  respirá: 'respira', renunciá: 'renuncia', declará: 'declara', alabá: 'alaba', soltá: 'suelta',
  pensás: 'piensas', necesitás: 'necesitas', buscás: 'buscas', amás: 'amas', confiás: 'confías', dejá: 'deja',
};
export function sinVoseo(text: string): string {
  // The same form can also be first-person past tense in testimonies.
  const ambiguous=/^(?:recibí|salí|abrí)$/iu;
  const pronouns=text.replace(/\b(con|a|ante|contra|de|desde|en|hacia|hasta|para|por|sin|sobre|tras)\s+vos\b/gi,
    (_,prep:string)=>prep.toLowerCase()==='con' ? (prep[0]==='C'?'Contigo':'contigo') : prep+' ti')
    .replace(/\bvos\b/gi,m=>m[0]==='V'?'Tú':'tú');
  return pronouns.replace(/\p{L}+/gu, (m,offset:number) => {
    if(ambiguous.test(m) && /(?:^|\s)(?:yo(?: también)?|ayer|anoche|cuando|entonces|una vez|ese día|por primera vez)\s+$/iu.test(pronouns.slice(Math.max(0,offset-32),offset)))return m;
    const r = Object.hasOwn(VOSEO,m.toLowerCase()) ? VOSEO[m.toLowerCase()] : undefined;
    return r ? (m[0] === m[0].toUpperCase() ? r[0].toUpperCase() + r.slice(1) : r) : m;
  });
}

// One translator per job and direction. Cache only exact sentences after
// normalization, never a whole caption's timings or a failed prediction.
export function sentenceTranslator(src:'es'|'en',tgt:'es'|'en',predict:(text:string)=>Promise<string>){
  const recent=new Map<string,string>();
  async function one(sentence:string){
    const hit=recent.get(sentence);
    if(hit!==undefined)return hit;
    const result=await predict(sentence);
    if(result?.trim() && sentence.length<=512 && result.length<=1024){
      if(recent.size>=128)recent.delete(recent.keys().next().value!);
      recent.set(sentence,result);
    }
    return result;
  }
  return async (text:string)=>applyGlossary(await porOraciones(src==='es'?sinVoseo(text):text,one),tgt);
}

/** El traductor neuronal a veces se come una oración cuando la línea trae dos: se traducen de a una. */
export async function porOraciones(text: string, fn: (s: string) => Promise<string>): Promise<string> {
  const partes = text.split(/(?<=[.!?…])\s+(?=\S)/).filter(p => /[\p{L}\p{N}]/u.test(p));
  if (partes.length <= 1) return fn(text);
  const out: string[] = [];
  for (const p of partes) out.push(await fn(p));
  return out.join(' ');
}
