// node scripts/test-word-effects.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const bundle=await build({
  entryPoints:['src/lib/editor/subtitleRenderer.ts'],bundle:true,
  platform:'node',format:'esm',write:false
});
const {drawCaptionsAt}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const cues=[{start:0,end:2,text:'Have faith',words:[
  {text:'Have',start:0,end:1.6},{text:'faith',start:1.6,end:2}
]}];
const upper={lines:[{start:0,end:2,text:'Ten fe'}],color:'#FFFF00',scale:.95};
function paint(animation,wordTrack,t,second=upper) {
  const draws=[],fills=[];
  const ctx={
    save(){},restore(){},translate(){},scale(){},strokeText(){},
    beginPath(){},moveTo(){},lineTo(){},quadraticCurveTo(){},closePath(){},arcTo(){},
    measureText:s=>({width:s.length*10}),fill(){fills.push(this.fillStyle)},
    fillText(text,x,y){draws.push({text,x,y,color:this.fillStyle})}
  };
  const style={font:'Arial',weight:700,size:.06,position:'bottom',color:'#FFFFFF',
    animation,wordTrack,highlightColor:'#075B50'};
  drawCaptionsAt({ctx,width:640,height:360},style,cues,t,second);
  return {draws,fills};
}
const early=paint('revealWords','both',.3).draws;
assert.deepEqual(early.map(d=>d.text),['Have','Ten']);
assert.ok(early[0].y>early[1].y);
assert.deepEqual(paint('revealWords','both',1.4).draws.map(d=>d.text),['Have','Ten','fe']);
const late=paint('revealWords','both',1.8).draws;
assert.deepEqual(late.map(d=>d.text),['Have','faith','Ten','fe']);
assert.equal(early[0].x,late[0].x);
assert.deepEqual(paint('spotlight','both',.4).fills,['#075B50','#075B50']);
assert.deepEqual(paint('spotlight','second',.4).draws.map(d=>d.text),['Have faith','Ten','fe']);
assert.deepEqual(paint('spotlight','main',.4).draws.map(d=>d.text),['Have','faith','Ten fe']);
assert.deepEqual(paint('karaoke',undefined,.4).draws.map(d=>d.text),['Have','faith','Ten fe']);
assert.equal(paint('spotlight','second',.4,null).fills.length,1);
console.log('OK · tiempos reales y estimados, dos pistas, posición estable y compatibilidad');
