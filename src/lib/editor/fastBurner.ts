import { finishFrame, paintFrame, type Framing } from './framing';
// Fast burn pipeline: WebCodecs transcode at full hardware speed (3–10× realtime).
// mp4box demuxes → VideoDecoder → canvas composite (frame + caption) → VideoEncoder → mp4-muxer.
// Audio is passed through untouched (no re-encode, no quality loss).
//
// Scope: MP4/MOV input with a codec the browser can decode (H.264/HEVC/VP9/AV1) and
// AAC audio (or no audio). Everything else throws FastPathError — the caller falls
// back to the realtime Canvas+MediaRecorder pipeline in burner.ts.

import { createFile, DataStream, MP4BoxBuffer } from 'mp4box';
import { Muxer, ArrayBufferTarget, StreamTarget } from 'mp4-muxer';
import { BlobSink } from './streamOutput';
import type { SubtitleStyle } from '../styleSerializer';
import type { CaptionLine } from './whisper';
import { drawCaptionsAt } from './subtitleRenderer';
import type { SecondTrack } from './secondTrack';
import type { BurnProgress, BurnResult } from './burner';
import { planAudio, readMp4InfoFromBlob, checkOutput } from './burnChecks';
import { AudioMixer, inCut, mapTime, outputDuration, sortedCuts, drawOverlaysExport, type Range, type OverlayRender, type MixMusic, type EncodedAudioOut } from './project';

/** Where in the fast path a file gave up. Goes into the `burn_fast_failed` event. */
export type FastStage = 'probe' | 'audio' | 'decoder' | 'encoder' | 'verify';

export class FastPathError extends Error {
  constructor(message: string, readonly stage: FastStage = 'probe') {
    super(message);
  }
}

/** What the parsed container looks like. Reported as soon as it is known, even for files that then fail. */
export interface FastProbe {
  vcodec: string;
  /** Codec of the first audio track, null when there is none. */
  acodec: string | null;
  /** Audio tracks the container declares, including ones mp4box does not classify as audio. */
  audioTracks: number;
  fps: number;
  frames: number;
  /** True when `moov` sat at the end of the file. Since 2026-11-28 the reader jumps there instead of reading everything first. */
  moovAtEnd: boolean;
  /** True when the output is collected as Blob parts (large outputs) instead of one buffer. */
  streamed?: boolean;
}

export interface FastBurnOptions {
  lightweight?: boolean;
  framing?: Framing;
  file: File;
  /** Display dimensions (rotation already applied — what <video> reports). */
  width: number;
  height: number;
  durationSec: number;
  captions: CaptionLine[];
  /** Optional second language, drawn next to the main captions */
  second?: SecondTrack | null;
  style: SubtitleStyle;
  /** Bitrate hint in bps (default: same heuristic as realtime burner). */
  bitrate?: number;
  fpsLimit?: number;
  /** Called once the container is parsed, before any decision to give up. */
  onProbe?: (probe: FastProbe) => void;
  /**
   * Partir la salida en varios MP4 de como mucho `maxBytes` cada uno (WhatsApp). Cada
   * parte empieza en un cuadro clave, lleva su propio audio y se entrega con `onPart` apenas
   * está lista, mientras sigue la codificación de la siguiente.
   */
  /** Dividir en partes: por tamaño (maxBytes) y/o en segundos fijos del video exportado (atSec). */
  split?: { maxBytes?: number; atSec?: number[]; onPart: (part: SplitPart) => void };
  /** Edición: tramos cortados, capas encima y música (tiempos del video original). */
  edits?: { cuts: Range[]; overlays: OverlayRender[]; music: MixMusic | null; origVolume: number } | null;
}

export interface SplitPart {
  /** 1, 2, 3… */
  index: number;
  blob: Blob;
  startSec: number;
  endSec: number;
}

/** Medidas de salida con el lado corto en `shortSide` como máximo (nunca agranda), pares. */
export function scaleToShortSide(width: number, height: number, shortSide: number): { width: number; height: number } {
  const k = Math.min(1, shortSide / Math.min(width, height));
  return {
    width: Math.max(2, Math.round((width * k) / 2) * 2),
    height: Math.max(2, Math.round((height * k) / 2) * 2),
  };
}

/** Cheap pre-check: is this file worth attempting the fast path on? */
export function fastPathAvailable(file: File): boolean {
  if (typeof VideoDecoder === 'undefined' || typeof VideoEncoder === 'undefined') return false;
  return /\.(mp4|m4v|mov)$/i.test(file.name) || ['video/mp4', 'video/quicktime'].includes(file.type);
}

const READ_CHUNK = 4 * 1024 * 1024;
const KEYFRAME_INTERVAL_US = 2_000_000;

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

/** Extract the codec description box (avcC/hvcC/…) needed by VideoDecoder. */
function getVideoDescription(iso: any, trackId: number): Uint8Array | null {
  try {
    const trak = iso.getTrackById(trackId);
    const entry = trak.mdia.minf.stbl.stsd.entries[0];
    const box = entry.avcC || entry.hvcC || entry.vpcC || entry.av1C;
    if (!box) return null;
    const stream = new (DataStream as any)(undefined, 0, (DataStream as any).BIG_ENDIAN);
    box.write(stream);
    return new Uint8Array(stream.buffer, 8); // strip the 8-byte box header
  } catch {
    return null;
  }
}

/** AudioSpecificConfig for AAC passthrough — read from esds, or synthesize from track info. */
function getAudioSpecificConfig(iso: any, trackId: number, sampleRate: number, channels: number): Uint8Array {
  try {
    const trak = iso.getTrackById(trackId);
    const entry = trak.mdia.minf.stbl.stsd.entries[0];
    const esd = entry?.esds?.esd;
    const findTag = (d: any, tag: number): any => {
      if (!d) return null;
      if (d.tag === tag) return d;
      for (const c of d.descs || []) { const r = findTag(c, tag); if (r) return r; }
      return null;
    };
    const dsi = findTag(esd, 5); // DecoderSpecificInfo
    if (dsi?.data?.length) return new Uint8Array(dsi.data);
  } catch { /* synthesize below */ }
  // Synthesize AAC-LC AudioSpecificConfig: 5 bits object type, 4 bits freq index, 4 bits channels
  const freqs = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
  let freqIndex = freqs.indexOf(sampleRate);
  if (freqIndex < 0) freqIndex = 4; // default 44100
  const objectType = 2; // AAC-LC
  return new Uint8Array([
    (objectType << 3) | (freqIndex >> 1),
    ((freqIndex & 1) << 7) | (channels << 3)
  ]);
}

/** Rotation in degrees (0/90/180/270) from the track's transformation matrix. */
function getRotation(matrix: ArrayLike<number> | undefined): number {
  if (!matrix || matrix.length < 5) return 0;
  const a = matrix[0] / 65536, b = matrix[1] / 65536;
  const deg = Math.round(Math.atan2(b, a) * 180 / Math.PI);
  return ((deg % 360) + 360) % 360;
}

/** Pick an H.264 encode codec string with a level that covers the resolution. */
function pickEncodeCodec(width: number, height: number): string {
  const pixels = width * height;
  if (pixels > 1920 * 1088) return 'avc1.640033'; // High 5.1 — up to 4K
  if (pixels > 1280 * 720) return 'avc1.64002A';  // High 4.2 — 1080p60
  return 'avc1.640020';                            // High 3.2 — 720p
}

/** Burn captions via WebCodecs at full speed. Throws FastPathError when this file/browser can't take the fast path. */
export async function fastBurnVideo(opts: FastBurnOptions, onProgress?: (p: BurnProgress) => void): Promise<BurnResult> {
  try {
    return await attemptBurn(opts, onProgress, false);
  } catch (error) {
    // Split exports may have already delivered files. Never replay those.
    if (opts.split || !(error instanceof CodecFailure)) throw error;
    return attemptBurn({ ...opts, lightweight: true }, onProgress, true);
  }
}

class CodecFailure extends FastPathError {}

async function attemptBurn(opts: FastBurnOptions, onProgress: ((p: BurnProgress) => void) | undefined, retry: boolean) {
  const cleanup: (() => void)[] = [];
  try {
    return await encodeVideo(opts, onProgress, retry, cleanup);
  } finally {
    // Configuration can fail before the packet pump starts.
    for (const close of cleanup.reverse()) {
      try { close(); } catch { /* continue releasing the other resources */ }
    }
  }
}

async function encodeVideo(opts: FastBurnOptions, onProgress: ((p: BurnProgress) => void) | undefined,
  retry: boolean, cleanup: (() => void)[]): Promise<BurnResult> {
  if (!opts.durationSec || opts.durationSec <= 0) throw new FastPathError('Unknown duration');
  onProgress?.({ stage: 'preparing', percent: 2, ...(retry ? { retry: true } : {}) });

  // keepMdatData=true — mp4box v2 discards sample data by default, which silently
  // breaks setExtractionOptions (onSamples never fires).
  const iso: any = createFile(true);
  cleanup.push(() => iso.stop());

  // ── Phase 1: read until moov is parsed (metadata) ─────────────────
  let readyInfo: any = null;
  let readyError: any = null;
  iso.onReady = (info: any) => { readyInfo = info; };
  iso.onError = (e: any) => { readyError = e; };

  // mp4box answers every appended buffer with the file position it needs next. Following
  // that answer (instead of reading front to back) jumps over the media data to a `moov`
  // at the end, and later back to wherever the next sample lies. Until 2026-11-28 the
  // whole file was read and held before the first frame was decoded.
  let offset = 0;
  let furthest = 0;
  let reads = 0;
  const chunkSize = opts.lightweight ? 1024*1024 : READ_CHUNK;
  const maxReads = Math.ceil(opts.file.size / chunkSize) * 3 + 64;
  const appendNext = async (): Promise<boolean> => {
    if (offset >= opts.file.size) return false;
    if (++reads > maxReads) throw new FastPathError('Reading the file did not converge');
    const buf = await opts.file.slice(offset, offset + chunkSize).arrayBuffer();
    const next = iso.appendBuffer(MP4BoxBuffer.fromArrayBuffer(buf, offset));
    furthest = Math.max(furthest, offset + buf.byteLength);
    offset = typeof next === 'number' && next !== offset ? next : offset + buf.byteLength;
    return true;
  };

  while (!readyInfo && !readyError) {
    if (!(await appendNext())) break;
  }
  if (readyError || !readyInfo) throw new FastPathError('Could not parse MP4 structure');

  const videoTrack = readyInfo.videoTracks?.[0];
  if (!videoTrack) throw new FastPathError('No video track');

  // Audio is copied bit for bit, so it must really be AAC. The old test was
  // `startsWith('mp4a')`, which MP3-in-MP4 (`mp4a.6b`) also passes and which came out as
  // broken audio, and it only looked at tracks mp4box files under 'audio', so PCM in a
  // .mov (filed under 'metadata') lost its sound without an error. See burnChecks.ts.
  const plan = planAudio(iso, readyInfo);
  // Estimated output size from the bitrate we will encode at. Above ~48 MB in light mode or ~300 MB otherwise the output is
  // streamed into Blob parts instead of one buffer.
  const estW = Math.max(2, Math.floor(opts.width / 2) * 2);
  const estH = Math.max(2, Math.floor(opts.height / 2) * 2);
  const estBitrate = opts.bitrate ?? Math.min(12_000_000, Math.max(2_000_000, estW * estH * 8));
  // Partido para WhatsApp cada parte es chica: se arma en memoria con `moov` al principio.
  const split = opts.split ?? null;
  const streamOutput = !split && (estBitrate * opts.durationSec) / 8 > (opts.lightweight ? 48 : 300) * 1024 * 1024;
  // A fragmented MP4 (`moov` without samples, then moof+mdat pairs) only knows the samples of
  // the fragments parsed so far when onReady fires, so nb_samples counts those, not the file.
  // Frame rate and frame count are then taken from that first stretch.
  const fragmented = !!readyInfo.isFragmented;
  const seenSec = fragmented && videoTrack.samples_duration > 0 && videoTrack.timescale > 0
    ? videoTrack.samples_duration / videoTrack.timescale
    : opts.durationSec;
  const fps = Math.min(120, Math.max(10, Math.round(videoTrack.nb_samples / seenSec) || 30));
  const expectedFrames = fragmented ? Math.round(fps * opts.durationSec) : videoTrack.nb_samples;
  opts.onProbe?.({
    vcodec: String(videoTrack.codec),
    acodec: plan.first?.codec ?? null,
    audioTracks: plan.declared,
    fps,
    frames: expectedFrames,
    // Only meaningful for files bigger than a couple of read chunks: a small file is read in
    // one go whatever its layout.
    moovAtEnd: opts.file.size > 2 * READ_CHUNK && furthest > opts.file.size * 0.9,
    streamed: streamOutput
  });
  if (plan.blocker) throw new FastPathError(plan.blocker, 'audio');
  const audioTrack = plan.copy ? (readyInfo.audioTracks ?? []).find((t: any) => t.id === plan.copy!.id) ?? null : null;
  if (plan.copy && !audioTrack) throw new FastPathError('Audio track could not be read', 'audio');

  // ── Edición: cortes, capas y mezcla de audio ─────────────────────
  const cuts = sortedCuts(opts.edits?.cuts ?? []);
  const overlays = opts.edits?.overlays ?? [];
  const outDur = outputDuration(opts.durationSec, cuts);
  const wantMix = !!opts.edits && (cuts.length > 0 || !!opts.edits.music || opts.edits.origVolume !== 1);
  let mixer: AudioMixer | null = null;
  let audioOut: EncodedAudioOut | null = null;
  if (wantMix && (audioTrack || opts.edits!.music)) {
    mixer = await AudioMixer.create({
      src: audioTrack ? {
        codec: audioTrack.codec,
        sampleRate: audioTrack.audio?.sample_rate || 44100,
        channels: audioTrack.audio?.channel_count || 2,
        description: getAudioSpecificConfig(iso, audioTrack.id, audioTrack.audio?.sample_rate || 44100, audioTrack.audio?.channel_count || 2)
      } : null,
      cuts,
      music: opts.edits!.music,
      origVolume: opts.edits!.origVolume,
      outDurationSec: outDur,
      onChunk: (data, ts, dur) => {
        audioSamples.push({ data, ts, dur });
        audioBytesSeen += data.byteLength;
        audioMaxUs = Math.max(audioMaxUs, ts + dur);
      }
    }).catch(e => { throw new FastPathError(String(e?.message || e), 'audio'); });
    cleanup.push(() => mixer?.close());
    audioOut = mixer.out;
  } else if (audioTrack) {
    audioOut = { codec: audioTrack.codec, muxCodec: 'aac', sampleRate: audioTrack.audio?.sample_rate || 44100, channels: audioTrack.audio?.channel_count || 2 };
  }
  const audioDecoderConfigOut = () => mixer
    ? { codec: mixer.out.codec, sampleRate: mixer.out.sampleRate, numberOfChannels: mixer.out.channels, ...(mixer.out.description ? { description: mixer.out.description } : {}) }
    : { codec: audioTrack.codec, sampleRate: audioTrack.audio?.sample_rate || 44100, numberOfChannels: audioTrack.audio?.channel_count || 2, description: ascFor() };

  // ── Configure decoder ─────────────────────────────────────────────
  const description = getVideoDescription(iso, videoTrack.id);
  const decoderConfig: VideoDecoderConfig = {
    codec: videoTrack.codec,
    codedWidth: videoTrack.video?.width || videoTrack.track_width,
    codedHeight: videoTrack.video?.height || videoTrack.track_height,
    ...(description ? { description } : {}),
    hardwareAcceleration: retry ? 'prefer-software' : 'no-preference'
  };
  const decSupport = await VideoDecoder.isConfigSupported(decoderConfig).catch(() => null);
  if (!decSupport?.supported) throw new FastPathError(`Decoder unsupported: ${videoTrack.codec}`, 'decoder');

  // ── Configure encoder + muxer ─────────────────────────────────────
  // Output canvas uses DISPLAY dimensions (rotation applied), forced even for H.264.
  const rotation = getRotation(videoTrack.matrix);
  const W = Math.max(2, Math.floor(opts.width / 2) * 2);
  const H = Math.max(2, Math.floor(opts.height / 2) * 2);
  const bitrate = opts.bitrate ?? Math.min(12_000_000, Math.max(2_000_000, W * H * 8));

  const encoderConfig: VideoEncoderConfig = {
    codec: W*H>1920*1088 && (opts.fpsLimit||fps)>30 ? 'avc1.640034'
      : bitrate>25_000_000 && W*H<=1280*720 ? 'avc1.64002A' : pickEncodeCodec(W,H),
    width: W,
    height: H,
    bitrate,
    framerate: Math.min(fps,opts.fpsLimit||fps),
    hardwareAcceleration: retry ? 'prefer-software' : 'no-preference',
    avc: { format: 'avc' }
  } as VideoEncoderConfig;
  const encSupport = await VideoEncoder.isConfigSupported(encoderConfig).catch(() => null);
  if (!encSupport?.supported) throw new FastPathError('H.264 encoder unsupported', 'encoder');

  // Small outputs stay as before: built in memory with `moov` first (best for web playback).
  // Large ones are written front to back into Blob parts so the tab never holds the
  // whole file (see streamOutput.ts).
  const sink = streamOutput ? new BlobSink(opts.lightweight ? 2*1024*1024 : undefined) : null;
  let sinkError: unknown = null;
  const makeMuxer = (useSink: BlobSink | null) => new Muxer({
    target: useSink
      ? new StreamTarget({ onData: (data: Uint8Array, position: number) => { try { useSink.write(data, position); } catch (e) { sinkError = e; } } })
      : new ArrayBufferTarget(),
    video: { codec: 'avc', width: W, height: H },
    ...(audioOut ? {
      audio: {
        codec: audioOut.muxCodec,
        sampleRate: audioOut.sampleRate,
        numberOfChannels: audioOut.channels
      }
    } : {}),
    fastStart: useSink ? false : 'in-memory',
    // 'offset' zeroes each track independently. Sources with B-frames have a first video
    // cts of 1-2 frame durations (compensated by an edit list we don't parse) — zeroing
    // per track reproduces the source's intended A/V alignment.
    firstTimestampBehavior: 'offset'
  });
  const muxer = makeMuxer(sink);

  // ── Partes (WhatsApp) ─────────────────────────────────────────────
  // Cada parte tiene su propio muxer. Cuando lo escrito en la parte actual (video ya
  // codificado + el audio estimado para ese tramo) llega al tope, el próximo cuadro se
  // codifica como clave y abre la parte siguiente. La parte que se cierra espera a que el
  // lector haya traído su audio hasta el punto de corte y recién entonces se entrega.
  interface Part { index: number; muxer: InstanceType<typeof Muxer>; startUs: number; endUs: number; videoBytes: number; frames: number; first: boolean }
  let part: Part | null = split ? { index: 1, muxer, startUs: 0, endUs: Infinity, videoBytes: 0, frames: 0, first: true } : null;
  const closing: Part[] = [];
  let pendingCutUs: number | null = null;
  let videoDecoderConfig: any = null;
  let audioBytesSeen = 0;
  let audioMaxUs = -1;
  let lastPartBlob: Blob | null = null;
  // Margen para el índice del MP4 (moov) y los cuadros que el codificador todavía no
  // devolvió cuando se decide el corte.
  const partBudget = split?.maxBytes ? split.maxBytes - Math.max(2 * 1024 * 1024, split.maxBytes * 0.03) : Infinity;
  const cutAtUs = (split?.atSec ?? []).filter(x => x > 0.5).sort((a, b) => a - b).map(x => Math.round(x * 1e6));
  let nextCut = 0;
  const audioBytesPerUs = () => (audioMaxUs > 0 ? audioBytesSeen / audioMaxUs : (audioOut ? 192_000 / 8 / 1e6 : 0));

  // ── Compositing canvas ────────────────────────────────────────────
  const canvas = document.createElement('canvas');
  cleanup.push(() => { canvas.width = canvas.height = 0; });
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new FastPathError('No 2D context');

  let fatal: any = null;
  // Count only foreground time without progress. A hidden tab may be suspended.
  let idleMs = 0;
  let lastCheck = performance.now();
  const tick = () => { idleMs = 0; lastCheck = performance.now(); };
  const check = () => {
    const now = performance.now();
    const elapsed = now - lastCheck;
    lastCheck = now;
    if (document.hidden) tick();
    else idleMs += Math.min(elapsed, 1000);
    if (mixer?.failed) fatal ??= new FastPathError(String(mixer.failed), 'audio');
    if (sinkError) fatal ??= new FastPathError('No se pudo escribir el video.', 'verify');
    if (idleMs >= 45000) fatal ??= new CodecFailure('La exportación dejó de avanzar. Probá con 720p.', 'encoder');
    if (fatal) throw fatal;
  };
  const wait = async (ms: number) => {
    await sleep(ms);
    check();
  };
  async function drain(task: Promise<void>) {
    tick();
    let timer: ReturnType<typeof setInterval> | undefined;
    try {
      await Promise.race([task, new Promise<never>((_, reject) => {
        timer = setInterval(() => {
          try { check(); } catch (error) { reject(error); }
        }, 1000);
      })]);
    } catch (error) { throw fatal ?? error; }
    finally { clearInterval(timer); }
  }
  let lastKeyUs = -Infinity;
  let encodedFrames = 0;
  const totalFrames = Math.max(1, expectedFrames);
  const startTs = performance.now();

  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      tick();
      try {
        if (meta?.decoderConfig) videoDecoderConfig = meta.decoderConfig;
        if (!part) { muxer.addVideoChunk(chunk, meta); return; }
        if (pendingCutUs !== null && chunk.type === 'key' && chunk.timestamp >= pendingCutUs) {
          part.endUs = chunk.timestamp;
          closing.push(part);
          part = { index: part.index + 1, muxer: makeMuxer(null), startUs: chunk.timestamp, endUs: Infinity, videoBytes: 0, frames: 0, first: true };
          pendingCutUs = null;
        }
        // Cada muxer nuevo necesita la configuración del códec en su primer cuadro.
        part.muxer.addVideoChunk(chunk, part.first ? { ...meta, decoderConfig: meta?.decoderConfig ?? videoDecoderConfig } : meta);
        part.first = false;
        part.videoBytes += chunk.byteLength;
        part.frames++;
      } catch (e) { if (!fatal) fatal = e; }
    },
    error: (e) => { fatal ??= new CodecFailure(e.message, 'encoder'); }
  });
  cleanup.push(() => { if (encoder.state !== 'closed') encoder.close(); });
  try { encoder.configure(encoderConfig); }
  catch (error) { throw new CodecFailure(String(error), 'encoder'); }

  let lastOutTs = -Infinity;
  let afterCut = false;
  let skippedFrames = 0, rateSkipped = 0;
  const interval = opts.fpsLimit && opts.fpsLimit < fps ? 1e6 / opts.fpsLimit : 0;
  let nextSample = -Infinity;
  const decoder = new VideoDecoder({
    output: (frame) => {
      tick();
      try {
        if (cuts.length && inCut(frame.timestamp / 1e6, cuts)) {
          skippedFrames++;
          afterCut = true;
          return;
        }
        // Sample on a fixed clock so fractional frame intervals do not accumulate error.
        let sampleTs=frame.timestamp;
        if (interval) {
          if(afterCut || frame.timestamp-nextSample>=interval)nextSample=frame.timestamp;
          if(frame.timestamp+1<nextSample){rateSkipped++;return}
          if(!cuts.length)sampleTs=Math.round(nextSample);
          nextSample+=interval;
        }
        paintFrame(ctx, frame, W, H, rotation, opts.framing);

        const t = frame.timestamp / 1e6;
        if (overlays.length) drawOverlaysExport(ctx, W, H, overlays, t);
        finishFrame(ctx,W,H,t,opts.framing);
        drawCaptionsAt({ ctx, width: W, height: H }, opts.style, opts.captions, t, opts.second);

        const outTs = cuts.length ? Math.max(lastOutTs + 1000, Math.round(mapTime(t, cuts) * 1e6)) : sampleTs;
        let keyFrame = outTs - lastKeyUs >= KEYFRAME_INTERVAL_US || afterCut;
        afterCut = false;
        lastOutTs = outTs;
        if (part && pendingCutUs === null && outTs > part.startUs) {
          const projected = part.videoBytes + (outTs - part.startUs) * audioBytesPerUs();
          if (projected >= partBudget) { pendingCutUs = outTs; keyFrame = true; }
        }
        if (part && pendingCutUs === null && nextCut < cutAtUs.length && outTs >= cutAtUs[nextCut]) {
          while (nextCut < cutAtUs.length && cutAtUs[nextCut] <= outTs) nextCut++;
          pendingCutUs = outTs; keyFrame = true;
        }
        if (keyFrame) lastKeyUs = outTs;
        const outFrame = new VideoFrame(canvas, {
          timestamp: outTs,
          duration: interval && !cuts.length ? Math.round(nextSample)-sampleTs : frame.duration ?? undefined
        });
        try { encoder.encode(outFrame, { keyFrame }); } finally { outFrame.close(); }

        encodedFrames++;
        if (encodedFrames % 15 === 0) {
          const percent = Math.min(98, ((encodedFrames + skippedFrames + rateSkipped) / totalFrames) * 100);
          const elapsed = (performance.now() - startTs) / 1000;
          const remaining = percent > 2 ? (elapsed / percent) * (100 - percent) : 0;
          onProgress?.({ stage: 'encoding', percent, elapsedSec: elapsed, remainingSec: remaining });
        }
      } catch (e) {
        fatal = e;
      } finally {
        frame.close();
      }
    },
    error: (e) => { fatal ??= new CodecFailure(e.message, 'decoder'); }
  });
  cleanup.push(() => { if (decoder.state !== 'closed') decoder.close(); });
  try { decoder.configure(decoderConfig); }
  catch (error) { throw new CodecFailure(String(error), 'decoder'); }

  // ── Phase 2: extract samples, pump with backpressure ─────────────
  const videoQueue: any[] = [];
  const audioSamples: { data: Uint8Array; ts: number; dur: number }[] = [];
  const audioTimescale = audioTrack?.timescale || 1;

  let videoDelivered = 0;
  let audioDelivered = 0;
  // Tracks we don't copy (a second audio track, subtitles, an iPhone's metadata tracks) are
  // extracted too and dropped at once. mp4box only frees a read buffer when every sample in
  // it has been taken; left alone, those tracks kept the whole input in the tab
  // (measured 2026-11-28: +900 MB over a 600 MB file with a second audio and a text track).
  const ignoredTracks = new Set<number>(
    (readyInfo.tracks ?? []).map((t: any) => t.id).filter((id: number) => id !== videoTrack.id && id !== audioTrack?.id)
  );
  iso.onSamples = (id: number, _user: any, samples: any[]) => {
    if (ignoredTracks.has(id)) {
      if (samples.length) { try { iso.releaseUsedSamples(id, samples[samples.length - 1].number + 1); } catch { /* ignore */ } }
      return;
    }
    for (const s of samples) {
      if (id === videoTrack.id) {
        videoQueue.push(s);
        videoDelivered++;
      } else if (audioTrack && id === audioTrack.id) {
        const ts = Math.round(s.cts * 1e6 / s.timescale);
        const dur = Math.round(s.duration * 1e6 / s.timescale);
        audioDelivered++;
        if (mixer) { mixer.pushSource(s.data, ts, dur); continue; }
        audioSamples.push({ data: s.data, ts, dur });
        audioBytesSeen += s.data.byteLength;
        audioMaxUs = Math.max(audioMaxUs, ts + dur);
      }
    }
    // Audio data now lives in audioSamples; let mp4box drop its own reference.
    if (audioTrack && id === audioTrack.id && samples.length) {
      try { iso.releaseUsedSamples(id, samples[samples.length - 1].number + 1); } catch { /* ignore */ }
    }
  };
  // Stop reading early only when the sample count is the whole file's. A fragmented MP4 counts
  // just its first fragments here; stopping on that cut a 10-minute file to 20 s (caught by
  // the output check, 2026-11-28), so those are read to the end.
  const extractionDone = () =>
    !fragmented && videoTrack.nb_samples > 0 && videoDelivered >= videoTrack.nb_samples &&
    (!audioTrack || ((audioTrack.nb_samples || 0) > 0 && audioDelivered >= audioTrack.nb_samples));
  iso.setExtractionOptions(videoTrack.id, null, { nbSamples: 100 });
  if (audioTrack) iso.setExtractionOptions(audioTrack.id, null, { nbSamples: 100 });
  for (const id of ignoredTracks) iso.setExtractionOptions(id, null, { nbSamples: 100 });
  iso.start();
  // start() may already know where the first missing sample is (for a moov-at-end file
  // that is back near the start of the file).
  if (typeof iso.nextSeekPosition === 'number') {
    offset = iso.nextSeekPosition;
    iso.nextSeekPosition = undefined;
  }

  let readingDone = false;
  const ascFor = () => getAudioSpecificConfig(iso, audioTrack.id, audioTrack.audio?.sample_rate || 44100, audioTrack.audio?.channel_count || 2);
  /** Cierra las partes cuyo audio ya llegó (o todas si `force`) y las entrega. */
  const finishParts = async (force: boolean) => {
    while (closing.length) {
      const p = closing[0];
      if (!force && audioOut && !readingDone && audioMaxUs < p.endUs) return;
      closing.shift();
      let audioCount = 0;
      if (audioOut) {
        // Muestras de este tramo: desde la que contiene el corte de inicio hasta el de fin.
        while (audioSamples.length && audioSamples[0].ts + audioSamples[0].dur <= p.startUs) audioSamples.shift();
        let first = true;
        while (audioSamples.length && audioSamples[0].ts < p.endUs) {
          const a = audioSamples.shift()!;
          p.muxer.addAudioChunkRaw(a.data, 'key', a.ts, a.dur, first ? { decoderConfig: audioDecoderConfigOut() } as any : undefined);
          first = false;
          audioCount++;
        }
        if (audioCount === 0) throw new FastPathError(`Parte ${p.index} sin audio`, 'audio');
      }
      p.muxer.finalize();
      const blob = new Blob([(p.muxer.target as InstanceType<typeof ArrayBufferTarget>).buffer], { type: 'video/mp4' });
      const startSec = p.startUs / 1e6;
      const endSec = Number.isFinite(p.endUs) ? p.endUs / 1e6 : outDur;
      // Igual que el archivo entero: cada parte se relee y se compara con lo que se escribió.
      const problems = checkOutput(await readMp4InfoFromBlob(blob), {
        width: W, height: H, durationSec: endSec - startSec,
        videoFrames: p.frames, sourceFrames: p.frames, audioSamples: audioOut ? audioCount : null
      });
      if (problems.length) throw new FastPathError(`Parte ${p.index}: ` + problems.join('; '), 'verify');
      lastPartBlob = blob;
      split!.onPart({ index: p.index, blob, startSec, endSec });
    }
  };

  const limits = opts.lightweight ? {packets:100,decode:6,encode:3} : {packets:400,decode:24,encode:12};
  const reader = (async () => {
    try {
      while (!fatal && !extractionDone() && await appendNext()) {
        while ((videoQueue.length > limits.packets || (mixer && mixer.backlog > 60)) && !fatal) await wait(10); // cap compressed backlog
        if (mixer?.failed && !fatal) fatal = mixer.failed;
      }
      iso.flush();
    } catch (e) {
      if (!fatal) fatal = e;
    }
    readingDone = true;
  })();

  try {
    // Pump: feed decoder from the queue, throttled by both codec queues
    while (!fatal) {
      // A failed output write stops the run now, not after the whole encode.
      if (sinkError) { fatal = sinkError; break; }
      if (closing.length) await finishParts(false);
      const s = videoQueue.shift();
      if (!s) {
        if (readingDone) break;
        await wait(5);
        continue;
      }
      while ((decoder.decodeQueueSize > limits.decode || encoder.encodeQueueSize > limits.encode) && !fatal) await wait(5);
      if(fatal)break;
      tick();
      decoder.decode(new EncodedVideoChunk({
        type: s.is_sync ? 'key' : 'delta',
        timestamp: Math.round(s.cts * 1e6 / s.timescale),
        duration: Math.round(s.duration * 1e6 / s.timescale),
        data: s.data
      }));
      // The chunk holds its own copy; drop mp4box's so read data does not pile up.
      try { iso.releaseUsedSamples(videoTrack.id, s.number + 1); } catch { /* ignore */ }
    }
    await reader;
    if (fatal) throw fatal;

    await drain(decoder.flush());
    await drain(encoder.flush());
    if (fatal) throw fatal;
    if (mixer) await drain(mixer.finish().catch(e => { throw new FastPathError(String(e?.message || e), 'audio'); }));

    onProgress?.({ stage: 'finalizing', percent: 99 });

    if (split && part) {
      // Última parte: hasta el final del video.
      closing.push(part);
      part = null;
      await finishParts(true);
      onProgress?.({ stage: 'done', percent: 100 });
      console.log(`[Yeshua] WhatsApp: partes listas en ${((performance.now() - startTs) / 1000).toFixed(1)}s (${encodedFrames} cuadros)`);
      return { blob: lastPartBlob!, mimeType: 'video/mp4', extension: 'mp4', durationSec: outDur, width: W, height: H };
    }

    // An audio track we meant to copy but got no samples from would silently drop the sound.
    if (audioOut && audioSamples.length === 0) throw new FastPathError('Audio track has no samples', 'audio');
    if (audioOut && audioSamples.length) {
      const cfg = audioDecoderConfigOut();
      let first = true;
      for (const a of audioSamples) {
        muxer.addAudioChunkRaw(a.data, 'key', a.ts, a.dur, first ? { decoderConfig: cfg } as any : undefined);
        first = false;
      }
    }

    muxer.finalize();
    if (sinkError) throw new FastPathError('Output could not be written: ' + String((sinkError as any)?.message ?? sinkError), 'verify');
    const blob = sink
      ? sink.finish('video/mp4')
      : new Blob([(muxer.target as InstanceType<typeof ArrayBufferTarget>).buffer], { type: 'video/mp4' });

    // Read the finished file's header back and compare it with what was meant to go in. A
    // file that fails here is not handed to the user as "Done": the caller falls back to
    // the real-time path, which records what the browser actually plays.
    const problems = checkOutput(await readMp4InfoFromBlob(blob), {
      width: W,
      height: H,
      durationSec: outDur,
      videoFrames: encodedFrames,
      sourceFrames: cuts.length ? encodedFrames : Math.max(0,videoTrack.nb_samples-rateSkipped),
      audioSamples: audioOut ? audioSamples.length : null
    });
    if (problems.length) throw new FastPathError('Output check failed: ' + problems.join('; '), 'verify');

    onProgress?.({ stage: 'done', percent: 100 });
    console.log(`[BurnSub] Fast burn complete in ${((performance.now() - startTs) / 1000).toFixed(1)}s (${(blob.size / 1024 / 1024).toFixed(1)} MB, ${encodedFrames} frames)`);

    return { blob, mimeType: 'video/mp4', extension: 'mp4', durationSec: outDur, width: W, height: H };
  } finally {
    fatal ??= new Error("Exportación finalizada"); // Stop a throttled reader on early exit.
  }
}
