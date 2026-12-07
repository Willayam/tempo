# Tempo

- `extension/` is the unpacked browser extension. Keep it plain JavaScript, HTML, and CSS.
- `scripts/` holds the privacy gate and Chromium check. `test/` holds the offline fixture pages and video.
- Run `npm run check` for the privacy gate and `npm run verify` for the browser checks.
- The privacy gate in `scripts/check-privacy.mjs` must pass before any commit.
