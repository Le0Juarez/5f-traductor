// Entrena el motor de traducción ES↔EN de Yeshua con la Biblia: Reina-Valera 1909 (español)
// y King James (inglés), las dos de dominio público y alineadas versículo por versículo
// (31.102 pares). Es un traductor estadístico clásico, chico, que corre en el navegador:
//
//   1. Alineación de palabras con IBM Model 1 (EM) en los dos sentidos, simetrizada
//      (intersección + vecinos), como en Moses/GIZA++.
//   2. Tabla de frases (1–4 palabras) extraída de esas alineaciones, con p(destino|origen).
//   3. Modelo de lenguaje de bigramas de cada idioma, para elegir el orden y la palabra.
//   4. Los dos textos completos, para reconocer cuando el predicador cita un versículo y
//      devolver el versículo paralelo exacto en vez de una traducción palabra por palabra.
//
// Salida en public/biblia/ (se descarga sólo cuando alguien usa el motor):
//   rv1909.txt, kjv.txt   un versículo por línea, mismo orden en los dos archivos
//   libros.json           versículos por capítulo de cada libro (para saber la cita)
//   motor.json            tabla de frases, léxico, bigramas y mayúsculas
//
// Uso:
//   node --max-old-space-size=4096 scripts/build-bible-engine.mjs [carpeta con SpaRV.json y KJV.json]
// Sin carpeta descarga los JSON de scrollmapper/bible_databases (GitHub).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'biblia');
const SRC_URL = 'https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json/';

async function loadBible(dir, name) {
  if (dir) return JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'));
  const cache = path.join(os.tmpdir(), `yeshua-${name}.json`);
  if (!fs.existsSync(cache)) {
    console.log(`Descargando ${name}…`);
    const r = await fetch(SRC_URL + name + '.json');
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
    fs.writeFileSync(cache, await r.text());
  }
  return JSON.parse(fs.readFileSync(cache, 'utf8'));
}

// ── Limpieza de texto ────────────────────────────────────────────────

/** RV1909 con ortografía actual: "á" preposición → "a", "EN el principio" → "En el principio",
 *  "JEHOVÁ" → "Jehová". El vocabulario no se toca. */
function cleanEs(t) {
  let s = t.replace(/\s+/g, ' ').trim();
  s = s.replace(/(^|[^\p{L}])([áéóú])(?=[^\p{L}]|$)/gu, (_, pre, v) => pre + { á: 'a', é: 'e', ó: 'o', ú: 'u' }[v]);
  s = s.replace(/(^|[^\p{L}])([ÁÉÓÚ])(?=[^\p{L}]|$)/gu, (_, pre, v) => pre + { Á: 'A', É: 'E', Ó: 'O', Ú: 'U' }[v]);
  s = s.replace(/\p{Lu}{2,}/gu, (m) => (m.length > 1 ? m[0] + m.slice(1).toLowerCase() : m));
  return s;
}
function cleanEn(t) {
  let s = t.replace(/[[\]]/g, '').replace(/’/g, "'").replace(/\s+/g, ' ').trim();
  s = s.replace(/\p{Lu}{2,}/gu, (m) => m[0] + m.slice(1).toLowerCase());
  return s;
}

/** Palabras en minúscula, sin signos. Igual que en el navegador (bibleEngine.ts). */
const tokenize = (s) => (s.toLowerCase().match(/[\p{L}\p{N}]+(?:'[\p{L}]+)?/gu) || []);

// ── IBM Model 1 ──────────────────────────────────────────────────────

function vocab(sents) {
  const ids = new Map([['<null>', 0]]);
  const enc = sents.map((ws) => ws.map((w) => { let i = ids.get(w); if (i == null) { i = ids.size; ids.set(w, i); } return i; }));
  return { ids, words: [...ids.keys()], enc };
}

/** Entrena t(f|e) con e ∈ origen (+NULL) y f ∈ destino. Devuelve una función t(e,f). */
function ibm1(src, tgt, nS, nT, iters) {
  const pairIdx = new Map();
  const key = (e, f) => e * nT + f;
  for (let s = 0; s < src.length; s++) {
    const es = [0, ...src[s]];
    for (const f of tgt[s]) for (const e of es) { const k = key(e, f); if (!pairIdx.has(k)) pairIdx.set(k, pairIdx.size); }
  }
  const t = new Float64Array(pairIdx.size).fill(1);
  const count = new Float64Array(pairIdx.size);
  const totalE = new Float64Array(nS);
  for (let it = 0; it < iters; it++) {
    count.fill(0); totalE.fill(0);
    for (let s = 0; s < src.length; s++) {
      const es = [0, ...src[s]];
      for (const f of tgt[s]) {
        let z = 0;
        const idx = es.map((e) => pairIdx.get(key(e, f)));
        for (const i of idx) z += t[i];
        for (let j = 0; j < es.length; j++) { const c = t[idx[j]] / z; count[idx[j]] += c; totalE[es[j]] += c; }
      }
    }
    for (const [k, i] of pairIdx) { const e = Math.floor(k / nT); t[i] = count[i] / totalE[e]; }
    console.log(`  IBM1 iteración ${it + 1}/${iters}`);
  }
  return { prob: (e, f) => { const i = pairIdx.get(key(e, f)); return i == null ? 0 : t[i]; }, pairIdx, t, nT };
}

/** Alineación Viterbi: para cada palabra destino, la palabra origen más probable (o -1 = NULL). */
function viterbi(model, src, tgt) {
  return tgt.map((f) => {
    let best = -1, bp = model.prob(0, f);
    src.forEach((e, i) => { const p = model.prob(e, f); if (p > bp) { bp = p; best = i; } });
    return best;
  });
}

/** Simetrización intersección + vecinos (grow-diag) + palabras sueltas (final-and). */
function symmetrize(esLen, enLen, es2en /* para cada en: índice es */, en2es /* para cada es: índice en */) {
  const A = new Set();
  const U = new Set();
  const k = (i, j) => i * 1000 + j;
  es2en.forEach((i, j) => { if (i >= 0) U.add(k(i, j)); });
  en2es.forEach((j, i) => { if (j >= 0) { U.add(k(i, j)); if (es2en[j] === i) A.add(k(i, j)); } });
  const alignedEs = new Set(), alignedEn = new Set();
  for (const a of A) { alignedEs.add(Math.floor(a / 1000)); alignedEn.add(a % 1000); }
  let grew = true;
  while (grew) {
    grew = false;
    for (const a of [...A]) {
      const i = Math.floor(a / 1000), j = a % 1000;
      for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= esLen || nj >= enLen) continue;
        const nk = k(ni, nj);
        if (!A.has(nk) && U.has(nk) && (!alignedEs.has(ni) || !alignedEn.has(nj))) {
          A.add(nk); alignedEs.add(ni); alignedEn.add(nj); grew = true;
        }
      }
    }
  }
  for (const u of U) {
    const i = Math.floor(u / 1000), j = u % 1000;
    if (!alignedEs.has(i) && !alignedEn.has(j)) { A.add(u); alignedEs.add(i); alignedEn.add(j); }
  }
  return [...A].map((a) => [Math.floor(a / 1000), a % 1000]);
}

/** Extracción de frases consistentes con la alineación (Koehn), hasta MAXLEN palabras. */
function extractPhrases(es, en, align, MAXLEN, emit) {
  const byEs = es.map(() => []), byEn = en.map(() => []);
  for (const [i, j] of align) { byEs[i].push(j); byEn[j].push(i); }
  for (let i1 = 0; i1 < es.length; i1++) {
    for (let i2 = i1; i2 < Math.min(es.length, i1 + MAXLEN); i2++) {
      let j1 = Infinity, j2 = -1;
      for (let i = i1; i <= i2; i++) for (const j of byEs[i]) { if (j < j1) j1 = j; if (j > j2) j2 = j; }
      if (j2 < 0 || j2 - j1 >= MAXLEN) continue;
      let ok = true;
      for (let j = j1; j <= j2 && ok; j++) for (const i of byEn[j]) if (i < i1 || i > i2) { ok = false; break; }
      if (!ok) continue;
      emit(es.slice(i1, i2 + 1).join(' '), en.slice(j1, j2 + 1).join(' '));
      // Extender con palabras destino sin alinear en los bordes (una de cada lado).
      if (j1 > 0 && byEn[j1 - 1].length === 0 && j2 - j1 + 1 < MAXLEN) emit(es.slice(i1, i2 + 1).join(' '), en.slice(j1 - 1, j2 + 1).join(' '));
      if (j2 + 1 < en.length && byEn[j2 + 1].length === 0 && j2 - j1 + 1 < MAXLEN) emit(es.slice(i1, i2 + 1).join(' '), en.slice(j1, j2 + 2).join(' '));
    }
  }
}

// ── Construcción ─────────────────────────────────────────────────────

const dir = process.argv[2] ? path.resolve(process.argv[2]) : null;
const ES = await loadBible(dir, 'SpaRV');
const EN = await loadBible(dir, 'KJV');

const esText = [], enText = [], books = [];
ES.books.forEach((bEs, bi) => {
  const bEn = EN.books[bi];
  const chapters = [];
  bEs.chapters.forEach((cEs, ci) => {
    const cEn = bEn.chapters[ci];
    const vEn = new Map(cEn.verses.map((v) => [v.verse, v.text]));
    let n = 0;
    for (const v of cEs.verses) {
      esText.push(cleanEs(v.text));
      enText.push(cleanEn(vEn.get(v.verse) ?? ''));
      n = Math.max(n, v.verse);
    }
    if (cEs.verses.length !== n) throw new Error(`Versículos salteados en libro ${bi} cap ${ci + 1}`);
    chapters.push(n);
  });
  books.push(chapters);
});
console.log(`${esText.length} versículos alineados`);

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'rv1909.txt'), esText.join('\n') + '\n');
fs.writeFileSync(path.join(outDir, 'kjv.txt'), enText.join('\n') + '\n');
fs.writeFileSync(path.join(outDir, 'libros.json'), JSON.stringify(books));

// Prédicas reales ya traducidas y revisadas (data/iglesia/entrenamiento.tsv): enseñan cómo se
// habla en un culto (vos, sos, renunciá, ministración…), que la Biblia no trae. Pesan más
// que un versículo porque son pocas y son justo lo que hay que traducir.
const IGLESIA_PESO = 12;
const iglesiaFile = path.join(root, 'data', 'iglesia', 'entrenamiento.tsv');
const iglesia = fs.existsSync(iglesiaFile)
  ? fs.readFileSync(iglesiaFile, 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('\t')).filter(p => p.length >= 2 && p[0].trim() && p[1].trim())
  : [];
console.log(`Prédicas de iglesia: ${iglesia.length} líneas (peso ${IGLESIA_PESO})`);
const esTrain = [...esText], enTrain = [...enText];
for (let k = 0; k < IGLESIA_PESO; k++) for (const [es, en] of iglesia) { esTrain.push(es); enTrain.push(en); }
// Prédicas de YouTube emparejadas por el agente (corpus/youtube.tsv, no se publica: queda
// en el caché del agente). Son muchas y algo ruidosas: peso 2, o 1 si ya son más de 30.000.
const ytFile = path.join(root, 'corpus', 'youtube.tsv');
const yt = fs.existsSync(ytFile)
  ? fs.readFileSync(ytFile, 'utf8').split('\n').map(l => l.split('\t')).filter(p => p.length === 2 && p[0] && p[1])
  : [];
const YT_PESO = yt.length > 30000 ? 1 : 2;
for (let k = 0; k < YT_PESO; k++) for (const [es, en] of yt) { esTrain.push(es); enTrain.push(en); }
console.log(`Prédicas de YouTube: ${yt.length} pares (peso ${YT_PESO})`);
// Traducciones exportadas desde la app (revisadas por quien las hizo): pesan casi como las prédicas de base.
const leer = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').map(l => l.split('\t')).filter(p => p.length === 2 && p[0] && p[1]) : [];
const app = leer(path.join(root, 'corpus', 'app.tsv'));
const APP_PESO = 8;
for (let k = 0; k < APP_PESO; k++) for (const [es, en] of app) { esTrain.push(es); enTrain.push(en); }
// Base general (Tatoeba, frases cotidianas, CC-BY 2.0 FR): vocabulario y gramática de todos los días.
const tat = leer(path.join(root, 'corpus', 'tatoeba.tsv'));
for (const [es, en] of tat) { esTrain.push(es); enTrain.push(en); }
console.log(`Traducciones de la app: ${app.length} pares (peso ${APP_PESO}) · Tatoeba: ${tat.length} pares`);

const esTok = esTrain.map(tokenize), enTok = enTrain.map(tokenize);
const VES = vocab(esTok), VEN = vocab(enTok);
console.log(`Vocabulario: ${VES.words.length} es, ${VEN.words.length} en`);

console.log('Entrenando es→en…');
const mEsEn = ibm1(VES.enc, VEN.enc, VES.words.length, VEN.words.length, 6); // t(en|es)
console.log('Entrenando en→es…');
const mEnEs = ibm1(VEN.enc, VES.enc, VEN.words.length, VES.words.length, 6); // t(es|en)

console.log('Alineando y extrayendo frases…');
const MAXLEN = 4;
const pairCount = new Map();
const esCount = new Map(), enCount = new Map();
for (let s = 0; s < esTok.length; s++) {
  const es = VES.enc[s], en = VEN.enc[s];
  if (!es.length || !en.length || es.length >= 1000 || en.length >= 1000) continue;
  const es2en = viterbi(mEsEn, es, en);   // para cada palabra en, su es
  const en2es = viterbi(mEnEs, en, es);   // para cada palabra es, su en
  const align = symmetrize(es.length, en.length, es2en, en2es);
  extractPhrases(esTok[s], enTok[s], align, MAXLEN, (a, b) => {
    const k = a + '\t' + b;
    pairCount.set(k, (pairCount.get(k) || 0) + 1);
  });
}
for (const [k, c] of pairCount) {
  const [a, b] = k.split('\t');
  esCount.set(a, (esCount.get(a) || 0) + c);
  enCount.set(b, (enCount.get(b) || 0) + c);
}
console.log(`${pairCount.size} pares de frases`);

/** Tabla en un sentido: para cada frase origen, sus mejores destinos con log p(destino|origen). */
function phraseTable(srcIsEs) {
  const by = new Map();
  for (const [k, c] of pairCount) {
    const [es, en] = k.split('\t');
    const src = srcIsEs ? es : en, tgt = srcIsEs ? en : es;
    const srcN = (srcIsEs ? esCount : enCount).get(src);
    const words = src.split(' ').length;
    // Frases largas sólo si se repiten; palabras sueltas siempre (cobertura).
    if (words > 1 && (c < 3 || srcN < 3)) continue;
    if (c / srcN < 0.05) continue;
    let arr = by.get(src);
    if (!arr) by.set(src, (arr = []));
    arr.push([tgt, c / srcN, c]);
  }
  const out = {};
  for (const [src, arr] of by) {
    arr.sort((x, y) => y[1] - x[1]);
    out[src] = arr.slice(0, src.includes(' ') ? 3 : 5).map(([t, p]) => [t, Math.round(Math.log(p) * 100) / 100]);
  }
  return out;
}

/** Léxico palabra a palabra de IBM1 (para alinear citas parciales en el navegador). */
function lexicon(model, Vsrc, Vtgt) {
  const best = new Map();
  for (const [k, i] of model.pairIdx) {
    const e = Math.floor(k / model.nT), f = k % model.nT;
    if (e === 0) continue;
    const p = model.t[i];
    if (p < 0.05) continue;
    let arr = best.get(e);
    if (!arr) best.set(e, (arr = []));
    arr.push([f, p]);
  }
  const out = {};
  for (const [e, arr] of best) {
    arr.sort((x, y) => y[1] - x[1]);
    out[Vsrc.words[e]] = arr.slice(0, 4).map(([f, p]) => [Vtgt.words[f], Math.round(p * 1000) / 1000]);
  }
  return out;
}

/** Bigramas con conteo ≥ MIN, unigramas todos. */
function languageModel(sents, MIN = 2) {
  const uni = new Map(), bi = new Map();
  let total = 0;
  for (const ws of sents) {
    const seq = ['<s>', ...ws, '</s>'];
    for (let i = 0; i < seq.length; i++) {
      uni.set(seq[i], (uni.get(seq[i]) || 0) + 1); total++;
      if (i > 0) { const k = seq[i - 1] + ' ' + seq[i]; bi.set(k, (bi.get(k) || 0) + 1); }
    }
  }
  const b = {};
  for (const [k, c] of bi) if (c >= MIN) b[k] = c;
  return { total, uni: Object.fromEntries(uni), bi: b };
}

/** Palabras que en el texto van casi siempre con mayúscula en medio de la oración (Dios, God, Jesús). */
function casing(texts) {
  const cap = new Map(), all = new Map();
  for (const t of texts) {
    const ws = t.match(/[\p{L}]+/gu) || [];
    ws.forEach((w, i) => {
      if (i === 0) return;
      const l = w.toLowerCase();
      all.set(l, (all.get(l) || 0) + 1);
      if (w[0] !== l[0]) cap.set(l, (cap.get(l) || 0) + 1);
    });
  }
  const out = {};
  for (const [l, n] of all) {
    const c = cap.get(l) || 0;
    if (n >= 2 && c / n >= 0.7) out[l] = l[0].toUpperCase() + l.slice(1);
  }
  return out;
}

const motor = {
  v: 1,
  fuente: 'Reina-Valera 1909 + King James Version (dominio público) + prédicas traducidas de ministerio' + (yt.length ? ` + ${yt.length} pares de YouTube` : '') + (app.length ? ` + ${app.length} traducciones de la app` : '') + (tat.length ? ' + Tatoeba (CC-BY 2.0 FR)' : ''),
  es2en: phraseTable(true),
  en2es: phraseTable(false),
  lex: { es2en: lexicon(mEsEn, VES, VEN), en2es: lexicon(mEnEs, VEN, VES) },
  lm: { es: languageModel(esTok), en: languageModel(enTok) },
  mayus: { es: casing([...esText, ...iglesia.map(p => p[0])]), en: casing([...enText, ...iglesia.map(p => p[1])]) },
};
const json = JSON.stringify(motor);
fs.writeFileSync(path.join(outDir, 'motor.json'), json);
const mb = (f) => (fs.statSync(path.join(outDir, f)).size / 1e6).toFixed(1) + ' MB';
console.log(`Listo: motor.json ${mb('motor.json')}, rv1909.txt ${mb('rv1909.txt')}, kjv.txt ${mb('kjv.txt')}`);
console.log(`  frases es→en ${Object.keys(motor.es2en).length}, en→es ${Object.keys(motor.en2es).length}`);
