import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { resolve } from 'node:path';

export interface RecordedRequest {
  server: 'api' | 'cdn';
  method: string;
  url: string;
  headers: Record<string, string | string[] | undefined>;
  body: string;
  statusCode: number;
  timestamp: number;
}

export interface FixtureCluster {
  siteOrigin: string;
  apiOrigin: string;
  cdnOrigin: string;
  requests: RecordedRequest[];
  clearRequests(): void;
  close(): Promise<void>;
}

const MEDIA_ROOT = resolve(process.cwd(), 'tests/fixtures/media');
const HLS_DIR = resolve(MEDIA_ROOT, 'hls');
const DASH_DIR = resolve(MEDIA_ROOT, 'dash');

export function ensureMediaFixtures(): void {
  const hlsPlaylist = resolve(HLS_DIR, 'index.m3u8');
  const dashManifest = resolve(DASH_DIR, 'live.mpd');

  if (existsSync(hlsPlaylist) && existsSync(dashManifest)) {
    return;
  }

  rmSync(MEDIA_ROOT, { recursive: true, force: true });
  mkdirSync(HLS_DIR, { recursive: true });
  mkdirSync(DASH_DIR, { recursive: true });

  // 1. Generate real 12-second H.264/AAC HLS stream (2s segments) via FFmpeg
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=640x360:rate=25:duration=12',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=660:sample_rate=44100:duration=12',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-tune',
      'zerolatency',
      '-pix_fmt',
      'yuv420p',
      '-g',
      '50',
      '-keyint_min',
      '50',
      '-sc_threshold',
      '0',
      '-c:a',
      'aac',
      '-b:a',
      '96k',
      '-f',
      'hls',
      '-hls_time',
      '2',
      '-hls_list_size',
      '0',
      '-hls_flags',
      'independent_segments+program_date_time',
      '-hls_segment_filename',
      resolve(HLS_DIR, 'seg_%03d.ts'),
      hlsPlaylist,
    ],
    { stdio: 'inherit' }
  );

  // 2. Generate real 12-second H.264/AAC MPEG-DASH stream via FFmpeg
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=640x360:rate=25:duration=12',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=520:sample_rate=44100:duration=12',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-tune',
      'zerolatency',
      '-pix_fmt',
      'yuv420p',
      '-g',
      '50',
      '-keyint_min',
      '50',
      '-sc_threshold',
      '0',
      '-c:a',
      'aac',
      '-b:a',
      '96k',
      '-f',
      'dash',
      '-seg_duration',
      '2',
      '-use_timeline',
      '1',
      '-use_template',
      '1',
      dashManifest,
    ],
    { cwd: DASH_DIR, stdio: 'inherit' }
  );
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolveBody) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => resolveBody(''));
  });
}

function listenServer(server: Server, host: string): Promise<number> {
  return new Promise((resolvePort, reject) => {
    server.once('error', reject);
    server.listen(0, host, () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind port'));
        return;
      }
      resolvePort(addr.port);
    });
  });
}

export async function startFixtureCluster(): Promise<FixtureCluster> {
  ensureMediaFixtures();

  const requests: RecordedRequest[] = [];
  const hlsLocalPath = resolve(process.cwd(), 'node_modules/hls.js/dist/hls.min.js');
  const dashLocalPath = resolve(process.cwd(), 'node_modules/dashjs/dist/modern/umd/dash.all.min.js');
  const dashFallbackPath = resolve(process.cwd(), 'node_modules/dashjs/dist/dash.all.min.js');
  const dashScriptPath = existsSync(dashLocalPath) ? dashLocalPath : dashFallbackPath;

  let siteOrigin = '';
  let apiOrigin = '';
  let cdnOrigin = '';

  const EXPECTED_BEARER = 'Bearer wp-test-secret-999';
  const EXPECTED_SESSION_HDR = 'sess-abc-123';
  const EXPECTED_COOKIE = 'wp_session=valid_cookie_42';
  const EXPECTED_POST_BEARER = 'Bearer post-token-555';
  const EXPECTED_POST_CHANNEL = 'trt1-hd';
  const EXPECTED_POST_TOKEN = 'payload-xyz-789';

  function rewriteHlsForCdn(rawM3u8: string, cdnBase: string, liveStyle = true): string {
    let out = rawM3u8
      .split(/\r?\n/)
      .filter((line) => (liveStyle ? line.trim() !== '#EXT-X-ENDLIST' : true))
      .map((line) => {
        if (line.trim().endsWith('.ts')) {
          return `${cdnBase}/hls/${line.trim()}`;
        }
        return line;
      })
      .join('\n');
    if (!out.endsWith('\n')) out += '\n';
    return out;
  }

  // 1. Separate Media CDN server (127.0.0.1) — verifies Referer AND ensures Authorization wasn't leaked!
  const cdnServer = createServer(async (req, res) => {
    const url = req.url || '/';
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Range, Accept, Content-Type');
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const referer = String(req.headers.referer || '');
    const auth = req.headers.authorization;

    // For /hls-isolated/* strictly check Referer matches site AND Authorization was NOT leaked onto separate CDN!
    if (url.startsWith('/hls-isolated/')) {
      if (!referer.startsWith(siteOrigin)) {
        requests.push({ server: 'cdn', method: req.method || 'GET', url, headers: req.headers, body: '', statusCode: 403, timestamp: Date.now() });
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden: Missing site Referer');
        return;
      }
      if (auth) {
        requests.push({ server: 'cdn', method: req.method || 'GET', url, headers: req.headers, body: '', statusCode: 400, timestamp: Date.now() });
        res.writeHead(400, { 'Content-Type': 'text/plain' });
        res.end('Rejected: Manifest Authorization leaked to separate segment CDN');
        return;
      }
      const filename = url.replace('/hls-isolated/', '').split('?')[0]!;
      const filePath = resolve(HLS_DIR, filename);
      if (existsSync(filePath)) {
        requests.push({ server: 'cdn', method: req.method || 'GET', url, headers: req.headers, body: '', statusCode: 200, timestamp: Date.now() });
        res.writeHead(200, { 'Content-Type': 'video/mp2t' });
        res.end(readFileSync(filePath));
        return;
      }
    }

    if (url.startsWith('/hls/')) {
      if (!referer.startsWith(siteOrigin)) {
        requests.push({ server: 'cdn', method: req.method || 'GET', url, headers: req.headers, body: '', statusCode: 403, timestamp: Date.now() });
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden: Invalid Referer');
        return;
      }
      const filename = url.replace('/hls/', '').split('?')[0]!;
      const filePath = resolve(HLS_DIR, filename);
      if (existsSync(filePath)) {
        requests.push({ server: 'cdn', method: req.method || 'GET', url, headers: req.headers, body: '', statusCode: 200, timestamp: Date.now() });
        res.writeHead(200, { 'Content-Type': 'video/mp2t' });
        res.end(readFileSync(filePath));
        return;
      }
    }

    if (url.startsWith('/dash/')) {
      const filename = url.replace('/dash/', '').split('?')[0]!;
      const filePath = resolve(DASH_DIR, filename);
      if (existsSync(filePath)) {
        const ct = filename.endsWith('.mpd') ? 'application/dash+xml' : 'video/iso.segment';
        requests.push({ server: 'cdn', method: req.method || 'GET', url, headers: req.headers, body: '', statusCode: 200, timestamp: Date.now() });
        res.writeHead(200, { 'Content-Type': ct });
        res.end(readFileSync(filePath));
        return;
      }
    }

    res.writeHead(404);
    res.end('Not found');
  });

  // 2. Strict Auth & POST-Payload Manifest API server (localhost)
  const apiServer = createServer(async (req, res) => {
    const url = req.url || '/';
    const body = await readBody(req);
    const origin = String(req.headers.origin || '');
    const referer = String(req.headers.referer || '');

    // Strict server CORS: ONLY permits the original streaming website origin (NOT chrome-extension://)!
    // This proves WatchParty's tab-scoped MV3 DNR Origin + CORS rules genuinely work!
    if (origin === siteOrigin) {
      res.setHeader('Access-Control-Allow-Origin', siteOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Stream-Session');
    }

    if (req.method === 'OPTIONS') {
      const code = origin === siteOrigin ? 204 : 403;
      res.writeHead(code);
      res.end();
      return;
    }

    // Scenario 1: Strict GET HLS manifest requiring Referer + Origin + Authorization + X-Stream-Session + Cookie
    if (url.startsWith('/live/master.m3u8')) {
      const authOk = req.headers.authorization === EXPECTED_BEARER;
      const sessOk = req.headers['x-stream-session'] === EXPECTED_SESSION_HDR;
      const cookieOk = String(req.headers.cookie || '').includes(EXPECTED_COOKIE);
      const refOk = referer.startsWith(siteOrigin);
      const originOk = origin === siteOrigin;

      if (!authOk || !sessOk || !cookieOk || !refOk || !originOk) {
        requests.push({ server: 'api', method: req.method || 'GET', url, headers: req.headers, body, statusCode: 403, timestamp: Date.now() });
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ authOk, sessOk, cookieOk, refOk, originOk }));
        return;
      }

      const raw = readFileSync(resolve(HLS_DIR, 'index.m3u8'), 'utf8');
      const m3u8 = rewriteHlsForCdn(raw, cdnOrigin, true);
      requests.push({ server: 'api', method: req.method || 'GET', url, headers: req.headers, body, statusCode: 200, timestamp: Date.now() });
      res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
      res.end(m3u8);
      return;
    }

    // Scenario 2: Extensionless POST manifest endpoint requiring exact JSON payload + Authorization + Referer
    // Segments point to /hls-isolated/ on separate 127.0.0.1 CDN!
    if (url.startsWith('/api/live-manifest')) {
      const methodOk = req.method === 'POST';
      const authOk = req.headers.authorization === EXPECTED_POST_BEARER;
      const refOk = referer.startsWith(siteOrigin);
      let payloadOk = false;
      try {
        const parsed = JSON.parse(body) as { channelId?: string; token?: string };
        payloadOk = parsed.channelId === EXPECTED_POST_CHANNEL && parsed.token === EXPECTED_POST_TOKEN;
      } catch {
        payloadOk = false;
      }

      if (!methodOk || !authOk || !refOk || !payloadOk) {
        requests.push({ server: 'api', method: req.method || 'GET', url, headers: req.headers, body, statusCode: 403, timestamp: Date.now() });
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ methodOk, authOk, refOk, payloadOk }));
        return;
      }

      const raw = readFileSync(resolve(HLS_DIR, 'index.m3u8'), 'utf8');
      const m3u8 = raw
        .split(/\r?\n/)
        .filter((l) => l.trim() !== '#EXT-X-ENDLIST')
        .map((l) => (l.trim().endsWith('.ts') ? `${cdnOrigin}/hls-isolated/${l.trim()}` : l))
        .join('\n') + '\n';

      requests.push({ server: 'api', method: 'POST', url, headers: req.headers, body, statusCode: 200, timestamp: Date.now() });
      res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
      res.end(m3u8);
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  });

  // 3. Streaming Website server (localhost — sets session cookie & serves player pages)
  const siteServer = createServer((req, res) => {
    const url = req.url || '/';

    if (url === '/vendor/hls.min.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript' });
      res.end(readFileSync(hlsLocalPath));
      return;
    }

    if (url === '/vendor/dash.min.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript' });
      res.end(readFileSync(dashScriptPath));
      return;
    }

    // Page 1: Video.js player + Auth + Cookie + Referer + Origin HLS live stream
    if (url === '/videojs-auth.html') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Set-Cookie': `${EXPECTED_COOKIE}; Path=/; SameSite=Lax`,
      });
      res.end(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>TRT 1 Canlı Yayın — Test Broadcast</title>
  <style>
    body { margin: 0; background: #111; color: #fff; font-family: sans-serif; display: grid; place-items: center; height: 100vh; }
    .video-js { position: relative; width: 640px; height: 360px; background: #000; }
    .video-js video { width: 100%; height: 100%; }
    .vjs-control-bar { position: absolute; bottom: 0; left: 0; right: 0; height: 42px; background: rgba(0,0,0,0.75); display: flex; align-items: center; padding: 0 8px; gap: 6px; }
    .vjs-control-bar button { color: #fff; background: transparent; border: none; cursor: pointer; padding: 6px 10px; }
    .vjs-spacer { flex: 1; }
  </style>
  <script src="/vendor/hls.min.js"></script>
</head>
<body>
  <div class="video-js">
    <video id="player" muted playsinline></video>
    <div class="vjs-control-bar">
      <button class="vjs-play-control" aria-label="Play">▶</button>
      <button class="vjs-mute-control" aria-label="Mute">🔊</button>
      <div class="vjs-spacer"></div>
      <button class="vjs-fullscreen-control" aria-label="Fullscreen">⛶</button>
    </div>
  </div>
  <script>
    const video = document.getElementById('player');
    const hls = new Hls({
      xhrSetup(xhr, reqUrl) {
        xhr.withCredentials = true;
        if (reqUrl.startsWith('${apiOrigin}')) {
          xhr.setRequestHeader('Authorization', '${EXPECTED_BEARER}');
          xhr.setRequestHeader('X-Stream-Session', '${EXPECTED_SESSION_HDR}');
        }
      }
    });
    hls.attachMedia(video);
    hls.loadSource('${apiOrigin}/live/master.m3u8');
    hls.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}));
  </script>
</body>
</html>`);
      return;
    }

    // Page 2: Turkish Custom React/Tabii-style player + Extensionless POST JSON payload + Isolated Segment CDN
    if (url === '/post-payload.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Tabii Spor Canlı — POST Payload Test</title>
  <style>
    body { margin: 0; background: #0d0f14; color: #fff; font-family: sans-serif; display: grid; place-items: center; height: 100vh; }
    .tabii-player-shell { position: relative; width: 640px; height: 360px; background: #000; }
    .tabii-player-shell video { width: 100%; height: 100%; }
    .tabii-controls { position: absolute; bottom: 0; left: 0; right: 0; height: 44px; background: rgba(0,0,0,0.78); display: flex; align-items: center; gap: 8px; padding: 0 10px; }
    .tabii-controls button { color: #fff; background: transparent; border: none; cursor: pointer; padding: 6px; }
    .grow { flex: 1; }
  </style>
  <script src="/vendor/hls.min.js"></script>
</head>
<body>
  <div class="tabii-player-shell">
    <video id="post-video" muted playsinline></video>
    <div class="tabii-controls" role="toolbar">
      <button aria-label="Oynat">▶</button>
      <button aria-label="Ses">🔊</button>
      <div class="grow"></div>
      <button aria-label="Tam ekran">⛶</button>
    </div>
  </div>
  <script>
    const video = document.getElementById('post-video');
    const manifestUrl = '${apiOrigin}/api/live-manifest';
    // Custom fetch POST manifest request (matching real tokenized streaming sites)
    fetch(manifestUrl, {
      method: 'POST',
      headers: {
        'Authorization': '${EXPECTED_POST_BEARER}',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        channelId: '${EXPECTED_POST_CHANNEL}',
        quality: 'auto',
        token: '${EXPECTED_POST_TOKEN}'
      })
    })
      .then((r) => r.text())
      .then((m3u8Text) => {
        const blob = new Blob([m3u8Text], { type: 'application/vnd.apple.mpegurl' });
        const blobUrl = URL.createObjectURL(blob);
        const hls = new Hls();
        hls.attachMedia(video);
        hls.loadSource(blobUrl);
        hls.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}));
      });
  </script>
</body>
</html>`);
      return;
    }

    // Page 3: Native HTML5 <video controls> + DASH live.mpd
    if (url === '/native-dash.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Native DASH Stream Test</title>
  <style>
    body { margin: 0; background: #0a0a0a; display: grid; place-items: center; height: 100vh; }
    .native-box { width: 640px; height: 360px; background: #000; }
    video { width: 100%; height: 100%; }
  </style>
  <script src="/vendor/dash.min.js"></script>
</head>
<body>
  <div class="native-box">
    <video id="dash-video" controls muted playsinline></video>
  </div>
  <script>
    const video = document.getElementById('dash-video');
    const player = dashjs.MediaPlayer().create();
    player.initialize(video, '${cdnOrigin}/dash/live.mpd', true);
  </script>
</body>
</html>`);
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  });

  const [sitePort, apiPort, cdnPort] = await Promise.all([
    listenServer(siteServer, 'localhost'),
    listenServer(apiServer, 'localhost'),
    listenServer(cdnServer, '127.0.0.1'),
  ]);

  siteOrigin = `http://localhost:${sitePort}`;
  apiOrigin = `http://localhost:${apiPort}`;
  cdnOrigin = `http://127.0.0.1:${cdnPort}`;

  return {
    siteOrigin,
    apiOrigin,
    cdnOrigin,
    requests,
    clearRequests() {
      requests.length = 0;
    },
    async close() {
      await Promise.all([
        new Promise<void>((r) => siteServer.close(() => r())),
        new Promise<void>((r) => apiServer.close(() => r())),
        new Promise<void>((r) => cdnServer.close(() => r())),
      ]);
    },
  };
}
