// Platforms + languages used for /captions/[platform]/[language] programmatic SEO pages.

export interface Platform {
  slug: string;
  name: string;
  aspect: string;
  duration: string;
  blurb: string;
  recommendedStyles: string[]; // slugs of recommended styles
}

export const PLATFORMS: Platform[] = [
  {
    slug: 'tiktok',
    name: 'TikTok',
    aspect: '9:16 vertical',
    duration: 'up to 10 minutes',
    blurb: 'TikTok captions need to be bold, easy to read at small phone sizes, and stylized to match the platform aesthetic. Most viral TikToks use yellow or cyan captions with a thick black outline.',
    recommendedStyles: ['tiktok-neon-bottom', 'shorts-pop-stroke', 'karaoke-yellow-highlight', 'reaction-meme-bottom']
  },
  {
    slug: 'youtube-shorts',
    name: 'YouTube Shorts',
    aspect: '9:16 vertical',
    duration: 'up to 60 seconds',
    blurb: 'Shorts captions should be high-contrast and large. The MrBeast-style bold yellow caption with thick black outline works because it scales well from 720p preview thumbnails to 1080p playback.',
    recommendedStyles: ['mrbeast-yellow-bounce', 'hormozi-bold-white', 'shorts-pop-stroke', 'reaction-meme-bottom']
  },
  {
    slug: 'youtube',
    name: 'YouTube',
    aspect: '16:9 horizontal',
    duration: 'unlimited',
    blurb: 'Long-form YouTube captions should prioritize readability over flair. Cinema-letterbox or interview-clean styles work best for tutorials, vlogs, and podcast clips.',
    recommendedStyles: ['cinema-letterbox', 'interview-clean-bottom', 'podcast-clean-bottom', 'education-explainer-blue']
  },
  {
    slug: 'reels',
    name: 'Instagram Reels',
    aspect: '9:16 vertical',
    duration: 'up to 90 seconds',
    blurb: 'Reels users skew design-conscious. Minimal centered captions with subtle backgrounds outperform garish styles on Instagram\'s algorithm.',
    recommendedStyles: ['reels-minimal-center', 'beauty-soft-rose', 'travel-vintage-cream', 'corporate-clean-pill']
  },
  {
    slug: 'twitter',
    name: 'X / Twitter',
    aspect: '16:9 or 1:1',
    duration: 'up to 2:20',
    blurb: 'X captions need to work in a square or horizontal player at small sizes. High-contrast white-on-pill styles dominate news clips and viral video reposts.',
    recommendedStyles: ['interview-clean-bottom', 'meme-impact-classic', 'news-ticker-bottom', 'crypto-matrix-green']
  },
  {
    slug: 'twitch',
    name: 'Twitch Clips',
    aspect: '16:9 horizontal',
    duration: 'up to 60 seconds',
    blurb: 'Twitch clips need branded gamer aesthetic. Twitch-purple captions or gaming-neon styles fit the platform identity and resonate with stream audiences.',
    recommendedStyles: ['twitch-stream-overlay', 'gaming-neon-purple', 'sports-energy-blue']
  },
  {
    slug: 'linkedin',
    name: 'LinkedIn',
    aspect: '16:9 or 1:1',
    duration: 'up to 10 minutes',
    blurb: 'LinkedIn videos need professional, brand-safe captions. Corporate-clean-pill or interview-clean-bottom are the only styles that look at home on a feed dominated by business posts.',
    recommendedStyles: ['corporate-clean-pill', 'interview-clean-bottom', 'realestate-clean-pill']
  }
];

export interface Language {
  slug: string;
  name: string;
  native: string;
  whisperCode: string;
}

export const LANGUAGES: Language[] = [
  { slug: 'english',    name: 'English',    native: 'English',    whisperCode: 'en' },
  { slug: 'spanish',    name: 'Spanish',    native: 'Español',    whisperCode: 'es' },
  { slug: 'portuguese', name: 'Portuguese', native: 'Português',  whisperCode: 'pt' },
  { slug: 'french',     name: 'French',     native: 'Français',   whisperCode: 'fr' },
  { slug: 'german',     name: 'German',     native: 'Deutsch',    whisperCode: 'de' },
  { slug: 'italian',    name: 'Italian',    native: 'Italiano',   whisperCode: 'it' },
  { slug: 'dutch',      name: 'Dutch',      native: 'Nederlands', whisperCode: 'nl' },
  { slug: 'russian',    name: 'Russian',    native: 'Русский',    whisperCode: 'ru' },
  { slug: 'polish',     name: 'Polish',     native: 'Polski',     whisperCode: 'pl' },
  { slug: 'turkish',    name: 'Turkish',    native: 'Türkçe',     whisperCode: 'tr' },
  { slug: 'arabic',     name: 'Arabic',     native: 'العربية',     whisperCode: 'ar' },
  { slug: 'hindi',      name: 'Hindi',      native: 'हिन्दी',         whisperCode: 'hi' },
  { slug: 'chinese',    name: 'Chinese',    native: '中文',         whisperCode: 'zh' },
  { slug: 'japanese',   name: 'Japanese',   native: '日本語',       whisperCode: 'ja' },
  { slug: 'korean',     name: 'Korean',     native: '한국어',        whisperCode: 'ko' },
  { slug: 'indonesian', name: 'Indonesian', native: 'Bahasa Indonesia', whisperCode: 'id' },
  { slug: 'vietnamese', name: 'Vietnamese', native: 'Tiếng Việt', whisperCode: 'vi' },
  { slug: 'thai',       name: 'Thai',       native: 'ไทย',          whisperCode: 'th' },
  { slug: 'ukrainian',  name: 'Ukrainian',  native: 'Українська',  whisperCode: 'uk' },
  { slug: 'swedish',    name: 'Swedish',    native: 'Svenska',    whisperCode: 'sv' }
];
