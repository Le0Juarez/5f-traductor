/**
 * Generate og-default.png (1200×630) and icon-512.png (512×512)
 * from the brand SVG assets. Run once: node scripts/generate-images.mjs
 */
import sharp from 'sharp';
import { writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC = resolve(__dirname, '..', 'public');

// ── icon-512.png ──────────────────────────────────────────────────
const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <defs>
    <linearGradient id="flame" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FBBF24"/>
      <stop offset="50%" stop-color="#F97316"/>
      <stop offset="100%" stop-color="#EF4444"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="#0B1120"/>
  <path d="M256 64 C240 144 176 176 176 256 C176 320 216 368 256 368 C296 368 336 320 336 256 C336 224 304 208 304 176 C304 144 280 112 256 64 Z" fill="url(#flame)"/>
  <rect x="128" y="400" width="256" height="24" rx="12" fill="#F8FAFC"/>
  <rect x="176" y="440" width="160" height="16" rx="8" fill="#F8FAFC" opacity="0.6"/>
</svg>`;

// ── og-default.png (1200×630) ─────────────────────────────────────
const ogSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" fill="none">
  <defs>
    <linearGradient id="flame" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FBBF24"/>
      <stop offset="50%" stop-color="#F97316"/>
      <stop offset="100%" stop-color="#EF4444"/>
    </linearGradient>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0B1120"/>
      <stop offset="100%" stop-color="#111827"/>
    </linearGradient>
  </defs>
  <!-- Background -->
  <rect width="1200" height="630" fill="url(#bg)"/>
  <!-- Subtle grid -->
  <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
    <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1E293B" stroke-width="0.5"/>
  </pattern>
  <rect width="1200" height="630" fill="url(#grid)" opacity="0.4"/>
  <!-- Flame icon -->
  <g transform="translate(100, 140)">
    <path d="M60 0 C56 30 40 38 40 58 C40 74 49 84 60 84 C71 84 80 74 80 58 C80 50 72 46 72 38 C72 30 66 22 60 0 Z" fill="url(#flame)" transform="scale(3.5)"/>
  </g>
  <!-- Title -->
  <text x="460" y="250" font-family="system-ui, -apple-system, sans-serif" font-size="72" font-weight="800" fill="white">BurnSub</text>
  <!-- Subtitle -->
  <text x="460" y="320" font-family="system-ui, -apple-system, sans-serif" font-size="32" fill="#94A3B8">Burn subtitles into video.</text>
  <text x="460" y="365" font-family="system-ui, -apple-system, sans-serif" font-size="32" fill="#F97316">Locally. In your browser.</text>
  <!-- Features -->
  <text x="460" y="430" font-family="system-ui, -apple-system, sans-serif" font-size="22" fill="#64748B">No upload · No watermark · No signup · Free forever</text>
  <!-- Bottom bar -->
  <rect x="0" y="600" width="1200" height="30" fill="#F97316" opacity="0.8"/>
  <text x="600" y="622" font-family="system-ui, -apple-system, sans-serif" font-size="14" fill="white" text-anchor="middle" font-weight="600">burnsub.com</text>
</svg>`;

async function generate() {
  // icon-512.png
  await sharp(Buffer.from(iconSvg))
    .resize(512, 512)
    .png({ quality: 90 })
    .toFile(resolve(PUBLIC, 'icon-512.png'));
  console.log('✓ public/icon-512.png (512×512)');

  // og-default.png
  await sharp(Buffer.from(ogSvg))
    .resize(1200, 630)
    .png({ quality: 90 })
    .toFile(resolve(PUBLIC, 'og-default.png'));
  console.log('✓ public/og-default.png (1200×630)');
}

generate().catch(err => { console.error(err); process.exit(1); });
