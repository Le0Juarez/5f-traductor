# BurnSub

**Burn subtitles into video, entirely in the browser.** No upload, no watermark, no signup, no account.

Live: **[burnsub.com](https://burnsub.com)**

Drop a video, generate captions with a Whisper model running on your own GPU, pick a style, and burn them in with hardware video encoding. The file never leaves your machine — there is no server-side video processing anywhere in this project, because there is no server.

![The BurnSub editor: a video preview with karaoke-style captions burning in, and the style panel on the right](docs/editor.png)

---

## Why this exists

Every free online subtitle tool has the same shape: upload your video to someone else's server, wait in a render queue, download it with a watermark, hit a file-size cap, or create an account first. For a 30-second clip that is a lot of ceremony, and it means handing your footage to a third party.

Browsers can do this natively now. `WebCodecs` gives you hardware H.264 encoding, `WebGPU` runs Whisper fast enough to be practical, and `MediaRecorder` covers the rest. So the whole pipeline fits on the client.

## What it does

- **Auto-captions** via [`onnx-community/whisper-small`](https://huggingface.co/onnx-community/whisper-small) through [transformers.js](https://github.com/huggingface/transformers.js), running on WebGPU (fp16) or CPU/WASM (q8)
- **Word-level karaoke captions** — the spoken word highlights as it is said
- **Import existing `.srt` / `.vtt`** — skips the model download entirely
- **Export `.srt` / `.vtt`**
- **30+ caption styles** (TikTok, Reels, Shorts, MrBeast, Hormozi, karaoke, cinema…) with a full style editor
- **Hardware burn** — roughly 3–10× realtime on the WebCodecs path
- **Shareable style permalinks**, and a Chrome extension that adds "open in BurnSub" to any video's right-click menu

## How the burn actually works

Two pipelines, chosen automatically per file:

**Fast path** (`src/lib/editor/fastBurner.ts`) — MP4/MOV with AAC audio:

```
mp4box demux → VideoDecoder → canvas composite (frame + caption) → VideoEncoder → mp4-muxer
```

Audio is passed through untouched — no re-encode, no quality loss. Rotation metadata from phone footage is applied at composite time, because WebCodecs ignores the display matrix. Backpressure is applied against `decodeQueueSize` / `encodeQueueSize` so memory stays bounded.

**Fallback path** (`src/lib/editor/burner.ts`) — WebM and anything the fast path can't take: `<video>` playback → canvas → `MediaRecorder`. Runs at 1× realtime. Pauses itself when the tab goes to the background, since `requestAnimationFrame` freezes there and would otherwise record frozen frames over live audio.

A longer write-up of the trade-offs: [WebCodecs vs ffmpeg.wasm](https://burnsub.com/blog/webcodecs-vs-ffmpeg-wasm/).

## What it does *not* do

Stated plainly, because the browser-video space is full of tools that overpromise:

- **No MKV.** Browsers cannot decode Matroska. Remux first: `ffmpeg -i in.mkv -c copy out.mp4`
- **No `.ass` / `.ssa` import.** SRT and VTT only; ASS carries its own styling model.
- **First auto-caption downloads the model** — about 290 MB. Cached afterwards. Importing subtitles avoids it completely.
- **Fallback path is realtime.** A 10-minute WebM takes 10 minutes.
- **The fast path copies AAC audio only.** MP3, Opus and PCM (typical for camera `.mov` files) send the file to the realtime fallback, and the page says so. Before 2026-10-21 MP3 came out as broken audio and PCM lost its sound while the burn still reported "Done"; see `src/lib/editor/burnChecks.ts`, which also checks every fast result before it is handed over.
- **Long videos are memory-hungry.** The file, a copy, and decoded PCM are held at once during audio extraction.
- **Firefox Android** has no WebCodecs.

## Paquete bíblico y Motor Biblia (Yeshua)

- **Contexto para Whisper** (`src/lib/editor/bibleContext.ts`): antes de cada bloque de 30 s
  Whisper recibe un texto previo con vocabulario de culto (Espíritu Santo, unción,
  liberación, Jehová, Yeshúa, libros más citados). Después se corrigen nombres de libros y
  citas (`efesios 6 12` → `Efesios 6:12`) y se descartan los "ecos" del prompt. `?biblectx=0`
  lo apaga para comparar.
- **Glosario de los 66 libros** (`src/lib/editor/bibleBooks.ts`): nombres RV1909 ↔ KJV,
  abreviaturas y errores típicos; reconoce y traduce citas (`Primera de Juan 1:9` → `1 John 1:9`).
- **Motor Biblia** (`src/lib/editor/bibleEngine.ts`): traductor ES↔EN propio entrenado con la
  Reina-Valera 1909 y la King James (dominio público, 31.102 versículos alineados). Corre en
  el navegador, sin internet una vez descargado (~5 MB), también en tablets y celulares.
  Si una línea cita un versículo, devuelve el texto exacto de la otra Biblia; el resto lo
  traduce Chrome (en computadora) o el propio motor. Se elige en "Motor:" junto a
  "Traducir gratis ES↔EN".
- Reentrenar: `node --max-old-space-size=4096 scripts/build-bible-engine.mjs` (≈1 min,
  escribe `public/biblia/`). Tests: `node scripts/test-bible.mjs`.

## Running it locally

```bash
npm install
npm run dev
```

Build: `npm run build` (static output in `dist/`). Deploy target is Cloudflare Pages:

```bash
npx wrangler pages deploy dist --branch=main
```

The D1 database (anonymous burn counts and funnel steps — no IP, no video, no caption text) is optional; the tool works without it.

## Layout

```
src/lib/editor/       burn pipelines, Whisper wrapper, subtitle parse/serialise, canvas renderer
src/components/Editor/ToolApp.astro   the entire editor UI
src/pages/            landing, style gallery, format guides, comparisons, blog
functions/            Cloudflare Pages Functions (permalinks, anonymous stats)
extension/            Manifest V3 Chrome extension
```

## Privacy

No account, no cookies for tracking, no video or audio ever transmitted. The site records anonymous aggregate counts (which caption style was used, which funnel step was reached) with an ephemeral per-tab id — no IP address and no persistent identifier is stored. Full statement: [burnsub.com/privacy](https://burnsub.com/privacy/).

## Licence

MIT — see [LICENSE](LICENSE).

Built by [Atilla Kürük](https://toololis.com/atilla/).
