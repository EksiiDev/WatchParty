import { describe, expect, it } from 'vitest';
import {
  canonicalStreamKey,
  classifyStreamCandidate,
  isAdOrTelemetryUrl,
  isInterestingMediaUrlForHook,
  isLikelySegmentUrl,
} from '../../src/shared/media-types';

describe('media-types classification', () => {
  it('detects HLS master playlists by extension and MIME', () => {
    const res = classifyStreamCandidate(
      'https://cdn.example.com/live/trt1/master.m3u8?token=abc',
      'application/vnd.apple.mpegurl; charset=utf-8',
      200
    );
    expect(res.eligible).toBe(true);
    expect(res.protocol).toBe('hls');
    expect(res.isMaster).toBe(true);
    expect(res.isLive).toBe(true);
    expect(res.confidence).toBeGreaterThanOrEqual(90);
  });

  it('detects extensionless HLS/DASH manifests via Content-Type header', () => {
    const hls = classifyStreamCandidate(
      'https://api.tabii.example/v1/stream/channel-1',
      'application/vnd.apple.mpegurl',
      200
    );
    expect(hls.eligible).toBe(true);
    expect(hls.protocol).toBe('hls');

    const dash = classifyStreamCandidate(
      'https://api.example.com/v1/live-feed',
      'application/dash+xml',
      200
    );
    expect(dash.eligible).toBe(true);
    expect(dash.protocol).toBe('dash');
  });

  it('rejects HTML error responses even if URL ends with .m3u8', () => {
    const res = classifyStreamCandidate(
      'https://cdn.example.com/live/master.m3u8',
      'text/html; charset=utf-8',
      200
    );
    expect(res.eligible).toBe(false);
  });

  it('rejects HTTP 403/404 responses', () => {
    const res = classifyStreamCandidate(
      'https://cdn.example.com/live/master.m3u8',
      'application/vnd.apple.mpegurl',
      403
    );
    expect(res.eligible).toBe(false);
  });

  it('rejects media fragments (.ts, .m4s) and ad hosts', () => {
    expect(isLikelySegmentUrl('https://cdn.example.com/live/seg_00012.ts')).toBe(true);
    expect(isLikelySegmentUrl('https://cdn.example.com/live/chunk_10.m4s')).toBe(true);
    expect(isAdOrTelemetryUrl('https://pubads.g.doubleclick.net/gampad/live.m3u8')).toBe(true);

    const adCls = classifyStreamCandidate(
      'https://pubads.g.doubleclick.net/gampad/live.m3u8',
      'application/vnd.apple.mpegurl',
      200
    );
    expect(adCls.eligible).toBe(false);
  });

  it('scores master playlists higher than child rendition playlists', () => {
    const master = classifyStreamCandidate('https://cdn.example.com/live/master.m3u8');
    const child = classifyStreamCandidate('https://cdn.example.com/live/chunklist_1080p.m3u8');
    expect(master.isMaster).toBe(true);
    expect(child.isMaster).toBe(false);
    expect(master.confidence).toBeGreaterThan(child.confidence);
  });

  it('canonicalizes LL-HLS blocking reload params without stripping stream IDs', () => {
    const a = canonicalStreamKey('https://cdn.example.com/live/index.m3u8?ch=trt1&_hls_msn=40&_hls_part=2');
    const b = canonicalStreamKey('https://cdn.example.com/live/index.m3u8?ch=trt1&_hls_msn=41&_hls_part=0');
    expect(a).toBe(b);
    expect(a).toContain('ch=trt1');
  });

  it('pre-filters interesting URLs cleanly for MAIN hook', () => {
    expect(isInterestingMediaUrlForHook('https://api.example.com/live/master.m3u8')).toBe(true);
    expect(isInterestingMediaUrlForHook('https://api.example.com/api/manifest')).toBe(true);
    expect(isInterestingMediaUrlForHook('https://cdn.example.com/chunk_01.ts')).toBe(false);
    expect(isInterestingMediaUrlForHook('https://cdn.example.com/assets/logo.png')).toBe(false);
  });
});
