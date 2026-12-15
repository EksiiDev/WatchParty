# Privacy Policy

**WatchParty** processes all stream discovery, request metadata, and video playback **100% locally inside your browser**.

## What WatchParty Does Not Do
- No analytics, telemetry, crash reporting, or tracking pixels.
- No remote servers, backend APIs, or cloud sync.
- No browsing history database or persistent logging of stream URLs, auth headers, cookies, or POST bodies.

## Local Storage Breakdown
- **`chrome.storage.local` (Persistent UI Preferences Only):** Stores language (`tr` / `en`), latency preset (`ultra` / `balanced` / `stable`), volume/mute state, sidebar visibility, and the in-page button toggle.
- **`chrome.storage.session` (Ephemeral, In-Memory Only):** Holds active tab stream candidates and active WatchParty player session metadata solely so the MV3 service worker survives idle suspension. Cleared automatically on tab close, navigation, or browser exit.
- **UI Diagnostics Redaction:** Sensitive headers (`Authorization`, `Cookie`, `X-*` tokens), sensitive URL query parameters, and POST payload fields are redacted by default in the Network & Access Inspector.
