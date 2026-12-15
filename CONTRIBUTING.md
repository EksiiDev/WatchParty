# Contributing to WatchParty

Thank you for contributing to **WatchParty**! This project aims to stay lean, privacy-respecting, strictly MV3-compliant, and free of bloated UI clichés.

## Development Setup

Requirements:
- Node.js 22+
- Chromium-based browser (Chrome 120+, Edge, Brave)
- FFmpeg (optional, required only for Playwright live media E2E tests)

```bash
git clone https://github.com/EksiiDev/WatchParty.git
cd WatchParty
npm ci
npm run verify
```

Load the compiled `dist/` directory via `chrome://extensions` with **Developer mode** enabled.

## Verification Gates

Before opening a pull request, make sure every check passes cleanly:

```bash
npm run verify      # tsc --noEmit + Vite/esbuild MV3 build + CSP check + Vitest unit & DOM tests
npm run check:slop  # pbakaus/impeccable deterministic design lint
npm run test:e2e    # Real Chromium Playwright E2E suite (requires FFmpeg)
```

## Design & Architecture Guidelines
- Read `DESIGN.md` before changing UI styles or copy. WatchParty follows a restrained dark broadcast-monitor palette (`#0B0C0E` / `#121417` / `#262A32` / `#E5484D`) with IBM Plex typography and Tabler icons — no gradients, glow halos, nested cards, or emojis.
- Keep `src/content/` and `src/main/` framework-free so injected page bundles remain under 10 KB gzipped.
- Keep request context strictly ephemeral and tab-scoped (`chrome.storage.session` + `declarativeNetRequest` session rules bound to `tabIds: [playerTabId]`). Never write captured auth headers or payloads to `chrome.storage.local`.
- Never commit private stream URLs, tokens, or cookies into tests, fixtures, or issues.
