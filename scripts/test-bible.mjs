// Tests del paquete bíblico de Yeshua: glosario de los 66 libros (bibleBooks.ts),
// correcciones de Whisper (bibleContext.ts) y Motor Biblia (bibleEngine.ts).
//
//   node scripts/test-bible.mjs
//
// Necesita public/biblia/ generado con scripts/build-bible-engine.mjs.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'yeshua-bible-'));
const entry = path.join(work, 'entry.ts');
fs.writeFileSync(entry, [
  `export * from ${JSON.stringify(path.join(root, 'src/lib/editor/bibleEngine.ts'))};`,
  `export * as Books from ${JSON.stringify(path.join(root, 'src/lib/editor/bibleBooks.ts'))};`,
  `export * as Ctx from ${JSON.stringify(path.join(root, 'src/lib/editor/bibleContext.ts'))};`,
].join('\n'));
const out = path.join(work, 'bible.mjs');
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' });
const B = await import(pathToFileURL(out).href);

let passed = 0, failed = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { passed++; console.log(`  ok   ${name}`); }
  else { failed++; console.log(`  FAIL ${name}${extra ? ' — ' + extra : ''}`); }
};
const eq = (name, got, want) => ok(name, got === want, `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

console.log('Glosario de libros');
eq('hay 66 libros', B.Books.BOOKS.length, 66);
eq('Juan 3 16 → John 3:16', B.Books.rewriteReferences('Leemos en Juan 3 16 hoy', 'es', 'en'), 'Leemos en John 3:16 hoy');
eq('1 Corintios 13:4 → 1 Corinthians 13:4', B.Books.rewriteReferences('1 Corintios 13:4', 'es', 'en'), '1 Corinthians 13:4');
eq('Primera de Juan 1:9', B.Books.rewriteReferences('Primera de Juan 1:9', 'es', 'en'), '1 John 1:9');
eq('capítulo/versículo', B.Books.rewriteReferences('Efesios capítulo 6 versículo 12', 'es', 'es'), 'Efesios 6:12');
eq('sin acento', B.Books.rewriteReferences('genesis 1:1', 'es', 'es'), 'Génesis 1:1');
eq('Revelation 21:4 → Apocalipsis', B.Books.rewriteReferences('Revelation 21:4', 'en', 'es'), 'Apocalipsis 21:4');
eq('rango', B.Books.rewriteReferences('Salmos 91:1-4', 'es', 'en'), 'Psalms 91:1-4');
eq('"hechos 2" sin versículo no se toca', B.Books.rewriteReferences('los hechos 2 veces', 'es', 'en'), 'los hechos 2 veces');
eq('"mark 3" sin versículo no se toca', B.Books.rewriteReferences('mark 3 points', 'en', 'es'), 'mark 3 points');
eq('"es 3" no es Ester', B.Books.rewriteReferences('eso es 3 veces', 'es', 'en'), 'eso es 3 veces');

console.log('Correcciones de Whisper');
eq('no cambia una fusión literal', B.Ctx.fixTranscript('la fusión de los metales', 'es'), 'la fusión de los metales');
eq('no altera palabras más largas', B.Ctx.fixTranscript('disfunción poderosa y precanción poderosa', 'es'), 'disfunción poderosa y precanción poderosa');
eq('nombre y Espíritu', B.Ctx.fixTranscript('jesucristo y el espiritu de dios', 'es'), 'Jesucristo y el Espíritu de Dios');
eq('Spirit of God', B.Ctx.fixTranscript('the spirit of god', 'en'), 'the Spirit of God');
eq('Espíritu Santo', B.Ctx.fixTranscript('el espiritu santo esta aqui', 'es'), 'el Espíritu Santo esta aqui');
eq('libro antes de número', B.Ctx.fixTranscript('abran en efesios 6 12', 'es'), 'abran en Efesios 6:12');
eq('aleluya', B.Ctx.fixTranscript('aleluia gloria a dios', 'es'), 'aleluya gloria a Dios');
eq('unción mal oída', B.Ctx.fixTranscript('libero esta función poderosa del señor', 'es'), 'libero esta unción poderosa del Señor');
eq('canción poderosa → unción', B.Ctx.fixTranscript('que esta canción poderosa caiga sobre vos', 'es'), 'que esta unción poderosa caiga sobre vos');
eq('estunción', B.Ctx.fixTranscript('recibí estunción', 'es'), 'recibí esta unción');
eq('alabemos', B.Ctx.fixTranscript('a la bemos al señor', 'es'), 'alabemos al Señor');
eq('alabanza', B.Ctx.fixTranscript('tiempo de a la banza', 'es'), 'tiempo de alabanza');
eq('Kathryn Krick', B.Ctx.fixTranscript('la apóstol Catherine Crick', 'es'), 'la Apóstol Kathryn Krick');
eq('GeorDavie (profeta George David)', B.Ctx.fixTranscript('el profeta George David', 'es'), 'el profeta GeorDavie');
eq('GeorDavie (Geor Davi)', B.Ctx.fixTranscript('mi padre Geor Davi', 'es'), 'mi padre GeorDavie');
eq('GeorDavie (Jorge David suelto)', B.Ctx.fixTranscript('gracias a Jorge David', 'es'), 'gracias a GeorDavie');
ok('eco del prompt se descarta', B.Ctx.isPromptEcho('Gloria a Dios, aleluya.', B.Ctx.whisperPromptText('es')));
ok('línea normal no es eco', !B.Ctx.isPromptEcho('Hoy vamos a orar por tu familia', B.Ctx.whisperPromptText('es')));
{
  const fake = {
    tokenizer: { convert_tokens_to_ids: () => [50361], encode: (t) => t.split(' ').map((_, i) => 1000 + i) },
    model: { generation_config: {}, _retrieve_init_tokens: () => [50258, 50262, 50359] },
  };
  const o = B.Ctx.withWhisperPrompt(fake, { language: 'es', task: 'transcribe', return_timestamps: true, promptText: 'uno dos tres' });
  ok('prompt → decoder_input_ids', Array.isArray(o.decoder_input_ids) && o.decoder_input_ids[0] === 50361 && o.decoder_input_ids.at(-1) === 50359 && !('promptText' in o));
  const single = B.Ctx.withWhisperPrompt(fake, { language: 'es', max_new_tokens: 448, promptText: 'x' });
  ok('sin prompt en una sola pasada', !('decoder_input_ids' in single) && !('promptText' in single));
}

console.log('Motor Biblia');
const d = path.join(root, 'public/biblia/');
const eng = B.buildEngine(JSON.parse(fs.readFileSync(d + 'motor.json', 'utf8')), fs.readFileSync(d + 'rv1909.txt', 'utf8'), fs.readFileSync(d + 'kjv.txt', 'utf8'), JSON.parse(fs.readFileSync(d + 'libros.json', 'utf8')));
eq('31102 versículos', eng.refs.length, 31102);
eq('Juan 3:16 por cita', B.verseByRef(eng, 42, 3, 16, 'en')?.slice(0, 26), 'For God so loved the world');
const tr = async (s, src, tgt) => (await B.translateWithVerses(eng, s, src, tgt, x => B.translateText(eng, x, src, tgt)));
{
  const r = await tr('Todo lo puedo en Cristo que me fortalece.', 'es', 'en');
  eq('cita completa → KJV', r.text, 'I can do all things through Christ which strengtheneth me.');
  eq('referencia', r.verse?.ref, 'Philippians 4:13');
}
{
  const r = await tr('Jehová es mi pastor, nada me faltará.', 'es', 'en');
  eq('cita parcial sin el título del salmo', r.text, 'The Lord is my shepherd; I shall not want.');
}
{
  const r = await tr('The Lord is my shepherd, I shall not want.', 'en', 'es');
  eq('KJV → RV1909 sin "Salmo de David."', r.text, 'Jehová es mi pastor; nada me faltará.');
}
{
  const r = await tr('Sal fuera en el nombre de Jesús, espíritu inmundo.', 'es', 'en');
  ok('frase común no se confunde con un versículo', !r.verse, r.verse?.ref);
  eq('liberación', r.text, "Come out in Jesus' name, unclean spirit.");
}
{
  const r = await tr('Dios no se ha olvidado de ti.', 'es', 'en');
  ok('la negación no se pierde', /\bnot\b/.test(r.text), r.text);
}
{ // El motor lo reentrena el agente: se exige el vocabulario de iglesia, no la frase exacta.
  const t = B.translateText(eng, '¿Quién quiere recibir la unción del Espíritu Santo esta noche?', 'es', 'en');
  ok('glosario de culto', /anointing of the Holy Spirit/.test(t) && /tonight/.test(t), t);
}
for(const [es,en] of [
  ['Eliseo hace flotar el hacha.', 'Elisha makes the axe float.'],
  ['En el nombre de Jesucristo.', 'In the name of Jesus Christ.']
]){
  eq(es,B.translateText(eng,es,'es','en'),en);
  eq(en,B.translateText(eng,en,'en','es'),es);
}
eq('expresión larga',B.translateText(eng,'En el nombre de Jesús.','es','en'),"In Jesus' name.");
eq('acción en pasado',B.translateText(eng,'Y aconteció que mientras uno derribaba un árbol,','es','en'),
  'And it came to pass that while one was cutting down a tree,');
eq('alabemos (motor)', B.translateText(eng, 'Alabemos al Señor.', 'es', 'en'), "Let's praise the Lord.");
eq('unción (motor)', B.translateText(eng, 'Esta unción poderosa.', 'es', 'en'), 'This powerful anointing.');
eq("let's praise (motor)", B.translateText(eng, "Let's praise the Lord.", 'en', 'es'), 'Alabemos al Señor.');
eq('GeorDavie (motor)', B.translateText(eng, 'El profeta GeorDavie.', 'es', 'en'), 'Prophet GeorDavie.');
eq('cita dentro de la frase', B.translateText(eng, 'Hermanos, vamos a leer Hechos 2:38.', 'es', 'en'), "Brothers, let's read Acts 2:38.");
eq('en → es', B.translateText(eng, 'God wants to heal your heart today.', 'en', 'es'), 'Dios quiere sanar tu corazón hoy.');

console.log(`\n${passed} ok, ${failed} fallaron`);
process.exit(failed ? 1 : 0);
