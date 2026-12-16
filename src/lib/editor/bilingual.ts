import { prepareSpeech } from './speechLevel';
import { loadWhisper, transcribe, type CaptionLine } from './whisper';
import { extractAudioForWhisper } from './videoLoader';

// Decode compressed packets incrementally. Only keep 32-bit mono at Whisper's rate.
export async function speechAudio(file:File, seconds:number, report:(p:number)=>void, signal:AbortSignal) {
  if (seconds < 45 && file.size<48*1024**2) return extractAudioForWhisper(file,report);
  const {Input,ALL_FORMATS,BlobSource,AudioBufferSink}=await import('mediabunny');
  const input=new Input({source:new BlobSource(file),formats:ALL_FORMATS});
  try {
    const track=await input.getPrimaryAudioTrack();
    if(!track || !(await track.canDecode())) throw Error('No se pudo leer la pista de audio. Probá con un MP4 con audio AAC.');
    const duration=seconds||await input.computeDuration();
    const out=new Float32Array(Math.ceil(duration*16000));
    let last=-1;
    for await (const {buffer,timestamp} of new AudioBufferSink(track).buffers()){
      signal.throwIfAborted();
      const start=Math.round(timestamp*16000),step=buffer.sampleRate/16000;
      const end=Math.min(out.length,Math.round((timestamp+buffer.duration)*16000));
      for(let c=0;c<buffer.numberOfChannels;c++){
        const data=buffer.getChannelData(c);
        for(let j=Math.max(start,0);j<end;j++){
          const a=Math.floor((j-start)*step), b=Math.min(data.length,Math.max(a+1,Math.floor((j-start+1)*step)));
          let sum=0;
          for(let i=a;i<b;i++)sum+=data[i];
          if(b>a)out[j]+=sum/((b-a)*buffer.numberOfChannels);
        }
      }
      const pct=Math.floor(end/out.length*100);
      if(pct>last){last=pct;report(pct);}
    }
    return prepareSpeech(out);
  }catch(e){
    signal.throwIfAborted();
    if(file.size<64*1024**2 && seconds<=180)return extractAudioForWhisper(file,report);
    throw e;
  }finally{input.dispose();}
}

export function spokenLanguage(lines:CaptionLine[]){
  const words=lines.slice(0,100).map(l=>l.text).join(' ').toLowerCase().match(/[a-záéíóúüñ]+/g)||[];
  const es=new Set('el la lo al del los las en de que el es está una un para por con si yo no se me mi su tus tu nos les te le pero son como hay ha fue dios jesús cristo señor gracias hola hoy amor paz mundo buenos días somos somos todos esta este esto aquí mucho muy más quiero vamos tienen tiene él ella verdad vida fe así vamos cuando porque qué sin sobre ustedes ustedes han era'.split(' '));
  const en=new Set('the a an this that you my your it i he she her his their is in as up on to so for with of by but god jesus christ lord thanks thank hello today love peace world good morning all we are and was has have be when there they me go if do will can here now not who life faith from at out our us how what would just been were about'.split(' '));
  let score=0;
  for(const w of words)score+=Number(es.has(w))-Number(en.has(w))+Number(/[áéíóúüñ]/.test(w));
  return score>0?'es':'en';
}

// Cut near a pause, never duplicate the boundary. Preserve absolute word times.
export type SectionProgress={offset:number,lines:CaptionLine[],language:string};
export async function bySection(audio:Float32Array,lang:string,progress:Parameters<typeof transcribe>[2],opts:Parameters<typeof transcribe>[3],signal:AbortSignal,detected?:(value:string)=>void,
  resume?:SectionProgress, checkpoint?:(state:SectionProgress)=>void){
  const resumeAt=resume?.offset??0;
  if(!Number.isSafeInteger(resumeAt)||resumeAt<0||resumeAt>=audio.length)throw Error('El avance guardado no coincide con el audio.');
  if(resume)lang=resume.language;
  const lines:CaptionLine[]=resume?resume.lines.slice():[];
  const hz=16000;
  for(let from=resumeAt;from<audio.length;){
    signal.throwIfAborted();
    let end=audio.length;
    if(end-from>75*hz){
      let min=Infinity;
      for(let j=from+65*hz;j>from+55*hz;j-=800){
        let energy=0;
        for(let k=j-1600;k<j+1600;k+=8)energy+=audio[k]**2;
        if(energy<min){end=j;min=energy;}
      }
    }
    const chunk=audio.subarray(from,end);
    // Only trim quiet edges. Keep a margin for soft consonants and leave
    // inner pauses intact. All timestamps stay relative to the source video.
    let first=0;
    while(first<chunk.length && Math.abs(chunk[first])<.002)first++;
    if(first<chunk.length){
      let tail=chunk.length-1;
      while(tail>first && Math.abs(chunk[tail])<.002)tail--;
      const lead=Math.max(0,first-3200);
      const speech=chunk.subarray(lead,tail+1+hz/2);
      const offset=(from+lead)/hz;
      if(lang==='auto'){
        const runner=await loadWhisper();
        // postSpeech already isolates the view before transferring it.
        const sample=speech.subarray(0,28*hz);
        lang=await runner.run(sample,{detect:true},{onFraction:()=>{},onText:()=>{}});
        signal.throwIfAborted();
        detected?.(lang);
      }
      signal.throwIfAborted();
      const output=await transcribe(speech,lang,p=>progress?.({...p,percent:100*from/audio.length+(p.percent||0)*chunk.length/audio.length}),opts);
      signal.throwIfAborted();
      for(const l of output){
        const start=Math.max(0,l.start)+offset,stop=Math.min(speech.length/hz,l.end)+offset;
        if(stop>start)lines.push({...l,start,end:stop,words:l.words?.map(w=>({...w,start:Math.max(start,w.start+offset),end:Math.min(stop,w.end+offset)})).filter(w=>w.end>w.start)});
      }

    }
    from=end;
    if(end<audio.length)checkpoint?.({offset:end,lines:lines.slice(),language:lang});
    progress?.({stage:'transcribing',percent:100*from/audio.length});
  }
  signal.throwIfAborted();
  if(!lines.length)throw Error('No encontramos voz. Revisá el audio o importá subtítulos.');
  return lines;
}
