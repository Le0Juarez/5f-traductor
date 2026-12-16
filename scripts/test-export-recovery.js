// Browser regression test. Bundle this entry with esbuild and call runExportChecks
// on a 15 s 320x240 H.264/AAC fixture in a dedicated Chromium page.
// The stalled flush test uses the real foreground timeout.
import {fastBurnVideo} from '../src/lib/editor/fastBurner';
export async function runExportChecks(file) {
  for (const [mode, expected] of Object.entries({
    normal:['done'], fail:['retry','done'], cut:['retry','done'],
    always:['retry'], split:[], hang:['retry','done']
  })) {
    const result = await attempt(file, mode);
    if (result.progress.join() !== expected.join() || result.parts ||
        result.states.length !== (expected.includes('retry') ? 2 : 1) ||
        result.states.some(state => state !== 'closed') ||
        Boolean(result.error) === expected.includes('done')) {
      throw Error(mode + ' ' + JSON.stringify(result));
    }
  }
}

async function attempt(file, mode) {
 const E=window.VideoEncoder;
 const opened=[],progress=[];
 let parts=0;
 window.VideoEncoder=class extends E{
   constructor(opts){super(opts);opened.push(this)}
   configure(config){
     if(mode==='always'||mode==='split'||(['cut','fail'].includes(mode)&&opened.length===1))throw new DOMException('simulated','OperationError');
     super.configure(config);
   }
   flush(){
     if(mode==='hang'&&opened.length===1)return new Promise(()=>{});
     return super.flush();
   }
 };
 try{
 const opts={file,width:320,height:240,durationSec:15,captions:[{start:0,end:15,text:'La fe mueve montañas'}],
 second:{lines:[{start:0,end:15,text:'Faith moves mountains'}],color:'#ffff00',scale:.95},
 style:{font:'Arial',size:.062,color:'#ffffff',stroke:'#000000',strokeWidth:.05,weight:700,position:'bottom',offsetY:.12},
 split:mode==='split'?{atSec:[6],onPart:()=>parts++}:undefined};
 if(mode==='cut') opts.edits={cuts:[{start:2,end:4}],music:null,overlays:[],origVolume:1};
 const result=await fastBurnVideo(opts,p=>{if(p.retry)progress.push('retry');if(p.stage==='done')progress.push('done')});
 if (!result.blob.size || result.durationSec !== (mode === 'cut' ? 13 : 15)) throw Error('Invalid output');
 return {progress,parts,states:opened.map(x=>x.state)};
 }catch(e){return {error:String(e),progress,parts,states:opened.map(x=>x.state)}}finally{window.VideoEncoder=E}
}
