import assert from 'node:assert/strict';
import {build} from 'esbuild';
const result=await build({stdin:{contents:`
  export * from './src/lib/editor/cueReview.ts';
  export {captionAt} from './src/lib/editor/subtitleRenderer.ts';
`,resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {inspectCues,trimOverlaps,syncTracks,captionAt}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const cue=(start,end,text)=>({start,end,text});
const base=[cue(0,2.1,'Hello my friend'),cue(2,4,'This is a longer example')];
const upper=[cue(.1,2.2,'Hello my friend'),cue(2.1,4.1,'Hola')];
const copy=structuredClone({base,upper});
const issues=inspectCues(base,upper,4);
for(const re of [/sin traducir/,/superpone/,/incompleta/,/fuera de rango/,/diferentes/])
  assert(issues.some(x=>re.test(x.reason)),String(re));
const fixed=syncTracks(base,upper,4);
assert(fixed.changed);
assert.deepEqual({base,upper},copy);
assert.equal(captionAt(fixed.main,2).text,base[1].text);
assert.equal(captionAt(fixed.upper,2).text,upper[1].text);
assert.equal(captionAt(fixed.main,4),null);
assert(!syncTracks(fixed.main,fixed.upper,4).changed);
const gap=[cue(1,2,'Hola'),cue(3,4,'Hola')];
assert(!syncTracks(fixed.main,gap,4).changed);
assert(!syncTracks(fixed.main,gap.slice(0,1),4).changed);
assert(inspectCues(fixed.main,gap.slice(0,1),4).some(x=>x.reason.includes('Falta')));
assert(inspectCues([cue(0,1,'Sí'),cue(1,2,'Sí')],null,3)[0].reason.includes('repetición'));
assert(inspectCues([cue(0,1,' ')],null,1)[0].reason.includes('vacío'));
const w=trimOverlaps([{...base[0],words:[cue(1.8,2.1,'friend')]},base[1]],4);
assert.equal(w[0].words[0].end,2);
const long=Array.from({length:900},(_,i)=>cue(i*2,i*2+1.9,'Hi '+i));
assert.deepEqual(inspectCues(long,long.map((c,i)=>({...c,text:'Hola '+i})),1800),[]);
const checkPair=(en,es)=>inspectCues([cue(0,2,en)],[cue(0,2,es)],2);
for(const [en,es,word,track] of [
  ['Elisha he flotar the axe.', 'Eliseo hace flotar el hacha.', 'flotar','main'],
  ['As one derribaba a tree', 'Mientras uno derribaba un árbol','derribaba','main'],
  ['They were praying','Ellos estaban praying','praying','second'],
]){
  const alerts=checkPair(en,es);
  assert.equal(alerts.length,1);
  assert.equal(alerts[0].track,track);
  assert(alerts[0].reason.includes(word));
}
assert.deepEqual(checkPair('A similar plan for Israel','Un plan similar para Israel'),[]);
console.log('OK · alertas, límites, palabras, pistas desiguales y 30 minutos');
