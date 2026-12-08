# Store listing

Paste these into the Chrome Web Store dashboard and App Store Connect. `node store/render.mjs`
draws the images from `frames.html` into `images/`: `chrome-*.png` at 1280×800, `appstore-*.png`
at 2560×1600 and `chrome-promo.png` at 440×280. `1-youtube.png` and `2-popup.png` are the raw
screenshots the frames use.

## Shared

- Description:

  > Tempo controls the speed of any video on the web from the keyboard.
  >
  > Press D to go faster and S to go slower. R drops to normal speed, and pressing R again takes you back to the speed you had. G jumps to your preferred speed. Z and X skip back and forward 10 seconds. The keys match Video Speed Controller, so they work the way you already know.
  >
  > On YouTube, the speed sits in YouTube's own control bar, next to the time, and hides with the rest of the controls. On other sites a small pill appears at the corner of the video when you hover it.
  >
  > Tempo remembers the speed you chose on each site.
  >
  > Tempo makes no network requests. It has no analytics, no account and no server. Your settings stay on your computer. The code is open source at github.com/Willayam/tempo.

- Category: Productivity in both stores.
- Website: https://tempo.williamlarsten.com
- Support: https://github.com/Willayam/tempo/issues
- Privacy policy: https://github.com/Willayam/tempo/blob/main/PRIVACY.md

## Chrome Web Store

- Item ID: `jjfkcldadalnkjkgcinaialjloiaifce`. Store page: https://chromewebstore.google.com/detail/jjfkcldadalnkjkgcinaialjloiaifce
- Package: `tempo-chrome.zip` from the latest GitHub release.
- Title comes from the manifest: Tempo.
- Summary, also from the manifest: Control video speed with keyboard shortcuts and an on-video readout. Settings stay on this device.
- Screenshots: `chrome-1-speed.png`, `chrome-2-settings.png`, `chrome-3-privacy.png`. Small promo tile: `chrome-promo.png`.
- Language: English.
- Single purpose: Change the playback speed of videos on web pages, with keyboard shortcuts and an on-video speed control.
- `storage` justification: Saves the user's settings and the last speed they chose on each site, locally on their device.
- Host permission justification (content script on all URLs): Videos can appear on any website, so the content script runs on every page to find video elements and set their playback speed. It reads and changes only video elements.
- Remote code: No.
- Data usage: Tempo collects none of the listed data types. Tick the three certifications.
- Visibility: Public.

## Mac App Store

- Apple ID: 6844675201. Not offered in China mainland, which needs a security assessment and an AIGC declaration.
- Name: Tempo: Video Speed
- Subtitle: Video speed from the keyboard
- Promotional text: Press D to speed up any video in Safari and S to slow it down. Tempo makes no network requests.
- Keywords: video,speed,playback,faster,slower,controller,keyboard,shortcuts,lectures,podcasts,safari
- Screenshots: `appstore-1-speed.png`, `appstore-2-settings.png`, `appstore-3-privacy.png`.
- Bundle ID: `com.williamlarsten.tempo` (team Cocco Ventures AB, Y6BFTH26P4).
- SKU: `tempo-mac`.
- Price: Free, all countries.
- Copyright: 2026 William Larsten
- App Privacy: Data Not Collected.
- Age rating: no objectionable content, 4+.
- Review notes: Tempo is a Safari Web Extension. Open the app, turn on Tempo in Safari Settings, then Extensions, and allow it on all websites. Open any page with a video and press D to speed it up.
- Encryption: the app declares `ITSAppUsesNonExemptEncryption = NO`.
