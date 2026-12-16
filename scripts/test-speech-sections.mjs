// Run with node scripts/test-speech-sections.mjs. Stub inference, not segmentation.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const {outputFiles} = await build({
  entryPoints:['src/lib/editor/bilingual.ts'], bundle:true, write:false, platform:'node', format:'esm',
  external:['mediabunny'],
  plugins:[{name:'stub-asr',setup(api){
    api.onResolve({filter:/^\.\/(whisper|videoLoader)$/},args=>({path:args.path,namespace:'stub'}));
    api.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:
      'export const extractAudioForWhisper=null, loadWhisper=()=>globalThis.runner, transcribe=(...args)=>globalThis.infer(...args);'
    }));
  }}]
});
const {bySection}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const hz=16000;
const audio=new Float32Array(20*hz);
audio.fill(.1,8*hz,14*hz);
let calls=0;
globalThis.runner={run(sample){
  assert.equal(sample.buffer,audio.buffer);
  assert.equal(sample.length,6.7*hz);
  return 'es';
}};
globalThis.infer=(samples,lang)=>{
  calls++;
  assert.equal(lang,'es');
  assert.equal(samples.length,6.7*hz);
  return [{text:'Dios',start:.2,end:6.2,words:[{text:'Dios',start:0,end:8}]}];
};
const signal=new AbortController().signal;
const run=(resume)=>bySection(audio,'auto',undefined,{},signal,undefined,resume);
const expected=[{text:'Dios',start:8,end:14,words:[{text:'Dios',start:8,end:14}]}];
assert.deepEqual(await run(),expected);
assert.deepEqual(await run({offset:4*hz,lines:[],language:'es'}),expected);
audio.fill(0);
await assert.rejects(run(),/No encontramos voz/);
assert.equal(calls,2);
console.log('OK: silencio, vista compartida, tiempos de frase y palabra, reanudación');
