import type { PlayerSession, WatchPartySettings } from '../../shared/types';
import {
  EMPTY_TELEMETRY, getForwardBuffer, getSeekableBounds, getVideoQualityStats,
  type EngineCallbacks, type PlaybackEngine, type PlaybackTelemetry,
} from './types';

export abstract class BaseEngine implements PlaybackEngine {
  protected video!: HTMLVideoElement;
  protected callbacks!: EngineCallbacks;
  protected settings!: WatchPartySettings;
  protected readonly lifetime = new AbortController();
  private timer?: number;
  private lastStall?: number;
  private suggested = false;
  private waiting = false;
  private started = false;
  private failed = false;

  load(video: HTMLVideoElement, session: PlayerSession, settings: WatchPartySettings, callbacks: EngineCallbacks) {
    this.video = video;
    this.settings = settings;
    this.callbacks = callbacks;
    video.volume = settings.volume;
    video.muted = settings.muted;
    callbacks.onState('connecting');
    const options = { signal: this.lifetime.signal };
    video.addEventListener('playing', () => {
      this.started = true;
      this.waiting = false;
      if (!this.failed) callbacks.onState('playing');
    }, options);
    const paused = () => {
      this.waiting = false;
      if (!this.failed) callbacks.onState('paused');
    };
    video.addEventListener('pause', paused, options);
    video.addEventListener('ended', paused, options);
    video.addEventListener('waiting', () => this.stall(), options);
    video.addEventListener('canplay', () => {
      if (video.paused) paused();
    }, options);
    video.addEventListener('error', () => this.mediaError(), options);
    this.attach(session, session.stream.finalUrl || session.stream.url);

    let lastTime = video.currentTime;
    let lastFrames = video.getVideoPlaybackQuality?.().totalVideoFrames ?? 0;
    let fps: number | null = null;
    video.addEventListener('seeked', () => {
      lastTime = video.currentTime;
      lastFrames = video.getVideoPlaybackQuality?.().totalVideoFrames ?? 0;
    }, options);
    this.timer = window.setInterval(() => {
      if (this.failed || !video.readyState) return;
      const stats = getVideoQualityStats(video);
      const now = video.currentTime;
      if (stats.totalFrames != null && now - lastTime >= 1) {
        const frames = stats.totalFrames - lastFrames;
        fps = frames > 0 ? frames / (now - lastTime) : null;
        lastTime = now;
        lastFrames = stats.totalFrames;
      }
      const sample = {
        ...EMPTY_TELEMETRY, ...stats, fps, buffer: getForwardBuffer(video), ...this.measure(),
      };
      if (!sample.isLive || sample.latency == null || !Number.isFinite(sample.latency)) sample.latency = null;
      else sample.latency = Math.max(0, sample.latency);
      callbacks.onTelemetry(sample);
    }, 250);
  }

  protected abstract attach(session: PlayerSession, url: string): void;
  protected abstract measure(): Partial<PlaybackTelemetry>;
  protected abstract detach(): void;

  protected autoplay() {
    if (!this.settings.autoPlay || this.lifetime.signal.aborted) return;
    void this.video.play().catch((error: DOMException) => {
      if (this.lifetime.signal.aborted || this.failed || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') this.callbacks.onAutoplayBlocked();
      else this.mediaError();
    });
  }

  protected stall() {
    if (this.failed || this.video.paused || this.video.seeking || this.waiting) return;
    this.waiting = true;
    this.callbacks.onState('buffering');
    if (!this.started || this.suggested || this.settings.latencyPreset !== 'ultra') return;
    const now = performance.now();
    if (this.lastStall !== undefined && now - this.lastStall <= 60_000) {
      this.suggested = true;
      this.callbacks.onStallSuggestion();
    }
    this.lastStall = now;
  }

  protected mediaError() {
    this.fail(this.video.error ? `Media ${this.video.error.code}` : '');
  }

  protected fail(code: string) {
    if (this.lifetime.signal.aborted || this.failed) return;
    this.failed = true;
    clearInterval(this.timer);
    this.callbacks.onState('error', code);
  }

  seekToLive() {
    const bounds = getSeekableBounds(this.video);
    if (bounds) this.video.currentTime = Math.max(bounds.start, bounds.end - 0.25);
  }

  setQuality(_id: string) {}
  setAudio(_id: string) {}
  setSubtitle(_id: string) {}

  destroy() {
    if (this.lifetime.signal.aborted) return;
    this.lifetime.abort();
    clearInterval(this.timer);
    // A dynamic import may finish after the React effect has been cancelled.
    if (!this.video) return;
    this.detach();
    this.video.pause();
    this.video.removeAttribute('src');
    this.video.removeAttribute('crossorigin');
    this.video.load();
  }
}
