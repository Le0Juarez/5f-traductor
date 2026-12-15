export const newFrame=()=>({ratio:0,scale:1,x:0,y:0,mode:'color',color:'#000000',blur:18,
  image:null as HTMLImageElement|null, effect:'none',photo:'none'});
export type Framing=ReturnType<typeof newFrame>;

export function frameSize(w:number,h:number,r:number){
  const side=Math.max(w,h);
  const even=(v:number)=>Math.max(2,2*Math.round(v/2));
  return r ? {width:even(side*Math.min(r,1)),height:even(side/Math.max(r,1))} : {width:w,height:h};
}
export function paintFrame(ctx:CanvasRenderingContext2D,src:VideoFrame|HTMLVideoElement,W:number,H:number,rotation:number,f?:Framing){
  const sw='videoWidth' in src?src.videoWidth:src.displayWidth;
  const sh='videoHeight' in src?src.videoHeight:src.displayHeight;
  const swap=rotation%180!==0, w=swap?sh:sw,h=swap?sw:sh;
  const draw=(x:number,y:number,a:number,b:number)=>{
    ctx.save();
    try{
      ctx.translate(x,y);
      ctx.rotate(rotation*Math.PI/180);
      const fw=swap?b:a,fh=swap?a:b;
      ctx.drawImage(src,-fw/2,-fh/2,fw,fh);
    }finally{ctx.restore();}
  };
  if(!f || (!f.ratio && f.scale===1 && !f.x && !f.y && f.effect==='none' && f.photo==='none')){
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
    ctx.filter=[f.effect,f.photo].filter(v=>v!=='none').join(' ')||'none';
    const k=Math.min(W/w,H/h)*f.scale;
    draw(W*(.5+f.x),H*(.5+f.y),w*k,h*k);
  } finally {ctx.restore();}
}
