// Glosario cristiano: corrige lo que un traductor genérico traduce mal en cultos de
// alabanza, prédica, ministración y liberación. Se aplica DESPUÉS de traducir.
// Cada regla: patrón (sin distinguir mayúsculas) → reemplazo. Agregá reglas acá.

import { rewriteReferences } from './bibleBooks';

type Rule = [RegExp, string];

const w = (s: string) => new RegExp(`\\b${s}\\b`, 'gi');

/** Correcciones sobre texto ya traducido al ESPAÑOL. */
const TO_ES: Rule[] = [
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
  [/\b(?:c|k)ath?(?:e|a)?r(?:i|y)n(?:e)? (?:c|k)ri(?:c|k|ck)k?\b/gi, 'Kathryn Krick'],
  [/\b(?:the )?apostle (?=Kathryn Krick)/gi, 'Apostle '],
  [w('liberation'), 'deliverance'],
  [w('get out'), 'come out'],
  [w('go out'), 'come out'],
  [w('in the name of Jesus'), "in Jesus' name"],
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
  'Context: this is a Pentecostal/charismatic church service (worship, preaching, prophecy, ministry and',
  'deliverance — casting out demons). Translate with the vocabulary evangelical churches use:',
  "deliverance=liberación, cast out=echar fuera, come out=sal fuera, in Jesus' name=en el nombre de Jesús,",
  'revival=avivamiento, anointing=unción, praise=alabanza/alabar, let us praise=alabemos, worship=adoración, Holy Spirit=Espíritu Santo, the Word=la Palabra, calling=llamado,',
  'move of God=mover de Dios, right hand=diestra. Capitalize You/Your/He when referring to God in English.',
  'Fix obvious speech-recognition mistakes (e.g. "administración" in Spanish is usually "ministración").',
  'If a demon speaks through a person, start the line with (demon) / (demonio).'
].join('\n');

export function applyGlossary(text: string, target: 'es' | 'en'): string {
  let out = text;
  for (const [re, rep] of target === 'es' ? TO_ES : TO_EN) out = out.replace(re, rep);
  // Citas con formato uniforme: "Juan 3 16" / "John 3, 16" → "Juan 3:16" / "John 3:16".
  return rewriteReferences(out, target, target);
}
