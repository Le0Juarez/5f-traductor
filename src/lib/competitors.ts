// Competitor facts for /compare/[slug] and for the three-way tables on the landing pages.
//
// RULE FOR THIS FILE: every statement about another product is something that product's
// own website said on the day in CHECKED, at the URL in `sources`. Nothing from memory,
// nothing from review sites, no traffic estimates, no "what users say".
// Where their site did not state something, the value is null or 'Not stated' — never a
// guess. ChatGPT quotes this site verbatim, so a wrong figure here becomes a wrong answer
// somewhere we cannot correct.
//
// Why this was rewritten on 2026-11-27: the previous version carried prices that were no
// longer true ($24/mo for Veed and Kapwing; their sites said $9–19 and $16), file limits
// nobody could source (250 MB), monthly-visit estimates, opinions about business models
// stated as fact, and "friction" lines written in the first person as if users had said
// them. It also claimed SRTBurn and Abraia need an existing subtitle file; both offer
// automatic transcription.
//
// To update: re-read the source pages, change the values, change CHECKED.

export const CHECKED = '27 Nov 2026';
export const NOT_STATED = 'Not stated';

export interface Competitor {
  slug: string;
  name: string;
  url: string;
  /** One neutral sentence saying what the product is. */
  what: string;
  pricing: string;
  /** true / false as their site states it; null = their site did not say. */
  watermarkOnFree: boolean | null;
  uploadRequired: boolean | null;
  signupRequired: boolean | null;
  fileSizeLimit: string;
  resolutionLimit: string;
  durationLimit: string;
  /** Differences that follow from the facts above, plus anything they do that BurnSub does not. */
  differences: string[];
  /** Pages the facts were read from. */
  sources: string[];
  /** False when their pages could not be read at all on CHECKED. */
  verified: boolean;
  searchTerms: string[];
}

export const COMPETITORS: Competitor[] = [
  {
    slug: 'veed',
    name: 'Veed.io',
    url: 'https://www.veed.io',
    what: 'Veed is an online video editor with automatic subtitles. You upload the video and edit it in the browser.',
    pricing: 'Free with watermark · paid plans from $9/mo billed yearly ($19 billed monthly)',
    watermarkOnFree: true,
    uploadRequired: true,
    signupRequired: null,
    fileSizeLimit: NOT_STATED,
    resolutionLimit: '720p on free · 1080p to 4K on paid plans',
    durationLimit: NOT_STATED,
    differences: [
      'BurnSub puts no watermark on any export. Veed says its free exports include a watermark.',
      'BurnSub never uploads the video. Veed asks you to upload it.',
      'BurnSub exports at the resolution of your file, up to 4K, for free. Veed lists 720p for free exports.',
      'BurnSub lets you download the subtitle file (SRT or VTT) for free. Veed lists subtitle downloads under its paid plans.',
      'Veed is a full video editor with far more tools than BurnSub. If you need editing beyond subtitles, it does more.'
    ],
    sources: ['https://www.veed.io/tools/video-editor', 'https://www.veed.io/pricing', 'https://www.veed.io/tools/add-subtitles'],
    verified: true,
    searchTerms: ['veed alternative no watermark', 'free veed alternative', 'veed subtitles free alternative']
  },
  {
    slug: 'kapwing',
    name: 'Kapwing',
    url: 'https://www.kapwing.com',
    what: 'Kapwing is an online video editor with automatic subtitles. You upload the video and edit it in the browser.',
    pricing: 'Free with watermark · Pro $16/mo',
    watermarkOnFree: true,
    uploadRequired: true,
    signupRequired: null,
    fileSizeLimit: '2 GB upload limit on free',
    resolutionLimit: '720p on free · 4K on Pro',
    durationLimit: '4 minutes per export on free',
    differences: [
      'BurnSub puts no watermark on any export. Kapwing lists free exports "with a watermark".',
      'BurnSub has no export length limit. Kapwing lists 4 minutes per export on its free plan.',
      'BurnSub captions the whole video for free. Kapwing lists up to 10 minutes of auto-subtitling on free.',
      'BurnSub exports at the resolution of your file, up to 4K, for free. Kapwing lists 720p on free and 4K on Pro.',
      'BurnSub never uploads the video. Kapwing is an upload-based editor.',
      'Kapwing is a full video editor with far more tools than BurnSub. If you need editing beyond subtitles, it does more.'
    ],
    sources: ['https://www.kapwing.com/pricing'],
    verified: true,
    searchTerms: ['kapwing alternative no watermark', 'kapwing free alternative', 'kapwing subtitles alternative']
  },
  {
    slug: 'clideo',
    name: 'Clideo',
    url: 'https://clideo.com',
    what: 'Clideo is a set of online video tools, including one that adds subtitles. You upload the file and get the result back.',
    pricing: 'Free with limits · paid plan prices not stated on the pages we read',
    watermarkOnFree: null,
    uploadRequired: true,
    signupRequired: false,
    fileSizeLimit: '500 MB on free',
    resolutionLimit: NOT_STATED,
    durationLimit: NOT_STATED,
    differences: [
      'BurnSub never uploads the video. Clideo asks you to upload the file.',
      'BurnSub has no file-size limit of its own. Clideo says its subtitle tool accepts 500 MB for free.',
      'Both can be used without an account.',
      'Whether Clideo marks free results with a watermark is not stated on the pages we read, so we do not claim it.'
    ],
    sources: ['https://clideo.com/add-subtitles-to-video', 'https://clideo.com/pricing'],
    verified: true,
    searchTerms: ['clideo alternative', 'clideo free alternative', 'clideo subtitles alternative']
  },
  {
    slug: 'srtburn',
    name: 'SRTBurn',
    url: 'https://www.srtburn.com',
    what: 'SRTBurn is a subtitle burner that also offers AI transcription. It has a free tier and a paid Pro plan.',
    pricing: 'Free with limits · Pro $12/mo · 7-day pass $4.99',
    watermarkOnFree: false,
    uploadRequired: null,
    signupRequired: false,
    fileSizeLimit: '100 MB on free · 2 GB on Pro',
    resolutionLimit: NOT_STATED,
    durationLimit: 'Free: 3 videos a day (5 when signed in)',
    differences: [
      'Neither adds a watermark, and neither needs an account.',
      'BurnSub has no daily limit and no file-size limit of its own. SRTBurn lists 100 MB and 3 videos a day on free.',
      'BurnSub captions the whole video for free. SRTBurn lists AI subtitles for the first 3 minutes on free and the whole video on Pro.',
      'SRTBurn reads ASS and SSA subtitle files as well as SRT and VTT. BurnSub reads SRT and VTT only.',
      'SRTBurn says its tools run in the browser and also that files are deleted after 60 minutes, so we do not state whether the video leaves your device there. In BurnSub it does not.'
    ],
    sources: ['https://www.srtburn.com/', 'https://www.srtburn.com/pricing'],
    verified: true,
    searchTerms: ['srtburn alternative', 'srtburn vs burnsub', 'free srt burner no limit']
  },
  {
    slug: 'videotoframes',
    name: 'VideoToFrames',
    url: 'https://videotoframes.com',
    what: 'VideoToFrames is a set of free browser tools, including one that adds subtitles to video. It also processes the video locally.',
    pricing: 'Free',
    watermarkOnFree: false,
    uploadRequired: false,
    signupRequired: false,
    fileSizeLimit: '200 MB for the subtitle tool',
    resolutionLimit: NOT_STATED,
    durationLimit: NOT_STATED,
    differences: [
      'The two are close: both are free, both run in the browser without uploading, neither adds a watermark, neither needs an account, and both can generate captions automatically.',
      'BurnSub has no file-size limit of its own. VideoToFrames lists 200 MB for its subtitle tool.',
      'BurnSub ships 30 named caption styles and a style editor.'
    ],
    sources: ['https://videotoframes.com/add-subtitles-to-video', 'https://videotoframes.com/'],
    verified: true,
    searchTerms: ['videotoframes alternative', 'videotoframes vs burnsub', 'browser subtitle burner no upload']
  },
  {
    slug: 'happyscribe',
    name: 'HappyScribe',
    url: 'https://www.happyscribe.com',
    what: 'HappyScribe is a transcription and subtitling service.',
    pricing: NOT_STATED,
    watermarkOnFree: null,
    uploadRequired: null,
    signupRequired: null,
    fileSizeLimit: NOT_STATED,
    resolutionLimit: NOT_STATED,
    durationLimit: NOT_STATED,
    differences: [
      'We could not read HappyScribe\'s pricing or tool pages on the day we checked, so this page makes no claims about its prices, limits or free tier. Please check their site.',
      'What we can say about BurnSub: it is free, it runs in your browser without uploading the video, it adds no watermark and it needs no account.'
    ],
    sources: ['https://www.happyscribe.com'],
    verified: false,
    searchTerms: ['happyscribe alternative free', 'happyscribe vs burnsub']
  },
  {
    slug: 'abraia',
    name: 'Abraia',
    url: 'https://abraia.me',
    what: 'Abraia is an online image and video editor with a tool that burns subtitles into video and can transcribe automatically.',
    pricing: 'Not stated on the page we read',
    watermarkOnFree: null,
    uploadRequired: true,
    signupRequired: null,
    fileSizeLimit: '1 GB',
    resolutionLimit: NOT_STATED,
    durationLimit: '30 minutes',
    differences: [
      'BurnSub has no length or file-size limit of its own. Abraia lists videos up to 30 minutes or 1 GB.',
      'BurnSub never uploads the video. Abraia asks you to upload it.',
      'Abraia can burn subtitles into several videos in one go. BurnSub does one video at a time.',
      'Both accept SRT and VTT files, and both can transcribe automatically.'
    ],
    sources: ['https://abraia.me/hardcode-subtitles-online/'],
    verified: true,
    searchTerms: ['abraia alternative', 'abraia hardcode subtitles alternative', 'subtitle burner no 30 minute limit']
  },
  {
    slug: 'submagic',
    name: 'Submagic',
    url: 'https://www.submagic.co',
    what: 'Submagic is a paid captioning and short-video editing service.',
    pricing: 'Paid plans from $12/mo billed yearly (promotional price on the day we checked; list price shown as $19)',
    watermarkOnFree: null,
    uploadRequired: null,
    signupRequired: true,
    fileSizeLimit: NOT_STATED,
    resolutionLimit: 'Starter 1080p · Pro 2K · Business 4K',
    durationLimit: 'Starter: videos up to 2 minutes',
    differences: [
      'BurnSub is free with no limit on the number of videos. Submagic\'s Starter plan lists 15 videos a month.',
      'BurnSub has no video length limit of its own. Submagic\'s Starter plan lists videos up to 2 minutes.',
      'BurnSub needs no account. Submagic\'s "Try for free" button leads to a sign-up page.',
      'Submagic is a larger product aimed at short-video creators. If you want more than captions from one tool, it offers more.'
    ],
    sources: ['https://www.submagic.co/pricing'],
    verified: true,
    searchTerms: ['submagic alternative free', 'submagic vs burnsub', 'free submagic alternative']
  }
];

function triState(v: boolean | null): string {
  return v === null ? NOT_STATED : v ? '✓ Yes' : '✗ No';
}

export function compareRows(c: Competitor) {
  return [
    { feature: 'Watermark on free output', burnsub: '✗ None',       them: triState(c.watermarkOnFree), highlight: c.watermarkOnFree === true },
    { feature: 'Video is uploaded',        burnsub: '✗ No upload',  them: triState(c.uploadRequired),  highlight: c.uploadRequired === true },
    { feature: 'Account needed',           burnsub: '✗ No account', them: triState(c.signupRequired),  highlight: c.signupRequired === true },
    { feature: 'File-size limit',          burnsub: 'None',         them: c.fileSizeLimit },
    { feature: 'Resolution',               burnsub: 'Same as input, up to 4K', them: c.resolutionLimit },
    { feature: 'Length / usage limit',     burnsub: 'None',         them: c.durationLimit },
    { feature: 'Pricing',                  burnsub: '$0, no paid plan', them: c.pricing, highlight: true }
  ];
}

// ── Three-way table (Veed / Kapwing / Clideo) used on the home and landing pages ──
//
// One catalogue, so a fact is typed once. `bad` marks the competitor cells that are a
// stated disadvantage; "Not stated" cells are never coloured.

export interface ThreeWayRow {
  feature: string;
  burnsub: string;
  veed: string;
  kapwing: string;
  clideo: string;
  bad?: { veed?: boolean; kapwing?: boolean; clideo?: boolean };
  highlight?: boolean;
}

const THREE_WAY: Record<string, ThreeWayRow> = {
  watermark:  { feature: 'Watermark on free exports',       burnsub: 'None',                    veed: 'Yes',        kapwing: 'Yes',        clideo: NOT_STATED, bad: { veed: true, kapwing: true } },
  cleanCost:  { feature: 'Price of a watermark-free export', burnsub: '$0',                      veed: 'Paid plan',  kapwing: 'Paid plan',  clideo: NOT_STATED, bad: { veed: true, kapwing: true } },
  upload:     { feature: 'Video is uploaded',               burnsub: 'No',                      veed: 'Yes',        kapwing: 'Yes',        clideo: 'Yes',      bad: { veed: true, kapwing: true, clideo: true } },
  account:    { feature: 'Account needed',                  burnsub: 'No',                      veed: NOT_STATED,   kapwing: NOT_STATED,   clideo: 'No' },
  freeRes:    { feature: 'Free export resolution',          burnsub: 'Same as input, up to 4K', veed: '720p',       kapwing: '720p',       clideo: NOT_STATED, bad: { veed: true, kapwing: true } },
  fourK:      { feature: '4K export',                       burnsub: 'Free',                    veed: 'Paid plans', kapwing: 'Pro plan',   clideo: NOT_STATED, bad: { veed: true, kapwing: true } },
  freeLimits: { feature: 'Free limits they state',          burnsub: 'None',                    veed: NOT_STATED,   kapwing: '4 min per export, 2 GB upload', clideo: '500 MB per file', bad: { kapwing: true, clideo: true } },
  price:      { feature: 'Paid plans from',                 burnsub: '$0, no paid plan',        veed: '$9/mo billed yearly ($19 monthly)', kapwing: '$16/mo (Pro)', clideo: NOT_STATED, bad: { veed: true, kapwing: true } }
};

export type ThreeWayKey = 'watermark' | 'cleanCost' | 'upload' | 'account' | 'freeRes' | 'fourK' | 'freeLimits' | 'price';

/** Rows for a three-way table; the first key is highlighted. */
export function threeWayRows(keys: ThreeWayKey[]): ThreeWayRow[] {
  return keys.map((k, i) => ({ ...THREE_WAY[k], highlight: i === 0 }));
}
