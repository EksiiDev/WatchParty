# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| `1.0.x` | Yes |

## Security Architecture
- **Strict Manifest V3 CSP:** No remote scripts, no `unsafe-eval`, no CDN fonts. All UI code, fonts (`IBM Plex`), and the `hls.js` demuxer worker (`vendor/hls.worker.js`) are bundled locally inside the extension package.
- **Tab-Scoped Network Rules:** Session `declarativeNetRequest` rules are bound strictly to `tabIds: [playerTabId]` and observed media hostnames, and are cleared automatically when the player tab closes or navigates away.
- **Per-Host Header Isolation:** Captured custom headers (such as `Authorization`) are scoped strictly to the hostname where they were observed and are never forwarded to separate segment CDN hosts.
- **No Persistent Secret Storage:** Stream sessions and request headers live exclusively in memory / `chrome.storage.session` and are masked by default in the inspector UI.

## Reporting a Vulnerability
Please do **not** open a public issue for security vulnerabilities or credential leakage bugs. Contact **EksiiDev** privately via GitHub security advisories at `https://github.com/EksiiDev/WatchParty/security/advisories/new`.
