import { describe, expect, it } from 'vitest';
import {
  isFetchSafeHeader,
  redactHeaderValue,
  redactPayloadPreview,
  redactUrlForDisplay,
  shouldCaptureRequestHeader,
} from '../../src/shared/redaction';

describe('redaction and header safety', () => {
  it('drops preflight and generic Accept headers while keeping stream headers', () => {
    const names = [
      'Access-Control-Request-Method', 'access-control-request-headers', 'ACCEPT', 'Accept-Language',
      'Authorization', 'Content-Type', 'X-Stream-Session',
    ];
    expect(names.filter(shouldCaptureRequestHeader)).toEqual([
      'Authorization', 'Content-Type', 'X-Stream-Session',
    ]);
  });

  it('masks Authorization and custom token headers while preserving scheme prefix', () => {
    const bearer = redactHeaderValue('Authorization', 'Bearer eyJhbGciOiJIUzI1NiJ9.secret1234');
    expect(bearer).toMatch(/^Bearer ••••••••1234$/);
    expect(bearer).not.toContain('eyJhbGci');

    const apiKey = redactHeaderValue('X-Api-Key', 'sk-live-secret-9988');
    expect(apiKey).toContain('••••');
    expect(apiKey).not.toContain('sk-live-secret');

    const normal = redactHeaderValue('Accept-Language', 'tr-TR');
    expect(normal).toBe('tr-TR');
  });

  it('redacts sensitive query parameters in display URLs', () => {
    const out = redactUrlForDisplay(
      'https://cdn.example.com/live/master.m3u8?channel=trt1&token=supersecret&hdnts=exp=999'
    );
    expect(out).toContain('channel=trt1');
    expect(out).toContain('token=REDACTED');
    expect(out).toContain('hdnts=REDACTED');
    expect(out).not.toContain('supersecret');
  });

  it('redacts token fields inside JSON POST payload previews', () => {
    const preview = redactPayloadPreview({
      kind: 'json',
      contentType: 'application/json',
      value: JSON.stringify({ channelId: 'trt1', authToken: 'secret-token-xyz', quality: 'hd' }),
      byteLength: 72,
    });
    expect(preview).toContain('trt1');
    expect(preview).not.toContain('secret-token-xyz');
  });

  it('correctly separates fetch-safe headers from browser-forbidden DNR headers', () => {
    expect(isFetchSafeHeader('Authorization')).toBe(true);
    expect(isFetchSafeHeader('X-Stream-Token')).toBe(true);
    expect(isFetchSafeHeader('Referer')).toBe(false);
    expect(isFetchSafeHeader('Origin')).toBe(false);
    expect(isFetchSafeHeader('Cookie')).toBe(false);
    expect(isFetchSafeHeader('User-Agent')).toBe(false);
  });
});
