// Reuse one surface per renderer. Only the foreground goes through the color key.
const surfaces=new WeakMap<CanvasRenderingContext2D,CanvasRenderingContext2D>();
export function keyed(owner:CanvasRenderingContext2D,src:HTMLVideoElement|VideoFrame,w:number,h:number,color:string,tolerance:number,softness:number){
  let c=surfaces.get(owner);
  if(!c){
    c=document.createElement('canvas').getContext('2d',{willReadFrequently:true})!;
    surfaces.set(owner,c);
  }
  if(c.canvas.width!==w)c.canvas.width=w;
  if(c.canvas.height!==h)c.canvas.height=h;
  c.drawImage(src,0,0,w,h);
  const pixels=c.getImageData(0,0,w,h),data=pixels.data;
  const n=parseInt(color.slice(1),16),r=n>>16,g=(n>>8)&255,b=n&255;
  const inner=tolerance*tolerance,outer=(tolerance+softness)**2;
  for(let i=0;i<data.length;i+=4){
    const dr=data[i]-r,dg=data[i+1]-g,db=data[i+2]-b;
    const d=dr*dr+dg*dg+db*db;
    if(d<=inner)data[i+3]=0;
    else if(d<outer)data[i+3]*=(d-inner)/(outer-inner);
  }
  c.putImageData(pixels,0,0);
  return c.canvas;
}
