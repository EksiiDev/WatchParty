# WatchParty — Product Specification

## What It Is
WatchParty is an open-source Chromium Manifest V3 browser extension by **EksiiDev** (`https://github.com/EksiiDev`) that lets viewers open live web broadcasts directly from their underlying media source (HLS, DASH, MPEG-TS, Direct) in a dedicated low-latency player tab.

## Core User Workflow
1. User watches a live broadcast on a website (e.g. TRT 1, tabii, sports portals, embedded players).
2. WatchParty passively observes the tab's media requests (`webRequest` + `MAIN` world passive fetch/XHR observer) to identify live stream manifests (`.m3u8`, `.mpd`, extensionless MIME responses, `.flv`/`.ts`) together with the active request context needed to play them cleanly (HTTP method, POST payload, `Referer`, `Origin`, `Authorization`, custom headers, session cookies, and separate segment CDN host profiles).
3. WatchParty inserts an unobtrusive native-feeling control button with the WatchParty mark directly inside the website video player's control bar (next to volume/fullscreen controls) or a clean Shadow-DOM overlay pill when controls are inaccessible.
4. Clicking the button pauses the delayed website player and opens the source stream in a new `player.html` tab with tab-scoped Manifest V3 `declarativeNetRequest` session rules and custom HLS/DASH loaders so headers, auth, cookies, and POST payloads stay intact without touching any other browser tab.
5. In the WatchParty player tab, the viewer gets broadcast-grade low-latency playback (`media-chrome` controls, `hls.js` + local worker, `dash.js` v5, `mpegts.js`), real-time latency oscilloscope (`uPlot`), latency mode presets, quality/audio/subtitle selection, redacted network/auth diagnostics, multi-stream switching, manual source launch, and VLC/FFmpeg/M3U export helpers.

## Languages
- Turkish (`tr`, default) and English (`en`), concise plain engineering copy with zero buzzwords and zero emojis.

## Attribution
- Open-source MIT project by **EksiiDev** (`https://github.com/EksiiDev`), visibly and tastefully signed in the player footer, popup footer, about dialog, manifest, and README.
