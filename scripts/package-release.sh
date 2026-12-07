#!/usr/bin/env bash
# Builds a release into release/: the Chrome zip, and the Safari app signed with Developer ID,
# notarized and stapled, as a disk image and a zip. The Release workflow runs it on main.
# Needs VERSION, BUILD_NUMBER, CODESIGN_IDENTITY, APPLE_ID, APPLE_TEAM_ID and APPLE_PASSWORD.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "${CODESIGN_IDENTITY:-}" == "Developer ID Application: "* ]] || {
    echo "A Developer ID Application signing identity is required." >&2
    exit 1
}
credentials=(--apple-id "${APPLE_ID:?}" --team-id "${APPLE_TEAM_ID:?}" --password "${APPLE_PASSWORD:?}")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

notarize() {
    xcrun notarytool submit "$1" "${credentials[@]}" --wait --output-format json > "$work/submission.json"
    jq -e '.status == "Accepted"' "$work/submission.json" || {
        jq '{id, status, message}' "$work/submission.json" >&2
        return 1
    }
}

rm -rf release Tempo.app
mkdir -p release
node scripts/package.mjs
cp dist/tempo-chrome.zip release/

xcodebuild -project safari/Tempo/Tempo.xcodeproj -scheme Tempo -configuration Release -destination generic/platform=macOS \
    -derivedDataPath "$work/build" \
    CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY="$CODESIGN_IDENTITY" DEVELOPMENT_TEAM="$APPLE_TEAM_ID" \
    PROVISIONING_PROFILE_SPECIFIER= OTHER_CODE_SIGN_FLAGS=--timestamp \
    MARKETING_VERSION="${VERSION:?}" CURRENT_PROJECT_VERSION="${BUILD_NUMBER:?}" \
    build
ditto "$work/build/Build/Products/Release/Tempo.app" Tempo.app
lipo Tempo.app/Contents/MacOS/Tempo -verify_arch arm64 x86_64
codesign --verify --deep --strict Tempo.app
ditto -c -k --keepParent Tempo.app "$work/submission.zip"
notarize "$work/submission.zip"
xcrun stapler staple Tempo.app
xcrun stapler validate Tempo.app
spctl --assess --type execute Tempo.app

# dmgbuild writes the installer window's background and icon layout without driving Finder.
python3 -m venv "$work/venv"
"$work/venv/bin/pip" install --quiet dmgbuild==1.6.5
"$work/venv/bin/dmgbuild" -s scripts/dmg-settings.py -D app=Tempo.app Tempo release/Tempo.dmg
codesign --force --timestamp --sign "$CODESIGN_IDENTITY" release/Tempo.dmg
notarize release/Tempo.dmg
xcrun stapler staple release/Tempo.dmg
xcrun stapler validate release/Tempo.dmg
spctl --assess --type open --context context:primary-signature release/Tempo.dmg
ditto -c -k --keepParent Tempo.app release/Tempo.zip
(cd release && for f in Tempo.dmg Tempo.zip tempo-chrome.zip; do shasum -a 256 "$f" > "$f.sha256"; done)
