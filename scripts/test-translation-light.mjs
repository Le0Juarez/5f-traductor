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
          async text => { stats.calls++; return stats.fixture?.[text] ?? target + text } : null;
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
// Translation fixtures verify context delivery and timing, not model accuracy.
const auto=(lines,src='es')=>translateLines(lines,src,src==='es'?'en':'es',undefined,undefined,'auto',false);
const cues=(a,b,start=2.1)=>[{start:0,end:2,text:a},{start,end:4,text:b}];
for(const [src,a,b,translation] of [
  ['es','Quiero que','sepas que Dios te ama.','I want you to know that God loves you.'],
  ['en','We believe','that God is with us.','Creemos que Dios está con nosotros.']
]){
  const input=cues(a,b);
  stats.calls=0;
  stats.fixture={[a+' '+b]:translation};
  const output=await auto(input,src);
  assert.equal(stats.calls,1);
  assert.equal(output.map(l=>l.text).join(' '),translation);
  assert.deepEqual(output.map(l=>[l.start,l.end]),[[0,2],[2.1,4]]);
}
stats.fixture={};
for(const input of [
  cues('Quiero que','sepas la verdad.',2.9),
  cues('Quiero que','sepas la verdad.',1.9),
  cues('Tené fe.','porque Dios es bueno.'),
  cues('Quiero que','— respondas ahora.'),
  cues('Como dice en','juan 3:16.')
]){
  stats.calls=0;
  await auto(input);
  assert.equal(stats.calls,2);
}
stats.fixture={'Quiero que sepas la verdad.':'OK'};
const fallbackPair=await auto(cues('Quiero que','sepas la verdad.'));
assert.deepEqual(fallbackPair.map(l=>l.text),['enQuiero que','ensepas la verdad.']);
stats.fixture={};
const repeated=Array.from({length:120},(_,i)=>cues('Quiero que','sepas la verdad.').map(l=>({...l,start:l.start+i*5,end:l.end+i*5}))).flat();
stats.calls=0;
const translated=await auto(repeated);
assert.equal(translated.length,240);
assert.equal(stats.calls,1);
assert.deepEqual(translated.map(l=>l.start),repeated.map(l=>l.start));
stats.available = false;
const fallback = await translateLines(lines.slice(0,1), 'es', 'en', undefined, undefined, 'auto', false);
assert.equal(stats.loads, 2);
assert.equal(fallback[0].text, 'fallback Amen');
console.log('OK: timing, repeated phrases, both directions, verses and fallback');

// Run production normalization and sentence caching without downloading weights.
const gl=await build({entryPoints:['src/lib/editor/glossary.ts'],platform:'node',bundle:true,format:'esm',write:false});
const {sinVoseo,sentenceTranslator}=await import('data:text/javascript;base64,'+Buffer.from(gl.outputFiles[0].text).toString('base64'));
assert.equal(sinVoseo('Vos sabés que estoy con vos.'),'Tú sabes que estoy contigo.');
assert.equal(sinVoseo('Para vos y por vos, en vos y sobre vos.'),'Para ti y por ti, en ti y sobre ti.');
assert.equal(sinVoseo('Yo recibí ayuda. Ayer salí. Cuando abrí la puerta.'),'Yo recibí ayuda. Ayer salí. Cuando abrí la puerta.');
assert.equal(sinVoseo('Recibí esta palabra. Abrí la puerta.'),'Recibe esta palabra. Abre la puerta.');
const calls=[];
const translate=sentenceTranslator('es','en',async s=>{calls.push(s);return s});
for(let i=0;i<120;i++){
  const text='Estoy con vos. Frase '+i+'.';
  assert.equal(await translate(text),'Estoy contigo. Frase '+i+'.');
}
assert.equal(calls.length,121);
await translate('Estoy con vos!');
assert.equal(calls.length,122);
let tries=0;
const retry=sentenceTranslator('en','es',async s=>{if(!tries++)throw Error('fail');return s});
await assert.rejects(retry('Hello.'));
assert.equal(await retry('Hello.'),'Hello.');
console.log('OK: voseo, testimonios, reutilización de oraciones y reintentos');
