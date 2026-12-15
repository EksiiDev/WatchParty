<p align="center">
  <img src="docs/assets/banner.png" alt="WatchParty — Low-latency Chromium Manifest V3 source stream player by EksiiDev" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/EksiiDev/WatchParty/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/EksiiDev/WatchParty/ci.yml?branch=main&style=flat-square&label=CI&color=2EA043&labelColor=121417" alt="CI Status" /></a>
  <a href="https://github.com/EksiiDev/WatchParty/releases/latest"><img src="https://img.shields.io/github/v/release/EksiiDev/WatchParty?style=flat-square&label=Release&color=E5484D&labelColor=121417" alt="Latest Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-F1F3F5?style=flat-square&labelColor=121417" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Manifest-V3-A2AAB6?style=flat-square&labelColor=121417" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-A2AAB6?style=flat-square&labelColor=121417" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Chromium-120%2B-A2AAB6?style=flat-square&labelColor=121417" alt="Chromium 120+" />
</p>

<p align="center">
  <strong>English</strong> · <a href="README.tr.md">Türkçe</a>
</p>

---

**WatchParty** is an open-source Chromium Manifest V3 extension by **[EksiiDev](https://github.com/EksiiDev)** that lets you open live web broadcasts directly from their underlying media source (HLS, LL-HLS, DASH, MPEG-TS, Direct) in a dedicated low-latency broadcast player tab.

Heavy website players often add substantial buffering delay on live sports and TV streams compared to playing the underlying `.m3u8` / `.mpd` manifest directly. WatchParty injects a native-feeling button right inside the website player's control bar — next to volume and fullscreen — and launches the source stream in one click while preserving required session context (`Referer`, `Origin`, `Authorization`, custom headers, browser cookies, and `POST` request payloads).

---

## Live Demo

<p align="center">
  <img src="docs/assets/watchparty-demo.gif" alt="WatchParty end-to-end walkthrough: clicking the injected button inside a live web player, opening the low-latency WatchParty broadcast monitor, real-time uPlot latency oscilloscope, and redacted Auth/DNR inspector" width="900" />
</p>

*Click the injected WatchParty button inside any supported web player -> WatchParty pauses the delayed page player -> opens the stream from its source with live-edge synchronization, real-time `uPlot` telemetry, and tab-scoped MV3 DNR rules.*

---

## Interface Gallery

<table>
  <tr>
    <td width="50%">
      <img src="docs/assets/screenshot-inpage.png" alt="WatchParty button injected inside a live web player control bar" width="100%" />
      <p align="center"><strong>In-Page Control Bar Injection</strong><br /><sub>Integrates beside fullscreen controls without duplicating or shifting host layouts (5.9 KB gzip).</sub></p>
    </td>
    <td width="50%">
      <img src="docs/assets/screenshot-player.png" alt="WatchParty dark broadcast monitor player with Media Chrome and uPlot oscilloscope" width="100%" />
      <p align="center"><strong>Low-Latency Broadcast Monitor</strong><br /><sub>Media Chrome controls, live-edge catch-up, local HLS web worker, and real-time uPlot latency/buffer traces.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/assets/screenshot-auth.png" alt="WatchParty Network, Auth, and MV3 DNR tab inspector with masked sensitive values" width="100%" />
      <p align="center"><strong>Redacted Auth, Payload &amp; DNR Inspector</strong><br /><sub>Displays active tab-scoped rules, per-host CDN isolation, and masked headers with optional reveal.</sub></p>
    </td>
    <td width="50%">
      <img src="docs/assets/screenshot-popup.png" alt="WatchParty 396px browser toolbar popup showing detected live stream and latency presets" width="100%" />
      <p align="center"><strong>Toolbar Popup &amp; Manual Launcher</strong><br /><sub>Lists detected tab streams with protocol/auth/payload indicators, latency presets, and manual GET/POST launch.</sub></p>
    </td>
  </tr>
</table>

---

## Core Capabilities

- **One-Click In-Page Button:** Injects a clean WatchParty control inside Video.js, Shaka UI, JW Player, Plyr, Clappr, Bitmovin, and generic custom Turkish/English web player bars, with a Shadow-DOM floating pill fallback for native `<video controls>` and closed Shadow DOM players.
- **Full Request Context Preservation:** Captures and replays `Referer`, `Origin`, `Authorization`, custom `X-*` headers, browser session cookies (`credentials: 'include'`), and `POST` request payloads (JSON, form data, text, binary) across both `GET` and `POST` manifest endpoints — including extensionless MIME responses.
- **Tab-Scoped Isolation & Per-Host Security:** Manifest V3 `declarativeNetRequest` session rules are bound strictly to `tabIds: [playerTabId]` and removed automatically on tab close or navigation. Manifest-only `Authorization` headers stay scoped to the manifest host and never leak to separate segment CDN domains.
- **Optimized Low-Latency Playback:** Powered by lazy-loaded `hls.js` (with a locally packaged `vendor/hls.worker.js` for strict MV3 CSP), `dash.js` v5, and `mpegts.js`. Includes three calibrated latency presets (**Lowest latency**, **Balanced**, **Stable**), one-click **Go live** (`L`), stall recovery, and quality/audio/subtitle selectors.
- **Real-Time Telemetry & External Export:** Live `uPlot` oscilloscope tracking live-edge latency and forward buffer at 4Hz, frame drop counters, and one-click URL copy, `.m3u` download, VLC command, and FFmpeg command export.
- **Bilingual (TR / EN) & Zero Telemetry:** 100% local processing with Turkish and English interfaces. No analytics, no remote scripts, no persistent credential storage.

---

## Architecture

```mermaid
flowchart LR
    Site["Streaming Website\n(Top Frame & Iframes)"] --> Hook["MAIN World Hook\n(fetch / XHR passive)"]
    Site --> WebReq["MV3 webRequest\n(MIME, Headers, Body)"]
    Site --> Content["Isolated Content Script\n(8 Player Adapters)"]

    Hook --> Content
    Content --> BG["MV3 Service Worker\n(StreamRegistry & SessionManager)"]
    WebReq --> BG

    BG --> DNR["Tab-Scoped Session DNR\n(Per-Host Headers + CORS)"]
    BG --> Player["WatchParty Player Tab\n(player.html#launchId)"]

    Player --> Engine["Lazy Playback Engine\n(hls.js + Worker / dash.js / mpegts.js)"]
    Engine --> Stage["Media Chrome Stage\n+ uPlot Telemetry + Auth Inspector"]
```

For full architectural documentation, see [ARCHITECTURE.md](ARCHITECTURE.md), [DESIGN.md](DESIGN.md), and [PRODUCT.md](PRODUCT.md).

---

## Supported Players & Protocols

| Category | Supported Targets |
| --- | --- |
| **Streaming Protocols** | HLS (`.m3u8`), LL-HLS, MPEG-DASH (`.mpd`), LL-DASH, HTTP-FLV / continuous MPEG-TS, Direct MP4/WebM, Extensionless MIME manifests |
| **In-Page Control Bar Adapters** | Video.js, Shaka Player UI, JW Player, Plyr, Clappr, Bitmovin, Custom React/Vue/TRT/tabii bars (TR/EN ARIA scoring), Native `<video controls>` Shadow-DOM overlay |
| **Browsers** | Google Chrome 120+, Microsoft Edge, Brave, Opera, Vivaldi, and other Chromium Manifest V3 browsers |

---

## Installation

### Option 1 — Download Prebuilt Release (Fastest)
1. Download `watchparty-v1.0.0-chromium.zip` from the [GitHub Releases](https://github.com/EksiiDev/WatchParty/releases/latest) page and extract it to a folder.
2. Open `chrome://extensions` (or `edge://extensions`) in your browser.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the extracted folder (containing `manifest.json`).

### Option 2 — Build From Source
Requirements: **Node.js 22+**

```bash
git clone https://github.com/EksiiDev/WatchParty.git
cd WatchParty
npm ci
npm run build
```

Then open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the generated `dist/` directory.

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Space` / `K` | Play / Pause |
| `L` | Jump to live edge |
| `M` | Mute / Unmute |
| `F` | Toggle fullscreen |
| `T` | Toggle theater mode |
| `P` | Toggle Picture-in-Picture |
| `I` | Toggle inspector sidebar |
| `ArrowUp` / `ArrowDown` | Volume ±10% |

---

## Development & Verification

```bash
npm run dev         # Watch-mode MV3 build into dist/
npm run verify      # Typecheck + Vite/esbuild MV3 build + CSP/size gate + 36 Vitest unit & DOM tests
npm run test:e2e    # Real Chromium Playwright E2E suite with live FFmpeg HLS/DASH & strict auth fixtures
npm run check:slop  # pbakaus/impeccable deterministic UI quality & anti-slop scan
```

---

## Open-Source Stack

WatchParty is composed of vetted, high-star open-source libraries bundled locally for strict Manifest V3 CSP compliance:

| Layer | Library | License |
| --- | --- | --- |
| HLS / LL-HLS Engine | [hls.js](https://github.com/video-dev/hls.js) | Apache-2.0 |
| DASH / LL-DASH Engine | [dash.js](https://github.com/Dash-Industry-Forum/dash.js) | BSD-3-Clause |
| MPEG-TS / FLV Engine | [mpegts.js](https://github.com/xqq/mpegts.js) | Apache-2.0 |
| Video Player Controls | [Media Chrome](https://github.com/muxinc/media-chrome) | MIT |
| Real-Time Telemetry Chart | [uPlot](https://github.com/leeoniya/uPlot) | MIT |
| Accessible UI Primitives | [Radix UI](https://github.com/radix-ui/primitives) (shadcn/ui pattern) | MIT |
| Icons & Typography | [Tabler Icons](https://github.com/tabler/tabler-icons) · [IBM Plex](https://github.com/IBM/plex) | MIT / OFL-1.1 |
| Notifications, State & Validation | [Sonner](https://github.com/emilkowalski/sonner) · [Zustand](https://github.com/pmndrs/zustand) · [Zod](https://github.com/colinhacks/zod) | MIT |
| Anti-Slop Design Verification | [Impeccable](https://github.com/pbakaus/impeccable) | Apache-2.0 |

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for full notices.

---

## Privacy & Security

- Zero remote analytics, crash reporting, or external script loads.
- Captured headers and payloads are held strictly in volatile session memory and destroyed when the WatchParty player tab closes.
- Sensitive tokens, cookies, and query parameters are redacted by default in the diagnostics inspector.
- Read [PRIVACY.md](PRIVACY.md) and [SECURITY.md](SECURITY.md) for complete details.

---

## License & Author

Released under the [MIT License](LICENSE).

Developed by **[EksiiDev](https://github.com/EksiiDev)**.
