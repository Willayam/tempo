# Contributing to Tempo

Tempo accepts bug fixes, accessibility improvements, and focused feature proposals. Changes that
add a permission, a network request or remote code will not be merged.

## Development setup

`extension/` is the whole extension, plain JavaScript with no build step. You need Node 22 for the
checks, and Xcode 26 on macOS for the Safari app.

```sh
git clone https://github.com/Willayam/tempo.git
cd tempo
npm install
PLAYWRIGHT_BROWSERS_PATH=0 npx playwright install chromium
```

Load `extension/` in Chrome with **Load unpacked** on `chrome://extensions`. For Safari, open
`safari/Tempo/Tempo.xcodeproj`, pick your own team for both targets and run the **Tempo** scheme.
The project is generated from `safari/Tempo/project.yml`. To change it, edit that file and run
`xcodegen` in `safari/Tempo`.

## Before opening a pull request

Run these checks:

```sh
npm run check
npm run verify
git diff --check
```

Keep pull requests limited to one change. Explain the user-visible behavior, and say which sites
you tried it on.

## Release

A merge to `main` that changes the extension or the Safari app starts the Release workflow. It
zips the Chrome extension, then builds, signs, notarizes and staples the Safari app and its disk
image, checks both with Gatekeeper, and publishes `Tempo.dmg`, `Tempo.zip` and `tempo-chrome.zip`.
Changes to the website or the docs do not start it.

The workflow chooses the version. It takes the version in `extension/manifest.json`, or the last
release plus one patch when that version is already out, so a pull request does not need to bump
it. To move to a new minor or major version, change the version in the manifest. The build number
is the commit count. To release `main` without a change, run the workflow by hand.

The workflow needs the GitHub Actions secrets `APPLE_CERTIFICATE` (base64 of a Developer ID
Application .p12 with its Apple intermediate certificate), `APPLE_CERTIFICATE_PASSWORD`,
`APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_TEAM_ID` and `APPLE_PASSWORD` (an app-specific
password).

The Chrome Web Store takes `tempo-chrome.zip` from the release. Upload it on the developer
dashboard. The store fields are in `store/listing.md`.

## Icons and installer art

`swift scripts/make-icon.swift` draws the icon art into `safari/Tempo/Tempo/AppIcon.icon` and
writes the extension, app window and website icons from it. The installer background comes from
`scripts/make-dmg-background.swift`.

## Deploy the website

The Cloudflare Worker serves `site/`. A merge to `main` that changes `site/` or `wrangler.toml`
starts the Website workflow, which checks that the latest release has `Tempo.dmg` and
`tempo-chrome.zip` and then deploys. It needs the GitHub Actions secrets `CLOUDFLARE_ACCOUNT_ID`
and `CLOUDFLARE_API_TOKEN`.
