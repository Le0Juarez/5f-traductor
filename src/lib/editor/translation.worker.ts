import { env } from '@huggingface/transformers';
import { translateLines, lastTranslateInfo } from './translateLocal';

if (env.backends.onnx?.wasm) env.backends.onnx.wasm.numThreads = 1;
self.onmessage = async ({data}) => {
  try {
    const out = await translateLines(data.lines,data.src,data.tgt,
      progress => self.postMessage({progress}),undefined,data.engine,!data.plain);
    self.postMessage({out,info:lastTranslateInfo()});
  } catch(e) {
    self.postMessage({error:e instanceof Error ? e.message : String(e)});
  }
};
