// Real progress for a Whisper transcription, derived from the token stream.
//
// The library cuts the audio into 30 s windows and, inside each window, runs a "seek
// loop": generate until the model stops, jump to the last finished sentence, generate
// again for the rest. So one window is one to several generate() calls, and counting
// calls says nothing reliable (first attempt, 2026-11-27: a 70 s clip with 4 windows
// produced 7 calls, and the bar reported "0s left" at 60% of the work).
//
// The streamer hands us every generated token. Replaying the library's own seek rule
// on those tokens (transformers.js `_generate_with_seek`) tells us exactly when a window
// is finished and how far into it the model is — without touching the transcription.

export interface WindowTracker {
  /** Feed every generated token (prompt excluded). */
  token(id: number): void;
  /** Call when one generate() call ends (streamer `on_finalize`). */
  generateEnded(): void;
  /** Finished audio as a fraction of the whole, 0..1. */
  fraction(): number;
  windowsDone(): number;
}

/** The library's window layout: 30 s windows advancing 20 s (5 s overlap each side). */
export function windowCount(audioSec: number): number {
  return audioSec <= 30 ? 1 : Math.ceil((audioSec - 30) / 20) + 1;
}

const WINDOW_SEC = 30;
const TIME_PRECISION = 0.02; // seconds per timestamp token step

export function createWindowTracker(opts: {
  audioSec: number;
  timestampBegin: number;
  eosId: number;
  /** True when the seek loop is switched off (`max_new_tokens` set): one call per window. */
  singlePass?: boolean;
  onProgress?: () => void;
}): WindowTracker {
  const total = windowCount(opts.audioSec);
  let done = 0;
  let seekSec = 0; // position inside the current window
  let tokens: number[] = [];

  const finishWindow = () => {
    done = Math.min(total, done + 1);
    seekSec = 0;
  };

  return {
    token(id) {
      tokens.push(id);
    },
    generateEnded() {
      const t = tokens;
      tokens = [];
      if (t.length && t[t.length - 1] === opts.eosId) t.pop();
      if (t.length === 0) {
        finishWindow(); // "no tokens generated — skip the rest of the audio"
        opts.onProgress?.();
        return;
      }
      const isTs = t.map(x => x >= opts.timestampBegin);
      const singleEnding = t.length >= 2 && isTs[t.length - 1] && !isTs[t.length - 2];
      let lastBoundary = -1;
      for (let i = 0; i < t.length - 1; i++) {
        if (isTs[i] && isTs[i + 1]) lastBoundary = i + 1;
      }
      if (lastBoundary >= 0 && !singleEnding && !opts.singlePass) {
        // Ends mid-sentence: the library seeks to the end of the last finished sentence
        // and generates again for the remainder of this window.
        const advance = (t[lastBoundary - 1] - opts.timestampBegin) * TIME_PRECISION;
        seekSec += advance;
        // A zero advance would loop forever in theory; the library has the same shape,
        // so mirror it but never report a window as stuck at the same spot twice.
        if (seekSec >= WINDOW_SEC - 1e-6) finishWindow();
      } else {
        finishWindow();
      }
      opts.onProgress?.();
    },
    fraction() {
      if (done >= total) return 1;
      return Math.min(1, (done + Math.min(seekSec, WINDOW_SEC) / WINDOW_SEC) / total);
    },
    windowsDone() {
      return done;
    }
  };
}
