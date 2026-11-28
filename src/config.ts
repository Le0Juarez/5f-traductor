// BurnSub — Site Configuration
// Verification + Analytics IDs (set after registering with each service)

// ─── Google Search Console ─────────────────────────────────────────
// Get from: https://search.google.com/search-console
// → Add Property → URL prefix → https://burnsub.com → HTML tag method
// Paste the content="..." value below
export const GSC_META_VERIFICATION = '';

// ─── Bing Webmaster Tools (optional, but free 1-min setup) ────────
// Get from: https://www.bing.com/webmasters
export const BING_META_VERIFICATION = '';

// ─── Yandex Webmaster (optional, useful for AI/Yandex AI training) ─
// Get from: https://webmaster.yandex.com
export const YANDEX_META_VERIFICATION = '1e51429674df7195';

// ─── Google Analytics 4 ───────────────────────────────────────────
// Get from: https://analytics.google.com
// → Admin → Create Property → Web Stream → Measurement ID (G-XXXXXXXXXX)
export const GA4_ID = 'G-V0Z7G2TQ01';

// ─── Google AdSense Publisher ID ──────────────────────────────────
// Get from: https://www.google.com/adsense/
// Format: ca-pub-XXXXXXXXXXXXXXXX
// (AdSense approval requires content + traffic — apply after launch)
export const ADSENSE_PUBLISHER_ID = '';

// ─── Optional support link (tips, handled by Gumroad) ─────────────
// Empty means the whole feature is off: no line after a burn, no footer link.
// To preview locally, put PUBLIC_SUPPORT_URL=https://... in .env.local (gitignored).
// To go live, replace the fallback below with the real Gumroad product URL.
const rawSupportUrl: string = (import.meta.env.PUBLIC_SUPPORT_URL as string | undefined) ?? '';
export const SUPPORT_URL: string = /^https:\/\//.test(rawSupportUrl) ? rawSupportUrl : '';

// ─── IndexNow API key (instant Bing/Yandex crawl trigger) ──────────
// Verification file: /f8397a827873bc100059caae63872e98.txt (in public/)
// Submit URLs via api.indexnow.org/indexnow?url=...&key=...
export const INDEXNOW_KEY = 'f8397a827873bc100059caae63872e98';
