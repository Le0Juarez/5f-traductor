export type Stroke={keep:boolean,size:number,points:number[]};
export type Cutout={auto:boolean,tolerance:number,strokes:Stroke[]};
const scratch=new WeakMap<Cutout,CanvasRenderingContext2D>();

// Only flood connected pixels from the edges. Isolated areas of the same color stay intact.
function removeEdges(c:CanvasRenderingContext2D,w:number,h:number,tolerance:number){
  const data=c.getImageData(0,0,w,h),p=data.data;
  const corners=[0,w-1,w*(h-1),w*h-1].map(i=>[p[4*i],p[4*i+1],p[4*i+2]]);
  const dist=(a:number[],b:number[])=> (a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
  const bg=corners.map(a=>({a,n:corners.filter(b=>dist(a,b)<=tolerance*tolerance).length})).sort((a,b)=>b.n-a.n)[0];
  if(bg.n<2)return false;
  const [r,g,b]=bg.a;
  const seen=new Uint8Array(w*h),queue=new Uint32Array(w*h);
  let start=0,end=0;
  const visit=(i:number)=>{
    if(seen[i])return;
    seen[i]=1;
    const j=i*4,d=(p[j]-r)**2+(p[j+1]-g)**2+(p[j+2]-b)**2;
    if(d<=tolerance*tolerance){p[j+3]=0;queue[end++]=i;}
    else if(d<(tolerance+18)**2)p[j+3]*=(Math.sqrt(d)-tolerance)/18;
  };
  for(let x=0;x<w;x++){visit(x);visit(w*(h-1)+x)}
  for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1)}
  while(start<end){
    const i=queue[start++];
    if(i%w)visit(i-1);
    if(i%w<w-1)visit(i+1);
    if(i>=w)visit(i-w);
    if(i<w*(h-1))visit(i+w);
  }
  c.putImageData(data,0,0);
  return true;
}
export function cutLayer(source:CanvasImageSource,w:number,h:number,mask?:Cutout,report?:(found:boolean)=>void):CanvasImageSource{
  if(!mask||(!mask.auto&&!mask.strokes.length))return source;
  let c=scratch.get(mask);
  if(!c){c=document.createElement('canvas').getContext('2d',{willReadFrequently:true})!;scratch.set(mask,c)}
  const k=Math.min(1,1536/Math.max(w,h));
  w=Math.max(1,Math.round(w*k));h=Math.max(1,Math.round(h*k));
  if(c.canvas.width!==w)c.canvas.width=w;
  if(c.canvas.height!==h)c.canvas.height=h;
  c.clearRect(0,0,w,h);
  c.drawImage(source,0,0,w,h);
  if(mask.auto){const ok=removeEdges(c,w,h,mask.tolerance);report?.(ok)}
  c.save();
  try{
    if(mask.strokes.some(s=>s.keep)){
      const pattern=c.createPattern(source,'no-repeat');
      if(pattern){
        const src=source as HTMLVideoElement & HTMLImageElement;
        const sw=src.videoWidth||src.naturalWidth||src.width,sh=src.videoHeight||src.naturalHeight||src.height;
        pattern.setTransform(new DOMMatrix().scale(w/sw,h/sh));
        c.strokeStyle=pattern;
      }
    }
    c.lineJoin=c.lineCap='round';
    for(const s of mask.strokes){
      const a=s.points;c.lineWidth=s.size*Math.min(w,h);
      c.globalCompositeOperation=s.keep?'source-over':'destination-out';
      c.beginPath();c.moveTo(a[0]*w,a[1]*h);
      if(a.length===2)c.lineTo(a[0]*w+.01,a[1]*h);
      for(let i=2;i<a.length;i+=2)c.lineTo(a[i]*w,a[i+1]*h);
      c.stroke();
    }
  }finally{c.restore()}
  return c.canvas;
}
