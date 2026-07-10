// Generate extension icon PNGs at 16/32/48/128 px from icons/icon.svg
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const svgPath = join(root, 'extension', 'icons', 'icon.svg');
const outDir = join(root, 'extension', 'icons');
const svgBuffer = readFileSync(svgPath);

const sizes = [16, 32, 48, 128];
for (const size of sizes) {
  const out = join(outDir, `icon-${size}.png`);
  await sharp(svgBuffer).resize(size, size).png().toFile(out);
  console.log(`✓ Wrote ${out}`);
}
