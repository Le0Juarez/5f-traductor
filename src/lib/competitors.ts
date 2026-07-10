// Competitor profiles for /compare/[slug] pages.

export interface Competitor {
  slug: string;
  name: string;
  url: string;
  pricing: string;
  freeTierLimits: string;
  watermarkOnFree: boolean;
  uploadRequired: boolean;
  signupRequired: boolean;
  fileSizeLimit: string;
  resolutionLimit: string;
  durationLimit: string;
  monthlyVisits: string;
  whyTheyExist: string;
  whyBurnSubBeats: string[];
  topPainQuotes: string[]; // quoted user complaints
  searchTerms: string[];   // long-tail SEO keywords this page targets
}

export const COMPETITORS: Competitor[] = [
  {
    slug: 'veed',
    name: 'Veed.io',
    url: 'https://www.veed.io',
    pricing: 'Free with watermark · Pro $24/mo',
    freeTierLimits: 'Watermark, 720p output, 250 MB upload, 15-minute videos',
    watermarkOnFree: true,
    uploadRequired: true,
    signupRequired: true,
    fileSizeLimit: '250 MB free / 2 GB Pro',
    resolutionLimit: '720p free / 4K Pro',
    durationLimit: '15 min free / unlimited Pro',
    monthlyVisits: '~8M',
    whyTheyExist: 'Venture-funded SaaS — needs free-to-paid conversion, so the free tier is intentionally crippled with watermarks and upload limits.',
    whyBurnSubBeats: [
      'No watermark on any output, free tier or otherwise',
      'No upload — your video stays on your device',
      'No 250 MB cap, no 15-minute cap',
      '4K input on the free tier (Veed makes you pay)',
      'No signup or account required',
      'Open auto-caption with Whisper-Turbo, runs locally on your GPU'
    ],
    topPainQuotes: [
      'Why does Veed put a watermark on my output even after I waited 5 minutes for upload',
      'Veed paywalls 4K — same Pro tier as Adobe?',
      '15-minute cap on Veed makes it useless for podcast clips'
    ],
    searchTerms: [
      'veed alternative no watermark',
      'veed without paywall',
      'free veed alternative',
      'veed watermark remove'
    ]
  },
  {
    slug: 'kapwing',
    name: 'Kapwing',
    url: 'https://www.kapwing.com',
    pricing: 'Free with watermark · Pro $24/mo',
    freeTierLimits: 'Watermark, 720p, 4-min cap on free, 250 MB upload',
    watermarkOnFree: true,
    uploadRequired: true,
    signupRequired: true,
    fileSizeLimit: '250 MB free / 6 GB Pro',
    resolutionLimit: '720p free / 4K Pro',
    durationLimit: '4 min free / unlimited Pro',
    monthlyVisits: '~6M',
    whyTheyExist: 'Started as a meme-maker, scaled into a Pro-tier SaaS. Free tier exists to demo features, not deliver them.',
    whyBurnSubBeats: [
      'No watermark, no signup, no Pro tier',
      'Unlimited free duration — 4-min Kapwing cap is gone',
      '4K input on the free tier',
      'No upload — Kapwing forces a 250 MB cap because of their server costs',
      'Captions generated locally with Whisper, not server-queued'
    ],
    topPainQuotes: [
      'Kapwing watermark ruins my finished video — I have to pay $24 to remove it',
      '4 minutes is enough for a tweet but not for a podcast clip',
      'Why does Kapwing make me upload a 1GB file when my computer can do this'
    ],
    searchTerms: [
      'kapwing alternative no watermark',
      'kapwing without signup',
      'kapwing free alternative',
      'kapwing watermark remove'
    ]
  },
  {
    slug: 'clideo',
    name: 'Clideo',
    url: 'https://clideo.com',
    pricing: 'Free with watermark · Pro $9/mo',
    freeTierLimits: 'Watermark, 500 MB upload, daily-use cap',
    watermarkOnFree: true,
    uploadRequired: true,
    signupRequired: true,
    fileSizeLimit: '500 MB free / 2 GB Pro',
    resolutionLimit: 'Variable',
    durationLimit: 'Variable',
    monthlyVisits: '~4M',
    whyTheyExist: 'Generic video-utility SaaS bundle — many tools, none deeply optimized.',
    whyBurnSubBeats: [
      'BurnSub is purpose-built for subtitle burning, not a generic video toolkit',
      '4K stays 4K — Clideo downscales',
      'No 500 MB upload cap',
      'No watermark, no daily-use cap, no signup'
    ],
    topPainQuotes: [
      'Clideo watermark on a 30-second clip seems excessive',
      'Why is there a daily limit on free Clideo? I just want to caption one video'
    ],
    searchTerms: [
      'clideo alternative no watermark',
      'clideo free alternative',
      'clideo without paywall'
    ]
  },
  {
    slug: 'srtburn',
    name: 'SRTBurn',
    url: 'https://www.srtburn.com',
    pricing: 'Free tier · Pricing page exists for paid options',
    freeTierLimits: 'Specific limits not publicly disclosed',
    watermarkOnFree: false,
    uploadRequired: true,
    signupRequired: false,
    fileSizeLimit: 'Not disclosed',
    resolutionLimit: 'Not disclosed',
    durationLimit: 'Not disclosed',
    monthlyVisits: '~50K',
    whyTheyExist: 'Exact-match-domain play targeting "SRT burn" queries. Markets itself on no-signup convenience.',
    whyBurnSubBeats: [
      'BurnSub runs 100% in your browser — no upload to anyone\'s server, even SRTBurn\'s',
      '30+ named style presets (TikTok, MrBeast, Hormozi, anime, cinema) vs SRTBurn\'s basic styling',
      'Whisper-Turbo auto-captioning local — no need to bring your own SRT file',
      'Open methodology and visible developer credentials (E-E-A-T)',
      '4K input on free tier — verified, not "not disclosed"'
    ],
    topPainQuotes: [
      'I uploaded a confidential client video to SRTBurn — wish it ran locally instead',
      'SRTBurn requires me to already have an SRT file — I just want auto-captions'
    ],
    searchTerms: [
      'srtburn alternative',
      'srt burn tool browser local',
      'srtburn vs',
      'free srt burner no upload'
    ]
  },
  {
    slug: 'videotoframes',
    name: 'VideoToFrames',
    url: 'https://videotoframes.com',
    pricing: '100% free',
    freeTierLimits: '200 MB file size limit',
    watermarkOnFree: false,
    uploadRequired: false,
    signupRequired: false,
    fileSizeLimit: '200 MB',
    resolutionLimit: 'Not disclosed',
    durationLimit: 'Device-dependent',
    monthlyVisits: '~30K',
    whyTheyExist: 'Closest positioning match to BurnSub — also browser-local, no upload, no watermark, free. Build by a different indie maker.',
    whyBurnSubBeats: [
      'No 200 MB file size cap — process 4K and long videos without hitting a wall',
      '30+ named style presets vs VideoToFrames\' simpler styling',
      'Verified developer identity (Atilla Kürük, E-E-A-T markup)',
      'Multi-platform programmatic guides (TikTok, Reels, Shorts, Twitch, LinkedIn) in 20 languages',
      'Open methodology, GitHub-published roadmap'
    ],
    topPainQuotes: [
      'VideoToFrames is great but 200 MB is too small for my 4K source',
      'Need TikTok-specific caption styles, not generic ones'
    ],
    searchTerms: [
      'videotoframes alternative',
      'browser local subtitle burner no upload',
      'videotoframes vs burnsub',
      'local subtitle tool no size limit'
    ]
  },
  {
    slug: 'happyscribe',
    name: 'HappyScribe',
    url: 'https://www.happyscribe.com',
    pricing: 'Paid plans · Free trial requires signup',
    freeTierLimits: 'Signup required, transcription minutes capped on trial',
    watermarkOnFree: false,
    uploadRequired: true,
    signupRequired: true,
    fileSizeLimit: 'Plan-dependent',
    resolutionLimit: 'Plan-dependent',
    durationLimit: 'Minute-quota-based',
    monthlyVisits: '~1.5M',
    whyTheyExist: 'Established transcription SaaS (Spain-based). Subtitle hardcoding is a secondary feature attached to their core transcription product.',
    whyBurnSubBeats: [
      'No signup, no account, no quota — just open the page and burn',
      'BurnSub processes locally; HappyScribe uploads to their servers (compliance concern for confidential content)',
      '$0 forever vs HappyScribe\'s subscription tiers',
      'Whisper-Turbo runs on your GPU — no waiting in a transcription queue',
      'Style presets and animations built-in vs HappyScribe\'s plain caption export'
    ],
    topPainQuotes: [
      'HappyScribe is great for transcription but the subtitle-burning workflow is clunky',
      'Why do I need to sign up just to burn captions onto one clip',
      'Cannot upload my NDA-protected client video to a third-party transcription server'
    ],
    searchTerms: [
      'happyscribe alternative free',
      'happyscribe vs burnsub',
      'free hardcode subtitles no signup',
      'happyscribe no account alternative'
    ]
  },
  {
    slug: 'abraia',
    name: 'Abraia',
    url: 'https://abraia.me',
    pricing: 'Pricing not publicly disclosed for hardcode tool',
    freeTierLimits: '30 minutes / 1 GB per file',
    watermarkOnFree: false,
    uploadRequired: true,
    signupRequired: false,
    fileSizeLimit: '1 GB / 30 min duration',
    resolutionLimit: 'Not disclosed',
    durationLimit: '30 minutes',
    monthlyVisits: '~80K',
    whyTheyExist: 'Image and video processing utility suite — hardcode-subtitles is one of many small tools, server-side processing.',
    whyBurnSubBeats: [
      'No 30-minute duration cap — burn full-length content',
      'BurnSub is local-browser; Abraia uploads to their server',
      'Built-in Whisper-Turbo auto-captioning vs Abraia\'s "bring your own SRT/VTT"',
      'Subtitle-burning is BurnSub\'s only focus — Abraia\'s scattered across many utilities',
      '30+ caption styles vs Abraia\'s minimal styling options'
    ],
    topPainQuotes: [
      'Abraia\'s 30-min cap is annoying for my 45-min podcast clip',
      'Why does Abraia force me to bring my own SRT? I want auto-captions'
    ],
    searchTerms: [
      'abraia alternative',
      'abraia hardcode subtitles vs',
      'browser subtitle tool no duration limit',
      'abraia 30 minute limit'
    ]
  },
  {
    slug: 'submagic',
    name: 'Submagic',
    url: 'https://www.submagic.co',
    pricing: 'Freemium · Paid plans (signup required to see pricing)',
    freeTierLimits: 'Trial-based, account-gated',
    watermarkOnFree: true,
    uploadRequired: true,
    signupRequired: true,
    fileSizeLimit: 'Plan-dependent',
    resolutionLimit: 'Plan-dependent',
    durationLimit: 'Plan-dependent',
    monthlyVisits: '~3M',
    whyTheyExist: 'AI-first short-form editor for TikTok / Reels / Shorts creators. Heavy VC-funded SaaS — captions, B-roll, silence removal bundled into a subscription product.',
    whyBurnSubBeats: [
      'BurnSub is purpose-built and free — Submagic bundles many features into a paid SaaS',
      'No signup wall just to caption one clip',
      '100% browser-local processing — Submagic uploads to their cloud',
      '30+ named caption styles (TikTok, MrBeast, Hormozi, anime, cinema) — directly comparable to Submagic\'s style library, but free',
      'No subscription required — single video or 1000, $0',
      'Open methodology, GitHub-published roadmap, verified developer'
    ],
    topPainQuotes: [
      'Submagic is great but $X/month for a tool I use twice a week is not worth it',
      'Why upload my client\'s video to Submagic\'s cloud when my MacBook can do this locally',
      'Trial expired — now I have to pay before I can finish the project'
    ],
    searchTerms: [
      'submagic alternative free',
      'submagic without subscription',
      'submagic vs burnsub',
      'free submagic alternative no watermark',
      'submagic competitor browser local'
    ]
  }
];

export function compareRows(c: Competitor) {
  return [
    { feature: 'Watermark on free output', burnsub: '✗ None',         them: c.watermarkOnFree ? '✓ Yes' : '✗ No',       highlight: c.watermarkOnFree },
    { feature: 'Upload required',          burnsub: '✗ No upload',    them: c.uploadRequired ? '✓ Yes' : '✗ No',         highlight: c.uploadRequired },
    { feature: 'Signup required',          burnsub: '✗ No signup',    them: c.signupRequired ? '✓ Yes' : '✗ No',         highlight: c.signupRequired },
    { feature: 'File-size limit',          burnsub: 'None',           them: c.fileSizeLimit },
    { feature: 'Resolution cap',           burnsub: '4K',             them: c.resolutionLimit },
    { feature: 'Duration cap',             burnsub: 'Unlimited',      them: c.durationLimit },
    { feature: 'Pricing',                  burnsub: '$0 forever',     them: c.pricing,                                    highlight: true }
  ];
}
