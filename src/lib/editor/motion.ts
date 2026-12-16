export type Pose={x:number,y:number,scale:number,angle:number};
export type Key=Pose & {time:number,curve:string};
export const identity:Pose={x:0,y:0,scale:1,angle:0};

export function sample(keys:Key[],time:number):Pose{
  if(!keys.length)return identity;
  let lo=0,hi=keys.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(keys[mid].time<=time)lo=mid+1;else hi=mid;
  }
  if(!lo)return keys[0];
  const a=keys[lo-1],b=keys[lo];
  if(!b)return a;
  const u=(time-a.time)/(b.time-a.time);
  const k=a.curve==='smooth'?u*u*(3-2*u):a.curve==='in'?u*u:a.curve==='out'?u*(2-u):u;
  const mix=(n:number,m:number)=>n+(m-n)*k;
  return {x:mix(a.x,b.x),y:mix(a.y,b.y),scale:mix(a.scale,b.scale),angle:mix(a.angle,b.angle)};
}
export function put(keys:Key[],key:Key){
  const index=keys.findIndex(p=>p.time===key.time);
  if(index>=0)keys[index]=key;
  else { keys.push(key);keys.sort((a,b)=>a.time-b.time); }
}
