import type { HlsConfig } from 'hls.js';
import type { MediaPlayerSettingClass } from 'dashjs';
import type { LatencyPreset } from '../../shared/types';

export const HLS_PRESETS = {
  ultra:    { delay: 1.2, margin: 3, rate: 1.10, buffer: 8 },
  balanced: { delay: 3.5, margin: 5, rate: 1.06, buffer: 16 },
  stable:   { delay: 7,   margin: 8, rate: 1.03, buffer: 30 },
};

export const DASH_PRESETS = {
  ultra:    { delay: 1.5, drift: 3, rate: 0.10, buffer: 8 },
  balanced: { delay: 4,   drift: 5, rate: 0.06, buffer: 16 },
  stable:   { delay: 8,   drift: 8, rate: 0.03, buffer: 30 },
};

export function getWorkerPath() {
  const path = 'vendor/hls.worker.js';
  return globalThis.chrome?.runtime?.getURL?.(path) ?? path;
}

export function buildHlsConfig(preset: LatencyPreset, minimumSafeDelay = 0): Partial<HlsConfig> {
  const { delay, margin, rate, buffer } = HLS_PRESETS[preset];
  const liveSyncDuration = Math.max(delay, minimumSafeDelay);
  return {
    enableWorker: true, workerPath: getWorkerPath(), lowLatencyMode: true,
    liveSyncDuration, liveMaxLatencyDuration: liveSyncDuration + margin,
    maxLiveSyncPlaybackRate: rate, maxBufferLength: buffer, backBufferLength: 30,
  };
}

export function buildDashSettings(preset: LatencyPreset, minimumSafeDelay = 0) {
  const { delay, drift, rate, buffer } = DASH_PRESETS[preset];
  return {
    debug: { logLevel: 0 },
    streaming: {
      delay: { liveDelay: Math.max(delay, minimumSafeDelay), useSuggestedPresentationDelay: false },
      liveCatchup: { enabled: true, maxDrift: drift, playbackRate: { min: -rate, max: rate } },
      buffer: { bufferTimeDefault: buffer, bufferTimeAtTopQuality: buffer, bufferToKeep: 30 },
      lastBitrateCachingInfo: { enabled: false },
      lastMediaSettingsCachingInfo: { enabled: false },
    },
  } satisfies MediaPlayerSettingClass;
}
