// Checks around the fast burn path: which audio can be copied bit for bit, and whether the
// finished MP4 really contains what the source promised.
//
// Both exist because of two silent failures measured on 2026-10-21, where the burn said
// "Done" and the file was wrong:
//   - MP3 in an MP4 (codec `mp4a.6b`) passed the old `startsWith('mp4a')` test and was
//     written out as "AAC", which no player can decode.
//   - PCM audio in a .mov (`sowt`) is filed by mp4box under 'metadata', not 'audio', so
//     the track was never seen and the output had no sound.
// Pure functions on mp4box's own output, no DOM, so they can be tested in Node.

import { createFile, MP4BoxBuffer } from 'mp4box';

/** Audio the fast path can copy as it is: AAC-LC, HE-AAC and HE-AAC v2. mp4box lower-cases the object type. */
const AAC_COPYABLE = /^mp4a\.40\.(2|5|29)$/i;

/** Human name for an audio codec string, for messages and telemetry. */
export function audioLabel(codec: string): string {
  const c = codec.toLowerCase();
  if (c === 'mp4a.6b' || c === 'mp4a.69' || c === 'mp4a.40.34' || c === '.mp3') return 'MP3';
  if (/^(sowt|twos|lpcm|in24|in32|fl32|fl64|raw )$/.test(c)) return 'PCM';
  if (c === 'opus') return 'Opus';
  if (c === 'ac-3') return 'Dolby Digital';
  if (c === 'ec-3') return 'Dolby Digital Plus';
  if (c === 'alac') return 'ALAC';
  if (c === 'flac') return 'FLAC';
  if (c.startsWith('mp4a.40.')) return `AAC (${codec})`;
  return codec || 'unknown';
}

export interface AudioPlan {
  /** Tracks whose handler is 'soun'. mp4box files some of them (PCM) under 'metadata', so `audioTracks` alone undercounts. */
  declared: number;
  /** The first audio track, whatever its codec. This is the one `<video>` plays by default. */
  first: { id: number; codec: string } | null;
  /** Set when that track is plain AAC and can be copied. */
  copy: { id: number } | null;
  /** Why the audio cannot be copied, when there is audio. Null when it can, or when there is none. */
  blocker: string | null;
}

/** Decide what to do with the audio of a parsed MP4. `iso` is the mp4box file, `info` its onReady payload. */
export function planAudio(iso: any, info: any): AudioPlan {
  const audio: { id: number; codec: string }[] = [];
  for (const t of info?.tracks ?? []) {
    let handler: string | undefined;
    try { handler = iso.getTrackById(t.id)?.mdia?.hdlr?.handler; } catch { /* unreadable track: leave it out */ }
    if (handler === 'soun') audio.push({ id: t.id, codec: String(t.codec ?? '') });
  }
  const first = audio[0] ?? null;
  if (!first) return { declared: 0, first: null, copy: null, blocker: null };
  if (AAC_COPYABLE.test(first.codec)) return { declared: audio.length, first, copy: { id: first.id }, blocker: null };
  return {
    declared: audio.length,
    first,
    copy: null,
    blocker: `Audio ${audioLabel(first.codec)} (${first.codec || 'unknown'}) can't be copied, only AAC can`
  };
}

/** Parse the header of a finished MP4 held in memory. The muxer writes `moov` first, so the first chunk is enough. */
export async function readMp4Info(buffer: ArrayBuffer, maxBytes = 32 * 1024 * 1024): Promise<any | null> {
  const iso: any = createFile();
  let info: any = null;
  iso.onReady = (i: any) => { info = i; };
  iso.onError = () => { /* a broken file simply yields no info */ };
  const CHUNK = 4 * 1024 * 1024;
  const limit = Math.min(buffer.byteLength, maxBytes);
  let offset = 0;
  while (!info && offset < limit) {
    const end = Math.min(buffer.byteLength, offset + CHUNK);
    iso.appendBuffer(MP4BoxBuffer.fromArrayBuffer(buffer.slice(offset, end), offset));
    offset = end;
  }
  try { iso.flush(); } catch { /* ignore */ }
  return info;
}

/** Parse the header of an MP4 held in a Blob, wherever its `moov` sits. mp4box says which
 *  byte it needs next and, with mdat data discarded, jumps over the media data, so only
 *  the headers are read — a few MB even for a multi-GB file. */
export async function readMp4InfoFromBlob(blob: Blob, chunk = 1024 * 1024): Promise<any | null> {
  const iso: any = createFile();
  let info: any = null;
  iso.onReady = (i: any) => { info = i; };
  iso.onError = () => { /* a broken file simply yields no info */ };
  let offset = 0;
  let reads = 0;
  while (!info && offset < blob.size && reads < 256) {
    const buf = await blob.slice(offset, offset + chunk).arrayBuffer();
    const next = iso.appendBuffer(MP4BoxBuffer.fromArrayBuffer(buf, offset));
    reads++;
    offset = typeof next === 'number' && next > offset ? next : offset + buf.byteLength;
  }
  try { iso.flush(); } catch { /* ignore */ }
  return info;
}

export interface OutputExpectation {
  width: number;
  height: number;
  durationSec: number;
  /** Frames handed to the encoder. */
  videoFrames: number;
  /** Frames in the source's video track. */
  sourceFrames: number;
  /** AAC samples that were muxed, or null when the source had no audio that we copy. */
  audioSamples: number | null;
}

/** Compare a finished MP4's header with what we meant to write. Empty array means it checks out. */
export function checkOutput(info: any, e: OutputExpectation): string[] {
  if (!info) return ['output could not be parsed'];
  const problems: string[] = [];

  const v = info.videoTracks?.[0];
  if (!v) {
    problems.push('no video track');
  } else {
    if (!/^avc1/i.test(String(v.codec))) problems.push(`video codec ${v.codec}`);
    const w = v.video?.width ?? v.track_width;
    const h = v.video?.height ?? v.track_height;
    if (w !== e.width || h !== e.height) problems.push(`size ${w}x${h}, expected ${e.width}x${e.height}`);
    if (Math.abs(v.nb_samples - e.videoFrames) > 2) problems.push(`${v.nb_samples} frames written, ${e.videoFrames} encoded`);
  }
  // The decoder should hand back nearly every source frame; a few at the start may be undecodable.
  if (e.videoFrames < e.sourceFrames * 0.9 - 4) problems.push(`only ${e.videoFrames} of ${e.sourceFrames} source frames decoded`);

  const a = info.audioTracks ?? [];
  if (e.audioSamples === null) {
    if (a.length) problems.push('unexpected audio track');
  } else if (!a.length) {
    problems.push('audio missing');
  } else {
    if (!/^(mp4a\.40\.|opus$)/i.test(String(a[0].codec))) problems.push(`audio codec ${a[0].codec}`);
    if (a[0].nb_samples !== e.audioSamples) problems.push(`${a[0].nb_samples} audio samples written, ${e.audioSamples} expected`);
  }

  const dur = info.duration && info.timescale ? info.duration / info.timescale : 0;
  const tolerance = Math.max(0.75, e.durationSec * 0.03);
  if (!dur || Math.abs(dur - e.durationSec) > tolerance) problems.push(`duration ${dur.toFixed(2)} s, expected ${e.durationSec.toFixed(2)} s`);

  return problems;
}
