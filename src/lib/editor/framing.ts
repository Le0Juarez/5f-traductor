import {keyed} from './chroma';
import {sample,type Key} from './motion';
import { renderCaption } from './subtitleRenderer';
import type { SubtitleStyle } from '../styleSerializer';
export type Title={keys?:Key[],text:string,start:number,end:number,style:SubtitleStyle};
export const newFrame=()=>({keys:undefined as Key[]|undefined,ratio:0,scale:1,x:0,y:0,mode:'color',color:'#000000',blur:18,
  image:null as HTMLImageElement|null, effect:'none',photo:'none',angle:0,brightness:100,contrast:100,saturation:100,
  perCut:{} as Record<string,{transition:string,transitionMs:number}>,
  range:{} as Partial<Record<'effect'|'photo',{start:number,end:number}>>,
  keyColor:'',tolerance:95,softness:40,transitionMs:600,transition:'',points:[] as number[],titles:[] as Title[]});
export type Framing=ReturnType<typeof newFrame>;

export function frameSize(w:number,h:number,r:number){
  const side=Math.max(w,h);
  const even=(v:number)=>Math.max(2,2*Math.round(v/2));
  return r ? {width:even(side*Math.min(r,1)),height:even(side/Math.max(r,1))} : {width:w,height:h};
}
export function paintFrame(ctx:CanvasRenderingContext2D,src:VideoFrame|HTMLVideoElement,W:number,H:number,rotation:number,f?:Framing){
  const time='currentTime' in src?src.currentTime:src.timestamp/1e6;
  for(const key of ['effect','photo'] as const){
    const r=f?.range[key];
    if(f&&r&&(time<r.start||time>=r.end))f={...f,[key]:'none'};
  }
  if(f?.keys?.length){
    const p=sample(f.keys,time);
    f={...f,x:f.x+p.x,y:f.y+p.y,scale:f.scale*p.scale,angle:f.angle+p.angle};
  }
  const sw='videoWidth' in src?src.videoWidth:src.displayWidth;
  const sh='videoHeight' in src?src.videoHeight:src.displayHeight;
  const swap=rotation%180!==0, w=swap?sh:sw,h=swap?sw:sh;
  const draw=(x:number,y:number,a:number,b:number,foreground=false)=>{
    ctx.save();
    try{
      ctx.translate(x,y);
      ctx.rotate((rotation+(f?.angle||0))*Math.PI/180);
      const fw=swap?b:a,fh=swap?a:b;
      const source=foreground&&f?.keyColor?keyed(ctx,src,Math.min(sw,Math.ceil(fw)),Math.min(sh,Math.ceil(fh)),f.keyColor,f.tolerance,f.softness):src;
      ctx.drawImage(source,-fw/2,-fh/2,fw,fh);
    }finally{ctx.restore();}
  };
  if(!f || (!f.keyColor && !f.ratio && f.scale===1 && !f.x && !f.y && !f.angle && f.brightness===100 && f.contrast===100 && f.saturation===100 && f.effect==='none' && f.photo==='none')){
    draw(W/2,H/2,W,H);
    return;
  }
  ctx.save();
  try{
    ctx.fillStyle=f.color;
    ctx.fillRect(0,0,W,H);
    if(f.mode==='image' && f.image){
      const img=f.image, k=Math.max(W/img.naturalWidth,H/img.naturalHeight);
      const a=img.naturalWidth*k,b=img.naturalHeight*k;
      ctx.drawImage(img,(W-a)/2,(H-b)/2,a,b);
    }else if(f.mode==='blur'){
      const radius=f.blur*Math.min(W,H)/720;
      const k=Math.max((W+radius*5)/w,(H+radius*5)/h);
      ctx.filter='blur('+radius+'px)';
      draw(W/2,H/2,k*w,k*h);
    }
    ctx.filter=[f.effect,f.photo,f.brightness===100?'none':'brightness('+f.brightness+'%)',
      f.contrast===100?'none':'contrast('+f.contrast+'%)',f.saturation===100?'none':'saturate('+f.saturation+'%)'].filter(v=>v!=='none').join(' ')||'none';
    const k=Math.min(W/w,H/h)*f.scale;
    draw(W*(.5+f.x),H*(.5+f.y),w*k,h*k,true);
  } finally {ctx.restore();}
}

export function finishFrame(ctx:CanvasRenderingContext2D,width:number,height:number,t:number,f?:Framing){
  if(!f)return;
  if(f.points.length){
    for(const mark of f.points){
      const {transition,transitionMs}=f.perCut[mark]??f;
      if(!transition)continue;
      const span=transitionMs/2000;
      const delta=Math.abs(mark-t);
      if(delta>=span)continue;
      ctx.save();
      const u=1-delta/span;
      ctx.fillStyle=transition==='flash'?'white':'black';
      if(transition==='curtain'){
        ctx.fillRect(0,0,width*u/2,height);
        ctx.fillRect(width*(1-u/2),0,width*u/2,height);
      }else if(transition==='bars'){
        for(let i=0;i<10;i++)ctx.fillRect(0,height*i/10,width,height*u/10+1);
      }else if(transition==='iris'){
        ctx.beginPath();ctx.rect(0,0,width,height);
        ctx.moveTo(width/2+Math.hypot(width,height)*(1-u)/2,height/2);
        ctx.arc(width/2,height/2,Math.hypot(width,height)*(1-u)/2,0,Math.PI*2);
        ctx.fill('evenodd');
      }else{
        ctx.globalAlpha=u;
        ctx.fillRect(0,0,width,height);
      }
      ctx.restore();break;
    }
  }
  for(const item of f.titles){
    if(t<item.start||t>=item.end)continue;
    if(item.keys?.length){
      const p=sample(item.keys,t);
      ctx.save();
      try{
        ctx.translate(width*(.5+p.x),height*(.5+p.y));
        ctx.rotate(p.angle*Math.PI/180);
        ctx.scale(p.scale,p.scale);
        ctx.translate(-width/2,-height/2);
        renderCaption({ctx,width,height},item.style,item.text,(t-item.start)/(item.end-item.start));
      }finally{ctx.restore()}
      continue;
    }
    if(t>=item.start && t<item.end)renderCaption({ctx,width,height},item.style,item.text,(t-item.start)/(item.end-item.start));
  }
}
