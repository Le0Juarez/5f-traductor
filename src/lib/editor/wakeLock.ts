// Keep the screen on while something long is running.
//
// A phone that locks its screen pauses the tab. The real-time burn then stops recording
// (it pauses itself when the tab is hidden), a model download stalls, and the person who
// walked away comes back to a dead page. That is one plausible reason only 48% of phone
// burns finished against 82% on desktop in the 28 days up to 2026-10-21 (not proven: the
// funnel could not see why tabs died, which is what the burn_* events added next to this
// are for). The Screen Wake Lock API holds the screen on; it is released automatically
// when the tab is hidden, so it is requested again when the tab comes back.
//
// Everything here is best effort: unsupported browsers, denied requests (battery saver,
// a permissions policy) and hidden tabs all just mean "no lock".

type Sentinel = { release(): Promise<void>; addEventListener(type: 'release', cb: () => void): void };

let sentinel: Sentinel | null = null;
let holders = 0;
let listening = false;

export function wakeLockSupported(): boolean {
  try { return typeof navigator !== 'undefined' && 'wakeLock' in navigator; } catch { return false; }
}

async function acquire(): Promise<void> {
  try {
    if (!wakeLockSupported() || document.visibilityState !== 'visible' || sentinel) return;
    const s: Sentinel = await (navigator as any).wakeLock.request('screen');
    // Everything finished while the request was in flight: give the lock straight back.
    if (holders === 0) { s.release().catch(() => {}); return; }
    sentinel = s;
    s.addEventListener('release', () => { if (sentinel === s) sentinel = null; });
  } catch {
    /* denied or unavailable: carry on without it */
  }
}

function onVisibility(): void {
  if (holders > 0 && document.visibilityState === 'visible' && !sentinel) void acquire();
}

/** Start holding the screen on. Returns the function that gives the hold back; safe to call anywhere, any number of times. */
export function keepAwake(): () => void {
  holders++;
  if (!listening) {
    try { document.addEventListener('visibilitychange', onVisibility); listening = true; } catch { /* no document */ }
  }
  if (holders === 1) void acquire();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holders = Math.max(0, holders - 1);
    if (holders === 0 && sentinel) {
      const s = sentinel;
      sentinel = null;
      s.release().catch(() => {});
    }
  };
}
