# Tempo

- `extension/` is the unpacked browser extension. Keep it plain JavaScript, HTML and CSS, with no build step.
- `safari/Tempo` is the Xcode wrapper Safari needs. It references `extension/` and does not copy it. `safari/Tempo/project.yml` defines the project: edit it, run `xcodegen` in that folder and commit the regenerated `Tempo.xcodeproj`. Keep the classic project format, because GitHub's runners only have Xcode 26.
- `scripts/` holds the privacy gate, the Chromium check, the Chrome packager, the release script, the store screenshot script, and the icon and installer art renderers. `test/` holds the offline fixture pages and video.
- `site/` is the website, served by a Cloudflare Worker. It shares `family.css` and `family.js` with BarCut and see.computer. Keep the copies in step.
- A merge to `main` that touches `extension/` or `safari/` publishes a signed, notarized release. CONTRIBUTING.md explains the versioning and secrets.
- `store/` holds the listing text and screenshots for the Chrome Web Store and App Store Connect.
- Run `npm run check` (privacy gate) and `npm run verify` (browser checks) before every commit. Both must pass.
- To try a change in Chrome, press Update on `chrome://extensions` and reload the tab.
- This repo is public. Keep anything personal out of it.
