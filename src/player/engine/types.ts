import type { PlayerSession, WatchPartySettings } from '../../shared/types';

export type EngineState = 'idle' | 'connecting' | 'playing' | 'paused' | 'buffering' | 'recovering' | 'error';

export interface MediaTrack {
  id: string;
  label: string;
  selected: boolean;
}

export interface QualityTrack extends MediaTrack {
  height: number;
  bitrate: number;
}

export interface Tracks {
  qualities: QualityTrack[];
  audioTracks: MediaTrack[];
  subtitleTracks: MediaTrack[];
}

export interface PlaybackTelemetry {
  isLive: boolean | null;
  latency: number | null;
  targetLatency: number | null;
  buffer: number;
  width: number;
  height: number;
  bitrate: number | null;
  fps: number | null;
  droppedFrames: number | null;
  totalFrames: number | null;
  workerActive: boolean | null;
}

export const EMPTY_TELEMETRY: PlaybackTelemetry = {
  isLive: null, latency: null, targetLatency: null, buffer: 0, width: 0, height: 0,
  bitrate: null, fps: null, droppedFrames: null, totalFrames: null, workerActive: null,
};

export interface EngineCallbacks {
  onState(state: EngineState, message?: string): void;
  onTelemetry(data: PlaybackTelemetry): void;
  onTracks(tracks: Tracks): void;
  onAutoplayBlocked(): void;
  onStallSuggestion(): void;
  onDiscoverHost(host: string): Promise<void>;
}

export interface PlaybackEngine {
  load(video: HTMLVideoElement, session: PlayerSession, settings: WatchPartySettings, callbacks: EngineCallbacks): void;
  seekToLive(): void;
  setQuality(id: string): void;
  setAudio(id: string): void;
  setSubtitle(id: string): void;
  destroy(): void;
}

export function getForwardBuffer(video: HTMLVideoElement): number {
  const { buffered, currentTime } = video;
  for (let i = 0; i < buffered.length; i++) {
    if (buffered.start(i) <= currentTime && buffered.end(i) >= currentTime) {
      return buffered.end(i) - currentTime;
    }
  }
  return 0;
}

export function getVideoQualityStats(video: HTMLVideoElement) {
  const quality = video.getVideoPlaybackQuality?.();
  return {
    width: video.videoWidth, height: video.videoHeight,
    droppedFrames: quality?.droppedVideoFrames ?? null,
    totalFrames: quality?.totalVideoFrames ?? null,
  };
}

export function getSeekableBounds(video: HTMLVideoElement) {
  const { seekable } = video;
  if (!seekable.length) return null;
  const start = seekable.start(0);
  const end = seekable.end(seekable.length - 1);
  return Number.isFinite(start) && Number.isFinite(end) && end > start ? { start, end } : null;
}

export function qualityLabel(height: number, bitrate: number, id: string) {
  return [height && `${height}p`, bitrate && `${Math.round(bitrate / 1000)} kb/s`].filter(Boolean).join(' / ') || id;
}
