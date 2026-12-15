import Hls, { LoaderContextType, type LoaderConfiguration } from 'hls.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWatchPartyHlsLoader } from '../../src/player/engine/hls-loader';
import { buildHlsConfig } from '../../src/player/engine/presets';
import { decodeCapturedPayload, getScopedHeadersForHost } from '../../src/player/engine/request-helpers';
import { EMPTY_TELEMETRY, getForwardBuffer, getSeekableBounds } from '../../src/player/engine/types';
import { getPlayer } from '../../src/player/store/player-store';
import { buildManualPayload } from '../../src/shared/messages';
import type { StreamRequestContext } from '../../src/shared/types';

const manifest = 'https://media.example/live';
const ctx: StreamRequestContext = {
  method: 'POST', credentialsMode: 'omit', payload: buildManualPayload('{"quality":"auto"}'),
  headers: [{ name: 'Accept', value: 'application/vnd.apple.mpegurl' },
    { name: 'Cookie', value: 'blocked' }, { name: 'Bad', value: 'one\r\ntwo' }],
  hostProfiles: {
    'edge.example': {
      host: 'edge.example', hasCookie: false, hasAuth: false, updatedAt: 0,
      customHeaders: [{ name: 'X-Quality', value: '720' }, { name: 'Origin', value: 'ignored' }],
    },
  },
};
const config: LoaderConfiguration = {
  loadPolicy: { maxTimeToFirstByteMs: 100, maxLoadTimeMs: 500, timeoutRetry: null, errorRetry: null },
  timeout: 500, maxRetry: 0, retryDelay: 0, maxRetryDelay: 0,
};

function startLoader() {
  const Loader = createWatchPartyHlsLoader(ctx, manifest, 'media.example', vi.fn());
  const loader = new Loader(Hls.DefaultConfig);
  const callbacks = { onSuccess: vi.fn(), onError: vi.fn(), onTimeout: vi.fn(), onAbort: vi.fn() };
  loader.load({ type: LoaderContextType.LEVEL, url: manifest + '?_HLS_msn=22', responseType: 'text' }, config, callbacks);
  return { loader, callbacks };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  getPlayer().resetPlayback();
});

describe('player requests', () => {
  it('returns only safe headers belonging to the exact destination', () => {
    expect(getScopedHeadersForHost(ctx, 'media.example', 'media.example')).toEqual([ctx.headers[0]]);
    expect(getScopedHeadersForHost(ctx, 'edge.example', 'media.example')).toEqual([{ name: 'X-Quality', value: '720' }]);
    expect(getScopedHeadersForHost(ctx, 'sub.media.example', 'media.example')).toEqual([]);
  });

  it('decodes binary bodies without a UTF-8 round trip and preserves text', () => {
    const data = decodeCapturedPayload({ kind: 'base64', value: 'AP+A', byteLength: 3, contentType: '' });
    expect(Array.from(new Uint8Array(data as ArrayBuffer))).toEqual([0, 255, 128]);
    expect(decodeCapturedPayload(ctx.payload)).toBe(ctx.payload?.value);
    expect(decodeCapturedPayload()).toBeUndefined();
  });

  it('uses the bundled worker in the extension', () => {
    const getURL = vi.fn((path: string) => 'chrome-extension://fixture/' + path);
    vi.stubGlobal('chrome', { runtime: { getURL } });
    expect(buildHlsConfig('balanced')).toMatchObject({
      enableWorker: true, workerPath: 'chrome-extension://fixture/vendor/hls.worker.js',
    });
  });

  it('POSTs the canonical playlist and measures response bytes, including non-ASCII text', async () => {
    const text = '#EXTM3U\n#yayın';
    const fetch = vi.fn().mockResolvedValue(new Response(text, { headers: { Age: '4' } }));
    vi.stubGlobal('fetch', fetch);
    const { callbacks, loader } = startLoader();
    await vi.waitFor(() => expect(callbacks.onSuccess).toHaveBeenCalledOnce());
    expect(fetch).toHaveBeenCalledWith(manifest + '?_HLS_msn=22', expect.objectContaining({
      method: 'POST', credentials: 'omit', body: ctx.payload?.value,
    }));
    expect(fetch.mock.calls[0]![1].headers.get('Content-Type')).toBe('application/json');
    expect(loader.stats.loaded).toBe(new TextEncoder().encode(text).length);
    expect(loader.getCacheAge()).toBe(4);
    loader.destroy();
  });

  it('settles a timeout only once and cancels a destroyed request silently', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockImplementation(() => new Promise(() => {}));
    vi.stubGlobal('fetch', fetch);
    const first = startLoader();
    const second = startLoader();
    await vi.advanceTimersByTimeAsync(1);
    second.loader.destroy();
    await vi.advanceTimersByTimeAsync(1000);
    expect(first.callbacks.onTimeout).toHaveBeenCalledOnce();
    expect(first.callbacks.onError).not.toHaveBeenCalled();
    expect(second.callbacks.onTimeout).not.toHaveBeenCalled();
    expect(second.callbacks.onAbort).not.toHaveBeenCalled();
    expect(fetch.mock.calls.every(([, options]) => options.signal.aborted)).toBe(true);
    first.loader.destroy();
  });

  it('routes HTTP failures to the error callback without parsing them as playlists', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 404 })));
    const { callbacks, loader } = startLoader();
    await vi.waitFor(() => expect(callbacks.onError).toHaveBeenCalledOnce());
    expect(callbacks.onError.mock.calls[0]![0].code).toBe(404);
    expect(callbacks.onSuccess).not.toHaveBeenCalled();
    loader.destroy();
  });
});

describe('playback telemetry', () => {
  it('does not add future buffered ranges across a gap', () => {
    const video = document.createElement('video');
    const ranges = { length: 2, start: (i: number) => i ? 10 : 3, end: (i: number) => i ? 12 : 7 };
    Object.defineProperties(video, { buffered: { value: ranges }, seekable: { value: ranges } });
    video.currentTime = 5;
    expect(getForwardBuffer(video)).toBe(2);
    video.currentTime = 8;
    expect(getForwardBuffer(video)).toBe(0);
    expect(getSeekableBounds(video)).toEqual({ start: 3, end: 12 });
  });

  it('keeps 120 aligned samples, preserves missing latency and resets on source change', () => {
    for (let i = 0; i <= 120; i++) getPlayer().sample({ ...EMPTY_TELEMETRY, buffer: i, latency: i || null });
    getPlayer().sample(EMPTY_TELEMETRY);
    const { timestamps, latencies, buffers } = getPlayer().telemetrySeries;
    expect(timestamps).toHaveLength(120);
    expect(latencies).toHaveLength(120);
    expect(buffers).toHaveLength(120);
    expect(buffers[0]).toBe(2);
    expect(latencies.at(-1)).toBeNull();
    getPlayer().resetPlayback();
    expect(getPlayer().telemetrySeries.timestamps).toEqual([]);
  });
});
