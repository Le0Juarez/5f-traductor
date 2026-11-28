// Collect a muxer's output as Blob parts instead of one growing ArrayBuffer.
//
// Why: the fast path used to build the finished MP4 in one ArrayBuffer and then copy it
// into a Blob. Measured 2026-11-28 on a 600 MB, 10-minute 1080p file: the tab's private
// memory rose to 4.7 GB at the end. Long films (1–4 GB) could not finish at all; on desktop
// only 28 % of burns of videos over 40 minutes completed (01.10.–26.11.2026).
// Blob parts are handed to the browser's blob store, which can keep them outside the tab
// (and on disk), so the tab only holds the chunk being written.
//
// mp4-muxer with `fastStart: false` writes front to back, then patches the mdat size
// inside the first bytes it wrote. That is the only out-of-order write it makes; the
// first write (ftyp + mdat header) is therefore kept in memory and patched in place.

export class BlobSink {
  private head: Uint8Array | null = null;
  private parts: Blob[] = [];
  private pending: Uint8Array[] = [];
  private pendingBytes = 0;
  /** Bytes written so far, front to back. */
  size = 0;

  constructor(private readonly groupBytes = 8 * 1024 * 1024) {}

  write(data: Uint8Array, position: number): void {
    if (position === this.size) {
      if (!this.head) {
        this.head = data.slice();
      } else {
        this.pending.push(data);
        this.pendingBytes += data.byteLength;
        if (this.pendingBytes >= this.groupBytes) this.flushPending();
      }
      this.size += data.byteLength;
      return;
    }
    if (this.head && position >= 0 && position + data.byteLength <= this.head.byteLength) {
      this.head.set(data, position);
      return;
    }
    throw new Error(`Output write out of order at byte ${position} (written ${this.size})`);
  }

  private flushPending(): void {
    if (!this.pending.length) return;
    this.parts.push(new Blob(this.pending as BlobPart[]));
    this.pending = [];
    this.pendingBytes = 0;
  }

  finish(type: string): Blob {
    this.flushPending();
    return new Blob([...(this.head ? [this.head as BlobPart] : []), ...this.parts], { type });
  }
}
