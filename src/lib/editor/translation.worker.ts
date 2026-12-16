import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import { env } from '@huggingface/transformers';
import { translateLines, lastTranslateInfo } from './translateLocal';

// Serve both runtime files from the app so a blocked CDN cannot disable Opus-MT.
if (env.backends.onnx?.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.wasmPaths = {wasm:new URL(wasm,self.location.href).href,mjs:new URL(mjs,self.location.href).href};
}
self.onmessage = async ({data}) => {
  try {
    const out = await translateLines(data.lines,data.src,data.tgt,
      progress => self.postMessage({progress}),undefined,data.engine,!data.plain);
    self.postMessage({out,info:lastTranslateInfo()});
  } catch(e) {
    self.postMessage({error:e instanceof Error ? e.message : String(e)});
  }
};
