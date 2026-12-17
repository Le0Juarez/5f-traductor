import { postSpeech } from './speechLevel';
import { languageProbe } from './languageProbe';
// Whisper loader and transcription wrapper.
// Uses @huggingface/transformers (Transformers.js) which auto-detects WebGPU.

import { pipeline, env, WhisperTextStreamer, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';
import { createWindowTracker } from './whisperProgress';
import { whisperPromptText, withWhisperPrompt, cleanBibleTranscript } from './bibleContext';
import { cuesFromSentenceResult, buildCuesFromWords, WORD_CUES_PORTRAIT, WORD_CUES_LANDSCAPE, type CaptionLine } from './captionCleanup';

// Transformers.js uses browser Cache Storage for the model files.
env.useBrowserCache = true;
env.allowLocalModels = false;
env.allowRemoteModels = true;

// Model sizing trade-off for transformers.js / WebGPU:
//   whisper-tiny    ~40 MB  — fast but inaccurate, prone to hallucination
//   whisper-base   ~150 MB  — was default, still hallucinates on unclear speech
//   whisper-small          — noticeably more accurate, current default
//                             (463 MB as fp16 on WebGPU, 286 MB as q4 on CPU)
//   whisper-medium ~770 MB  — best balance for accuracy, but big download
// We upgraded from base → small after seeing real-world hallucination on clear-speech videos.
// The _timestamped export is the same whisper-small weights re-exported with
// cross-attentions, which is what word-level alignment needs. Measured side by side
// on 18.6 s of speech (q4/WASM): identical transcript, identical 4.9% word error
// rate, same download size, and word mode works where the plain export throws.
const MODELS = {
  tiny: 'onnx-community/whisper-tiny_timestamped',
  small: 'onnx-community/whisper-small_timestamped',
  base: 'onnx-community/whisper-base_timestamped',
  // calidad alta, para PCs con placa de video. Se elige en el editor ("Calidad").
  turbo: 'onnx-community/whisper-large-v3-turbo_timestamped'
} as const;

/** preferencia de calidad guardada por el selector del editor. */
export const QUALITY_KEY = 'leo.voice.model';

export type ModelArm = keyof typeof MODELS;

// ── Model choice: an A/B test on phones ────────────────────────────────────
// Phones run the same whisper-small as everyone else, and it does not fit: the tab
// needs ~1.9 GB, and in the 20 days after the 2026-10-01 phone gate only 23 of 101
// phone auto-captions finished (desktop: 308 of 486). whisper-base q4 is ~143 MB
// instead of ~299 MB, so half of the phones try it. Everything else — the q4 dtype, the
// CPU path, the length gate — is identical in both arms, so transcribe_done over
// transcribe_start per `meta.model` (see `byModel` in GET /api/event) is a fair
// comparison. Desktops never take part: they stay on whisper-small.
//
// Measured 2026-10-21, same 20.4 s synthetic-speech clip, q4 on WASM, desktop Chromium
// emulating a phone, 43 reference words:
//
//                  small      base
//   word errors     7.0 %    51.2 %     ← base is far less accurate
//   inference      27 s      12 s       (0.76x vs 1.7x realtime)
//   tab memory   +1.2 GB    +0.4 GB     (peak working set minus the idle tab)
//
// So base needs a third of the memory but gets about half the words wrong on this
// clip (a synthetic voice; real speech is probably kinder, which the test cannot say).
// That is why it is a test and not a switch, why base results carry a "please proofread"
// note, and why base was dropped as the default in the first place (hallucination on
// clear speech; the filters further down were added afterwards).
// Also measured: turning ONNX Runtime's CPU memory arena and memory-pattern planner off
// (session_options) changes nothing — peak 1930 MB against 1945 MB — so that is not a
// way to make small fit.
//
let chosenArm: ModelArm | null = null;
let armForced = false;

function isPhoneUA(): boolean {
  // Same test as the server's `device` column, so A/B numbers line up with it.
  return /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function modelArm(): ModelArm {
  if (chosenArm) return chosenArm;
  let pick: ModelArm = 'small';
  let forced: string | null = null;
  try { forced = new URLSearchParams(location.search).get('model'); } catch { /* ignore */ }
  let pref: string | null = null;
  try { pref = localStorage.getItem(QUALITY_KEY); } catch { /* storage blocked */ }
  if (forced === 'tiny' || forced === 'base' || forced === 'small' || forced === 'turbo') {
    pick = forced;
    armForced = true;
  } else if (pref === 'tiny') {
    pick = 'tiny';
  } else if (pref === 'base' || (isPhoneUA() && pref !== 'small')) {
    pick = 'base';
  } else if (!isPhoneUA() && (pref === 'turbo' || (pref === null && defaultsToTurbo()))) {
    pick = 'turbo';
  }
  chosenArm = pick;
  return pick;
}

/** Fields every model-related funnel event carries, so the arms can be compared. */
export function modelMeta(): { model: ModelArm; forced?: true } {
  const model = modelArm();
  return armForced ? { model, forced: true } : { model };
}

/** What transcribe() needs from a loaded model, wherever it lives: the page thread
 *  (WebGPU) or the worker (CPU). `onFraction` reports the finished share of the audio
 *  (0..1, see whisperProgress.ts), `onText` each piece of decoded text. */
export interface RunCallbacks { onFraction: (f: number) => void; onText: (t: string) => void }
export interface WhisperRunner {
  dispose(): void | Promise<void>;
  run(audio: Float32Array, opts: Record<string, unknown>, cb: RunCallbacks): Promise<any>;
  where: 'page' | 'worker';
}

function pageRunner(transcriber: AutomaticSpeechRecognitionPipeline): WhisperRunner {
  return {
    where: 'page',
    async dispose() { await transcriber.dispose(); },
    async run(audio, opts, cb) {
      if(opts.detect)return languageProbe(transcriber,audio);
      let streamer: any;
      try {
        const tok = (transcriber as any).tokenizer;
        const tracker = createWindowTracker({
          audioSec: audio.length / 16000,
          timestampBegin: Number(tok.timestamp_begin),
          eosId: Number(tok.eos_token_id),
          singlePass: (opts as any).max_new_tokens != null,
          onProgress: () => cb.onFraction(tracker.fraction())
        });
        streamer = new WhisperTextStreamer(tok, {
          skip_prompt: true,
          callback_function: cb.onText,
          token_callback_function: (ids: bigint[]) => { for (const id of ids) tracker.token(Number(id)); },
          on_finalize: () => tracker.generateEnded()
        });
      } catch (e) {
        // No streamer, no counted progress — the transcription itself is unaffected.
        console.warn('[BurnSub Whisper] Progress streamer unavailable:', e);
      }
      return transcriber(audio, withWhisperPrompt(transcriber, { ...opts, ...(streamer ? { streamer } : {}) }) as any);
    }
  };
}

/** Load the model inside the worker and hand back a runner that talks to it. Rejects
 *  like the page-thread load does, so the same retry and fallback logic applies. */
let stopWorker:(()=>void)|undefined;
export function stopSpeech(){stopWorker?.();}
function loadInWorker(model: string, dtype: ModelDtype, onPercent: (file: string | undefined, pct: number) => void): Promise<WhisperRunner> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
    } catch (e) {
      reject(new WorkerUnavailable(String((e as any)?.message ?? e)));
      return;
    }
    let loaded = false;
    let nextId = 1;
    const pending = new Map<number, { resolve: (r: any) => void; reject: (e: Error) => void; cb: RunCallbacks }>();
    stopWorker=()=>{
      worker.terminate();
      const err=new Error('Transcripción cancelada');
      reject(err);
      for(const job of pending.values())job.reject(err);
      pending.clear();
    };
    worker.onmessage = (ev: MessageEvent<any>) => {
      const m = ev.data;
      if (m.type === 'load-progress') onPercent(m.file, m.percent);
      else if (m.type === 'loaded') {
        loaded = true;
        workerInfo = { threads: m.threads, isolated: m.isolated };
        resolve({
          where: 'worker',
          dispose() { worker.terminate(); },
          run(audio, opts, cb) {
            return new Promise((res, rej) => {
              const id = nextId++;
              pending.set(id, { resolve: res, reject: rej, cb });
              try { postSpeech(worker,id,audio,opts); }
              catch(error){pending.delete(id);rej(error);}
            });
          }
        });
      } else if (m.type === 'progress') pending.get(m.id)?.cb.onFraction(m.fraction);
      else if (m.type === 'text') pending.get(m.id)?.cb.onText(m.text);
      else if (m.type === 'result') { pending.get(m.id)?.resolve(m.result); pending.delete(m.id); }
      else if (m.type === 'error') {
        const err = new Error(m.message);
        if (!loaded) { worker.terminate(); reject(err); }
        else if (m.id != null) { pending.get(m.id)?.reject(err); pending.delete(m.id); }
      }
    };
    worker.onerror = (ev: ErrorEvent) => {
      // A worker that cannot even start (blocked script, old browser) is not a model
      // failure: the caller falls back to the page thread, which is the old behaviour.
      const err = loaded ? new Error(ev.message || 'Whisper worker crashed') : new WorkerUnavailable(ev.message || 'worker failed to start');
      if (!loaded) { worker.terminate(); reject(err); }
      for (const p of pending.values()) p.reject(err);
      pending.clear();
    };
    worker.postMessage({ type: 'load', model, dtype, ...(isPhoneUA() ? { maxThreads: 1 } : {}) });
  });
}

class WorkerUnavailable extends Error {}

let workerInfo: { threads: number | null; isolated: boolean } | null = null;
/** Where the CPU model ended up and with how many threads — goes into the funnel. */
export function getRunnerInfo(): { where: 'page' | 'worker' | null; threads: number | null; isolated: boolean } {
  return { where: activeWhere, threads: workerInfo?.threads ?? null, isolated: workerInfo?.isolated ?? (typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated) };
}
let activeWhere: 'page' | 'worker' | null = null;

let whisperPromise: Promise<WhisperRunner> | null = null;
let activeDevice: 'webgpu' | 'wasm' | null = null;

// ── Which backend, decided BEFORE the download ─────────────────────────────
// Oct 1 – Nov 26 2026, desktop: 298 of 872 finished model loads (34%) were planned as
// the 463 MB WebGPU download and ended on the CPU backend anyway — `'gpu' in navigator`
// only says the API exists, not that an adapter does or that it can run fp16 weights.
// Those sessions then transcribed at a median of 0.15–0.3x realtime. Asking for the
// adapter first costs milliseconds and sends them straight to the 286 MB CPU weights.
//
// Fail-open: if the check itself throws or times out, behave exactly as before (try
// WebGPU, fall back on error). The outcome goes into the funnel so the next readout can
// say whether the check is right — WebGPU cannot be exercised in headless test runs.
export type BackendCheck = 'gpu-ok' | 'no-gpu' | 'touch' | 'no-adapter' | 'no-f16' | 'check-failed' | 'forced-wasm';
let backendCheck: BackendCheck | null = null;

export function getBackendCheck(): BackendCheck | null {
  return backendCheck;
}

let gpuVendor: string | null = null;
export function getGpuVendor(): string | null {
  return gpuVendor;
}

/** A transcript that cannot be real speech: a clip of 20 s or more that came back as the
 *  same one or two words over and over (the fp16 failure looked like "The The the the
 *  the"). Deliberately narrow — a quiet clip with a few genuine words must not trip it. */
export function looksDegenerate(lines: { text: string }[], audioSec: number): boolean {
  if (audioSec < 20) return false;
  const joined = lines.map(l => l.text).join(' ').toLowerCase();
  // Chinese, Japanese and Thai have no spaces: count characters there, or two normal
  // lines would look like two repeated words and trigger a needless CPU retry.
  const unspaced = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(joined);
  const words = unspaced
    ? Array.from(joined.replace(/[^\p{L}\p{N}]/gu, ''))
    : joined.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  if (words.length === 0) return false; // silence is handled elsewhere
  return new Set(words).size <= 2 && words.length < audioSec / 5;
}

export async function checkBackend(): Promise<BackendCheck> {
  if (backendCheck) return backendCheck;
  let forced: string | null = null;
  try { forced = new URLSearchParams(location.search).get('backend'); } catch { /* ignore */ }
  if (forced === 'wasm') return (backendCheck = 'forced-wasm');
  if (!('gpu' in navigator)) return (backendCheck = 'no-gpu');
  if (isTouchDevice()) return (backendCheck = 'touch');
  try {
    const adapter: any = await Promise.race([
      (navigator as any).gpu.requestAdapter({ powerPreference: 'high-performance' }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('adapter timeout')), 3000))
    ]);
    if (!adapter) return (backendCheck = 'no-adapter');
    // Maker only ("nvidia", "intel", "apple" …) — enough to see whether a bad result
    // clusters on one kind of chip, and nothing that tells two visitors apart.
    try { gpuVendor = String(adapter.info?.vendor ?? '').toLowerCase().slice(0, 16) || null; } catch { /* older browsers */ }
    // Only the fp16 weights need shader-f16; q4 runs without it.
    if (gpuDtypeName() !== 'q4' && !adapter.features?.has?.('shader-f16')) return (backendCheck = 'no-f16');
    return (backendCheck = 'gpu-ok');
  } catch {
    return (backendCheck = 'check-failed');
  }
}

function wantsGpu(): boolean {
  if (backendCheck) return backendCheck === 'gpu-ok' || backendCheck === 'check-failed';
  return ('gpu' in navigator) && !isTouchDevice();
}

/** Transient network failures while fetching weights ("network error" / "Failed to
 *  fetch" / "Load failed": 102 sessions in the same period). Files that finished are in
 *  the browser cache, so a retry only re-fetches what was interrupted. */
function looksLikeNetworkError(e: any): boolean {
  return /network|failed to fetch|load failed|err_|timeout/i.test(String(e?.message ?? e));
}

export function getActiveDevice(): 'webgpu' | 'wasm' | null {
  return activeDevice;
}

type ModelDtype = string | Record<string, string>;

/** Weights for the WebGPU backend. `?gpudtype=` picks one for measurements.
 *
 *  Default is q4 — the same files the CPU backend uses — NOT fp16. Measured 2026-11-27 on
 *  a laptop with an RTX 4060 and Intel UHD graphics, visible Chrome, 70 s of clear speech:
 *
 *    fp16 (what shipped until now)   6–9 s   "The The the | the the"   (2 lines, reported as success)
 *    q4                              26 s    word-for-word the CPU transcript (30 lines)
 *    fp32 encoder + q4 decoder       27 s    word-for-word the CPU transcript
 *
 *  The live site produced the same fp16 garbage on that machine. Production agrees: of 301
 *  desktop WebGPU transcriptions of clips over 30 s (Oct 1 – Nov 26 2026), 155 had fewer
 *  than 4 caption lines per minute of video; on the CPU backend it was 7 of 154. So half of
 *  the "finished" GPU runs were not usable, and they counted as success. q4 is also the
 *  smaller download and makes a GPU→CPU fallback free (same cached files). */
const GPU_DTYPES: Record<string, ModelDtype> = {
  fp16: 'fp16',
  q4: 'q4',
  mixed: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
  q4f16: { encoder_model: 'fp16', decoder_model_merged: 'q4f16' },
  encfp32: { encoder_model: 'fp32', decoder_model_merged: 'fp16' },
  fp32: 'fp32'
};
const GPU_DTYPE_DEFAULT = 'q4';
export function gpuDtypeName(): string {
  try {
    const q = new URLSearchParams(location.search).get('gpudtype');
    if (q && q in GPU_DTYPES) return q;
  } catch { /* ignore */ }
  return GPU_DTYPE_DEFAULT;
}
function gpuDtype(): ModelDtype { return GPU_DTYPES[gpuDtypeName()]; }

const SINGLE_PASS = (() => {
  try { return new URLSearchParams(location.search).get('seek') === '0'; } catch { return false; }
})();

/** `?worker=0` keeps CPU inference on the page thread — only for before/after measurements. */
const USE_CPU_WORKER = (() => {
  try { return new URLSearchParams(location.search).get('worker') !== '0'; } catch { return true; }
})();

let downloadRetries = 0;
export function getDownloadRetries(): number {
  return downloadRetries;
}

export interface LoadProgress {
  status: 'downloading' | 'ready' | 'error';
  file?: string;
  percent?: number;
  message?: string;
}

/** Touch devices get the quantised weights: ~250 MB instead of ~463 MB, and it avoids
 *  the shader-f16 requirement that many mobile GPUs don't advertise. */
function isTouchDevice(): boolean {
  try { return window.matchMedia('(pointer: coarse)').matches; } catch { return false; }
}

/** The CPU/WASM quantisation. NOT q8 or int8: both ship a malformed QDQ graph for
 *  this model and onnxruntime-web refuses to build a session from them —
 *  "qdq_actions.cc:137 TransposeDQWeightsForMatMulNBits Missing required scale".
 *  That failure happens *after* the full download, so users paid for the weights and
 *  got an error. Measured: q4 builds a session and transcribes; q8 and int8 do not. */
const CPU_DTYPE = 'q4';

/** Disabled on 2026-08-11 after production sessions went quiet. Still disabled, but the
 *  original explanation did NOT survive measurement — do not repeat it.
 *
 *  The suspicion was that cross-attention output accumulates across a whole clip, so a
 *  multi-minute video would need far more memory than the 18.6 s benchmark and get
 *  OOM-killed (which leaves no JavaScript running to report anything). Measured on
 *  2026-08-14, q4/WASM, 30/60/120/240 s of dense continuous speech, sampling the browser's
 *  working set from outside the tab:
 *
 *    clip   sentence peak   word peak   word cost   time cost
 *     60s      1869 MB       1947 MB      +78 MB      +2.4%
 *    120s      1954 MB       1961 MB       +7 MB      +5.1%
 *    240s      1952 MB       2101 MB     +149 MB      +4.5%
 *
 *  No run crashed, and the word-mode cost does not grow with clip length: transformers.js
 *  calls generate() per 30 s chunk, so the per-token attention array it accumulates
 *  (`getAttentions` in the generation loop) is reset each chunk rather than held for the
 *  whole clip. The production evidence is also weaker than it first looked — the word-mode
 *  window contains 7 model loads with 0 completions, and against the 34% completion rate
 *  measured over the three days after the rollback that is a ~5% coincidence, not 0.1%.
 *
 *  What the numbers DO show is that the memory risk is the model itself, not the word
 *  timings: the renderer sits at ~1.9 GB in plain sentence mode. On a 4 GB phone that is
 *  already marginal, which fits the OOM reports from mobile.
 *
 *  So it stayed off for lack of a demonstrated benefit, not for a demonstrated fault.
 *  Since 2026-11-27 it runs as an A/B on desktops (wordArm below); this constant is
 *  only the master switch. Settling it needs a `transcribe_start` event carrying the mode, so a silent
 *  death becomes attributable instead of inferred. Karaoke meanwhile estimates word
 *  timings from word length, which is what it did for the previous six weeks. */
const MODEL_SUPPORTS_WORD_TIMESTAMPS = true;

// Word-timestamp A/B, desktops only (2026-11-27). Phones stay in sentence mode: their
// trouble is memory, and the base/small test already runs there. Half the desktops get
// real word timings (karaoke follows the audio, cues break at real pauses); the other
// half keep sentence mode. Read: transcribe_done / transcribe_start and burn_done per
// arm (meta.wa). `?words=on|off` forces an arm for testing and is marked `waf`.
const WORD_SHARE = 0.5;
const WORD_ARM_KEY = 'burnsub_word_arm';
// Scripts without spaces between words: word cues would be joined with spaces.
const UNSPACED_LANGS = new Set(['zh', 'ja', 'th']);
let wordArmChoice: 'word' | 'sentence' | null = null;
let wordArmForced = false;

export function wordArm(): 'word' | 'sentence' {
  if (wordArmChoice) return wordArmChoice;
  let pick: 'word' | 'sentence' = 'sentence';
  let forced: string | null = null;
  try { forced = new URLSearchParams(location.search).get('words'); } catch { /* ignore */ }
  if (forced === 'on' || forced === 'off') {
    pick = forced === 'on' ? 'word' : 'sentence';
    wordArmForced = true;
  } else if (MODEL_SUPPORTS_WORD_TIMESTAMPS && !isPhoneUA()) {
    let stored: string | null = null;
    try { stored = localStorage.getItem(WORD_ARM_KEY); } catch { /* storage blocked */ }
    if (stored === 'word' || stored === 'sentence') {
      pick = stored;
    } else {
      pick = Math.random() < WORD_SHARE ? 'word' : 'sentence';
      try { localStorage.setItem(WORD_ARM_KEY, pick); } catch { /* re-rolled next visit */ }
    }
  }
  wordArmChoice = pick;
  return pick;
}

/** Short fields for the funnel (meta is capped at 300 characters). */
export function wordMeta(): { wa: 'w' | 's'; waf?: true } {
  const wa = wordArm() === 'word' ? 'w' : 's';
  return wordArmForced ? { wa, waf: true } : { wa };
}

export type WhisperTask = 'transcribe' | 'translate';

/** Which timestamp mode a transcription will attempt, and which one it actually used.
 *  Both are reported to the funnel. Without them a tab that dies mid-inference is just
 *  a missing event, and the cause has to be guessed from deploy timing — which is how
 *  the 2026-08-11 rollback ended up resting on an unproven story. The attempted mode
 *  is known before inference starts; the used mode can differ, because the word pass
 *  falls back to sentence mode when it yields nothing. */
export function wordTimestampsEnabled(language?: string, task: WhisperTask = 'transcribe'): boolean {
  if (modelArm()==='tiny' || !MODEL_SUPPORTS_WORD_TIMESTAMPS || task === 'translate') return false;
  if (language && UNSPACED_LANGS.has(language)) return false;
  return wordArm() === 'word';
}

let lastTimestampMode: 'word' | 'sentence' | null = null;
export function getLastTimestampMode(): 'word' | 'sentence' | null {
  return lastTimestampMode;
}

// Read only the keys, never duplicate hundreds of MB of weights in memory.
export async function voiceCache(){
  const arm=modelArm();
  const files=new Set<string>();
  const unknown={arm,files,state:'unknown' as const};
  try{
    if(!env.useBrowserCache || env.useCustomCache || gpuDtypeName()!=='q4' ||
       typeof caches==='undefined' || !env.cacheKey)return unknown;
    const prefix=env.remoteHost+env.remotePathTemplate.replace('{model}',MODELS[arm]).replace('{revision}','main');
    const cache=await caches.open(env.cacheKey);
    for(const key of await cache.keys()){
      if(key.url.startsWith(prefix))files.add(key.url.slice(prefix.length));
    }
    const count=['encoder_model','decoder_model_merged'].filter(name=>files.has('onnx/'+name+'_q4.onnx')).length;
    return {arm,files,state:count===2?'saved' as const:count?'partial' as const:'missing' as const};
  }catch{return unknown}
}

/** Approximate download size in MB for the weights we are about to fetch. */
export function modelDownloadMb(): number {
  // whisper-base: encoder 18.8 + merged decoder 123.7 MB as q4 (fp16 on WebGPU is within
  // 3 MB of that), measured from the Hugging Face file list on 2026-10-21.
  if (modelArm() === 'tiny') return 95;
  if (modelArm() === 'base') return 136;
  // whisper-large-v3-turbo q4: encoder ~ 400 MB + decoder ~ 230 MB (aprox.).
  if (modelArm() === 'turbo') return 640;
  // GPU and CPU now share the q4 files: encoder 66 MB + merged decoder 233 MB.
  if (wantsGpu() && gpuDtypeName() === 'fp16') return 463;
  return 286;
}

/** Drop the loaded pipeline and load the CPU/WASM one instead.
 *
 *  For the case where WebGPU loads fine but transcribes to nothing: the fp16 pass
 *  returns no tokens for audible speech and the tokenizer throws "token_ids must be a
 *  non-empty array of integers". Silent audio is rejected before inference, so this is
 *  not an empty track. It was the most common desktop failure in Aug–Sep 2026 (71
 *  sessions in 45 days), and only ever on WebGPU. Costs a second, q4 download. */
export async function reloadWhisperOnWasm(onProgress?: (p: LoadProgress) => void): Promise<WhisperRunner> {
  await releaseWhisper();
  return loadWhisper(onProgress, { forceWasm: true });
}

export function loadWhisper(onProgress?: (p: LoadProgress) => void, opts?: { forceWasm?: boolean }): Promise<WhisperRunner> {
  if (whisperPromise) return whisperPromise;
  whisperPromise = (async () => {
    const attemptOnce = async (device: 'webgpu' | 'wasm', dtype: ModelDtype) => {
      activeDevice = device;
      // CPU inference blocks whatever thread it runs on, so it gets its own (see
      // whisper.worker.ts). If the worker cannot start at all, fall through to the page
      // thread: slower to live with, but it is exactly what shipped before.
      if (device === 'wasm' && USE_CPU_WORKER && typeof Worker !== 'undefined') {
        try {
          const runner = await loadInWorker(MODELS[modelArm()], dtype, (file, pct) => {
            onProgress?.({ status: 'downloading', file, percent: pct, message: `Downloading model: ${file ?? ''} (${Math.round(pct)}%)` });
          });
          onProgress?.({ status: 'ready', percent: 100, message: 'Model loaded on WASM' });
          activeWhere = 'worker';
          console.log('[BurnSub Whisper] Model ready on WASM (worker)', workerInfo);
          return runner;
        } catch (e) {
          if (!(e instanceof WorkerUnavailable)) throw e;
          console.warn('[BurnSub Whisper] Worker unavailable, using the page thread:', e);
        }
      }
      const transcriber = await pipeline('automatic-speech-recognition', MODELS[modelArm()], {
        device,
        dtype,
        progress_callback: (info: any) => {
          if (info?.status === 'progress' && onProgress) {
            const pct = typeof info.progress === 'number' ? info.progress : 0;
            onProgress({ status: 'downloading', file: info.file, percent: pct, message: `Downloading model: ${info.file ?? ''} (${Math.round(pct)}%)` });
          } else if (info?.status === 'ready' && onProgress) {
            onProgress({ status: 'ready', percent: 100, message: `Model loaded on ${device.toUpperCase()}` });
          }
        }
      } as any);
      console.log(`[BurnSub Whisper] Model ready on ${device.toUpperCase()}`);
      activeWhere = 'page';
      return pageRunner(transcriber);
    };
    const attempt = async (device: 'webgpu' | 'wasm', dtype: ModelDtype) => {
      const waits = [2000, 6000];
      for (let i = 0; ; i++) {
        try {
          return await attemptOnce(device, dtype);
        } catch (e) {
          if (i >= waits.length || !looksLikeNetworkError(e)) throw e;
          downloadRetries++;
          console.warn(`[BurnSub Whisper] Download interrupted, retry ${i + 1}/${waits.length}:`, e);
          onProgress?.({ status: 'downloading', percent: 0, message: `Connection dropped — retrying (${i + 1}/${waits.length})…` });
          await new Promise(r => setTimeout(r, waits[i]));
        }
      }
    };

    const useGpu = !opts?.forceWasm && wantsGpu();
    try {
      return await attempt(useGpu ? 'webgpu' : 'wasm', useGpu ? gpuDtype() : CPU_DTYPE);
    } catch (e: any) {
      // A WebGPU failure used to be terminal — the user had already paid the whole
      // download and got nothing. Retry once on the CPU backend before giving up.
      if (useGpu) {
        console.warn('[BurnSub Whisper] WebGPU load failed, retrying on WASM:', e);
        onProgress?.({ status: 'downloading', percent: 0, message: 'GPU unavailable — falling back to CPU…' });
        // Large v3 Turbo en CPU tardaría horas: en ese caso se usa el modelo small.
        if (chosenArm === 'turbo') chosenArm = 'small';
        try {
          return await attempt('wasm', CPU_DTYPE);
        } catch (e2: any) {
          whisperPromise = null;
          onProgress?.({ status: 'error', message: e2?.message ?? 'Failed to load Whisper.' });
          throw e2;
        }
      }
      console.error('[BurnSub Whisper] Load failed:', e);
      whisperPromise = null;
      onProgress?.({ status: 'error', message: e?.message ?? 'Failed to load Whisper.' });
      throw e;
    }
  })();
  return whisperPromise;
}

export type { CaptionWord, CaptionLine } from './captionCleanup';
export { splitForDisplay } from './captionCleanup';

export interface TranscribeProgress {
  stage: 'preparing' | 'inferring' | 'finalizing' | 'done';
  percent?: number;
  message?: string;
  /** The most recent words the model produced — proof of life during long runs. */
  preview?: string;
}

export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 90) return `${s}s`;
  const m = Math.round(s / 60);
  return m < 90 ? `${m} min` : `${(m / 60).toFixed(1)} h`;
}

/** Where a running transcription stands — read on `pagehide`, so a tab the user closes
 *  mid-run is told apart from a tab the browser killed (which cannot report). */
let liveProgress: { percent: number; elapsedSec: number } | null = null;
export function getLiveProgress(): { percent: number; elapsedSec: number } | null {
  return liveProgress;
}

export async function transcribe(
  audio: Float32Array,
  language: string,
  onProgress?: (p: TranscribeProgress) => void,
  opts: { task?: WhisperTask; portrait?: boolean; plain?: boolean } = {}
): Promise<CaptionLine[]> {
  const task: WhisperTask = opts.task ?? 'transcribe';
  onProgress?.({ stage: 'preparing', percent: 0, message: 'Preparing audio for Whisper…' });

  // Silent input makes the model emit no tokens, and the tokenizer then fails with
  // "token_ids must be a non-empty array of integers" — a cryptic error for what is
  // really "this video has no audible speech". Catch it before the download/inference.
  let peak = 0;
  for (let i = 0; i < audio.length; i += 16) {
    const a = Math.abs(audio[i]);
    if (a > peak) peak = a;
  }
  if (audio.length === 0 || peak < 0.002) {
    throw new Error('No audible speech in this video — the audio track is silent or missing. Add caption lines by hand, or import an .srt/.vtt file.');
  }

  const transcriber = await loadWhisper();
  const audioSec = audio.length / 16000;

  // Progress is counted, not guessed. The previous version projected a bar from fixed
  // speed constants (7x realtime on WebGPU, 0.7x on CPU); production measured medians
  // near 1–2x and 0.15–0.3x, so the countdown hit "0s left" while most of the work was
  // still ahead, and 435 sessions in 57 days started a transcription and left without a
  // result. The token stream tells us how much audio is finished (whisperProgress.ts),
  // which gives a real percentage and, from the first finished sentence block on, a
  // remaining time measured on this very device.
  const startTime = performance.now();
  let fraction = 0;
  let fractionAt = startTime;   // when `fraction` last moved
  let etaAtFraction = 0;        // remaining seconds estimated at that moment
  let preview = '';
  const report = () => {
    const now = performance.now();
    const elapsed = (now - startTime) / 1000;
    let message: string;
    if (fraction <= 0) {
      message = `Transcribing on ${(activeDevice || '').toUpperCase()} — measuring speed on this device… Don't close the tab.`;
    } else {
      // Count down between two progress steps instead of freezing on the last estimate.
      const remaining = etaAtFraction - (now - fractionAt) / 1000;
      const left = remaining > 5 ? `about ${fmtDuration(remaining)} left` : 'almost there';
      message = `Transcribing ${fmtDuration(fraction * audioSec)} of ${fmtDuration(audioSec)} — ${left}`;
    }
    liveProgress = { percent: Math.round(fraction * 100), elapsedSec: Math.round(elapsed) };
    onProgress?.({ stage: 'inferring', percent: fraction * 100, message, preview });
  };
  liveProgress = { percent: 0, elapsedSec: 0 };
  report();

  const callbacks: RunCallbacks = {
    onText: (text: string) => { preview = (preview + text).slice(-90); },
    onFraction: (f: number) => {
      if (f <= fraction) return;
      fraction = Math.min(1, f);
      fractionAt = performance.now();
      const elapsed = (fractionAt - startTime) / 1000;
      etaAtFraction = elapsed * (1 - fraction) / fraction;
      console.debug(`[BurnSub Whisper] progress ${(fraction * 100).toFixed(1)}% at ${Math.round(elapsed)}s`);
      report();
    }
  };
  // Between two progress steps nothing fires, so refresh the countdown on a timer.
  const tickerId = setInterval(report, 2000);

  const commonOpts = {
    ...(language==="auto"?{}:{language}),
    // 'translate' makes Whisper write English whatever the spoken language: local and
    // free, but only into English, and whisper-small's translations are rough.
    task,
    chunk_length_s: 30,
    stride_length_s: 5,
    // Anti-repetition: stop Whisper from getting stuck in "I will show you. I will show you." loops
    no_repeat_ngram_size: 3,
    // Don't condition each chunk on the previous chunk's text — major source of repetition loops
    condition_on_previous_text: false,
    // Skip silent / non-speech segments entirely
    compression_ratio_threshold: 2.4,
    logprob_threshold: -1.0,
    no_speech_threshold: 0.6,
    ...(SINGLE_PASS ? { max_new_tokens: 448 } : {}),
    // Paquete de contexto bíblico/iglesia (bibleContext.ts): vocabulario de culto como
    // texto previo. Sólo al transcribir: al traducir con Whisper el texto sale en inglés.
    ...(!opts.plain && task === "transcribe" && whisperPromptText(language) ? { promptText: whisperPromptText(language) } : {})
  };

  let result: any;
  let wordLines: CaptionLine[] | null = null;
  try {
    // Word mode (A/B arm, see wordArm): the _timestamped exports carry the
    // cross-attentions it needs. If it throws or yields nothing we fall through to
    // sentence mode, and karaoke estimates word timings from word length as before.
    try {
      if (wordTimestampsEnabled(language, task)) {
        const wordResult = await transcriber.run(audio, { ...commonOpts, return_timestamps: 'word' }, callbacks);
        wordLines = buildCuesFromWords((wordResult as any)?.chunks ?? [], opts.portrait ? WORD_CUES_PORTRAIT : WORD_CUES_LANDSCAPE);
        if (!wordLines || wordLines.length === 0) wordLines = null;
        if (wordLines) result = wordResult;
      }
    } catch (e) {
      console.warn('[BurnSub Whisper] Word-level timestamps unavailable, using sentence mode:', e);
      wordLines = null;
    }
    if (!wordLines) {
      result = await transcriber.run(audio, { ...commonOpts, return_timestamps: true }, callbacks);
    }
  } finally {
    clearInterval(tickerId);
    liveProgress = null;
  }

  lastTimestampMode = wordLines ? 'word' : 'sentence';

  if (wordLines) {
    onProgress?.({ stage: 'done', percent: 100 });
    return task === 'transcribe' ? cleanBibleTranscript(wordLines, language) : wordLines;
  }
  onProgress?.({ stage: 'finalizing', percent: fraction * 100, message: 'Cleaning up captions…' });

  const split = cuesFromSentenceResult(result, audio.length / 16000);

  onProgress?.({ stage: 'done', percent: 100 });
  return task === 'transcribe' ? cleanBibleTranscript(split, language) : split;
}

/** cambia la calidad (estándar = whisper-small, alta = whisper-large-v3-turbo).
 *  Descarta el modelo cargado para que la próxima transcripción use el elegido. */
/** PC (no táctil) con WebGPU: arranca con el motor más potente. */
function defaultsToTurbo(): boolean {
  try { return !isPhoneUA() && !isTouchDevice() && 'gpu' in navigator; } catch { return false; }
}
export async function releaseWhisper() {
  stopWorker=undefined;
  const pending=whisperPromise;
  whisperPromise=null;
  activeWhere=null;
  activeDevice=null;
  workerInfo=null;
  if (pending) {
    try { await (await pending).dispose(); }
    catch(e) { console.warn('Whisper ya no está disponible',e); }
  }
}
export function setQuality(q:'tiny'|'base'|'standard'|'high') {
  const requested = q==='tiny' ? 'tiny' : q==='high' ? (isPhoneUA() ? 'base' : 'turbo') : q==='base' ? 'base' : 'small';
  try { localStorage.setItem(QUALITY_KEY,requested); } catch {}
  if(chosenArm!==requested) void releaseWhisper();
  chosenArm=requested;
  armForced=false;
}
export function getQuality() {
  const arm=modelArm();
  return arm==='tiny'?'tiny':arm==='turbo'?'high':arm==='base'?'base':'standard';
}
