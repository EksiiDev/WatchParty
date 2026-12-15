# Changelog

All notable changes to **WatchParty** are documented in this file.

## [1.0.0] - 2026-12-15

### Added
- **In-Page Player Control Injection:** Native control-bar button injection for Video.js, Shaka UI, JW Player, Plyr, Clappr, Bitmovin, generic custom Turkish/English web players, plus Shadow-DOM floating pill fallback for native `<video controls>`.
- **Dual-Layer Stream Discovery:** Passive `MAIN`-world `fetch`/`XMLHttpRequest` observer combined with MV3 `chrome.webRequest` MIME/redirect/body inspection for HLS (`.m3u8`), DASH (`.mpd`), MPEG-TS/HTTP-FLV, Direct media, and extensionless manifests.
- **Tab-Scoped Request Context Preservation:** Ephemeral `declarativeNetRequest` session rules bound strictly to `tabIds: [playerTabId]` with per-host header isolation, credentialed CORS normalization, and custom HLS/DASH loaders replaying captured `POST` payloads and headers.
- **Low-Latency Source Player:** Built with `media-chrome`, `hls.js` (with locally bundled `vendor/hls.worker.js`), `dash.js` v5, `mpegts.js`, `uPlot` real-time latency & buffer oscilloscope, Radix UI primitives, `sonner` toasts, `IBM Plex` typography, and `Tabler Icons`.
- **Toolbar Popup & Export Tools:** Stream list with protocol/auth/payload/referer indicators, latency presets (`ultra` / `balanced` / `stable`), manual GET/POST stream launcher, `.m3u` export, and VLC/FFmpeg commands.
- **Bilingual Support:** Complete Turkish (`tr`) and English (`en`) localization.
- **Automated Verification:** 36 Vitest unit/DOM tests, 4 real Chromium Playwright + FFmpeg E2E tests, MV3 CSP checks, and `pbakaus/impeccable` anti-slop checks.
