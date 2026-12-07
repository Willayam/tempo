# Tempo

Tempo adds keyboard shortcuts and an on-video speed readout to HTML video. Hover over the readout for speed controls, or use the toolbar popup to choose a preset.

## Load Tempo in Chrome

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select the `extension` folder.
4. Reload any page that was open before you installed Tempo.

## Load Tempo in Safari

`safari/Tempo` is the Xcode wrapper Safari requires. It points at the same `extension` folder, so there is one copy of the code.

1. Build it: `xcodebuild -project safari/Tempo/Tempo.xcodeproj -scheme Tempo -configuration Debug -derivedDataPath safari/build -allowProvisioningUpdates build`.
2. Open `safari/build/Build/Products/Debug/Tempo.app` once. That registers the extension.
3. In Safari, open Settings, then Extensions, turn on Tempo, and allow it on every website.

The project signs with the Cocco Ventures AB development team, so Safari loads it without "Allow unsigned extensions".

## Shortcuts

| Key | Action |
| --- | --- |
| S | Slow down by one step |
| D | Speed up by one step |
| R | Reset to 1×. Press again to go back to the speed you had |
| G | Toggle between 1× and your preferred speed |
| Z | Go back 10 seconds |
| X | Go forward 10 seconds |
| V | Show or hide the speed readout |

The default step is 0.5×. Change it in the popup along with your preferred speed and per-site memory.

## Privacy

Tempo makes no network requests. It has no analytics, sync, or remote code. It uses the browser's local extension storage for settings and the last speed you chose per hostname when per-site memory is on.

The manifest requests the `storage` permission. Chrome loads Tempo's video controls on pages and in frames through its content script declaration. `npm run check` checks the manifest and scans the packaged files for network APIs, remote URLs, sync storage, and unexpected file types.

## Verify locally

Run `npm install` and `PLAYWRIGHT_BROWSERS_PATH=0 npx playwright install chromium --no-shell` to install the test browser in the repository. Then run `npm run check` and `npm run verify`. The latter loads the unpacked extension, serves the video fixture over loopback, and saves screenshots under `screenshots/`.
