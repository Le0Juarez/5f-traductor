// Only change the mono analysis buffer. The original media is used for export.
export function prepareSpeech(audio: Float32Array, copyOnGain=false) {
  let peak=0;
  for(let i=0;i<audio.length;i++)peak=Math.max(peak,Math.abs(audio[i]));
  const gain=peak>0 && peak<.3 ? Math.min(.9/peak,10) : 1;
  if(gain!==1){
    if(copyOnGain)audio=audio.slice();
    for(let i=0;i<audio.length;i++)audio[i]*=gain;
  }
  return audio;
}

export function hasSignal(audio:Float32Array){
  for(let i=0;i<audio.length;i++)if(Math.abs(audio[i])>=.002)return true;
  return false;
}
