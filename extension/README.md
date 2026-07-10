# BurnSub Browser Extension

Manifest V3 Chrome / Edge / Firefox extension. Right-click any HTML5 video on the web → open it in BurnSub to auto-caption and burn subtitles, all locally.

## Local install (developer mode)

1. Generate icon PNGs (see `icons/` — placeholder SVG provided, convert to PNG at 16, 32, 48, 128).
2. Open `chrome://extensions` (or `edge://extensions` / `about:debugging` for Firefox).
3. Toggle **Developer mode** on.
4. Click **Load unpacked** and select this `extension/` folder.
5. The 🔥 BurnSub icon appears in your browser toolbar.

## Web Store publish (later)

1. Zip the extension folder (excluding `README.md`):
   ```
   cd extension && zip -r ../burnsub-extension-0.1.0.zip . -x README.md
   ```
2. Upload to the Chrome Web Store Developer Dashboard at https://chrome.google.com/webstore/devconsole
3. Fee: $5 one-time for a developer account.
4. Listing fields:
   - **Name**: BurnSub — Burn subtitles into video
   - **Summary**: Right-click any video → caption and burn subtitles locally. No upload, no watermark.
   - **Category**: Productivity
   - **Language**: English
   - **Screenshots**: 1280×800 of BurnSub editor + the right-click context menu
5. Submit for review (~1-3 days).

For Edge: similar process at https://partner.microsoft.com/dashboard/microsoftedge.
For Firefox: https://addons.mozilla.org/developers/ (free, no fee).

## Files

- `manifest.json` — Manifest V3 declaration
- `background.js` — Service worker registering context-menu items
- `popup.html` — Toolbar-button popup
- `icons/` — 16/32/48/128 px PNGs (need to be generated from `icons/icon.svg`)
