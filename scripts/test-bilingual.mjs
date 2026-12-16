// Exercise the full 10-minute time axis without a model download.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const result=await build({
  entryPoints:['src/lib/editor/bilingual.ts'],bundle:true,platform:'node',format:'esm',write:false,
  external:['mediabunny'],
  plugins:[{name:'speech-stub',setup(b){
    b.onResolve({filter:/^\.\/(whisper|videoLoader)$/},({path})=>({path,namespace:'fake'}));
    b.onLoad({filter:/.*/,namespace:'fake'},()=>({contents:`
      export const loadWhisper=async()=>({run:async audio=>{globalThis.probeSize=audio.length;return "en"}});
      export const extractAudioForWhisper=()=>{};
      export async function transcribe(chunk){
        const end=chunk.length/16000;
        return [{start:0,end,text:'The world',words:[{start:0,end,text:'The world'}]}];
      }`}));
  }}]
});
const {bySection,spokenLanguage}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
assert.equal(spokenLanguage([{text:'Que el Señor te bendiga'}]),'es');
assert.equal(spokenLanguage([{text:'May the Lord bless you'}]),'en');
const audio=new Float32Array(600*16000).fill(.1);
const abort=new AbortController();
// A delayed onset used to produce a 30.2s probe. Keep padding in the
// language detector without trimming the actual recording.
audio.fill(0,0,16000);
const lines=await bySection(audio,'auto',null,{},abort.signal);
assert.equal(globalThis.probeSize,28*16000);
assert.ok(lines.length>=8);
assert.equal(lines[0].start,0);
assert.equal(lines.at(-1).end,600);
for(const [i,l] of lines.entries()){
  if(i) assert.equal(lines[i-1].end,l.start);
  assert.equal(l.words[0].start,l.start);
  assert.equal(l.words[0].end,l.end);
}
let saved;
await assert.rejects(bySection(audio,'auto',null,{},abort.signal,null,null,state=>{
  saved=state;
  throw Error('interrupted');
}),/interrupted/);
assert.ok(saved.offset>0 && saved.offset<audio.length);
assert.equal(saved.language,'en');
// The first section must not be recognized twice.
audio.fill(0,0,saved.offset);
assert.deepEqual(await bySection(audio,'auto',null,{},abort.signal,null,saved),lines);
abort.abort();
await assert.rejects(bySection(audio,'auto',null,{},abort.signal),{name:'AbortError'});
await assert.rejects(bySection(audio.fill(0),'auto',null,{},new AbortController().signal),/voz/);
console.log('Bilingüe OK · idiomas, tiempos de frases y palabras, silencio y cancelación');
const levels=await build({entryPoints:['src/lib/editor/speechLevel.ts'],bundle:true,write:false,format:'esm'});
const {prepareSpeech,hasSignal,postSpeech}=await import('data:text/javascript;base64,'+Buffer.from(levels.outputFiles[0].contents).toString('base64'));
const quiet=new Float32Array([0,-.001,.0005]);
assert(!hasSignal(new Float32Array(16000)));
assert(!hasSignal(quiet));
const normalized=prepareSpeech(quiet,true);
assert(hasSignal(normalized));
assert(Math.abs(normalized[1]+.01)<1e-6);
assert(!hasSignal(quiet));
assert.equal(prepareSpeech(quiet),quiet);
assert.deepEqual(quiet,normalized);
assert.deepEqual(prepareSpeech(new Float32Array([.75,-.8])),new Float32Array([.75,-.8]));

const tenMinutes=new Float32Array(600*16000);
tenMinutes[16000]=.5;
const part=tenMinutes.subarray(16000,66*16000);
let received;
postSpeech({postMessage(msg,transfer){received=structuredClone(msg,{transfer})}},7,part,{});
assert.equal(received.audio.buffer.byteLength,65*16000*4);
assert.equal(received.audio[0],.5);
assert.equal(tenMinutes[16000],.5);
assert.equal(tenMinutes.length,600*16000);
