# Tempo

- `extension/` is the unpacked browser extension. Keep it plain JavaScript, HTML and CSS, with no build step.
- `safari/Tempo` is the Xcode wrapper Safari needs. It references `extension/` and does not copy it.
- `scripts/` holds the privacy gate, the Chromium check, the Chrome packager, the store screenshot script and the Mac icon renderer. `test/` holds the offline fixture pages and video.
- `store/` holds the listing text and screenshots for the Chrome Web Store and App Store Connect.
- Run `npm run check` (privacy gate) and `npm run verify` (browser checks) before every commit. Both must pass.
- To try a change in Chrome, press Update on `chrome://extensions` and reload the tab.
- This repo is public. Keep anything personal out of it.
