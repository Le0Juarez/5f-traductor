// Format-specific landing pages — programmatic SEO for /formats/[format] URLs.
// Each format targets specific high-intent long-tail queries.

export interface Format {
  slug: string;
  /** H1 + <title> headline */
  title: string;
  /** SEO meta description (max ~155 chars) */
  description: string;
  /** Input subtitle format (or "any" for format-agnostic pages) */
  input: string;
  /** Output video container */
  output: string;
  /** Search keywords this page targets */
  keywords: string[];
  /** Short paragraph explaining what this format is */
  intro: string;
  /** 5 HowTo steps */
  steps: { name: string; text: string }[];
  /** 5 FAQ Q/A pairs */
  faq: { q: string; a: string }[];
  /** One-line technical note shown under the H1 */
  techNote: string;
}

export const FORMATS: Format[] = [
  {
    slug: 'burn-srt-to-mp4',
    title: 'Burn SRT subtitles into MP4 — free, in-browser',
    description: 'Hardcode an SRT subtitle file into your MP4 video. 100% browser-based — no upload, no watermark, no signup. Free forever.',
    input: 'SRT',
    output: 'MP4',
    keywords: [
      'burn srt to mp4',
      'srt to mp4 hardcode',
      'embed srt in mp4',
      'srt subtitle burner mp4',
      'hardcode srt mp4 free',
      'srt mp4 merge browser'
    ],
    intro: 'SRT (SubRip Subtitle) is the most common subtitle format on the web — plain text with timecodes. Burning an SRT into an MP4 means the captions become a permanent part of the video frames. Every player on every device shows them, even when subtitle support is turned off. BurnSub does this entirely in your browser using WebCodecs, so your video never uploads anywhere.',
    techNote: 'WebCodecs H.264 encoder · WebGPU rendering · works in Chrome 113+, Edge 113+, Firefox 147+, Safari 17+',
    steps: [
      { name: 'Open BurnSub', text: 'Visit burnsub.com — no signup, no install, no app store.' },
      { name: 'Drop your MP4', text: 'Drag the MP4 onto the dropzone. Files up to 4K are supported with no size cap because everything stays on your device.' },
      { name: 'Import your SRT', text: 'Click "Import subtitles" and select your .srt file. BurnSub parses the timecodes and shows them on the timeline.' },
      { name: 'Pick a caption style', text: 'Choose one of 30+ named presets (TikTok, MrBeast-Yellow, Hormozi-Bold, cinema-letterbox, anime, etc.) or customize fonts, colors, and animations.' },
      { name: 'Burn and download', text: 'Click "Burn + Download". WebCodecs encodes the new MP4 with hardcoded subtitles locally on your GPU. Save the file — no upload happened.' }
    ],
    faq: [
      { q: 'What is the difference between SRT and burned-in subtitles?', a: 'SRT is a separate text file with timecodes. The video player overlays it during playback. Burned-in subtitles are baked into the video frames themselves — they show up everywhere, including TikTok, Instagram, and any player that ignores SRT.' },
      { q: 'Do I need to install ffmpeg or HandBrake?', a: 'No. BurnSub uses the browser\'s native WebCodecs API to encode the new MP4. No installation, no command line, no plugin.' },
      { q: 'Will my video lose quality?', a: 'BurnSub encodes the output at the same resolution and bitrate as your input by default. Up to 4K is preserved without downscaling. You can choose lower output settings if you want a smaller file.' },
      { q: 'Is there a file size limit?', a: 'No. Since BurnSub runs entirely on your device, there is no server upload to cap. Limits depend on your device\'s memory.' },
      { q: 'Does the SRT file get uploaded anywhere?', a: 'No. Both your SRT file and the MP4 stay local to your browser. Nothing is sent to any server — verifiable in your browser\'s DevTools network tab.' }
    ]
  },
  {
    slug: 'hardcode-subtitles-mp4',
    title: 'Hardcode subtitles into MP4 — no upload, free',
    description: 'Permanently bake subtitles into your MP4 video. Runs 100% in your browser with WebCodecs. No upload, no signup, no watermark. Free.',
    input: 'SRT / VTT / auto-generated',
    output: 'MP4',
    keywords: [
      'hardcode subtitles mp4',
      'hardcode subtitle mp4 online',
      'burn captions into mp4',
      'permanent subtitles mp4',
      'hardcode subtitles online free',
      'mp4 subtitle hardcoder browser'
    ],
    intro: 'Hardcoding subtitles means the captions become pixels inside the video — they cannot be turned off, edited, or stripped out by a player. This is what TikTok, Reels, YouTube Shorts, and most social-media uploads need: subtitles that are visible immediately, on every device, without relying on player-side SRT support. BurnSub hardcodes locally using WebCodecs so you do not have to upload your source video to anyone.',
    techNote: 'No server upload · No watermark · Up to 4K · WebCodecs H.264 + WebGPU rendering',
    steps: [
      { name: 'Drop your MP4 into BurnSub', text: 'Open burnsub.com and drop your video. Everything happens in your browser tab — no upload bar, no waiting room.' },
      { name: 'Auto-generate captions or import SRT', text: 'Either let Whisper transcribe locally on your GPU, or paste/upload an existing SRT or VTT file.' },
      { name: 'Style the captions', text: 'Pick from 30+ named presets (TikTok-neon, MrBeast-yellow, Hormozi-bold, anime, cinema, podcast, gaming, kids-cartoon). All settings are previewed live.' },
      { name: 'Burn into the video', text: 'BurnSub renders captions frame by frame into your MP4 using WebCodecs. The output is a new MP4 with subtitles permanently embedded.' },
      { name: 'Download — file never left your device', text: 'Save the result locally. No upload happened at any step. Confirm in DevTools → Network tab if you are unsure.' }
    ],
    faq: [
      { q: 'Why hardcode subtitles instead of using soft subtitles?', a: 'Hardcoded subtitles are guaranteed to show on every platform and device — TikTok, Instagram, Reels, Shorts, autoplay feeds, and any player that ignores SRT. Soft subtitles depend on player support and are often missing on social media.' },
      { q: 'Can hardcoded subtitles be removed later?', a: 'No. Once subtitles are burned into the video frames, they are part of the image. If you might need to re-edit them, keep the original SRT file as a backup.' },
      { q: 'Is this different from "burn-in" or "embed"?', a: 'No — "hardcode," "burn-in," and "permanent subtitle" all mean the same thing. The captions become pixels in the video instead of a separate text track.' },
      { q: 'Does the quality drop?', a: 'BurnSub re-encodes the video, which inherently re-compresses it once. Quality is preserved at your chosen bitrate and resolution. For lossless workflow keep your original — burning is always a one-way operation.' },
      { q: 'Do I need an account?', a: 'No. BurnSub has zero signup, zero login, zero account. Open the page, drop a file, download the result.' }
    ]
  },
  {
    slug: 'burn-vtt-to-video',
    title: 'Burn VTT subtitles into video — free, in-browser',
    description: 'Hardcode a WebVTT subtitle file into your video. Works with MP4, WebM, MOV. 100% in your browser with no upload, no watermark, no signup.',
    input: 'VTT (WebVTT)',
    output: 'MP4 / WebM / MOV',
    keywords: [
      'burn vtt to video',
      'vtt to mp4 hardcode',
      'webvtt burner online',
      'vtt subtitle embed video',
      'hardcode webvtt browser',
      'vtt mp4 burner free'
    ],
    intro: 'VTT (WebVTT) is the modern, HTML5-native subtitle format used by HTML5 video players, YouTube, and many streaming platforms. Unlike SRT, VTT supports styling cues, positioning, and CSS. BurnSub takes your VTT file and renders the captions directly into your video frames so they show up on any platform — including those that ignore VTT tracks during upload.',
    techNote: 'Preserves VTT positioning cues · Works with MP4, WebM, MOV inputs · 100% local browser processing',
    steps: [
      { name: 'Open BurnSub in your browser', text: 'Go to burnsub.com — no installer, no app, no signup.' },
      { name: 'Drop your video', text: 'BurnSub accepts MP4, MOV and WebM input (MKV: remux to MP4 first) — all up to 4K. The file stays on your device.' },
      { name: 'Import your .vtt file', text: 'Click "Import subtitles" and choose your VTT. BurnSub reads the cues and their timing; positioning hints in the file are not used — the BurnSub style decides where captions sit.' },
      { name: 'Choose a style', text: 'Pick a preset (30+ available) or tune fonts, colors, weights, outline, and animations. Live preview updates instantly.' },
      { name: 'Burn and download', text: 'Click "Burn + Download". The output video has the VTT captions baked in as pixels — visible on every device, every platform.' }
    ],
    faq: [
      { q: 'What is the difference between VTT and SRT?', a: 'SRT is a simple timecode + text format. VTT (WebVTT) is its modern web-native successor — it adds positioning cues, styling hints, and CSS support. Both work fine in BurnSub.' },
      { q: 'Will VTT styling carry over?', a: 'BurnSub respects positioning cues (top/bottom/left/right) from your VTT, but rendering style (font, color, weight, animation) comes from the BurnSub preset you select. This gives a consistent look.' },
      { q: 'Does this work with YouTube VTT exports?', a: 'Yes. Export your VTT from YouTube Studio, drop the video and VTT into BurnSub, and burn — your captions are now permanent in the file.' },
      { q: 'Can I burn VTT into a WebM file?', a: 'Yes — input WebM is supported. Output container can be MP4 or WebM depending on your target platform.' },
      { q: 'Is anything uploaded?', a: 'No. Video and VTT both stay in your browser. Verify in DevTools → Network tab — you will see no outgoing requests during the burn step.' }
    ]
  },
  {
    slug: 'mkv-subtitle-burner',
    title: 'MKV subtitles — remux to MP4, then burn them in',
    description: 'Browsers cannot decode MKV — but a one-line remux converts it to MP4 in seconds without re-encoding. Then burn your subtitles in, free, in your browser.',
    input: 'MKV → MP4 (one-line remux), plus SRT/VTT',
    output: 'MP4',
    keywords: [
      'mkv subtitle burner',
      'mkv to mp4 hardcode subtitles',
      'burn subtitles mkv',
      'mkv subtitles browser',
      'mkv remux mp4 subtitles'
    ],
    intro: 'Honest answer first: no browser can decode MKV, so no browser tool — BurnSub included — can burn subtitles into one directly. What actually works, and takes about ten seconds, is remuxing: copying the video and audio streams unchanged into an MP4 container. No re-encode, no quality loss, no upload. After that, BurnSub handles everything locally: generate captions with Whisper or import the SRT/VTT you already have, style them, and burn them in.',
    techNote: 'Remux is a stream copy, not a re-encode — a 2 GB MKV converts in seconds · burning then runs 100% browser-local',
    steps: [
      { name: 'Remux the MKV to MP4', text: 'One line with the free ffmpeg tool: ffmpeg -i input.mkv -c copy output.mp4 — it copies the streams without re-encoding, so it finishes in seconds and loses no quality. (If the MKV has an embedded subtitle track you want, export it too: ffmpeg -i input.mkv -map 0:s:0 subs.srt)' },
      { name: 'Drop the MP4 into BurnSub', text: 'Open burnsub.com and drop the new MP4. It stays on your device.' },
      { name: 'Add your captions', text: 'Click "Import subtitles" to load the exported track or any subtitle file — or let Whisper auto-generate captions locally.' },
      { name: 'Style the captions', text: 'Apply a preset (anime-katakana-vibe, cinema-letterbox, gaming-neon, etc.) or customize manually.' },
      { name: 'Burn and download', text: 'Captions are rendered into the frames and the MP4 downloads directly. Your original MKV is untouched, and nothing was uploaded at any step.' }
    ],
    faq: [
      { q: 'Why can\'t browsers open MKV files?', a: 'Matroska (MKV) is a container format that browser <video> elements do not demux. The codecs inside (H.264, AAC…) are usually supported — which is exactly why a remux to MP4 works without re-encoding.' },
      { q: 'Does remuxing lose quality?', a: 'No. A remux (-c copy) copies the compressed video and audio streams bit-for-bit into a new container. Nothing is decoded or re-encoded.' },
      { q: 'Can BurnSub read subtitle tracks embedded in the MKV?', a: 'Not directly — there is no Matroska parser in the browser. Export the track with ffmpeg (-map 0:s:0 subs.srt) or a tool like SubtitleEdit, then use Import subtitles. Image-based tracks (PGS, VobSub) need OCR first.' },
      { q: 'What if I drop an MKV into BurnSub anyway?', a: 'You get a clear message with the exact remux command instead of a cryptic codec error.' },
      { q: 'Is anything uploaded?', a: 'No. The remux happens on your machine with ffmpeg, and BurnSub processes the MP4 entirely in your browser.' }
    ]
  },
  {
    slug: 'webm-subtitle-burner',
    title: 'Burn subtitles into WebM — free, in-browser',
    description: 'Hardcode subtitles into a WebM video locally in your browser. No upload, no watermark, no signup. Works with VP9 and AV1 encoded WebM.',
    input: 'SRT / VTT',
    output: 'WebM / MP4',
    keywords: [
      'webm subtitle burner',
      'webm hardcode subtitles',
      'burn subtitles webm online',
      'vp9 subtitle burner',
      'webm caption embed browser'
    ],
    intro: 'WebM is the open, royalty-free video container used widely on the open web (YouTube, Wikipedia, many CDNs). Browser tools rarely support burning subtitles directly into WebM because the codecs (VP9, AV1) are less common in legacy software. BurnSub uses WebCodecs, which natively understands VP9 and AV1 — so you can hardcode captions into WebM without losing the format or converting to MP4 first.',
    techNote: 'WebCodecs VP9 / H.264 encoder · supports VP9 + AV1 input · output WebM or MP4',
    steps: [
      { name: 'Open BurnSub', text: 'Go to burnsub.com — works in Chrome, Edge, Firefox 147+, and Safari 17+.' },
      { name: 'Drop your WebM file', text: 'BurnSub decodes the VP9 or AV1 track using the browser\'s native codec.' },
      { name: 'Import or auto-generate captions', text: 'Use Whisper for local transcription or import your existing SRT/VTT.' },
      { name: 'Pick a style', text: 'Choose one of 30+ named presets or build your own. Live preview reflects every setting.' },
      { name: 'Burn and export', text: 'Choose output: keep WebM (VP9) for the open web, or export MP4 (H.264) for maximum platform compatibility.' }
    ],
    faq: [
      { q: 'Why is WebM subtitle-burning rare in browser tools?', a: 'Most browser tools rely on ffmpeg.wasm, which is slow for VP9 and AV1. BurnSub uses native WebCodecs, which is hardware-accelerated for these codecs in modern browsers.' },
      { q: 'Can I output to WebM or MP4?', a: 'Both. Pick WebM if you want the same open-format container as your input, or MP4 for broader compatibility (TikTok, Reels, etc.).' },
      { q: 'Does AV1 input work?', a: 'Yes in browsers that support AV1 decoding (Chrome, Edge, Firefox). Output remains H.264 MP4 or VP9 WebM — AV1 encoding from the browser is not yet broadly supported.' },
      { q: 'Will the WebM stay the same quality?', a: 'BurnSub re-encodes at your chosen settings. Match the original bitrate to keep quality near-identical.' },
      { q: 'Is anything uploaded?', a: 'No. Everything happens in your browser. Verify in DevTools → Network tab.' }
    ]
  }
];
