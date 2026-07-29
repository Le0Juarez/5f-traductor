// Keeps public/ in sync with extension/ so the site can honestly say "read the source"
// without depending on a GitHub repo existing. Runs before every build.
//
// Produces:
//   public/burnsub-extension.zip   — what the install steps link to
//   public/extension-src/*         — the same files, served as readable text

import { execSync } from 'node:child_process';
import { mkdirSync, copyFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'extension');
const outDir = join(root, 'public', 'extension-src');
const zip = join(root, 'public', 'burnsub-extension.zip');

if (!existsSync(src)) {
  console.warn('[bundle-extension] extension/ not found — skipping');
  process.exit(0);
}

mkdirSync(outDir, { recursive: true });
for (const f of ['manifest.json', 'background.js', 'popup.html']) {
  copyFileSync(join(src, f), join(outDir, f));
}

if (existsSync(zip)) rmSync(zip);
// PowerShell's Compress-Archive avoids adding a zip dependency to the project.
execSync(
  `powershell -NoProfile -Command "Compress-Archive -Path '${join(src, '*')}' -DestinationPath '${zip}' -Force"`,
  { stdio: 'pipe' }
);

console.log('[bundle-extension] zip + readable sources written to public/');
