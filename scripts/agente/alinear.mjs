// Agente del motor · paso 2: empareja las frases del video doblado (español) con las del
// original (inglés) y guarda sólo los pares en los que confía.
//
// El doblaje no tiene los mismos tiempos que el original, así que no alcanza con cortar por
// segundos. Se arma una alineación (programación dinámica, como Gale-Church) que mira:
//   · el diccionario del propio motor: cuántas palabras de la frase en español tienen su
//     traducción en la frase en inglés;
//   · el largo de las dos frases;
//   · en qué parte del video está cada una (en proporción a la duración).
// Lee corpus/raw/*.json, agrega a corpus/youtube.tsv y mueve lo procesado a corpus/raw/hecho/.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const rawDir = path.join(root, 'corpus', 'raw');
const doneDir = path.join(rawDir, 'hecho');
const outFile = path.join(root, 'corpus', 'youtube.tsv');
fs.mkdirSync(doneDir, { recursive: true });

const motor = JSON.parse(fs.readFileSync(path.join(root, 'public', 'biblia', 'motor.json'), 'utf8'));
const LEX = motor.lex.es2en;           // palabra es → [[en, p], …]
const PHR = motor.es2en;               // palabra/frase es → [[en, logp], …]

const STOP_ES = new Set('de la que el en y a los se del las un por con no una su para es al lo como más pero sus le ya o este sí porque esta entre cuando muy sin sobre también me hasta hay donde quien desde todo nos durante todos uno les ni contra otros ese eso ante ellos e esto mí antes algunos qué unos yo otro otras otra él tanto esa estos mucho quienes nada muchos cual poco ella estar estas algunas algo nosotros mi mis tú te ti tu tus ellas nosotras vosotros vosotras os mío mía míos mías tuyo tuya tuyos tuyas suyo suya suyos suyas nuestro nuestra nuestros nuestras vuestro vuestra vuestros vuestras esos esas estoy estás está estamos estáis están esté estés estemos estéis estén voy va vamos'.split(' '));
const words = s => (s.toLowerCase().match(/[\p{L}\p{N}']+/gu) || []);

/** Junta los subtítulos en unidades de 6–16 palabras, cortando en las pausas. */
function units(cues) {
  const out = [];
  let cur = null;
  for (const [s, e, t] of cues) {
    const gap = cur ? s - cur.end : 0;
    if (cur && (gap > 0.9 || cur.n >= 16 || (cur.n >= 6 && /[.!?…]$/.test(cur.text)))) { out.push(cur); cur = null; }
    if (!cur) cur = { start: s, end: e, text: t, n: words(t).length };
    else { cur.end = Math.max(cur.end, e); cur.text += ' ' + t; cur.n += words(t).length; }
  }
  if (cur) out.push(cur);
  return out.filter(u => u.n >= 2);
}

function translationsOf(w) {
  const set = new Set([w]);
  for (const [t] of LEX[w] || []) set.add(t);
  for (const [t] of PHR[w] || []) for (const x of t.split(' ')) set.add(x);
  return set;
}
const cache = new Map();
const trans = w => cache.get(w) || (cache.set(w, translationsOf(w)), cache.get(w));

function similarity(es, en) {
  const ew = new Set(words(en));
  const content = words(es).filter(w => !STOP_ES.has(w) && w.length > 2);
  if (!content.length) return 0;
  let hit = 0;
  for (const w of content) for (const t of trans(w)) if (ew.has(t)) { hit++; break; }
  return hit / content.length;
}

function align(A, B, durA, durB) {
  const n = A.length, m = B.length;
  const pos = (u, d) => ((u.start + u.end) / 2) / d;
  const BAND = 0.05; // ±5 % del video
  const SKIP = -0.35;
  const NEG = -1e9;
  const score = new Float64Array((n + 1) * (m + 1)).fill(NEG);
  const back = new Int8Array((n + 1) * (m + 1));
  const idx = (i, j) => i * (m + 1) + j;
  score[0] = 0;
  const join = (arr, a, b) => ({ start: arr[a].start, end: arr[b - 1].end, text: arr.slice(a, b).map(u => u.text).join(' ') });
  const pairScore = (ua, ub) => {
    const sim = similarity(ua.text, ub.text);
    const r = Math.max(1, ub.text.length) / Math.max(1, ua.text.length);
    const lenPen = Math.abs(Math.log(r / 0.88));
    const tPen = Math.abs(pos(ua, durA) - pos(ub, durB)) * 12;
    return { s: sim * 2.2 - lenPen - tPen, sim, lenPen };
  };
  const moves = [[1, 1], [1, 2], [2, 1], [1, 0], [0, 1]];
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      if (i === 0 && j === 0) continue;
      const pa = i < n ? pos(A[i], durA) : 1, pb = j < m ? pos(B[j], durB) : 1;
      if (Math.abs(pa - pb) > BAND && i > 0 && j > 0 && i < n && j < m) continue;
      let best = NEG, bm = -1;
      moves.forEach(([di, dj], k) => {
        if (i - di < 0 || j - dj < 0) return;
        const prev = score[idx(i - di, j - dj)];
        if (prev <= NEG / 2) return;
        let s;
        if (di === 0 || dj === 0) s = SKIP;
        else s = pairScore(join(A, i - di, i), join(B, j - dj, j)).s - (di + dj > 2 ? 0.15 : 0);
        if (prev + s > best) { best = prev + s; bm = k; }
      });
      score[idx(i, j)] = best;
      back[idx(i, j)] = bm;
    }
  }
  const pairs = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    const k = back[idx(i, j)];
    if (k < 0) break;
    const [di, dj] = moves[k];
    if (di && dj) {
      const ua = join(A, i - di, i), ub = join(B, j - dj, j);
      const ps = pairScore(ua, ub);
      pairs.push({ es: ua.text, en: ub.text, ...ps });
    }
    i -= di; j -= dj;
  }
  return pairs.reverse();
}

const seen = new Set(fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8').split('\n').map(l => l.split('\t')[0]) : []);
let added = 0, total = 0;
const report = [];
for (const f of fs.readdirSync(rawDir).filter(f => f.endsWith('.json'))) {
  const data = JSON.parse(fs.readFileSync(path.join(rawDir, f), 'utf8'));
  const A = units(data.es.cues), B = units(data.en.cues);
  const durA = A.at(-1)?.end || 1, durB = B.at(-1)?.end || 1;
  const pairs = align(A, B, durA, durB);
  const good = pairs.filter(p => p.sim >= 0.34 && p.lenPen <= 0.55 && words(p.es).length >= 3 && words(p.en).length >= 3);
  total += pairs.length;
  const lines = [];
  for (const p of good) {
    const es = p.es.replace(/\s+/g, ' ').trim(), en = p.en.replace(/\s+/g, ' ').trim();
    if (seen.has(es)) continue;
    seen.add(es);
    lines.push(`${es}\t${en}`);
  }
  if (lines.length) fs.appendFileSync(outFile, lines.join('\n') + '\n');
  added += lines.length;
  report.push(`- ${data.es.titulo || data.es.id}: ${good.length} pares buenos de ${pairs.length}`);
  fs.renameSync(path.join(rawDir, f), path.join(doneDir, f));
}
fs.writeFileSync(path.join(root, 'corpus', 'ultimo-alineado.md'), report.join('\n') + `\n\nTotal: ${added} pares nuevos (de ${total} candidatos).\n`);
console.log(report.join('\n'));
console.log(`Pares nuevos: ${added}`);
