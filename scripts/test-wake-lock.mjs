// Tests for src/lib/editor/wakeLock.ts against a fake `navigator.wakeLock` and a fake
// `document`, because the real API needs a visible tab and a phone to show anything.
//
//   node scripts/test-wake-lock.mjs

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'burnsub-wl-'));
const out = path.join(work, 'wakeLock.mjs');
await build({ entryPoints: [path.join(root, 'src/lib/editor/wakeLock.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' });
const url = 'file:///' + out.replace(/\\/g, '/');

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '   ' + detail}`);
  if (!ok) failed++;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

let n = 0;
/** Fresh module instance (it keeps state at module level) with a fake browser around it. */
async function setup({ supported = true, visible = true, rejectFirst = false, slowRequest = false } = {}) {
  const listeners = {};
  const sentinels = [];
  let requests = 0;
  globalThis.document = {
    visibilityState: visible ? 'visible' : 'hidden',
    addEventListener: (type, cb) => { (listeners[type] ??= []).push(cb); }
  };
  const wakeLock = {
    request: async (kind) => {
      requests++;
      if (kind !== 'screen') throw new Error('wrong kind');
      if (rejectFirst && requests === 1) throw Object.assign(new Error('denied'), { name: 'NotAllowedError' });
      if (slowRequest) await new Promise((r) => setTimeout(r, 20));
      const s = {
        released: 0,
        cbs: [],
        release: async () => { s.released++; s.cbs.forEach((cb) => cb()); },
        addEventListener: (type, cb) => { if (type === 'release') s.cbs.push(cb); }
      };
      sentinels.push(s);
      return s;
    }
  };
  globalThis.navigator = supported ? { wakeLock } : {};
  const mod = await import(`${url}?n=${++n}`);
  return {
    mod,
    sentinels,
    requests: () => requests,
    setVisible: (v) => { globalThis.document.visibilityState = v ? 'visible' : 'hidden'; (listeners.visibilitychange ?? []).forEach((cb) => cb()); },
    // The browser drops the lock by itself when the tab is hidden.
    browserReleases: () => sentinels[sentinels.length - 1]?.release()
  };
}

// 1. Unsupported browser: nothing happens, nothing throws.
{
  const t = await setup({ supported: false });
  const release = t.mod.keepAwake();
  await tick();
  check('unsupported browser: no request, no error', t.requests() === 0 && !t.mod.wakeLockSupported());
  release(); release();
  check('unsupported browser: releasing twice is harmless', true);
}

// 2. Supported: one request for any number of holders, released when the last one lets go.
{
  const t = await setup();
  const a = t.mod.keepAwake();
  const b = t.mod.keepAwake();
  await tick();
  check('two holders share one lock', t.requests() === 1 && t.sentinels.length === 1, `requests=${t.requests()}`);
  a();
  await tick();
  check('first release keeps the lock', t.sentinels[0].released === 0);
  b();
  await tick();
  check('last release gives the lock back', t.sentinels[0].released === 1, `released=${t.sentinels[0].released}`);
  b();
  check('releasing twice does not release twice', t.sentinels[0].released === 1);
}

// 3. The browser drops the lock when the tab is hidden; it is asked for again on return.
{
  const t = await setup();
  const release = t.mod.keepAwake();
  await tick();
  t.setVisible(false);
  await t.browserReleases();
  t.setVisible(true);
  await tick();
  check('lock is requested again when the tab comes back', t.requests() === 2, `requests=${t.requests()}`);
  release();
  await tick();
  check('and released at the end', t.sentinels[1].released === 1);
  t.setVisible(false); t.setVisible(true);
  await tick();
  check('no new request after the last release', t.requests() === 2);
}

// 4. Finished before the request came back: the late lock is handed straight back.
{
  const t = await setup({ slowRequest: true });
  const release = t.mod.keepAwake();
  release();
  await new Promise((r) => setTimeout(r, 40));
  check('a lock that arrives after release is released at once', t.sentinels.length === 1 && t.sentinels[0].released === 1, `sentinels=${t.sentinels.length}`);
}

// 5. Hidden tab: no request (the API refuses it), and one is made when the tab shows up.
{
  const t = await setup({ visible: false });
  const release = t.mod.keepAwake();
  await tick();
  check('hidden tab: no request yet', t.requests() === 0);
  t.setVisible(true);
  await tick();
  check('hidden tab: requested once visible', t.requests() === 1);
  release();
}

// 6. A refused request does not throw, and a later visibility change tries again.
{
  const t = await setup({ rejectFirst: true });
  const release = t.mod.keepAwake();
  await tick();
  check('refused request is swallowed', t.requests() === 1 && t.sentinels.length === 0);
  t.setVisible(false); t.setVisible(true);
  await tick();
  check('and tried again later', t.requests() === 2 && t.sentinels.length === 1);
  release();
}

fs.rmSync(work, { recursive: true, force: true });
console.log(failed === 0 ? '\nAll checks passed.' : `\n${failed} check(s) failed.`);
process.exit(failed === 0 ? 0 : 1);
