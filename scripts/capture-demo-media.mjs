#!/usr/bin/env node
/**
 * Captures real in-browser HD screenshots and an animated two-pass FFmpeg GIF demo
 * of the unpacked WatchParty MV3 extension running in Chromium against a realistic
 * live sports broadcast fixture with Auth + Cookie + Referer + Origin + POST payload.
 */
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const ROOT = process.cwd();
const EXTENSION_PATH = resolve(ROOT, 'dist');
const OUT_DIR = resolve(ROOT, 'docs/assets');
const WORK_DIR = join(tmpdir(), `watchparty-showcase-${Date.now()}`);
const MEDIA_DIR = join(WORK_DIR, 'hls');
const FRAMES_DIR = join(WORK_DIR, 'frames');

mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(MEDIA_DIR, { recursive: true });
mkdirSync(FRAMES_DIR, { recursive: true });

async function generateSportsBroadcastHls() {
  const sansBold = readFileSync(
    resolve(ROOT, 'node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-700-normal.woff')
  );
  const sansMed = readFileSync(
    resolve(ROOT, 'node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-500-normal.woff')
  );
  const monoBold = readFileSync(
    resolve(ROOT, 'node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff')
  );

  // Render crisp 1280x720 broadcast pitch + scoreboard frame via Satori + Resvg
  const h = (type, props, ...children) => {
    const flat = children.flat().filter((c) => c !== null && c !== undefined && c !== false);
    return { type, props: { ...(props || {}), children: flat.length === 0 ? undefined : flat.length === 1 ? flat[0] : flat } };
  };

  const stripeCount = 14;
  const backdropSvg = await satori(
    h(
      'div',
      {
        style: {
          width: 1280,
          height: 720,
          display: 'flex',
          position: 'relative',
          backgroundColor: '#0E3B22',
          fontFamily: 'IBM Plex Sans',
          overflow: 'hidden',
        },
      },
      // Mowed stadium pitch stripes
      h(
        'div',
        { style: { position: 'absolute', inset: 0, display: 'flex', flexDirection: 'row' } },
        ...Array.from({ length: stripeCount }).map((_, i) =>
          h('div', {
            style: {
              flex: 1,
              height: 720,
              backgroundColor: i % 2 === 0 ? '#12492A' : '#165532',
            },
          })
        )
      ),
      // Crisp vector pitch markings (touchline, halfway line, center circle, penalty boxes)
      h(
        'svg',
        {
          width: 1280,
          height: 720,
          viewBox: '0 0 1280 720',
          fill: 'none',
          style: { position: 'absolute', top: 0, left: 0 },
        },
        h('rect', { x: 56, y: 98, width: 1168, height: 566, stroke: 'rgba(255,255,255,0.45)', strokeWidth: 3 }),
        h('line', { x1: 640, y1: 98, x2: 640, y2: 664, stroke: 'rgba(255,255,255,0.45)', strokeWidth: 3 }),
        h('circle', { cx: 640, cy: 381, r: 92, stroke: 'rgba(255,255,255,0.45)', strokeWidth: 3 }),
        h('circle', { cx: 640, cy: 381, r: 5, fill: 'rgba(255,255,255,0.65)' }),
        h('rect', { x: 56, y: 215, width: 170, height: 332, stroke: 'rgba(255,255,255,0.45)', strokeWidth: 3 }),
        h('rect', { x: 56, y: 295, width: 64, height: 172, stroke: 'rgba(255,255,255,0.45)', strokeWidth: 3 }),
        h('rect', { x: 1054, y: 215, width: 170, height: 332, stroke: 'rgba(255,255,255,0.45)', strokeWidth: 3 }),
        h('rect', { x: 1160, y: 295, width: 64, height: 172, stroke: 'rgba(255,255,255,0.45)', strokeWidth: 3 }),
        // Subtle broadcast camera vignette top strip
        h('rect', { x: 0, y: 0, width: 1280, height: 84, fill: 'rgba(9, 11, 14, 0.72)' })
      ),
      // Broadcast Scoreboard HUD (top-left)
      h(
        'div',
        {
          style: {
            position: 'absolute',
            top: 22,
            left: 36,
            display: 'flex',
            alignItems: 'center',
            backgroundColor: '#121417',
            border: '1px solid #303642',
            borderRadius: 6,
            overflow: 'hidden',
            height: 44,
          },
        },
        h(
          'div',
          {
            style: {
              backgroundColor: '#E5484D',
              color: '#FFFFFF',
              fontSize: 13,
              fontWeight: 700,
              paddingLeft: 12,
              paddingRight: 12,
              height: 44,
              display: 'flex',
              alignItems: 'center',
              fontFamily: 'IBM Plex Mono',
            },
          },
          'LIVE'
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              paddingLeft: 16,
              paddingRight: 16,
              fontSize: 18,
              fontWeight: 700,
              color: '#F1F3F5',
            },
          },
          h('span', null, 'TRK'),
          h(
            'span',
            {
              style: {
                fontFamily: 'IBM Plex Mono',
                backgroundColor: '#1E222A',
                paddingLeft: 10,
                paddingRight: 10,
                paddingTop: 2,
                paddingBottom: 2,
                borderRadius: 4,
              },
            },
            '2 - 1'
          ),
          h('span', null, 'ESP')
        ),
        h(
          'div',
          {
            style: {
              borderLeft: '1px solid #262A32',
              paddingLeft: 14,
              paddingRight: 16,
              fontFamily: 'IBM Plex Mono',
              fontSize: 16,
              fontWeight: 600,
              color: '#A2AAB6',
            },
          },
          '87:42'
        )
      ),
      // Broadcast Channel Bug (top-right)
      h(
        'div',
        {
          style: {
            position: 'absolute',
            top: 22,
            right: 36,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            backgroundColor: 'rgba(18, 20, 23, 0.92)',
            border: '1px solid #303642',
            borderRadius: 6,
            paddingLeft: 14,
            paddingRight: 14,
            height: 40,
            fontSize: 14,
            fontWeight: 700,
            color: '#F1F3F5',
          },
        },
        h('span', null, 'SPORTS 1'),
        h(
          'span',
          {
            style: {
              fontFamily: 'IBM Plex Mono',
              fontSize: 12,
              color: '#A2AAB6',
              borderLeft: '1px solid #2E3440',
              paddingLeft: 10,
            },
          },
          '1080p50'
        )
      )
    ),
    {
      width: 1280,
      height: 720,
      fonts: [
        { name: 'IBM Plex Sans', data: sansMed, weight: 500, style: 'normal' },
        { name: 'IBM Plex Sans', data: sansBold, weight: 700, style: 'normal' },
        { name: 'IBM Plex Mono', data: monoBold, weight: 600, style: 'normal' },
      ],
    }
  );

  const pitchPath = join(WORK_DIR, 'pitch.png');
  writeFileSync(pitchPath, new Resvg(backdropSvg, { fitTo: { mode: 'width', value: 1280 } }).render().asPng());

  // Render crisp perfectly circular ball + player sprite PNGs using SVG circles
  const mkDot = async (color, ring, size) => {
    const r = size / 2 - 2;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="${color}" stroke="${ring}" stroke-width="2.5"/></svg>`;
    return new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
  };

  const ballPath = join(WORK_DIR, 'ball.png');
  const redPath = join(WORK_DIR, 'red.png');
  const bluePath = join(WORK_DIR, 'blue.png');
  writeFileSync(ballPath, await mkDot('#FFFFFF', '#111317', 18));
  writeFileSync(redPath, await mkDot('#E5484D', '#FFFFFF', 26));
  writeFileSync(bluePath, await mkDot('#3B82F6', '#FFFFFF', 26));

  console.log('[demo] Encoding realistic 1280x720 25fps live sports HLS stream via FFmpeg...');
  const filterComplex = [
    `[0:v][2:v]overlay=x='480+250*sin(t*0.7+0.3)':y='340+125*cos(t*0.95)'[v1]`,
    `[v1][3:v]overlay=x='740+210*cos(t*0.65)':y='380+115*sin(t*0.85+0.5)'[v2]`,
    `[v2][1:v]overlay=x='610+290*sin(t*0.85)':y='365+140*cos(t*1.15)'[vout]`,
  ].join(';');

  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-loop',
      '1',
      '-i',
      pitchPath,
      '-loop',
      '1',
      '-i',
      ballPath,
      '-loop',
      '1',
      '-i',
      redPath,
      '-loop',
      '1',
      '-i',
      bluePath,
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:sample_rate=44100:duration=22',
      '-filter_complex',
      filterComplex,
      '-map',
      '[vout]',
      '-map',
      '4:a',
      '-t',
      '22',
      '-r',
      '25',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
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
      '-b:v',
      '2200k',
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
      join(MEDIA_DIR, 'seg_%03d.ts'),
      join(MEDIA_DIR, 'index.m3u8'),
    ],
    { stdio: 'inherit' }
  );
}

function listen(server, host) {
  return new Promise((res, rej) => {
    server.once('error', rej);
    server.listen(0, host, () => {
      const a = server.address();
      res(typeof a === 'object' && a ? a.port : 0);
    });
  });
}

async function startShowcaseServer() {
  const hlsMinPath = resolve(ROOT, 'node_modules/hls.js/dist/hls.min.js');
  let siteOrigin = '';
  let apiOrigin = '';
  let cdnOrigin = '';

  const BEARER = 'Bearer wp-live-session-token-999';
  const SESS = 'sess-trt1-live-123';
  const COOKIE = 'wp_session=active_live_42';

  const cdn = createServer((req, res) => {
    const url = req.url || '/';
    if (req.headers.origin) {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Range, Accept');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (url.startsWith('/hls/')) {
      const f = join(MEDIA_DIR, url.replace('/hls/', '').split('?')[0]);
      if (existsSync(f)) {
        res.writeHead(200, { 'Content-Type': 'video/mp2t' });
        res.end(readFileSync(f));
        return;
      }
    }
    res.writeHead(404);
    res.end();
  });

  const startedAt = Date.now();
  const SEGMENT_COUNT = 10; // seg_000.ts .. seg_009.ts (each 2.0s)

  const api = createServer((req, res) => {
    const url = req.url || '/';
    const origin = String(req.headers.origin || '');
    if (origin === siteOrigin) {
      res.setHeader('Access-Control-Allow-Origin', siteOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Stream-Session');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (url.startsWith('/live/master.m3u8')) {
      // True sliding live HLS window (5 x 2s segments advancing every 2s — never runs dry or stalls!)
      const elapsedSec = Math.floor((Date.now() - startedAt) / 2000);
      const windowSize = 6;
      const baseSeq = 100 + elapsedSec;
      const lines = [
        '#EXTM3U',
        '#EXT-X-VERSION:3',
        '#EXT-X-TARGETDURATION:2',
        `#EXT-X-MEDIA-SEQUENCE:${baseSeq}`,
      ];
      for (let i = 0; i < windowSize; i++) {
        const seq = baseSeq + i;
        const fileIdx = seq % SEGMENT_COUNT;
        if (fileIdx === 0 && i > 0) lines.push('#EXT-X-DISCONTINUITY');
        lines.push('#EXTINF:2.000,');
        lines.push(`${cdnOrigin}/hls/seg_${String(fileIdx).padStart(3, '0')}.ts?seq=${seq}`);
      }
      res.writeHead(200, {
        'Content-Type': 'application/vnd.apple.mpegurl',
        'Cache-Control': 'no-store',
      });
      res.end(lines.join('\n') + '\n');
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const site = createServer((req, res) => {
    const url = req.url || '/';
    if (url === '/hls.min.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript' });
      res.end(readFileSync(hlsMinPath));
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Set-Cookie': `${COOKIE}; Path=/; SameSite=Lax`,
    });
    res.end(`<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <title>Sports 1 HD — Canlı Maç Yayını</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #0B0C0E;
      color: #F1F3F5;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    .topbar {
      height: 52px;
      padding: 0 28px;
      background: #121417;
      border-bottom: 1px solid #262A32;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 14px;
    }
    .brand { font-weight: 700; letter-spacing: -0.02em; display: flex; align-items: center; gap: 10px; }
    .live-pill { background: #E5484D; color: #fff; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 4px; }
    .meta { color: #9AA2AE; font-size: 13px; }
    .wrap {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 28px;
      gap: 16px;
    }
    .video-js {
      position: relative;
      width: 960px;
      height: 540px;
      background: #000;
      border: 1px solid #262A32;
      border-radius: 8px;
      overflow: hidden;
    }
    .video-js video { width: 100%; height: 100%; object-fit: cover; display: block; }
    .vjs-control-bar {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      height: 48px;
      background: linear-gradient(to top, rgba(9, 11, 14, 0.94), rgba(9, 11, 14, 0.55));
      display: flex;
      align-items: center;
      padding: 0 14px;
      gap: 8px;
    }
    .vjs-control-bar > button:not([data-watchparty-control]) {
      color: #F1F3F5;
      background: transparent;
      border: none;
      cursor: pointer;
      width: 36px;
      height: 36px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 6px;
    }
    .vjs-control-bar > button:not([data-watchparty-control]):hover { background: rgba(255,255,255,0.1); }
    .vjs-live-tag {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 600;
      color: #F1F3F5;
      margin-left: 4px;
    }
    .vjs-live-dot { width: 7px; height: 7px; border-radius: 99px; background: #E5484D; }
    .vjs-spacer { flex: 1; }
    .caption-bar {
      width: 960px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      color: #9AA2AE;
      font-size: 13px;
    }
  </style>
  <script src="/hls.min.js"></script>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <span>Sports Portal</span>
      <span class="live-pill">CANLI</span>
    </div>
    <div class="meta">TRK vs ESP · Canlı Yayın Akışı</div>
  </header>
  <main class="wrap">
    <div class="video-js">
      <video id="match-video" muted playsinline></video>
      <div class="vjs-control-bar">
        <button class="vjs-play-control" aria-label="Duraklat">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
        </button>
        <button class="vjs-mute-control" aria-label="Ses">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
        </button>
        <span class="vjs-live-tag"><span class="vjs-live-dot"></span>CANLI</span>
        <div class="vjs-spacer"></div>
        <button class="vjs-fullscreen-control" aria-label="Tam ekran">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>
        </button>
      </div>
    </div>
    <div class="caption-bar">
      <span>Sports 1 HD · 1080p Web Player</span>
      <span>WatchParty eklentisi kontrol çubuğunda aktif</span>
    </div>
  </main>
  <script>
    const video = document.getElementById('match-video');
    const hls = new Hls({
      xhrSetup(xhr, reqUrl) {
        xhr.withCredentials = true;
        if (reqUrl.startsWith('${apiOrigin}')) {
          xhr.setRequestHeader('Authorization', '${BEARER}');
          xhr.setRequestHeader('X-Stream-Session', '${SESS}');
        }
      }
    });
    hls.attachMedia(video);
    hls.loadSource('${apiOrigin}/live/master.m3u8');
    hls.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}));
  </script>
</body>
</html>`);
  });

  const [sPort, aPort, cPort] = await Promise.all([
    listen(site, 'localhost'),
    listen(api, 'localhost'),
    listen(cdn, '127.0.0.1'),
  ]);
  siteOrigin = `http://localhost:${sPort}`;
  apiOrigin = `http://localhost:${aPort}`;
  cdnOrigin = `http://127.0.0.1:${cPort}`;

  return {
    siteOrigin,
    close: () =>
      Promise.all([
        new Promise((r) => site.close(r)),
        new Promise((r) => api.close(r)),
        new Promise((r) => cdn.close(r)),
      ]),
  };
}

async function framePopupScreenshot(rawPngBuffer, popupHeight, outPath) {
  const b64 = `data:image/png;base64,${rawPngBuffer.toString('base64')}`;
  const sans = readFileSync(
    resolve(ROOT, 'node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-500-normal.woff')
  );
  const mono = readFileSync(
    resolve(ROOT, 'node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff')
  );

  const frameHeight = popupHeight + 108;
  const svg = await satori(
    {
      type: 'div',
      props: {
        style: {
          width: 720,
          height: frameHeight,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#0B0C0E',
          border: '1px solid #262A32',
          fontFamily: 'IBM Plex Sans',
        },
        children: [
          {
            type: 'div',
            props: {
              style: {
                display: 'flex',
                border: '1px solid #363C47',
                borderRadius: 10,
                overflow: 'hidden',
                boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
              },
              children: {
                type: 'img',
                props: { src: b64, width: 396, height: popupHeight },
              },
            },
          },
          {
            type: 'div',
            props: {
              style: {
                marginTop: 18,
                fontFamily: 'IBM Plex Mono',
                fontSize: 12,
                color: '#8D95A2',
              },
              children: 'WatchParty Toolbar Popup · 396px · Stream Detection & Latency Presets',
            },
          },
        ],
      },
    },
    {
      width: 720,
      height: frameHeight,
      fonts: [
        { name: 'IBM Plex Sans', data: sans, weight: 500, style: 'normal' },
        { name: 'IBM Plex Mono', data: mono, weight: 400, style: 'normal' },
      ],
    }
  );
  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 720 } });
  writeFileSync(outPath, resvg.render().asPng());
}

async function run() {
  await generateSportsBroadcastHls();
  const server = await startShowcaseServer();

  const userDataDir = join(WORK_DIR, 'chrome-profile');
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: false,
    viewport: { width: 1280, height: 760 },
    args: [
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`,
      '--autoplay-policy=no-user-gesture-required',
      '--no-first-run',
      '--no-default-browser-check',
    ],
  });

  try {
    const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const extensionId = new URL(sw.url()).hostname;

    const sitePage = await context.newPage();
    await sitePage.goto(server.siteOrigin, { waitUntil: 'domcontentloaded' });

    const wpBtn = sitePage.locator('.vjs-control-bar button[data-watchparty-control="bar"]');
    await wpBtn.waitFor({ state: 'visible', timeout: 15_000 });
    await sitePage.waitForFunction(() => {
      const v = document.querySelector('video');
      return Boolean(v && v.readyState >= 3 && v.currentTime > 0.6);
    });

    // Capture framed popup screenshot trimmed tightly to actual rendered height
    const popupPage = await context.newPage();
    await popupPage.setViewportSize({ width: 396, height: 520 });
    await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
    await popupPage.getByText('localhost').first().waitFor({ state: 'visible', timeout: 10_000 });
    const popupHeight = await popupPage.evaluate(() => Math.ceil(document.querySelector('#root')?.getBoundingClientRect().height || 420));
    const rawPopup = await popupPage.screenshot({ clip: { x: 0, y: 0, width: 396, height: popupHeight } });
    await framePopupScreenshot(rawPopup, popupHeight, resolve(OUT_DIR, 'screenshot-popup.png'));
    console.log(`[demo] Captured docs/assets/screenshot-popup.png (396x${popupHeight})`);
    await popupPage.close();

    // Bring sitePage back and capture clean GIF frames + in-page screenshot
    await sitePage.bringToFront();
    let frameIdx = 0;
    const snap = async (page, repeat = 1) => {
      const buf = await page.screenshot({ type: 'png' });
      for (let i = 0; i < repeat; i++) {
        writeFileSync(join(FRAMES_DIR, `frame_${String(frameIdx++).padStart(4, '0')}.png`), buf);
      }
    };

    // Phase 1 of GIF: Site playing live match (1.0s = 8 frames @ 8fps)
    for (let i = 0; i < 8; i++) {
      await snap(sitePage);
      await sitePage.waitForTimeout(125);
    }

    // Hover WatchParty button inside control bar -> tooltip appears!
    await wpBtn.hover();
    await sitePage.waitForTimeout(220);
    await sitePage.screenshot({ path: resolve(OUT_DIR, 'screenshot-inpage.png') });
    console.log('[demo] Captured docs/assets/screenshot-inpage.png');

    // Phase 2 of GIF: Hovering WatchParty button with tooltip visible (1.5s = 12 frames)
    for (let i = 0; i < 12; i++) {
      await snap(sitePage);
      await sitePage.waitForTimeout(125);
    }

    // Click injected WatchParty button -> opens new WatchParty player tab!
    const [playerPage] = await Promise.all([context.waitForEvent('page'), wpBtn.click()]);
    await playerPage.setViewportSize({ width: 1280, height: 760 });
    await playerPage.waitForLoadState('domcontentloaded');
    await playerPage.waitForFunction(
      () => {
        const v = document.querySelector('video');
        return Boolean(v && v.readyState >= 3 && v.videoWidth > 0 && v.currentTime > 0.5);
      },
      undefined,
      { timeout: 20_000 }
    );

    // Wait a tiny beat for uPlot to start plotting, then record live playback + growing oscilloscope trace!
    const stage = playerPage.locator('media-controller');
    await stage.hover();

    // Phase 3 of GIF: WatchParty Broadcast Player actively playing & uPlot oscilloscope drawing (3.5s = 28 frames)
    for (let i = 0; i < 28; i++) {
      if (i % 8 === 0) await stage.hover();
      await snap(playerPage);
      await playerPage.waitForTimeout(140);
    }

    // Capture crisp full HD screenshot of WatchParty Player with populated uPlot trace & media-chrome controls!
    await stage.hover();
    await playerPage.waitForTimeout(120);
    await playerPage.screenshot({ path: resolve(OUT_DIR, 'screenshot-player.png') });
    console.log('[demo] Captured docs/assets/screenshot-player.png');

    // Phase 4 of GIF: Switch to Auth/Network Inspector tab (2.5s = 20 frames)
    await playerPage.getByRole('tab', { name: 'Auth' }).click();
    await playerPage.waitForTimeout(220);
    await stage.hover();
    await playerPage.screenshot({ path: resolve(OUT_DIR, 'screenshot-auth.png') });
    console.log('[demo] Captured docs/assets/screenshot-auth.png');

    for (let i = 0; i < 18; i++) {
      await snap(playerPage);
      await playerPage.waitForTimeout(130);
    }

    // Switch back to Canlı tab for clean loop end (1.2s = 10 frames)
    await playerPage.getByRole('tab', { name: 'Canlı' }).click();
    await stage.hover();
    for (let i = 0; i < 10; i++) {
      await snap(playerPage);
      await playerPage.waitForTimeout(125);
    }

    await playerPage.close();
    await sitePage.close();

    // Encode razor-sharp two-pass FFmpeg GIF (palettegen=stats_mode=diff + paletteuse)
    const gifOut = resolve(OUT_DIR, 'watchparty-demo.gif');
    const palettePath = join(WORK_DIR, 'palette.png');
    console.log(`[demo] Encoding ${frameIdx} real browser frames into two-pass FFmpeg GIF...`);

    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-framerate',
        '8',
        '-i',
        join(FRAMES_DIR, 'frame_%04d.png'),
        '-vf',
        'scale=960:-1:flags=lanczos,palettegen=max_colors=192:stats_mode=diff',
        palettePath,
      ],
      { stdio: 'inherit' }
    );

    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-framerate',
        '8',
        '-i',
        join(FRAMES_DIR, 'frame_%04d.png'),
        '-i',
        palettePath,
        '-lavfi',
        'scale=960:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=sierra2_4a:diff_mode=rectangle',
        '-loop',
        '0',
        gifOut,
      ],
      { stdio: 'inherit' }
    );

    const gifBytes = readFileSync(gifOut).length;
    console.log(`[demo] Generated ${gifOut} (${(gifBytes / 1024).toFixed(1)} KB)`);
  } finally {
    await context.close();
    await server.close();
    rmSync(WORK_DIR, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('[demo] Failed:', err);
  process.exit(1);
});
