// Tests for src/lib/editor/burnChecks.ts: which audio the fast burn path may copy, and the
// check that runs on a finished MP4. Needs ffmpeg on PATH to make the little test clips.
//
//   node scripts/test-burn-checks.mjs
//
// Why these cases: on 2026-10-21 two files burned to "Done" with a wrong result, MP3 in an
// MP4 (written out as unplayable "AAC") and PCM in a .mov (sound silently dropped). The
// first block pins down how each audio kind is classified, the second that a finished file
// is compared properly with what was meant to go in.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { createFile, MP4BoxBuffer } from 'mp4box';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'burnsub-checks-'));

// ── Load the module under test (TypeScript, so bundle it first) ─────────────
const out = path.join(work, 'burnChecks.mjs');
await build({
  entryPoints: [path.join(root, 'src/lib/editor/burnChecks.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: out,
  logLevel: 'error'
});
const { planAudio, readMp4Info, checkOutput, audioLabel } = await import('file:///' + out.replace(/\\/g, '/'));

// ── Make the clips ─────────────────────────────────────────────────────────
function ffmpeg(args) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: ['ignore', 'ignore', 'inherit'] });
}
const V = ['-f', 'lavfi', '-i', 'color=c=0x404040:s=320x180:r=25:d=2'];
const A = ['-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100:duration=2'];
const enc = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-shortest'];
const clips = {
  aac: path.join(work, 'aac.mp4'),
  mp3: path.join(work, 'mp3.mp4'),
  pcm: path.join(work, 'pcm.mov'),
  opus: path.join(work, 'opus.mp4'),
  none: path.join(work, 'none.mp4')
};
try {
  ffmpeg([...V, ...A, ...enc, '-c:a', 'aac', clips.aac]);
  ffmpeg([...V, ...A, ...enc, '-c:a', 'libmp3lame', clips.mp3]);
  ffmpeg([...V, ...A, ...enc, '-c:a', 'pcm_s16le', clips.pcm]);
  ffmpeg([...V, ...A, ...enc, '-c:a', 'libopus', clips.opus]);
  ffmpeg([...V, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-an', clips.none]);
} catch (e) {
  console.error('Could not create test clips (is ffmpeg on PATH?):', e.message);
  process.exit(2);
}

function parse(file) {
  const buf = fs.readFileSync(file);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const iso = createFile(true);
  let info = null;
  iso.onReady = (i) => { info = i; };
  iso.onError = () => {};
  iso.appendBuffer(MP4BoxBuffer.fromArrayBuffer(ab, 0));
  iso.flush();
  return { iso, info, ab };
}

// ── Tiny runner ────────────────────────────────────────────────────────────
let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '   ' + detail}`);
  if (!ok) failed++;
}

const plan = (file) => {
  const { iso, info } = parse(file);
  return planAudio(iso, info);
};

// 1. Audio classification
{
  const aac = plan(clips.aac);
  check('AAC is copied', aac.declared === 1 && aac.copy && aac.blocker === null, JSON.stringify(aac));

  const mp3 = plan(clips.mp3);
  check('MP3 in MP4 is refused (it used to pass as AAC)', mp3.copy === null && /MP3/.test(mp3.blocker ?? ''), JSON.stringify(mp3));

  const pcm = plan(clips.pcm);
  check('PCM in .mov is seen and refused (it used to vanish)', pcm.declared === 1 && pcm.copy === null && /PCM/.test(pcm.blocker ?? ''), JSON.stringify(pcm));

  const opus = plan(clips.opus);
  check('Opus is refused', opus.copy === null && /Opus/.test(opus.blocker ?? ''), JSON.stringify(opus));

  const none = plan(clips.none);
  check('No audio is fine', none.declared === 0 && none.blocker === null && none.copy === null, JSON.stringify(none));

  check('audioLabel names the common codecs', audioLabel('mp4a.6b') === 'MP3' && audioLabel('sowt') === 'PCM' && audioLabel('Opus') === 'Opus' && audioLabel('mp4a.40.2').startsWith('AAC'), '');
}

// 2. Output check. The AAC clip stands in for a finished burn; its true facts are 320x180, 2 s, 50 frames.
{
  const { ab } = parse(clips.aac);
  const info = await readMp4Info(ab);
  const audioSamples = info.audioTracks[0].nb_samples;
  const good = { width: 320, height: 180, durationSec: 2, videoFrames: 50, sourceFrames: 50, audioSamples };

  check('a correct file passes', checkOutput(info, good).length === 0, JSON.stringify(checkOutput(info, good)));
  check('audio where none was expected is flagged', checkOutput(info, { ...good, audioSamples: null }).some(p => /unexpected audio/.test(p)), '');
  check('wrong size is flagged', checkOutput(info, { ...good, width: 640 }).some(p => /size 320x180/.test(p)), '');
  check('wrong frame count is flagged', checkOutput(info, { ...good, videoFrames: 40 }).some(p => /frames written/.test(p)), '');
  check('lost source frames are flagged', checkOutput(info, { ...good, sourceFrames: 100 }).some(p => /source frames decoded/.test(p)), '');
  check('wrong duration is flagged', checkOutput(info, { ...good, durationSec: 5 }).some(p => /duration/.test(p)), '');
  check('wrong audio sample count is flagged', checkOutput(info, { ...good, audioSamples: audioSamples + 20 }).some(p => /audio samples/.test(p)), '');

  const silent = await readMp4Info(parse(clips.none).ab);
  check('missing audio is flagged (the PCM case)', checkOutput(silent, { ...good, audioSamples: 87 }).some(p => /audio missing/.test(p)), '');

  check('no info at all is flagged', checkOutput(null, good).includes('output could not be parsed'), '');
  const garbage = await readMp4Info(new Uint8Array(4096).buffer);
  check('a garbage buffer parses to nothing', garbage === null, String(garbage));
}

fs.rmSync(work, { recursive: true, force: true });
console.log(failed === 0 ? '\nAll checks passed.' : `\n${failed} check(s) failed.`);
process.exit(failed === 0 ? 0 : 1);
