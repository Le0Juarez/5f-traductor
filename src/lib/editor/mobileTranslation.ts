import type { CaptionLine } from './captionCleanup';
import type { LocalTranslateProgress, TranslateInfo, TranslateEngine } from './translateLocal';

export function mobileTranslation(lines: CaptionLine[],src:'es'|'en',tgt:'es'|'en',
  engine:TranslateEngine,progress:(p:LocalTranslateProgress)=>void, signal:AbortSignal,plain=false) {
  return new Promise<{out:CaptionLine[],info:TranslateInfo}>((resolve,reject)=>{
    const worker = new Worker(new URL('./translation.worker.ts',import.meta.url),{type:'module'});
    let timer:number;
    function close(){
      clearTimeout(timer);
      worker.terminate();
      signal.removeEventListener('abort',cancel);
    }
    function fail(message:string){close();reject(new Error(message));}
    function cancel(){fail('Traducción cancelada. Se conservaron los subtítulos.');}
    function arm(){
      clearTimeout(timer);
      timer=window.setTimeout(()=>fail('Sin avance por 90 segundos. Probá con Motor Biblia o revisá la conexión.'),90000);
    }
    if(signal.aborted) return cancel();
    signal.addEventListener('abort',cancel,{once:true});
    worker.onerror=e=>fail(e.message || 'El traductor se detuvo. Tus subtítulos siguen disponibles.');
    worker.onmessageerror=()=>fail('No se pudo leer la traducción.');
    worker.onmessage=({data})=>{
      if(data.progress){arm();progress(data.progress);return;}
      if(data.error)return fail(data.error);
      close();
      resolve(data);
    };
    arm();
    try {worker.postMessage({lines,src,tgt,engine,plain});}
    catch(e){close();reject(e);}
  });
}
