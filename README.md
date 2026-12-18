# Tempo

Tempo is a video speed controller for Chrome and Safari. It makes no network requests. Download it at [tempo.williamlarsten.com](https://tempo.williamlarsten.com).

Press D to speed a video up and S to slow it down. On YouTube the speed sits in YouTube's own control bar and looks like part of the player. On other sites a small pill appears at the corner of the video when you hover it, in that site's font.

![Tempo on YouTube](store/1-youtube.png)

## Shortcuts

| Key | Action |
| --- | --- |
| D | Faster by one step |
| S | Slower by one step |
| R | Reset to 1×. Press again to go back to the speed you had |
| G | Toggle between 1× and your preferred speed |
| X | Forward 10 seconds |
| Z | Back 10 seconds |
| V | Show or hide the speed on the video |

The keys match the Video Speed Controller extension, so they work the way you already know. The default step is 0.5×. You can change it, the preferred speed and per-site memory in the toolbar popup.

## Privacy

Tempo asks for one permission, `storage`, to keep your settings. Settings and the last speed you chose per site stay in the browser's local extension storage. They never sync and never leave your computer. Tempo has no analytics, no remote code, no background script and no server.

`npm run check` enforces this. It fails if the manifest asks for any other permission, or if any shipped file calls a network API, contains a remote URL or uses sync storage. CI runs it on every push. See [PRIVACY.md](PRIVACY.md).

Tempo runs on every page because it can't know in advance where videos will be. Chrome and Safari therefore say it can "read and change" sites. It only reads and changes video elements.

## Install

### Safari

Download [Tempo.dmg](https://github.com/Willayam/tempo/releases/latest/download/Tempo.dmg), open it and drag Tempo to Applications. Open Tempo once, then turn it on in Safari Settings, under Extensions. The app is signed and notarized by Apple.

### Chrome

Install Tempo from the [Chrome Web Store](https://chromewebstore.google.com/detail/tempo/jjfkcldadalnkjkgcinaialjloiaifce).

To load it by hand instead, download [tempo-chrome.zip](https://github.com/Willayam/tempo/releases/latest/download/tempo-chrome.zip) and unzip it. Then:

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and pick the unzipped folder.

## Develop

`extension/` is the whole extension: plain JavaScript, HTML and CSS with no build step and no dependencies. Chrome loads the folder as it is. The Safari wrapper in `safari/` points at the same folder, so there is one copy of the code.

```sh
npm install
PLAYWRIGHT_BROWSERS_PATH=0 npx playwright install chromium
npm run check     # privacy gate
npm run verify    # loads the extension in Chromium and drives a test page
npm run package   # dist/tempo-chrome.zip for the Chrome Web Store
```

After you change a file, reload Tempo on `chrome://extensions` and reload the tab.

Store screenshots come from `scripts/store-screenshots.mjs`. Every icon comes from `scripts/make-icon.swift`. Releases, signing and the secrets they need are in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. The store screenshots show Big Buck Bunny, © Blender Foundation, CC BY 3.0. The Fraunces and Gabarito fonts are under the SIL Open Font License 1.1.
