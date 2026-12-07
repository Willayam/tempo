# Store listing

Paste these into the Chrome Web Store dashboard and App Store Connect. Screenshots are `1-youtube.png` and `2-popup.png` in this folder, both 1280×800.

## Shared

- Name: Tempo – Video Speed. Use "Tempo" alone if the store accepts it.
- Summary (132 characters max): Speed up any video with D and S. Lives in YouTube's own controls. No network requests, no tracking.
- Category: Chrome "Productivity", Mac App Store "Productivity".
- Support and source: https://github.com/Willayam/tempo
- Privacy policy: https://github.com/Willayam/tempo/blob/main/PRIVACY.md

Description:

> Tempo controls the speed of any video on the web from the keyboard.
>
> Press D to go faster and S to go slower. R drops to normal speed, and pressing R again takes you back to the speed you had. G jumps to your preferred speed. Z and X skip back and forward 10 seconds. The keys match Video Speed Controller, so they work the way you already know.
>
> On YouTube, the speed sits in YouTube's own control bar, next to the time, and hides with the rest of the controls. On other sites a small pill appears at the corner of the video when you hover it.
>
> Tempo remembers the speed you chose on each site.
>
> Tempo makes no network requests. It has no analytics, no account and no server. Your settings stay on your computer. The code is open source at github.com/Willayam/tempo.

## Chrome Web Store privacy tab

- Single purpose: Change the playback speed of videos on web pages, with keyboard shortcuts and an on-video speed control.
- `storage` justification: Saves the user's settings and the last speed they chose on each site, locally on their device.
- Host permission justification (content script on all URLs): Videos can appear on any website, so the content script runs on every page to find video elements and set their playback speed. It reads and changes only video elements.
- Remote code: No.
- Data usage: Tempo collects none of the listed data types. Tick the three certifications.

## App Store Connect

- Bundle ID: `com.williamlarsten.tempo` (team Cocco Ventures AB, Y6BFTH26P4).
- SKU: `tempo-mac`.
- Price: Free.
- App Privacy: Data Not Collected.
- Age rating: no objectionable content, 4+.
- Review notes: Tempo is a Safari Web Extension. Open the app, turn on Tempo in Safari Settings, then Extensions, and allow it on all websites. Open any YouTube video and press D to speed it up.
- Encryption: the app declares `ITSAppUsesNonExemptEncryption = NO`.
