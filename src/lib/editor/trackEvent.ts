// Anonymous, fire-and-forget telemetry for the /trends page aggregation.
// No user identifier, no video content, no captions. Only style metadata.

import type { SubtitleStyle } from '../styleSerializer';

export function trackBurn(style: SubtitleStyle, durationSec: number): void {
  try {
    fetch('/api/stats', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        font: style.font,
        color: style.color,
        animation: style.animation || 'none',
        duration_seconds: Math.round(durationSec)
      }),
      keepalive: true
    }).catch(() => {});
  } catch { /* ignore */ }
}
