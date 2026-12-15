# WatchParty — Architecture Overview

**Author:** [EksiiDev](https://github.com/EksiiDev)  
**Platform:** Chromium Manifest V3 (Chrome 120+, Edge, Brave, Opera)  
**License:** MIT

WatchParty is an open-source browser extension designed to reduce live-stream latency by launching detected website broadcasts directly from their source manifest (HLS / LL-HLS / DASH / LL-DASH / Direct) in an optimized, dark-themed low-latency player tab while preserving the active browser session's required request context (headers, auth tokens, referer, origin, cookies, and POST payloads).

## Core Subsystems

1. **Dual-Layer Stream Discovery (`src/main/network-hook.ts` + `src/background/network-observer.ts`)**:
   - **MAIN World Passive Hook**: Runs at `document_start` in all frames, passively observing `window.fetch` and `XMLHttpRequest` calls for media manifests and playlists to capture HTTP method, custom headers (including `Authorization` / `X-*`), and POST request payloads without reading or mutating response streams.
   - **MV3 `chrome.webRequest` Observer**: Correlates URL patterns, `Content-Type` MIME headers (`application/vnd.apple.mpegurl`, `application/dash+xml`, etc.), redirect chains, `requestBody`, `Referer`, `Origin`, `User-Agent`, and per-host header profiles scoped by `(tabId, frameId, documentId)`.
   - **Stream Registry (`src/background/stream-registry.ts`)**: Scores and ranks master manifests over variant playlists and suppresses individual `.ts`/`.m4s` fragments and ad hosts.

2. **Tab-Scoped Request Context Preservation (`src/background/session-manager.ts` + `src/background/dnr-manager.ts`)**:
   - Launches `chrome-extension://<id>/player.html#<single-use-launchId>` — never placing stream URLs, tokens, or payloads in the tab URL or persistent storage.
   - Installs ephemeral `declarativeNetRequest.updateSessionRules` bound strictly to `tabIds: [playerTabId]` and observed media hostnames:
     - Restores per-host request headers (`Referer`, `Origin`, `User-Agent`, `Authorization`, custom `X-*`) without leaking manifest-only auth headers onto unrelated CDN hosts.
     - Normalizes CORS response headers solely within `playerTabId` so browser-managed session cookies (`credentials: 'include'`) and custom headers operate seamlessly.
   - Atomically cleans up session rules on tab close, navigation away, or service worker startup reconciliation.

3. **In-Page Player Control Injection (`src/content/*`)**:
   - Framework-free TypeScript bundle (`<25 KB` gzipped) running across top-level documents and cross-origin iframes.
   - Priority adapter pipeline for Video.js, Shaka UI, JW Player, Plyr, Clappr, Bitmovin, custom React/Vue/TRT/tabii control bars (heuristic ARIA + Turkish/English label scoring), and Shadow-DOM-isolated overlay fallback for native `<video>` controls and closed Shadow DOM players.
   - SPA-safe (`WeakMap`, `MutationObserver`, `ResizeObserver`, `fullscreenchange`) with zero duplicate controls.

4. **Ultra-Low-Latency Playback Engine (`src/player/engine/*`)**:
   - Lazy-loaded **`hls.js`** (with locally bundled `vendor/hls.worker.js` for strict MV3 CSP compliance) and **`dash.js`** v5 plus native direct-media fallback.
   - Custom `WatchPartyHlsLoader` (applied to `loader`, `pLoader`, and `fLoader` so manifests, segments, AND AES keys are covered) and `dash.js` XHR request interceptor to replay captured HTTP `POST` methods, request payloads, and custom headers.
   - Three latency presets (**Ultra-Low**, **Balanced**, **Stable**) clamped to safe playlist hold-back / target duration bounds, smooth live-edge catch-up, real-time latency sparkline telemetry, stall recovery state machine, quality/audio/subtitle selection, and redacted Network & Auth Diagnostics.
