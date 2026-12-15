import { describe, expect, it } from 'vitest';
import { buildDashSettings, buildHlsConfig } from '../../src/player/engine/presets';

describe('low-latency engine presets', () => {
  it('never mixes liveSyncDuration and liveSyncDurationCount in hls.js config', () => {
    for (const preset of ['ultra', 'balanced', 'stable'] as const) {
      const cfg = buildHlsConfig(preset, 1.5);
      expect(cfg.liveSyncDuration).toBeGreaterThanOrEqual(1.5);
      expect(cfg.liveMaxLatencyDuration).toBeGreaterThan(cfg.liveSyncDuration!);
      expect(cfg.liveSyncDurationCount).toBeUndefined();
      expect(cfg.liveMaxLatencyDurationCount).toBeUndefined();
      expect(cfg.lowLatencyMode).toBe(true);
    }
  });

  it('respects minimumSafeDelay floor for ordinary segmented HLS', () => {
    const cfg = buildHlsConfig('ultra', 4.2);
    expect(cfg.liveSyncDuration).toBe(4.2);
    expect(cfg.liveMaxLatencyDuration).toBeGreaterThanOrEqual(7.2);
  });

  it('uses valid dash.js v5 liveDelay and liveCatchup API without legacy lowLatencyEnabled', () => {
    const settings = buildDashSettings('ultra', 2.0);
    expect(settings.streaming.delay.liveDelay).toBe(2.0);
    expect(settings.streaming.liveCatchup.enabled).toBe(true);
    expect(settings.streaming.liveCatchup.playbackRate.max).toBeGreaterThan(0);
    expect(settings.streaming.liveCatchup.playbackRate.min).toBeLessThan(0);
    expect('lowLatencyEnabled' in settings.streaming).toBe(false);
  });
});
