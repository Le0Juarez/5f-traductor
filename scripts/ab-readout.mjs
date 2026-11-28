// Reads the public funnel endpoint and prints the speech-model A/B per model and device.
//
//   node scripts/ab-readout.mjs [days] [baseUrl]
//   node scripts/ab-readout.mjs 14
//   node scripts/ab-readout.mjs 1 http://127.0.0.1:8788      (local `wrangler pages dev`)
//
// Counts are sessions (one per browser tab). `meta.model` is only attached to events of
// tabs that used or were offered auto-caption, so every row is "tabs that tried it".
// Sessions that forced a model with ?model= are already left out by the endpoint.
// Read it as: of the phones that started a transcription with each model, how many
// finished, and how many went on to burn.

const days = process.argv[2] || '14';
const base = (process.argv[3] || 'https://burnsub.com').replace(/\/$/, '');

const res = await fetch(`${base}/api/event?days=${days}`);
if (!res.ok) throw new Error(`HTTP ${res.status} from ${base}`);
const data = await res.json();
// When D1 is unavailable (for example the account's free daily read limit is used up) the
// endpoint answers 200 with an `error` field. Say so instead of reporting "no data".
if (data.error) {
  console.error(`The endpoint could not read the database: ${data.error}`);
  process.exit(1);
}
// The endpoint keeps each answer at the edge for ten minutes; X-Cache says which one this is.
const cacheState = res.headers.get('x-cache') || 'no cache header';

const rows = {};
for (const r of data.byModel ?? []) {
  const key = `${r.model} / ${r.device}`;
  (rows[key] ??= {})[r.step] = r.sessions;
}

const pct = (n, d) => (d ? `${((n / d) * 100).toFixed(0)}%` : '–');
const table = {};
for (const [key, s] of Object.entries(rows).sort()) {
  const clicked = s.caption_clicked ?? 0;
  const started = s.transcribe_start ?? 0;
  const done = s.transcribe_done ?? 0;
  const failed = s.transcribe_failed ?? 0;
  const burned = s.burn_done ?? 0;
  table[key] = {
    clicked,
    gated: s.caption_mobile_gated ?? 0,
    started,
    done,
    failed,
    'done/clicked': pct(done, clicked),
    burned,
    'burned/clicked': pct(burned, clicked),
    'done/started': pct(done, started)
  };
}

console.log(`Speech-model A/B, last ${days} day(s), ${base} (cache: ${cacheState}, up to 10 min old)`);
if (Object.keys(table).length === 0) {
  console.log('No model-tagged sessions in this window yet.');
} else {
  console.table(table);
  console.log('Compare phones only (rows ending in "/ mobile"), and compare burned/clicked.');
  console.log('Why clicked and not started: the failure that whisper-base is meant to fix, running out');
  console.log('of memory or losing the download while the model loads, happens BEFORE transcribe_start.');
  console.log('whisper-base finishes more often, but its text is much less accurate, so done/clicked');
  console.log('alone would flatter it. "failed" can include tabs that never started.');
}
