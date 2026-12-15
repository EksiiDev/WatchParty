import { describe, expect, it } from 'vitest';
import { StreamRegistry } from '../../src/background/stream-registry';

describe('StreamRegistry', () => {
  it('merges MAIN-world POST payload + Authorization with webRequest Referer + MIME', () => {
    const reg = new StreamRegistry();

    // 1. Page hook catches POST JSON payload + Authorization header
    reg.observeStream({
      tabId: 10,
      frameId: 0,
      url: 'https://api.example.com/stream/live-manifest',
      method: 'POST',
      mimeType: 'application/vnd.apple.mpegurl',
      statusCode: 200,
      pageUrl: 'https://www.site.example/live/trt1',
      pageTitle: 'TRT 1 Canlı',
      headers: [
        { name: 'Authorization', value: 'Bearer secret-token' },
        { name: 'Content-Type', value: 'application/json' },
      ],
      payload: {
        kind: 'json',
        contentType: 'application/json',
        value: '{"channel":"trt1"}',
        byteLength: 18,
      },
      captureSource: 'pageHook',
    });

    // 2. webRequest observes Referer, Origin, and separate segment CDN host headers
    reg.recordHostHeaders(
      10,
      'https://api.example.com/stream/live-manifest',
      [
        { name: 'Referer', value: 'https://www.site.example/live/trt1' },
        { name: 'Origin', value: 'https://www.site.example' },
      ]
    );
    reg.recordHostHeaders(
      10,
      'https://cdn-seg.example.com/seg_001.ts',
      [{ name: 'Referer', value: 'https://www.site.example/live/trt1' }]
    );

    const streams = reg.getStreamsForTab(10);
    expect(streams).toHaveLength(1);
    const s = streams[0]!;
    expect(s.protocol).toBe('hls');
    expect(s.requestContext.method).toBe('POST');
    expect(s.requestContext.payload?.value).toBe('{"channel":"trt1"}');
    expect(s.requestContext.referer).toBe('https://www.site.example/live/trt1');
    expect(s.requestContext.origin).toBe('https://www.site.example');
    expect(s.hasAuthHeaders).toBe(true);
    expect(s.hasPayload).toBe(true);

    // Verify per-host isolation: segment CDN profile must NOT contain manifest Authorization
    const cdnProf = s.requestContext.hostProfiles['cdn-seg.example.com'];
    expect(cdnProf).toBeDefined();
    expect(cdnProf?.referer).toBe('https://www.site.example/live/trt1');
    expect(cdnProf?.hasAuth).toBe(false);
    expect(cdnProf?.customHeaders.some((h) => h.name.toLowerCase() === 'authorization')).toBe(false);
  });

  it('ranks master HLS playlists above child renditions and direct MP4 fallbacks', () => {
    const reg = new StreamRegistry();

    reg.observeStream({
      tabId: 5,
      frameId: 0,
      url: 'https://cdn.example.com/promo.mp4',
      mimeType: 'video/mp4',
      statusCode: 200,
      captureSource: 'webRequest',
    });
    reg.observeStream({
      tabId: 5,
      frameId: 0,
      url: 'https://cdn.example.com/live/chunklist_720p.m3u8',
      mimeType: 'application/vnd.apple.mpegurl',
      statusCode: 200,
      captureSource: 'webRequest',
    });
    reg.observeStream({
      tabId: 5,
      frameId: 0,
      url: 'https://cdn.example.com/live/master.m3u8',
      mimeType: 'application/vnd.apple.mpegurl',
      statusCode: 200,
      captureSource: 'webRequest',
    });

    const list = reg.getStreamsForTab(5);
    expect(list[0]?.url).toContain('master.m3u8');
    expect(list[1]?.url).toContain('chunklist_720p.m3u8');
    expect(list[2]?.url).toContain('promo.mp4');
  });

  it('matches streams by frameId when selecting best candidate', () => {
    const reg = new StreamRegistry();
    reg.observeStream({
      tabId: 7,
      frameId: 0,
      url: 'https://cdn.example.com/bg/preview.m3u8',
      captureSource: 'webRequest',
    });
    reg.observeStream({
      tabId: 7,
      frameId: 42,
      url: 'https://embed.example.com/live/match-master.m3u8',
      captureSource: 'webRequest',
    });

    const picked = reg.selectBestStream(7, 42);
    expect(picked?.url).toContain('match-master.m3u8');
  });
});
