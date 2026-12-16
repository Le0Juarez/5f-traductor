import {cutLayer,type Cutout} from './cutout';
// Edición tipo CapCut sobre el video base: cortes, una pista de música/audio y capas
// (imagen o video) encima. Todo se expresa en tiempo del video ORIGINAL; al exportar,
// los tramos cortados se saltean y el resto se corre hacia atrás (mapTime).

export interface Range { start: number; end: number }

export interface OverlayClip {
  mask?:Cutout;
  id: number;
  kind: 'image' | 'video';
  name: string;
  file: File;
  url: string;
  /** Tramo del video base en el que se ve (segundos, tiempo original). */
  start: number;
  end: number;
  /** Segundo del clip de la capa que se ve en `start` (recorte del borde izquierdo). */
  offset: number;
  /** Centro, como fracción del ancho/alto del cuadro. */
  x: number;
  y: number;
  /** Ancho como fracción del ancho del cuadro. */
  w: number;
  opacity: number;
  natW: number;
  natH: number;
  /** Duración del video de la capa (Infinity para imágenes). */
  srcDur: number;
  el: HTMLImageElement | HTMLVideoElement;
}

export interface MusicClip {
  name: string;
  file: File;
  url: string;
  start: number;
  end: number;
  offset: number;
  volume: number;
  loop: boolean;
  srcDur: number;
  el: HTMLAudioElement;
}

export interface Edits {
  /** Puntos donde se dividió el video (ordenados). */
  splits: number[];
  /** Tramos quitados (siempre coinciden con tramos entre divisiones). */
  cuts: Range[];
  overlays: OverlayClip[];
  music: MusicClip | null;
  /** Volumen del audio original, 0–1. */
  origVolume: number;
}

export const newEdits = (): Edits => ({ splits: [], cuts: [], overlays: [], music: null, origVolume: 1 });

export function hasEdits(e: Edits | null | undefined): boolean {
  return !!e && (e.cuts.length > 0 || e.overlays.length > 0 || !!e.music || e.origVolume !== 1);
}
export function needsAudioMix(e: Edits | null | undefined): boolean {
  return !!e && (e.cuts.length > 0 || !!e.music || e.origVolume !== 1);
}

export function sortedCuts(cuts: Range[]): Range[] {
  return [...cuts].sort((a, b) => a.start - b.start);
}
export function inCut(t: number, cuts: Range[]): Range | null {
  for (const c of cuts) if (t >= c.start && t < c.end) return c;
  return null;
}
/** Tiempo original → tiempo del video exportado. */
export function mapTime(t: number, cuts: Range[]): number {
  let removed = 0;
  for (const c of cuts) {
    if (t >= c.end) removed += c.end - c.start;
    else if (t > c.start) removed += t - c.start;
  }
  return t - removed;
}
export function outputDuration(dur: number, cuts: Range[]): number {
  return mapTime(dur, cuts);
}

/** Tramos del video base según las divisiones. */
export function segments(dur: number, splits: number[]): Range[] {
  const pts = [0, ...splits.filter(s => s > 0 && s < dur).sort((a, b) => a - b), dur];
  const out: Range[] = [];
  for (let i = 0; i < pts.length - 1; i++) if (pts[i + 1] - pts[i] > 0.001) out.push({ start: pts[i], end: pts[i + 1] });
  return out;
}
export const sameRange = (a: Range, b: Range) => Math.abs(a.start - b.start) < 1e-3 && Math.abs(a.end - b.end) < 1e-3;

// ── Capas ──────────────────────────────────────────────────────────

export async function loadOverlay(file: File, id: number, at: number, videoDur: number): Promise<OverlayClip> {
  const url = URL.createObjectURL(file);
  if (file.type.startsWith('video/')) {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    await new Promise<void>((res, rej) => { v.onloadeddata = () => res(); v.onerror = () => rej(new Error('No se pudo abrir el video de la capa')); });
    const len = Math.min(v.duration || 5, videoDur - at);
    return { id, kind: 'video', name: file.name, file, url, start: at, end: at + Math.max(0.5, len), offset: 0, x: 0.75, y: 0.3, w: 0.35, opacity: 1, natW: v.videoWidth, natH: v.videoHeight, srcDur: v.duration || 5, el: v };
  }
  const img = new Image();
  img.src = url;
  await img.decode().catch(() => { throw new Error('No se pudo abrir la imagen'); });
  const end = Math.min(videoDur, at + 5);
  return { id, kind: 'image', name: file.name, file, url, start: at, end: Math.max(end, Math.min(videoDur, at + 0.5)), offset: 0, x: 0.8, y: 0.2, w: 0.25, opacity: 1, natW: img.naturalWidth, natH: img.naturalHeight, srcDur: Infinity, el: img };
}

export function overlayRect(o: OverlayClip, W: number, H: number) {
  const w = o.w * W;
  const h = w * (o.natH / Math.max(1, o.natW));
  return { x: o.x * W - w / 2, y: o.y * H - h / 2, w, h };
}

/** Dibuja las capas del preview (con los elementos en vivo). */
export function drawOverlaysLive(ctx: CanvasRenderingContext2D, W: number, H: number, overlays: OverlayClip[], t: number, playing: boolean) {
  for (const o of overlays) {
    const active = t >= o.start && t < o.end;
    if (o.kind === 'video') {
      const v = o.el as HTMLVideoElement;
      if (!active) { if (!v.paused) v.pause(); continue; }
      const want = Math.min(o.srcDur - 0.05, o.offset + (t - o.start));
      if (Math.abs(v.currentTime - want) > (playing ? 0.35 : 0.04)) v.currentTime = Math.max(0, want);
      if (playing && v.paused) v.play().catch(() => {});
      if (!playing && !v.paused) v.pause();
    }
    if (!active) continue;
    const r = overlayRect(o, W, H);
    ctx.save();
    ctx.globalAlpha = o.opacity;
    try { ctx.drawImage(cutLayer(o.el,r.w,r.h,o.mask), r.x, r.y, r.w, r.h); } catch { /* aún no hay cuadro */ }
    ctx.restore();
  }
}

/** Capa lista para exportar: la imagen, o los cuadros del video ya extraídos. */
export interface OverlayRender {
  clip: OverlayClip;
  image?: ImageBitmap;
  frames?: ImageBitmap[];
  fps: number;
}

const MAX_OVERLAY_VIDEO_SEC = 90;

export async function prepareOverlays(overlays: OverlayClip[], W: number, H: number, onStatus?: (s: string) => void): Promise<OverlayRender[]> {
  const out: OverlayRender[] = [];
  for (const o of overlays) {
    const r = overlayRect(o, W, H);
    const rw = Math.max(2, Math.round(r.w)), rh = Math.max(2, Math.round(r.h));
    if (o.kind === 'image') {
      out.push({ clip: o, image: await createImageBitmap(o.el as HTMLImageElement, { resizeWidth: rw, resizeHeight: rh, resizeQuality: 'high' }), fps: 0 });
      continue;
    }
    const len = Math.min(o.end - o.start, MAX_OVERLAY_VIDEO_SEC);
    if (o.end - o.start > MAX_OVERLAY_VIDEO_SEC) throw new Error(`La capa de video "${o.name}" dura más de ${MAX_OVERLAY_VIDEO_SEC} s: acortala en la línea de tiempo.`);
    const fps = rw * rh > 640 * 360 ? 20 : 25;
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = o.url;
    await new Promise<void>((res, rej) => { v.onloadeddata = () => res(); v.onerror = () => rej(new Error('No se pudo abrir la capa')); });
    const frames: ImageBitmap[] = [];
    const n = Math.max(1, Math.ceil(len * fps));
    for (let i = 0; i < n; i++) {
      const t = Math.min(o.srcDur - 0.04, o.offset + i / fps);
      if (Math.abs(v.currentTime - t) > 0.001) {
        await new Promise<void>(res => { v.onseeked = () => res(); v.currentTime = Math.max(0, t); });
      }
      frames.push(await createImageBitmap(v, { resizeWidth: rw, resizeHeight: rh }));
      if (i % 20 === 0) onStatus?.(`Preparando capa "${o.name}" ${Math.round((i / n) * 100)}%`);
    }
    v.removeAttribute('src'); v.load();
    out.push({ clip: o, frames, fps });
  }
  return out;
}

export function drawOverlaysExport(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, W: number, H: number, list: OverlayRender[], t: number) {
  for (const r of list) {
    const o = r.clip;
    if (t < o.start || t >= o.end) continue;
    const rect = overlayRect(o, W, H);
    const img = r.image ?? (r.frames ? r.frames[Math.min(r.frames.length - 1, Math.max(0, Math.floor((t - o.start) * r.fps)))] : null);
    if (!img) continue;
    ctx.save();
    ctx.globalAlpha = o.opacity;
    ctx.drawImage(cutLayer(img,rect.w,rect.h,o.mask), rect.x, rect.y, rect.w, rect.h);
    ctx.restore();
  }
}

export function releaseOverlayRenders(list: OverlayRender[]) {
  for (const r of list) { r.image?.close(); r.frames?.forEach(f => f.close()); }
}

// ── Música en el preview ──────────────────────────────────────────

export function syncMusicLive(m: MusicClip | null, t: number, playing: boolean, cuts: Range[]) {
  if (!m) return;
  const a = m.el;
  a.volume = Math.max(0, Math.min(1, m.volume));
  const active = playing && t >= m.start && t < m.end && !inCut(t, cuts);
  if (!active) { if (!a.paused) a.pause(); return; }
  let pos = m.offset + (mapTime(t, cuts) - mapTime(m.start, cuts));
  if (m.loop && m.srcDur > 0) pos %= m.srcDur;
  else if (pos >= m.srcDur) { if (!a.paused) a.pause(); return; }
  if (Math.abs(a.currentTime - pos) > 0.3) a.currentTime = pos;
  if (a.paused) a.play().catch(() => {});
}

export async function loadMusic(file: File, at: number, videoDur: number): Promise<MusicClip> {
  const url = URL.createObjectURL(file);
  const a = new Audio();
  a.preload = 'auto';
  a.src = url;
  await new Promise<void>((res, rej) => { a.onloadedmetadata = () => res(); a.onerror = () => rej(new Error('No se pudo abrir el audio')); });
  const d = isFinite(a.duration) ? a.duration : videoDur;
  return { name: file.name, file, url, start: at, end: Math.min(videoDur, at + d), offset: 0, volume: 0.35, loop: false, srcDur: d, el: a };
}

// ── Mezcla de audio para exportar ─────────────────────────────────
// Decodifica el audio original a medida que llega (AudioDecoder), saltea los cortes, le
// suma la música y lo vuelve a codificar (AudioEncoder, AAC o si no Opus). Va por bloques:
// no guarda el audio entero en memoria, así sirve para prédicas de horas.

export interface MixMusic { file: Blob; start: number; end: number; offset: number; volume: number; loop: boolean }
export interface MixSource { codec: string; sampleRate: number; channels: number; description?: Uint8Array }
export interface EncodedAudioOut { codec: string; muxCodec: 'aac' | 'opus'; sampleRate: number; channels: number; description?: Uint8Array }

export class AudioMixer {
  readonly out: EncodedAudioOut;
  private encoder: AudioEncoder;
  private decoder: AudioDecoder | null = null;
  private written = 0;              // muestras de salida ya mandadas a codificar
  private totalOut: number;
  private music: Float32Array[] | null = null;
  private musicStartOut = 0; private musicEndOut = 0;
  private pending: Float32Array[] = [];
  private pendingLen = 0;
  private error: unknown = null;
  decoderConfig: any = null;

  private constructor(out: EncodedAudioOut, private src: MixSource | null, private cuts: Range[], private origVolume: number,
    outDurationSec: number, private onChunk: (data: Uint8Array, tsUs: number, durUs: number) => void) {
    this.out = out;
    this.totalOut = Math.round(outDurationSec * out.sampleRate);
    this.encoder = new AudioEncoder({
      output: (chunk, meta) => {
        if (meta?.decoderConfig) {
          this.decoderConfig = meta.decoderConfig;
          if (meta.decoderConfig.description) this.out.description = new Uint8Array(meta.decoderConfig.description as ArrayBuffer);
        }
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        this.onChunk(data, chunk.timestamp, chunk.duration ?? Math.round(1024 / out.sampleRate * 1e6));
      },
      error: e => { this.error = e; }
    });
  }

  static async create(o: { src: MixSource | null; cuts: Range[]; music: MixMusic | null; origVolume: number; outDurationSec: number;
    onChunk: (data: Uint8Array, tsUs: number, durUs: number) => void }): Promise<AudioMixer> {
    if (typeof AudioEncoder === 'undefined') throw new Error('Este navegador no puede mezclar audio (falta AudioEncoder). Usá Chrome o Edge.');
    const srcRate = o.src?.sampleRate === 44100 || o.src?.sampleRate === 48000 ? o.src.sampleRate : 48000;
    const tries: [EncodedAudioOut, AudioEncoderConfig][] = [
      [{ codec: 'mp4a.40.2', muxCodec: 'aac', sampleRate: srcRate, channels: 2 }, { codec: 'mp4a.40.2', sampleRate: srcRate, numberOfChannels: 2, bitrate: 160_000 }],
      [{ codec: 'mp4a.40.2', muxCodec: 'aac', sampleRate: 48000, channels: 2 }, { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 160_000 }],
      [{ codec: 'opus', muxCodec: 'opus', sampleRate: 48000, channels: 2 }, { codec: 'opus', sampleRate: 48000, numberOfChannels: 2, bitrate: 128_000 }],
    ];
    let chosen: [EncodedAudioOut, AudioEncoderConfig] | null = null;
    for (const t of tries) {
      const ok = await AudioEncoder.isConfigSupported(t[1]).catch(() => null);
      if (ok?.supported) { chosen = t; break; }
    }
    if (!chosen) throw new Error('Este navegador no puede codificar audio AAC ni Opus.');
    const m = new AudioMixer(chosen[0], o.src, sortedCuts(o.cuts), o.origVolume, o.outDurationSec, o.onChunk);
    m.encoder.configure(chosen[1]);
    if (o.src) {
      const cfg: AudioDecoderConfig = { codec: o.src.codec, sampleRate: o.src.sampleRate, numberOfChannels: o.src.channels, ...(o.src.description ? { description: o.src.description } : {}) };
      const ok = await AudioDecoder.isConfigSupported(cfg).catch(() => null);
      if (!ok?.supported) throw new Error(`No se puede decodificar el audio original (${o.src.codec}).`);
      m.decoder = new AudioDecoder({ output: ad => { try { m.onDecoded(ad); } catch (e) { m.error = e; } finally { ad.close(); } }, error: e => { m.error = e; } });
      m.decoder.configure(cfg);
    }
    if (o.music) {
      const rate = chosen[0].sampleRate;
      const ctx = new OfflineAudioContext(2, 1, rate);
      const buf = await ctx.decodeAudioData(await o.music.file.arrayBuffer());
      const l = buf.getChannelData(0), r = buf.numberOfChannels > 1 ? buf.getChannelData(1) : l;
      const off = Math.round(o.music.offset * rate);
      m.music = [l.subarray(off), r.subarray(off)];
      m.musicStartOut = Math.round(mapTime(o.music.start, m.cuts) * rate);
      m.musicEndOut = Math.round(mapTime(o.music.end, m.cuts) * rate);
      m.musicLoop = o.music.loop;
      m.musicVol = o.music.volume;
    }
    return m;
  }
  private musicLoop = false;
  private musicVol = 1;

  get failed() { return this.error; }

  /** Una muestra AAC del archivo original (tiempo original, µs). */
  pushSource(data: Uint8Array, tsUs: number, durUs: number) {
    if (!this.decoder || this.error) return;
    this.decoder.decode(new EncodedAudioChunk({ type: 'key', timestamp: tsUs, duration: durUs, data }));
  }
  get backlog() { return (this.decoder?.decodeQueueSize ?? 0) + this.encoder.encodeQueueSize; }

  private onDecoded(ad: AudioData) {
    const n = ad.numberOfFrames, r = ad.sampleRate, ch = ad.numberOfChannels;
    const planes: Float32Array[] = [];
    for (let c = 0; c < Math.min(2, ch); c++) {
      const p = new Float32Array(n);
      ad.copyTo(p, { planeIndex: c, format: 'f32-planar' });
      planes.push(p);
    }
    if (planes.length === 1) planes.push(planes[0]);
    const t0 = ad.timestamp / 1e6;
    // Partes del bloque que quedan (fuera de los cortes)
    let k = 0;
    while (k < n) {
      const t = t0 + k / r;
      const cut = inCut(t, this.cuts);
      if (cut) { k = Math.max(k + 1, Math.ceil((cut.end - t0) * r)); continue; }
      const next = this.cuts.find(c => c.start > t);
      const endK = next ? Math.min(n, Math.ceil((next.start - t0) * r)) : n;
      this.appendResampled(planes, k, endK, r);
      k = endK;
    }
  }

  private appendResampled(planes: Float32Array[], a: number, b: number, rate: number) {
    const len = b - a;
    if (len <= 0) return;
    const outRate = this.out.sampleRate;
    const g = this.origVolume;
    if (rate === outRate) {
      this.pushPcm([planes[0].slice(a, b).map(v => v * g), planes[1].slice(a, b).map(v => v * g)]);
      return;
    }
    const m = Math.max(1, Math.round(len * outRate / rate));
    const L = new Float32Array(m), R = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      const x = a + i * rate / outRate, x0 = Math.floor(x), x1 = Math.min(b - 1, x0 + 1), f = x - x0;
      L[i] = (planes[0][x0] * (1 - f) + planes[0][x1] * f) * g;
      R[i] = (planes[1][x0] * (1 - f) + planes[1][x1] * f) * g;
    }
    this.pushPcm([L, R]);
  }

  private pushPcm(pcm: Float32Array[]) {
    this.pending.push(pcm[0], pcm[1]);
    this.pendingLen += pcm[0].length;
    if (this.pendingLen >= this.out.sampleRate / 5) this.flushPending();
  }

  private flushPending() {
    if (!this.pendingLen) return;
    let n = this.pendingLen;
    if (this.written + n > this.totalOut) n = Math.max(0, this.totalOut - this.written);
    const L = new Float32Array(n), R = new Float32Array(n);
    let o = 0;
    for (let i = 0; i < this.pending.length && o < n; i += 2) {
      const take = Math.min(this.pending[i].length, n - o);
      L.set(this.pending[i].subarray(0, take), o);
      R.set(this.pending[i + 1].subarray(0, take), o);
      o += take;
    }
    this.pending = []; this.pendingLen = 0;
    if (n === 0) return;
    this.mixMusic(L, R, this.written);
    const data = new Float32Array(n * 2);
    data.set(L, 0); data.set(R, n);
    const ad = new AudioData({ format: 'f32-planar', sampleRate: this.out.sampleRate, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(this.written / this.out.sampleRate * 1e6), data });
    this.encoder.encode(ad);
    ad.close();
    this.written += n;
  }

  private mixMusic(L: Float32Array, R: Float32Array, at: number) {
    if (!this.music) return;
    const [ml, mr] = this.music;
    const len = ml.length;
    if (!len) return;
    const rate = this.out.sampleRate;
    const end = Math.min(this.musicEndOut, this.totalOut);
    const fade = Math.round(1.5 * rate), fadeIn = Math.round(0.15 * rate);
    for (let i = 0; i < L.length; i++) {
      const pos = at + i;
      if (pos < this.musicStartOut || pos >= end) continue;
      let j = pos - this.musicStartOut;
      if (j >= len) { if (!this.musicLoop) continue; j %= len; }
      let g = this.musicVol;
      if (end - pos < fade) g *= (end - pos) / fade;
      if (pos - this.musicStartOut < fadeIn) g *= (pos - this.musicStartOut) / fadeIn;
      L[i] += ml[j] * g;
      R[i] += mr[j] * g;
    }
  }

  /** Termina: vacía el decodificador, completa con silencio (y música) hasta el final y cierra. */
  async finish() {
    if (this.decoder) { await this.decoder.flush(); this.decoder.close(); }
    if (this.error) throw this.error;
    this.flushPending();
    const block = Math.round(this.out.sampleRate / 5);
    while (this.written < this.totalOut) {
      const n = Math.min(block, this.totalOut - this.written);
      this.pending.push(new Float32Array(n), new Float32Array(n));
      this.pendingLen = n;
      this.flushPending();
      if (this.encoder.encodeQueueSize > 20) await new Promise(r => setTimeout(r, 5));
    }
    await this.encoder.flush();
    this.encoder.close();
    if (this.error) throw this.error;
  }

  close() {
    try { if (this.decoder && this.decoder.state !== 'closed') this.decoder.close(); } catch { /* */ }
    try { if (this.encoder.state !== 'closed') this.encoder.close(); } catch { /* */ }
  }
}
