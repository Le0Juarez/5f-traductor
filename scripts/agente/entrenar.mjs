// Agente del motor · paso 3: reentrena, toma el examen y decide si publica.
// Publica (deja public/biblia/motor.json nuevo) sólo si el promedio ES→EN / EN→ES no baja
// más de 0,3 puntos respecto del último publicado; si baja, vuelve al motor anterior.
// Anota todo en data/iglesia/puntajes.json y escribe data/iglesia/informe.md.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const motorPath = path.join(root, 'public', 'biblia', 'motor.json');
const histPath = path.join(root, 'data', 'iglesia', 'puntajes.json');
const node = (script, args = []) => execFileSync(process.execPath, [path.join(root, script), ...args], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });

const hist = fs.existsSync(histPath) ? JSON.parse(fs.readFileSync(histPath, 'utf8')) : [];
const backup = motorPath + '.anterior';
fs.copyFileSync(motorPath, backup);
const antes = hist.filter(h => h.publicado).at(-1) ?? JSON.parse(node('scripts/eval-motor.mjs', ['--json']).trim().split('\n').at(-1));
const prom = r => (r.esEn + r.enEs) / 2;

node('scripts/build-bible-engine.mjs');
const ahora = JSON.parse(node('scripts/eval-motor.mjs', ['--json']).trim().split('\n').at(-1));
const yt = fs.existsSync(path.join(root, 'corpus', 'youtube.tsv'))
  ? fs.readFileSync(path.join(root, 'corpus', 'youtube.tsv'), 'utf8').split('\n').filter(Boolean).length : 0;
const publicado = prom(ahora) >= prom(antes) - 0.3;
if (!publicado) fs.copyFileSync(backup, motorPath);
fs.rmSync(backup);

const entrada = { fecha: new Date().toISOString().slice(0, 10), ...ahora, paresYoutube: yt, publicado };
hist.push(entrada);
fs.writeFileSync(histPath, JSON.stringify(hist, null, 1));

const ult = hist.filter(h => h.publicado);
const ganancia = ult.length >= 2 ? prom(ult.at(-1)) - prom(ult.at(-2)) : null;
const informe = [
  '# Informe del agente del motor',
  '',
  `Última corrida: ${entrada.fecha} — ${publicado ? '✅ motor nuevo publicado' : '⏸ no se publicó (el puntaje bajó)'}`,
  '',
  `| | Antes | Ahora |`,
  `|---|---|---|`,
  `| Español → inglés | ${antes.esEn} | ${ahora.esEn} |`,
  `| Inglés → español | ${antes.enEs} | ${ahora.enEs} |`,
  `| Términos de iglesia ES→EN | ${antes.terminosEsEn ?? '—'}% | ${ahora.terminosEsEn}% |`,
  '',
  `Pares de prédicas de YouTube aprendidos: ${yt}`,
  '',
  'Puntaje (0–100): > 65 casi no se corrige · 55–65 se corrigen detalles · < 55 hay que corregir bastante.',
  ganancia === null ? '' : `Última mejora: ${ganancia >= 0 ? '+' : ''}${ganancia.toFixed(1)} puntos. ${ganancia < 1 ? 'Se está estabilizando: con este tipo de datos ya aprendió casi todo.' : 'Todavía está aprendiendo.'}`,
  '',
  '## Historial',
  '',
  '| Fecha | ES→EN | EN→ES | Pares YouTube | Publicado |',
  '|---|---|---|---|---|',
  ...hist.slice(-30).reverse().map(h => `| ${h.fecha} | ${h.esEn} | ${h.enEs} | ${h.paresYoutube ?? 0} | ${h.publicado ? 'sí' : 'no'} |`),
  ''
].join('\n');
fs.writeFileSync(path.join(root, 'data', 'iglesia', 'informe.md'), informe);
console.log(informe);
