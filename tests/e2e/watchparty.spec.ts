import { chromium, expect, test, type BrowserContext, type Worker } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { startFixtureCluster, type FixtureCluster } from './fixture-server';

const EXTENSION_PATH = resolve(process.cwd(), 'dist');
const SCREENSHOT_DIR = resolve(process.cwd(), 'test-results/screenshots');

let cluster: FixtureCluster;
let context: BrowserContext;
let serviceWorker: Worker;
let extensionId: string;

test.beforeAll(async () => {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  cluster = await startFixtureCluster();

  const userDataDir = join(tmpdir(), `watchparty-e2e-${Date.now()}`);
  context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: process.env.CI === 'true',
    viewport: { width: 1366, height: 860 },
    args: [
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`,
      '--autoplay-policy=no-user-gesture-required',
      '--no-first-run',
      '--no-default-browser-check',
    ],
  });

  serviceWorker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  extensionId = new URL(serviceWorker.url()).hostname;
  expect(extensionId).toBeTruthy();
});

test.afterAll(async () => {
  await context?.close();
  await cluster?.close();
});

test('1. Video.js + Auth/Cookie/Referer/Origin HLS: injects button, opens WatchParty, preserves headers & plays real video', async () => {
  cluster.clearRequests();
  const sitePage = await context.newPage();
  await sitePage.goto(`${cluster.siteOrigin}/videojs-auth.html`, { waitUntil: 'domcontentloaded' });

  // Wait for Video.js page to fetch authenticated HLS manifest & inject WatchParty button
  const wpBtn = sitePage.locator('.vjs-control-bar button[data-watchparty-control="bar"]');
  await expect(wpBtn).toHaveCount(1);
  await expect(wpBtn).toHaveAttribute('aria-label', /Bu yayını kaynağından izle|Watch this stream from source/i);

  // Wait briefly until original video starts playing so all webRequest + hook headers are captured
  await sitePage.waitForFunction(() => {
    const v = document.querySelector('video');
    return Boolean(v && v.readyState >= 2);
  });

  // Clear server request log so we ONLY inspect requests made by the WatchParty player tab!
  cluster.clearRequests();

  // Click injected WatchParty control bar button and capture newly opened player tab
  const [playerPage] = await Promise.all([
    context.waitForEvent('page'),
    wpBtn.click(),
  ]);

  await playerPage.waitForLoadState('domcontentloaded');
  expect(playerPage.url()).toContain(`chrome-extension://${extensionId}/player.html`);
  // Fit both export rows and the chart in the same capture without scrolling.
  await playerPage.setViewportSize({ width: 1366, height: 960 });

  // Verify original site video was paused gently to prevent double audio echo
  const sitePaused = await sitePage.evaluate(() => document.querySelector('video')?.paused);
  expect(sitePaused).toBe(true);

  // Verify WatchParty player actually decodes and advances real video frames!
  await playerPage.waitForFunction(() => {
    const v = document.querySelector('video');
    return Boolean(v && !v.paused && v.readyState >= 3 && v.videoWidth > 0 && v.currentTime > 0.3);
  }, undefined, { timeout: 20_000 });

  const playbackStats = await playerPage.evaluate(() => {
    const v = document.querySelector('video')!;
    return {
      width: v.videoWidth,
      height: v.videoHeight,
      currentTime: v.currentTime,
      readyState: v.readyState,
    };
  });
  expect(playbackStats.width).toBe(640);
  expect(playbackStats.height).toBe(360);
  expect(playbackStats.currentTime).toBeGreaterThan(0.3);

  // Verify EksiiDev GitHub signature & branding are rendered visibly
  await expect(playerPage.locator('a[href="https://github.com/EksiiDev"]').first()).toBeVisible();
  await expect(playerPage.getByText('WatchParty').first()).toBeVisible();

  // Verify server received 200 OK with preserved Authorization, X-Stream-Session, Cookie, Referer, Origin!
  const apiHits = cluster.requests.filter((r) => r.server === 'api' && r.url.includes('/live/master.m3u8'));
  expect(apiHits.length).toBeGreaterThanOrEqual(1);
  expect(apiHits.every((r) => r.statusCode === 200)).toBe(true);
  expect(apiHits[0]!.headers['authorization']).toBe('Bearer wp-test-secret-999');
  expect(apiHits[0]!.headers['x-stream-session']).toBe('sess-abc-123');
  expect(String(apiHits[0]!.headers['cookie'] || '')).toContain('wp_session=valid_cookie_42');
  expect(String(apiHits[0]!.headers['referer'] || '')).toContain(cluster.siteOrigin);
  expect(apiHits[0]!.headers['origin']).toBe(cluster.siteOrigin);

  // Verify CDN segments also received valid Referer and returned 200 OK
  const cdnHits = cluster.requests.filter((r) => r.server === 'cdn' && r.url.includes('/hls/'));
  expect(cdnHits.length).toBeGreaterThanOrEqual(1);
  expect(cdnHits.every((r) => r.statusCode === 200)).toBe(true);

  // Let several 250 ms samples accumulate, then wait for the controls to finish fading in.
  await playerPage.waitForTimeout(1_200);
  await expect(playerPage.locator('figure canvas')).toBeVisible();
  const controller = playerPage.locator('media-controller');
  const controlBar = controller.locator('media-control-bar');
  await controller.hover();
  await expect(controlBar).toBeVisible();
  await expect(controlBar).toHaveCSS('opacity', '1');
  await playerPage.screenshot({ path: join(SCREENSHOT_DIR, 'player-live-hls.png') });

  // Open Auth/Network inspector tab and capture screenshot too
  await playerPage.getByRole('tab', { name: 'Auth' }).click();
  await expect(playerPage.getByText('Bearer ••••••••-999')).toBeVisible();
  await expect(playerPage.getByText(/^X-Stream-Session$/i)).toBeVisible();
  await expect(playerPage.locator('dt').filter({
    hasText: /^(?:Access-Control-Request-(?:Method|Headers)|Accept(?:-Language)?)$/i,
  })).toHaveCount(0);
  await playerPage.screenshot({ path: join(SCREENSHOT_DIR, 'player-auth-inspector.png') });

  // Close player tab and verify MV3 session DNR rules are cleaned up (zero orphans!)
  await playerPage.close();
  await new Promise((r) => setTimeout(r, 600));
  const remainingRules = await serviceWorker.evaluate(async () => {
    const rules = await chrome.declarativeNetRequest.getSessionRules();
    return rules.length;
  });
  expect(remainingRules).toBe(0);

  await sitePage.close();
});

test('2. Turkish Custom Player + Extensionless POST JSON Payload + Isolated Segment CDN', async () => {
  cluster.clearRequests();
  const sitePage = await context.newPage();
  await sitePage.goto(`${cluster.siteOrigin}/post-payload.html`, { waitUntil: 'domcontentloaded' });

  // Verify generic Turkish player control bar adapter injected the WatchParty button
  const wpBtn = sitePage.locator('.tabii-controls button[data-watchparty-control="bar"]');
  await expect(wpBtn).toHaveCount(1);

  await sitePage.waitForFunction(() => {
    const v = document.querySelector('video');
    return Boolean(v && v.readyState >= 2);
  });

  // Also test Popup UI while this page is active!
  const popupPage = await context.newPage();
  await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(popupPage.getByText('WatchParty').first()).toBeVisible();
  await expect(popupPage.locator('a[href="https://github.com/EksiiDev"]')).toBeVisible();
  await popupPage.screenshot({ path: join(SCREENSHOT_DIR, 'popup-ui.png') });
  await popupPage.close();

  await sitePage.bringToFront();
  cluster.clearRequests();

  const [playerPage] = await Promise.all([
    context.waitForEvent('page'),
    wpBtn.click(),
  ]);

  await playerPage.waitForLoadState('domcontentloaded');
  await playerPage.waitForFunction(() => {
    const v = document.querySelector('video');
    return Boolean(v && v.readyState >= 3 && v.videoWidth > 0 && v.currentTime > 0.3);
  }, undefined, { timeout: 20_000 });

  // Verify exact POST method + JSON payload + Authorization hit the API server with 200 OK
  const postHits = cluster.requests.filter((r) => r.server === 'api' && r.url.includes('/api/live-manifest'));
  expect(postHits.length).toBeGreaterThanOrEqual(1);
  expect(postHits[0]!.method).toBe('POST');
  expect(postHits[0]!.statusCode).toBe(200);
  expect(postHits[0]!.headers['authorization']).toBe('Bearer post-token-555');
  expect(JSON.parse(postHits[0]!.body)).toEqual({
    channelId: 'trt1-hd',
    quality: 'auto',
    token: 'payload-xyz-789',
  });

  // Verify separate segment CDN received Referer and NEVER received manifest-only Authorization!
  const isolatedCdnHits = cluster.requests.filter((r) => r.server === 'cdn' && r.url.includes('/hls-isolated/'));
  expect(isolatedCdnHits.length).toBeGreaterThanOrEqual(1);
  expect(isolatedCdnHits.every((r) => r.statusCode === 200)).toBe(true);
  expect(isolatedCdnHits.every((r) => !r.headers['authorization'])).toBe(true);

  await playerPage.close();
  await sitePage.close();
});

test('3. Native <video controls> + DASH .mpd: injects Shadow-DOM pill overlay & plays DASH in WatchParty', async () => {
  cluster.clearRequests();
  const sitePage = await context.newPage();
  await sitePage.goto(`${cluster.siteOrigin}/native-dash.html`, { waitUntil: 'domcontentloaded' });

  // Verify Shadow-DOM overlay fallback attached cleanly
  const overlayHost = sitePage.locator('[data-watchparty-control="overlay"]');
  await expect(overlayHost).toHaveCount(1);

  await sitePage.waitForFunction(() => {
    const v = document.querySelector('video');
    return Boolean(v && v.readyState >= 2);
  });

  const [playerPage] = await Promise.all([
    context.waitForEvent('page'),
    overlayHost.locator('button').click(),
  ]);

  await playerPage.waitForLoadState('domcontentloaded');
  await playerPage.waitForFunction(() => {
    const v = document.querySelector('video');
    return Boolean(v && v.readyState >= 3 && v.videoWidth > 0 && v.currentTime > 0.3);
  }, undefined, { timeout: 20_000 });

  await expect(playerPage.getByText('DASH', { exact: false }).first()).toBeVisible();

  await playerPage.close();
  await sitePage.close();
});

test('Manual DASH uses POST for the MPD and GET for media segments', async () => {
  const page = await context.newPage();
  const url = cluster.cdnOrigin + '/dash/live.mpd';
  const body = JSON.stringify({ channel: 'fixture' });
  try {
    await page.goto(`chrome-extension://${extensionId}/player.html`);
    await page.locator('input[name=url]').fill(url);
    await page.getByRole('combobox', { name: /HTTP/ }).click();
    await page.getByRole('option', { name: 'POST' }).click();
    await page.locator('textarea[name=body]').fill(body);
    const [manifest, segment] = await Promise.all([
      page.waitForRequest(url),
      page.waitForRequest((request) => request.url().includes('/dash/chunk-stream')),
      page.getByRole('button', { name: /Yayını aç|Open stream/ }).click(),
    ]);
    expect(manifest.method()).toBe('POST');
    expect(manifest.postData()).toBe(body);
    expect(manifest.headers()['content-type']).toBe('application/json');
    expect(segment.method()).toBe('GET');
    expect(segment.postData()).toBeNull();
    await expect(page.locator('video')).toHaveJSProperty('videoWidth', 640);
    await expect(page.locator('figure canvas')).toBeVisible();
  } finally {
    await page.close();
  }
});
