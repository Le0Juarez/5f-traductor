// Mide qué tan bien traduce el Motor Biblia una prédica que NO vio al entrenar
// (data/iglesia/prueba.tsv), contra la traducción revisada.
//
//   node scripts/eval-motor.mjs            → puntajes ES→EN y EN→ES
//   node scripts/eval-motor.mjs --ejemplos → además muestra 8 líneas
//
// Puntaje chrF (0–100): cuántos pedazos de palabras coinciden con la traducción buena.
// Referencia práctica para subtítulos: < 40 hay que corregir casi todo · 40–55 se entiende
// pero hay que corregir bastante · 55–65 se corrigen detalles · > 65 casi no se toca.
// "Términos": de las palabras de iglesia que estaban en la frase, cuántas salieron bien.
//
// Cuándo alcanza: cuando al sumar una prédica nueva al entrenamiento el puntaje sube menos
// de 1 punto, el motor ya aprendió lo que podía de este tipo de datos.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'yeshua-eval-'));
const entry = path.join(work, 'entry.ts');
fs.writeFileSync(entry, [
  `export * from ${JSON.stringify(path.join(root, 'src/lib/editor/bibleEngine.ts'))};`,
  `export * as Ctx from ${JSON.stringify(path.join(root, 'src/lib/editor/bibleContext.ts'))};`,
  `export * as Gl from ${JSON.stringify(path.join(root, 'src/lib/editor/glossary.ts'))};`,
].join('\n'));
const out = path.join(work, 'm.mjs');
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' });
const B = await import(pathToFileURL(out).href);

const d = path.join(root, 'public/biblia/');
const eng = B.buildEngine(JSON.parse(fs.readFileSync(d + 'motor.json', 'utf8')), fs.readFileSync(d + 'rv1909.txt', 'utf8'), fs.readFileSync(d + 'kjv.txt', 'utf8'), JSON.parse(fs.readFileSync(d + 'libros.json', 'utf8')));

const pairs = fs.readFileSync(path.join(root, 'data/iglesia/prueba.tsv'), 'utf8').split('\n')
  .filter(l => l && !l.startsWith('#')).map(l => l.split('\t'));

function ngrams(s, n) {
  const m = new Map();
  const t = s.toLowerCase().replace(/\s+/g, ' ');
  for (let i = 0; i + n <= t.length; i++) { const g = t.slice(i, i + n); m.set(g, (m.get(g) || 0) + 1); }
  return m;
}
/** chrF a nivel corpus (n = 1..6, beta = 2). */
function chrf(hyps, refs) {
  let P = 0, R = 0, k = 0;
  for (let n = 1; n <= 6; n++) {
    let match = 0, hTot = 0, rTot = 0;
    hyps.forEach((h, i) => {
      const H = ngrams(h, n), Rf = ngrams(refs[i], n);
      for (const [g, c] of H) { hTot += c; match += Math.min(c, Rf.get(g) || 0); }
      for (const c of Rf.values()) rTot += c;
    });
    if (!hTot || !rTot) continue;
    P += match / hTot; R += match / rTot; k++;
  }
  P /= k; R /= k;
  const b2 = 4;
  return P + R ? (100 * (1 + b2) * P * R) / (b2 * P + R) : 0;
}

const TERMS = {
  en: { anointing: /unci[oó]n/, deliverance: /liberaci[oó]n/, 'cast out|come out': /echa\w* fuera|sal fuera/, 'unclean spirit': /esp[ií]ritu inmundo/, praise: /alab/, 'holy spirit': /esp[ií]ritu santo/, "in jesus|name of jesus|jesus' name": /nombre de jes[uú]s/, 'renounc': /renunci/, loose: /desat/ },
  es: { 'unción': /anointing/, 'liberación': /deliverance/, 'fuera': /(cast|come) out/, 'inmundo': /unclean/, 'alab': /prais/, 'espíritu santo': /holy spirit/i, 'nombre de jesús': /(jesus'? name|name of jesus)/, 'renunci': /renounc/, 'desat': /loos|releas/ }
};
function terms(srcs, hyps, tgt) {
  let need = 0, hit = 0;
  srcs.forEach((s, i) => {
    for (const [want, srcRe] of Object.entries(TERMS[tgt])) {
      if (!srcRe.test(s.toLowerCase())) continue;
      need++;
      if (new RegExp(want, 'i').test(hyps[i].toLowerCase())) hit++;
    }
  });
  return need ? Math.round((100 * hit) / need) : 100;
}

// --neural: Opus-MT (Transformers.js, el mismo que correría en el navegador) + versículos + glosario.
const NEURAL = process.argv.includes('--neural');
const dtypeArg = (process.argv.find(a => a.startsWith('--dtype=')) || '--dtype=q8').slice(8);
async function neural(src, tgt) {
  const { pipeline } = await import('@huggingface/transformers');
  const t = await pipeline('translation', `Xenova/opus-mt-${src}-${tgt}`, { dtype: dtypeArg });
  const una = async s => (await t(s))[0].translation_text;
  return async text => B.Gl.applyGlossary(await B.Gl.porOraciones(src === 'es' ? B.Gl.sinVoseo(text) : text, una), tgt);
}
async function run(src, tgt) {
  const srcs = pairs.map(p => (src === 'es' ? p[0] : p[1]));
  const refs = pairs.map(p => (src === 'es' ? p[1] : p[0]));
  const hyps = [];
  if (NEURAL) {
    const base = await neural(src, tgt);
    for (const s of srcs) hyps.push((await B.translateWithVerses(eng, B.Ctx.fixTranscript(s, src), src, tgt, base)).text);
  } else for (const s of srcs) hyps.push(B.translateText(eng, B.Ctx.fixTranscript(s, src), src, tgt));
  return { srcs, refs, hyps, chrf: chrf(hyps, refs), terms: terms(srcs, hyps, tgt) };
}

const esEn = await run('es', 'en'), enEs = await run('en', 'es');
if (process.argv.includes('--fallos')) {
  for (const [r, tgt] of [[esEn, 'en'], [enEs, 'es']]) r.srcs.forEach((s, i) => {
    for (const [want, srcRe] of Object.entries(TERMS[tgt]))
      if (srcRe.test(s.toLowerCase()) && !new RegExp(want, 'i').test(r.hyps[i].toLowerCase())) console.log(`FALLO ${want}: ${s}  →  ${r.hyps[i]}`);
  });
}
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ motor: NEURAL ? 'opus-mt ' + dtypeArg : 'biblia', lineas: pairs.length, esEn: +esEn.chrf.toFixed(2), enEs: +enEs.chrf.toFixed(2), terminosEsEn: esEn.terms, terminosEnEs: enEs.terms }));
  process.exit(0);
}
console.log(`Prédica de prueba: ${pairs.length} líneas`);
console.log(`ES→EN  chrF ${esEn.chrf.toFixed(1)}  · términos de iglesia ${esEn.terms}%`);
console.log(`EN→ES  chrF ${enEs.chrf.toFixed(1)}  · términos de iglesia ${enEs.terms}%`);
if (process.argv.includes('--ejemplos')) {
  for (const i of [3, 12, 25, 40, 55, 70, 90, 110].filter(i => i < pairs.length)) {
    console.log(`\n  ES  ${esEn.srcs[i]}\n  →   ${esEn.hyps[i]}\n  ref ${esEn.refs[i]}`);
  }
}
