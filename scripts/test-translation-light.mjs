import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Exercise the real caption loop offline with instrumented engine adapters.
globalThis.self = {};
globalThis.stats = { calls: 0, loads: 0, verses: 0, available: true };
const {outputFiles} = await build({
  entryPoints: ['src/lib/editor/translateLocal.ts'],
  platform: 'node', bundle: true, format: 'esm', write: false,
  plugins: [{name: 'instrument-engines', setup(b) {
    b.onResolve({filter: /^\.\/(neuralTranslate|bibleEngine)$/}, args => ({path: args.path, namespace: 'stub'}));
    b.onLoad({filter: /.*/, namespace: 'stub'}, ({path}) => ({
      contents: path.endsWith('neuralTranslate') ? `
        export const neuralTranslator = async (_, target) => stats.available ?
          async text => { stats.calls++; return target + text } : null;
      ` : `
        export const loadBibleEngine = async () => { stats.loads++; return {} };
        export const translateText = (_, text) => 'fallback ' + text;
        export const translateWithVerses = async (_, text, s, t, base) => {
          stats.verses++;
          return { text: await base(text) };
        };
      `
    }));
  }}]
});
const {translateLines} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const lines = Array.from({length:120}, (_, i) => ({
  start:i*5, end:i*5+5, text:['Amen', 'amen', 'Amen!'][i%3]
}));
for (const [source,target] of [['es','en'],['en','es']]) {
  stats.calls = 0;
  const out = await translateLines(lines, source, target, undefined, undefined, 'auto', false);
  assert.deepEqual(out, lines.map(l => ({...l, text:target+l.text})));
  assert.equal(stats.calls, 3);
  assert.equal(stats.loads, 0);
}
await translateLines(lines.slice(0,1), 'es', 'en');
assert.equal(stats.loads, 1);
assert.equal(stats.verses, 1);
stats.available = false;
const fallback = await translateLines(lines.slice(0,1), 'es', 'en', undefined, undefined, 'auto', false);
assert.equal(stats.loads, 2);
assert.equal(fallback[0].text, 'fallback Amen');
console.log('OK: timing, repeated phrases, both directions, verses and fallback');
