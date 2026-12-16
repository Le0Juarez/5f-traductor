import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import { languageProbe } from './languageProbe';
// Whisper on the CPU (WASM) backend, off the page's thread.
//
// Why this exists: WASM inference is synchronous work. Run on the page thread it froze
// the tab for the whole transcription — measured 2026-11-27 on a 16-core desktop, 189 s
// of speech: one single 383-second long task, during which no timer fired, the progress
// text never changed and the page could not answer a click. That is what every visitor
// without a usable GPU got. ONNX Runtime's own `wasm.proxy` switch would move the work
// too, but it re-imports the bundled chunk inside its worker and dies on
// "document is not defined", so the pipeline is hosted here instead.
//
// The WebGPU path is deliberately NOT moved: it is asynchronous already and cannot be
// exercised in headless test runs, so changing it would be a blind change.

import { pipeline, env, WhisperTextStreamer } from '@huggingface/transformers';
import { createWindowTracker } from './whisperProgress';
import { withWhisperPrompt } from './bibleContext';

if (env.backends.onnx?.wasm) {
  env.backends.onnx.wasm.wasmPaths = {wasm:new URL(wasm,self.location.href).href,mjs:new URL(mjs,self.location.href).href};
}
env.useBrowserCache = true;
env.allowLocalModels = false;
env.allowRemoteModels = true;

type InMsg =
  | { type: 'load'; model: string; dtype: string | Record<string, string>; maxThreads?: number }
  | { type: 'run'; id: number; audio: Float32Array; opts: Record<string, unknown> };

let transcriber: any = null;
const post = (m: unknown) => (self as any).postMessage(m);

self.onmessage = async (ev: MessageEvent<InMsg>) => {
  const msg = ev.data;
  try {
    if (msg.type === 'load') {
      // Phones stay on one thread until that is measured on a real device: threads cost
      // memory, and memory is what phones run out of.
      if (msg.maxThreads) {
        try { (env as any).backends.onnx.wasm.numThreads = msg.maxThreads; } catch { /* keep default */ }
      }
      // The UI shows integer percentages. Skip redundant worker messages.
      const reported = new Map<string, number>();
      transcriber = await pipeline('automatic-speech-recognition', msg.model, {
        device: 'wasm',
        dtype: msg.dtype,
        progress_callback: (info: any) => {
          if (info?.status === 'progress') {
            const percent = Math.round(info.progress || 0);
            if (reported.get(info.file) === percent) return;
            reported.set(info.file, percent);
            post({ type: 'load-progress', file: info.file, percent });
          }
        }
      } as any);
      post({ type: 'loaded', threads: (env as any).backends?.onnx?.wasm?.numThreads ?? null, isolated: (self as any).crossOriginIsolated === true });
      return;
    }
    if (msg.type === 'run') {
      if (!transcriber) throw new Error('Whisper worker: model not loaded');
      if(msg.opts.detect){post({type:"result",id:msg.id,result:await languageProbe(transcriber,msg.audio)});return;}
      let streamer: any;
      try {
        const tok = transcriber.tokenizer;
        const tracker = createWindowTracker({
          audioSec: msg.audio.length / 16000,
          timestampBegin: Number(tok.timestamp_begin),
          eosId: Number(tok.eos_token_id),
          singlePass: (msg.opts as any).max_new_tokens != null,
          onProgress: () => post({ type: 'progress', id: msg.id, fraction: tracker.fraction() })
        });
        streamer = new WhisperTextStreamer(tok, {
          skip_prompt: true,
          callback_function: (text: string) => post({ type: 'text', id: msg.id, text }),
          token_callback_function: (ids: bigint[]) => { for (const id of ids) tracker.token(Number(id)); },
          on_finalize: () => tracker.generateEnded()
        });
      } catch { /* progress is optional; the transcription is not */ }
      const result = await transcriber(msg.audio, withWhisperPrompt(transcriber, { ...msg.opts, ...(streamer ? { streamer } : {}) }) as any);
      post({ type: 'result', id: msg.id, result: { text: result?.text ?? '', chunks: result?.chunks ?? [] } });
    }
  } catch (e: any) {
    post({ type: 'error', id: (msg as any).id ?? null, message: String(e?.message ?? e) });
  }
};
