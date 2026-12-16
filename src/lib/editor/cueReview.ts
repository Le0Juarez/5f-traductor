import type { CaptionLine } from './captionCleanup';

type CueIssue = {track:'main'|'second',index:number,reason:string};
const clean=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();

// The lower track normally contains English. Only suggest edits, never replace text.
const sharedTerms=new Set('similar familiar popular particular regular singular circular secular militar altar celular solar escolar lunar vulgar radar avatar angular modular triangular espectacular marketing streaming camping'.split(' '));
function possibleCopy(line:string,other:string,track:CueIssue['track']){
  const ending=track==='main'?/(?:ar|aba[n]?|ado[s]?|ido[s]?|ando|iendo|aron|ieron|ías|ción|mente)$/:/(?:ing|ness|fully|tion|ment|ed)$/;
  const words=new Set(other.match(/\p{L}+/gu));
  return line.match(/\p{L}+/gu)?.find(w=>w.length>=6 && /^[a-záéíóúüñ]+$/.test(w) &&
    ending.test(w) && words.has(w) && !sharedTerms.has(w));
}

// Compare by time, not by row number: imported tracks may have different cuts.
export function inspectCues(main:CaptionLine[],upper:CaptionLine[]|null,duration:number){
  const issues:CueIssue[]=[];
  function scan(lines:CaptionLine[],other:CaptionLine[]|null,track:CueIssue['track']){
    let cursor=0;
    for(const [index,c] of lines.entries()){
      const prev=lines[index-1];
      const reasons:string[]=[];
      const text=clean(c.text);
      if(!text)reasons.push('Texto vacío');
      if(!(c.start>=0 && c.end>c.start && c.end<=duration+.01))reasons.push('Tiempo fuera de rango');
      if(prev && prev.end>c.start+.001)reasons.push('Se superpone con la anterior');
      if(prev && text && text===clean(prev.text) && c.start-prev.end<.5)reasons.push('Posible repetición');
      if(other){
        while(cursor<other.length && other[cursor].end<=c.start)cursor++;
        const pair=other[cursor];
        if(!pair || pair.start>=c.end)reasons.push('Falta el otro idioma');
        else if(text!==clean(pair.text) && Math.abs(pair.start-c.start)<.15 && Math.abs(pair.end-c.end)<.15){
          const word=possibleCopy(c.text,pair.text,track);
          if(word)reasons.push('Posible palabra sin traducir · '+word);
        }
        if(track==='second' && pair && pair.start<c.end){
          if(text.split(' ').length>=3 && text===clean(pair.text))reasons.push('Posible frase sin traducir');
          if(text && text.length*5<clean(pair.text).length && Math.abs(pair.start-c.start)<.15 && Math.abs(pair.end-c.end)<.15)
            reasons.push('Posible traducción incompleta');
        }
        if(track==='second' && lines.length===other.length && other[index].start<c.end && other[index].end>c.start &&
          Math.max(Math.abs(other[index].start-c.start),Math.abs(other[index].end-c.end))>.08)
          reasons.push('Tiempos diferentes');
      }
      if(reasons.length)issues.push({track,index,reason:reasons.join(' · ')});
    }
  }
  scan(main,upper,'main');
  if(upper)scan(upper,main,'second');
  return issues;
}

// Never delete phrases or move the next start to hide a collision.
export function trimOverlaps(lines:CaptionLine[],duration:number){
  return lines.map((c,i)=>{
    const end=Math.min(c.end,duration,lines[i+1]?.start??duration);
    if(end===c.end || end-c.start<.12)return c;
    const words=c.words?.filter(w=>w.start<end).map(w=>({...w,end:Math.min(w.end,end)}));
    return {...c,end,words};
  });
}

export function syncTracks(main:CaptionLine[],upper:CaptionLine[]|null,duration:number){
  const base=trimOverlaps(main,duration);
  const top=upper && trimOverlaps(upper,duration);
  // Only align one-to-one pairs with close boundaries and substantial overlap.
  const match=top && base.length===top.length && top.every((c,i)=>{
    const a=base[i];
    return a.start>=0 && a.end<=duration && (!i||a.start>=base[i-1].end) &&
      Math.max(Math.abs(a.start-c.start),Math.abs(a.end-c.end))<=.4 &&
      Math.min(a.end,c.end)-Math.max(a.start,c.start)>.5*Math.max(a.end-a.start,c.end-c.start);
  });
  const aligned=match?top.map((c,i)=>{
    const {start,end}=base[i];
    if(start===c.start && end===c.end)return c;
    const scale=(end-start)/(c.end-c.start);
    const move=(t:number)=>start+(t-c.start)*scale;
    return {...c,start,end,words:c.words?.map(w=>({...w,start:move(w.start),end:move(w.end)}))};
  }):top;
  const changed=base.some((c,i)=>c!==main[i])||!!aligned?.some((c,i)=>c!==upper?.[i]);
  return {main:base,upper:aligned,changed};
}
