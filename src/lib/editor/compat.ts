// Browser capability detection for the BurnSub engine.
// Returns hard blockers + soft warnings. Hard blockers stop the user;
// soft warnings just slow things down.

export interface Capability {
  webcodecs: boolean;
  webgpu: boolean;
  mediaRecorder: boolean;
  fileApi: boolean;
  canvasCaptureStream: boolean;
}

export interface CapabilityCheck {
  caps: Capability;
  blockers: string[];   // hard — show error UI, halt
  warnings: string[];   // soft — show info, proceed
}

export function checkCapabilities(): CapabilityCheck {
  const caps: Capability = {
    webcodecs: typeof globalThis.VideoEncoder !== 'undefined' && typeof globalThis.VideoDecoder !== 'undefined',
    webgpu: 'gpu' in navigator,
    mediaRecorder: typeof MediaRecorder !== 'undefined',
    fileApi: typeof FileReader !== 'undefined' && typeof Blob !== 'undefined',
    canvasCaptureStream: (() => {
      try {
        return typeof (document.createElement('canvas') as any).captureStream === 'function';
      } catch { return false; }
    })()
  };

  const blockers: string[] = [];
  const warnings: string[] = [];

  if (!caps.fileApi) blockers.push('File API not available — use a modern browser.');
  if (!caps.mediaRecorder && !caps.canvasCaptureStream) {
    blockers.push('Neither MediaRecorder nor Canvas captureStream available — burning videos is impossible in this browser.');
  }

  if (!caps.webgpu) {
    warnings.push('WebGPU not detected — auto-caption will use CPU and be 5–10× slower. Enable WebGPU in chrome://flags or use Chrome 113+.');
  }
  if (!caps.webcodecs) {
    warnings.push('WebCodecs not detected — full-quality H.264 burn unavailable; falling back to WebM via Canvas + MediaRecorder.');
  }

  return { caps, blockers, warnings };
}

export function preferredOutputContainer(caps: Capability): 'mp4' | 'webm' {
  // For v0.1 we use Canvas + MediaRecorder which produces WebM natively.
  // Even when WebCodecs is available, WebM via MediaRecorder is more reliable cross-browser.
  return 'webm';
}
