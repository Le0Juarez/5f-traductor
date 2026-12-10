// Glosario de los 66 libros de la Biblia: nombre en la Reina-Valera 1909 y en la King James,
// abreviaturas y las formas en que Whisper suele escribirlos mal. Lo usan:
//   - bibleContext.ts: arregla lo que Whisper escribió y traduce las citas ("Juan 3:16" → "John 3:16")
//   - bibleEngine.ts: sabe a qué libro pertenece cada versículo
// El orden es el canónico (índice 0 = Génesis … 65 = Apocalipsis), igual que en public/biblia/.

export interface BibleBook {
  /** Nombre en español (RV1909, ortografía actual) */
  es: string;
  /** Nombre en inglés (KJV) */
  en: string;
  /** Otras formas en español: abreviaturas y errores típicos de reconocimiento de voz */
  esAlt: string[];
  /** Otras formas en inglés */
  enAlt: string[];
}

const b = (es: string, en: string, esAlt: string[] = [], enAlt: string[] = []): BibleBook => ({ es, en, esAlt, enAlt });

export const BOOKS: BibleBook[] = [
  // ── Antiguo Testamento ─────────────────────────────
  b('Génesis', 'Genesis', ['Gn', 'Gén', 'Gen', 'Jénesis', 'Genésis'], ['Gen', 'Gn']),
  b('Éxodo', 'Exodus', ['Éx', 'Ex', 'Exodo'], ['Exod', 'Ex']),
  b('Levítico', 'Leviticus', ['Lv', 'Lev', 'Levitico'], ['Lev', 'Lv']),
  b('Números', 'Numbers', ['Nm', 'Núm', 'Num'], ['Num', 'Nm']),
  b('Deuteronomio', 'Deuteronomy', ['Dt', 'Deut', 'Deuteronómio', 'Deutoronomio'], ['Deut', 'Dt']),
  b('Josué', 'Joshua', ['Jos', 'Josue'], ['Josh']),
  b('Jueces', 'Judges', ['Jue', 'Jc'], ['Judg', 'Jdg']),
  b('Rut', 'Ruth', ['Rt', 'Ruth'], ['Rth']),
  b('1 Samuel', '1 Samuel', ['1 S', '1 Sam', 'Primera de Samuel', 'Primero de Samuel', 'I Samuel'], ['1 Sam', 'First Samuel', 'I Samuel']),
  b('2 Samuel', '2 Samuel', ['2 S', '2 Sam', 'Segunda de Samuel', 'Segundo de Samuel', 'II Samuel'], ['2 Sam', 'Second Samuel', 'II Samuel']),
  b('1 Reyes', '1 Kings', ['1 R', '1 Re', 'Primera de Reyes', 'Primero de Reyes', 'I Reyes'], ['1 Kgs', 'First Kings', 'I Kings']),
  b('2 Reyes', '2 Kings', ['2 R', '2 Re', 'Segunda de Reyes', 'Segundo de Reyes', 'II Reyes'], ['2 Kgs', 'Second Kings', 'II Kings']),
  b('1 Crónicas', '1 Chronicles', ['1 Cr', '1 Cro', 'Primera de Crónicas', 'Primero de Crónicas', 'I Crónicas', '1 Cronicas'], ['1 Chr', 'First Chronicles', 'I Chronicles']),
  b('2 Crónicas', '2 Chronicles', ['2 Cr', '2 Cro', 'Segunda de Crónicas', 'Segundo de Crónicas', 'II Crónicas', '2 Cronicas'], ['2 Chr', 'Second Chronicles', 'II Chronicles']),
  b('Esdras', 'Ezra', ['Esd'], ['Ezr']),
  b('Nehemías', 'Nehemiah', ['Neh', 'Nehemias'], ['Neh']),
  b('Ester', 'Esther', ['Est', 'Esther'], ['Esth']),
  b('Job', 'Job', ['Jb'], ['Jb']),
  b('Salmos', 'Psalms', ['Sal', 'Salmo', 'Sl'], ['Ps', 'Psa', 'Psalm']),
  b('Proverbios', 'Proverbs', ['Pr', 'Prov', 'Proverbio'], ['Prov', 'Prv']),
  b('Eclesiastés', 'Ecclesiastes', ['Ec', 'Ecl', 'Eclesiastes'], ['Eccl', 'Eccles', 'Qoheleth']),
  b('Cantares', 'Song of Solomon', ['Cnt', 'Cant', 'Cantar de los Cantares', 'Cantar de Cantares', 'Cantares de Salomón'], ['Song of Songs', 'Song', 'Canticles']),
  b('Isaías', 'Isaiah', ['Is', 'Isa', 'Isaias', 'Esaías'], ['Isa']),
  b('Jeremías', 'Jeremiah', ['Jer', 'Jeremias'], ['Jer']),
  b('Lamentaciones', 'Lamentations', ['Lm', 'Lam'], ['Lam']),
  b('Ezequiel', 'Ezekiel', ['Ez', 'Eze', 'Ezequías el profeta'], ['Ezek', 'Eze']),
  b('Daniel', 'Daniel', ['Dn', 'Dan'], ['Dan']),
  b('Oseas', 'Hosea', ['Os'], ['Hos']),
  b('Joel', 'Joel', ['Jl'], ['Jl']),
  b('Amós', 'Amos', ['Am', 'Amos'], ['Am']),
  b('Abdías', 'Obadiah', ['Abd', 'Abdias'], ['Obad', 'Ob']),
  b('Jonás', 'Jonah', ['Jon', 'Jonas'], ['Jon']),
  b('Miqueas', 'Micah', ['Mi', 'Miq'], ['Mic']),
  b('Nahúm', 'Nahum', ['Nah', 'Nahum'], ['Nah']),
  b('Habacuc', 'Habakkuk', ['Hab', 'Habacuq'], ['Hab']),
  b('Sofonías', 'Zephaniah', ['Sof', 'Sofonias'], ['Zeph']),
  b('Hageo', 'Haggai', ['Hag', 'Ageo'], ['Hag']),
  b('Zacarías', 'Zechariah', ['Zac', 'Zacarias'], ['Zech']),
  b('Malaquías', 'Malachi', ['Mal', 'Malaquias'], ['Mal']),
  // ── Nuevo Testamento ───────────────────────────────
  b('Mateo', 'Matthew', ['Mt', 'Mat'], ['Matt', 'Mt']),
  b('Marcos', 'Mark', ['Mr', 'Mc', 'Mar'], ['Mk', 'Mrk']),
  b('Lucas', 'Luke', ['Lc', 'Luc'], ['Lk', 'Luk']),
  b('Juan', 'John', ['Jn'], ['Jn', 'Jhn']),
  b('Hechos', 'Acts', ['Hch', 'Hech', 'Hechos de los Apóstoles', 'Los Hechos'], ['Act', 'Acts of the Apostles']),
  b('Romanos', 'Romans', ['Ro', 'Rom'], ['Rom']),
  b('1 Corintios', '1 Corinthians', ['1 Co', '1 Cor', 'Primera de Corintios', 'Primera a los Corintios', 'I Corintios'], ['1 Cor', 'First Corinthians', 'I Corinthians']),
  b('2 Corintios', '2 Corinthians', ['2 Co', '2 Cor', 'Segunda de Corintios', 'Segunda a los Corintios', 'II Corintios'], ['2 Cor', 'Second Corinthians', 'II Corinthians']),
  b('Gálatas', 'Galatians', ['Gá', 'Gál', 'Gal', 'Galatas'], ['Gal']),
  b('Efesios', 'Ephesians', ['Ef', 'Efe', 'Éfesios'], ['Eph']),
  b('Filipenses', 'Philippians', ['Fil', 'Flp'], ['Phil', 'Php']),
  b('Colosenses', 'Colossians', ['Col'], ['Col']),
  b('1 Tesalonicenses', '1 Thessalonians', ['1 Ts', '1 Tes', 'Primera de Tesalonicenses', 'Primera a los Tesalonicenses', 'I Tesalonicenses'], ['1 Thess', 'First Thessalonians', 'I Thessalonians']),
  b('2 Tesalonicenses', '2 Thessalonians', ['2 Ts', '2 Tes', 'Segunda de Tesalonicenses', 'Segunda a los Tesalonicenses', 'II Tesalonicenses'], ['2 Thess', 'Second Thessalonians', 'II Thessalonians']),
  b('1 Timoteo', '1 Timothy', ['1 Ti', '1 Tim', 'Primera de Timoteo', 'Primera a Timoteo', 'I Timoteo'], ['1 Tim', 'First Timothy', 'I Timothy']),
  b('2 Timoteo', '2 Timothy', ['2 Ti', '2 Tim', 'Segunda de Timoteo', 'Segunda a Timoteo', 'II Timoteo'], ['2 Tim', 'Second Timothy', 'II Timothy']),
  b('Tito', 'Titus', ['Tit'], ['Tit']),
  b('Filemón', 'Philemon', ['Flm', 'Filemon'], ['Phlm', 'Philem']),
  b('Hebreos', 'Hebrews', ['He', 'Heb'], ['Heb']),
  b('Santiago', 'James', ['Stg', 'Sant', 'Jacobo'], ['Jas', 'Jms']),
  b('1 Pedro', '1 Peter', ['1 P', '1 Pe', '1 Ped', 'Primera de Pedro', 'Primera Pedro', 'I Pedro'], ['1 Pet', 'First Peter', 'I Peter']),
  b('2 Pedro', '2 Peter', ['2 P', '2 Pe', '2 Ped', 'Segunda de Pedro', 'Segunda Pedro', 'II Pedro'], ['2 Pet', 'Second Peter', 'II Peter']),
  b('1 Juan', '1 John', ['1 Jn', 'Primera de Juan', 'Primera Juan', 'I Juan'], ['1 Jn', 'First John', 'I John']),
  b('2 Juan', '2 John', ['2 Jn', 'Segunda de Juan', 'Segunda Juan', 'II Juan'], ['2 Jn', 'Second John', 'II John']),
  b('3 Juan', '3 John', ['3 Jn', 'Tercera de Juan', 'Tercera Juan', 'III Juan'], ['3 Jn', 'Third John', 'III John']),
  b('Judas', 'Jude', ['Jud'], ['Jud']),
  b('Apocalipsis', 'Revelation', ['Ap', 'Apoc', 'Apocalípsis', 'Revelación'], ['Rev', 'Revelations', 'The Revelation']),
];

/** Quita acentos y pasa a minúsculas: la forma con la que se comparan nombres. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Forma regex de un nombre: tolera acentos ausentes y "1 Juan" / "1Juan" / "1ª Juan". */
function namePattern(name: string): string {
  const folded = fold(name);
  let out = '';
  for (const ch of folded) {
    if ('aeiou'.includes(ch)) out += `[${ch}${{ a: 'áà', e: 'éè', i: 'íì', o: 'óò', u: 'úùü' }[ch as 'a']}]`;
    else if (ch === 'n') out += '[nñ]';
    else if (ch === ' ') out += '\\s*(?:[ªº°]\\s*)?';
    else out += escapeRe(ch);
  }
  // "1 Juan" también puede venir como "1ª Juan": el espacio tras el número ya lo cubre.
  return out;
}

/** Todas las formas de un idioma, de la más larga a la más corta (para que "1 Juan"
 *  gane a "Juan" y "Cantar de los Cantares" a "Cantares"). */
function forms(lang: 'es' | 'en'): { book: number; pattern: string; len: number }[] {
  const out: { book: number; pattern: string; len: number }[] = [];
  BOOKS.forEach((bk, i) => {
    const names = lang === 'es' ? [bk.es, ...bk.esAlt] : [bk.en, ...bk.enAlt];
    for (const n of new Set(names)) out.push({ book: i, pattern: namePattern(n), len: n.length });
  });
  return out.sort((x, y) => y.len - x.len);
}

const REF_TAIL =
  // capítulo  (":" "," "." o "capítulo 3 versículo 16" / "chapter 3 verse 16")  versículo  (rango)
  String.raw`\s+(?:cap[ií]tulo\s+|chapter\s+)?(\d{1,3})(?:(?:\s*[:.,]\s*|\s+(?:vers[ií]culos?|verses?|vers\.?)\s+|\s+(?=\d))(\d{1,3})(?:\s*[-–al]{1,2}\s*(\d{1,3}))?)?`;

let cache: Partial<Record<'es' | 'en', RegExp>> = {};

/** Regex que encuentra citas: "Juan 3:16", "1 Corintios 13", "Salmo 23 versículo 4". */
export function referenceRegex(lang: 'es' | 'en'): RegExp {
  if (!cache[lang]) {
    const alts = forms(lang).map(f => f.pattern).join('|');
    cache[lang] = new RegExp(String.raw`(?<![\p{L}\d])(${alts})\.?(?![\p{L}])` + REF_TAIL + String.raw`(?![\d])`, 'giu');
  }
  return new RegExp(cache[lang]!.source, cache[lang]!.flags);
}

/** Índice del libro a partir de cualquier forma escrita (o -1). */
export function findBook(name: string, lang: 'es' | 'en'): number {
  const f = fold(name).replace(/\s*[ªº°]\s*/g, ' ').replace(/\s+/g, ' ').replace(/^(\d)(?=\p{L})/u, '$1 ').trim();
  for (const form of forms(lang)) {
    if (new RegExp(`^(?:${form.pattern})$`, 'iu').test(f)) return form.book;
  }
  return -1;
}

// Libros cuyo nombre también es una palabra común (índices canónicos).
const COMMON_WORD_BOOKS: Record<'es' | 'en', Set<number>> = {
  es: new Set([3, 17, 43, 58, 64]),          // Números, Job, Hechos, Santiago, Judas
  en: new Set([3, 17, 21, 40, 43, 58, 64]),   // Numbers, Job, Song, Mark, Acts, James, Jude
};

export interface FoundReference {
  book: number;
  chapter: number;
  verse?: number;
  verseEnd?: number;
  /** posición y largo del texto encontrado */
  index: number;
  length: number;
}

export function findReferences(text: string, lang: 'es' | 'en'): FoundReference[] {
  const re = referenceRegex(lang);
  const out: FoundReference[] = [];
  for (const m of text.matchAll(re)) {
    const book = findBook(m[1], lang);
    if (book < 0) continue;
    const chapter = Number(m[2]);
    if (!chapter) continue;
    // Abreviaturas cortas ("Is", "He", "Ro") y nombres que también son palabras comunes
    // ("Job", "Hechos", "Números", "Mark", "James") sólo cuentan con versículo: "Hechos 2"
    // puede ser una cita, pero "is 5" o "mark 3" casi nunca.
    const bare = m[1].replace(/[\d\sªº°]/g, '');
    if (!m[3] && (bare.length <= 4 || COMMON_WORD_BOOKS[lang].has(book))) continue;
    out.push({
      book,
      chapter,
      verse: m[3] ? Number(m[3]) : undefined,
      verseEnd: m[4] ? Number(m[4]) : undefined,
      index: m.index!,
      length: m[0].length,
    });
  }
  return out;
}

export function formatReference(r: { book: number; chapter: number; verse?: number; verseEnd?: number }, lang: 'es' | 'en'): string {
  const name = lang === 'es' ? BOOKS[r.book].es : BOOKS[r.book].en;
  let s = `${name} ${r.chapter}`;
  if (r.verse) s += `:${r.verse}`;
  if (r.verse && r.verseEnd && r.verseEnd > r.verse) s += `-${r.verseEnd}`;
  return s;
}

/** Reescribe cada cita en el idioma pedido: "Juan 3 16" → "John 3:16" (o "Juan 3:16" si es el mismo idioma). */
export function rewriteReferences(text: string, from: 'es' | 'en', to: 'es' | 'en'): string {
  const refs = findReferences(text, from);
  if (refs.length === 0) return text;
  let out = '';
  let last = 0;
  for (const r of refs) {
    out += text.slice(last, r.index) + formatReference(r, to);
    last = r.index + r.length;
  }
  return out + text.slice(last);
}
