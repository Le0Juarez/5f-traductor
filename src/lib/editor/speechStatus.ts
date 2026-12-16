// El tiempo transcurrido es independiente del audio que Whisper ya reconoció.
export function speechStatus(start:number,detecting:boolean,automatic:boolean){
  let last=start,percent=0,preview='',stage=detecting?'detecting':'preparing';
  return {
    update(p:{stage:string;percent?:number;preview?:string},now:number){
      const value=p.percent??percent;
      // Los avisos periódicos con el mismo texto no indican avance.
      if(stage!==p.stage || value>percent || (p.preview && p.preview!==preview))last=now;
      stage=p.stage;
      percent=Math.max(percent,value);
      preview=p.preview??'';
    },
    label(now:number){
      const seconds=Math.floor((now-start)/1000);
      const clock=Math.floor(seconds/60)+' min '+String(seconds%60).padStart(2,'0')+' s';
      const phase=stage==='detecting'?'Detectando idioma':
        stage==='finalizing'||percent>=100?'Ordenando subtítulos':
        percent>=1?'Transcribiendo · '+Math.floor(percent)+' %':
        preview?'Reconociendo palabras':'Esperando la primera frase';
      const quiet=Math.floor((now-last)/60000);
      const warning=quiet>=2?' · Sin avance detectado hace '+quiet+' min.'+
        (automatic?' Podés cancelar y reintentar.':''):'';
      return phase+' · '+clock+warning;
    }
  };
}
