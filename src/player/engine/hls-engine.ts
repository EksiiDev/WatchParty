import Hls, { ErrorDetails, ErrorTypes, Events } from 'hls.js';
import type { PlayerSession } from '../../shared/types';
import { BaseEngine } from './base-engine';
import { createWatchPartyHlsLoader } from './hls-loader';
import { buildHlsConfig } from './presets';
import { qualityLabel } from './types';

export class HlsEngine extends BaseEngine {
  private hls!: Hls;
  private retry?: number;
  private networkRetries = 0;
  private mediaRetries = 0;
  private isLive: boolean | null = null;
  private buffered = false;
  private fragmentBitrate: number | null = null;

  protected attach({ stream, primaryMediaHost }: PlayerSession, url: string) {
    if (!Hls.isSupported()) return this.fail('HLS / MSE');
    const loader = createWatchPartyHlsLoader(
      stream.requestContext, url, primaryMediaHost, this.callbacks.onDiscoverHost,
    );
    const { latencyPreset } = this.settings;
    const hls = this.hls = new Hls({
      ...buildHlsConfig(latencyPreset), loader, pLoader: loader, fLoader: loader,
    });
    hls.on(Events.MANIFEST_PARSED, () => {
      this.tracks();
      this.autoplay();
    });
    hls.on(Events.LEVEL_LOADED, (_, { details }) => {
      this.isLive = details.live;
      if (!details.live) return;
      const floor = details.partTarget
        ? Math.max(details.partHoldBack, 3 * details.partTarget)
        : Math.max(details.holdBack, 1.4 * details.targetduration);
      const config = buildHlsConfig(latencyPreset, floor);
      hls.config.liveSyncDuration = config.liveSyncDuration;
      hls.config.liveMaxLatencyDuration = config.liveMaxLatencyDuration;
    });
    hls.on(Events.FRAG_BUFFERED, (_, { frag }) => {
      this.buffered = true;
      if (frag.type === 'main' && frag.bitrate) this.fragmentBitrate = frag.bitrate;
    });
    this.video.addEventListener('resize', this.tracks, { signal: this.lifetime.signal });
    hls.on(Events.LEVEL_SWITCHED, this.tracks);
    hls.on(Events.AUDIO_TRACKS_UPDATED, this.tracks);
    hls.on(Events.AUDIO_TRACK_SWITCHED, this.tracks);
    hls.on(Events.SUBTITLE_TRACKS_UPDATED, this.tracks);
    hls.on(Events.SUBTITLE_TRACK_SWITCH, this.tracks);
    hls.on(Events.ERROR, (_, error) => {
      if (error.details === ErrorDetails.BUFFER_STALLED_ERROR) this.stall();
      if (!error.fatal || this.lifetime.signal.aborted) return;
      if (error.type === ErrorTypes.MEDIA_ERROR) return this.mediaError();
      if (error.type === ErrorTypes.NETWORK_ERROR && this.networkRetries < 2) {
        if (this.retry !== undefined) return;
        this.callbacks.onState('recovering');
        this.retry = window.setTimeout(() => {
          this.retry = undefined;
          if (hls.levels.length) hls.startLoad();
          else hls.loadSource(url);
        }, 750 * 2 ** this.networkRetries++);
        return;
      }
      this.fail(error.details);
    });
    hls.loadSource(url);
    hls.attachMedia(this.video);
  }

  protected override mediaError() {
    if (this.mediaRetries >= 2) return this.fail('HLS / Media');
    this.callbacks.onState('recovering');
    if (this.mediaRetries++ === 1) this.hls.swapAudioCodec();
    this.hls.recoverMediaError();
  }

  private tracks = () => {
    const hls = this.hls;
    this.callbacks.onTracks({
      qualities: hls.levels.map((level, i) => {
        const height = level.height || (hls.levels.length === 1 ? this.video.videoHeight : 0);
        const bitrate = level.bitrate;
        return {
          id: String(i), label: qualityLabel(height, bitrate, String(i + 1)), height, bitrate,
          selected: hls.manualLevel === i,
        };
      }),
      audioTracks: hls.audioTracks.map((track, i) => ({
        id: String(i), label: track.name || track.lang || String(i + 1), selected: hls.audioTrack === i,
      })),
      subtitleTracks: hls.subtitleTracks.map((track, i) => ({
        id: String(i), label: track.name || track.lang || String(i + 1),
        selected: hls.subtitleDisplay && hls.subtitleTrack === i,
      })),
    });
  };

  override setQuality(id: string) {
    this.hls.currentLevel = id === 'auto' ? -1 : Number(id);
    this.tracks();
  }

  override setAudio(id: string) {
    this.hls.audioTrack = Number(id);
    this.tracks();
  }

  override setSubtitle(id: string) {
    this.hls.subtitleDisplay = id !== 'off';
    this.hls.subtitleTrack = id === 'off' ? -1 : Number(id);
    this.tracks();
  }

  override seekToLive() {
    const position = this.hls.liveSyncPosition;
    if (position != null && Number.isFinite(position)) this.video.currentTime = position;
    else super.seekToLive();
  }

  protected measure() {
    const hls = this.hls;
    const level = hls.levels[hls.currentLevel];
    return {
      isLive: this.isLive,
      latency: this.isLive ? hls.latency : null,
      targetLatency: this.isLive ? hls.targetLatency : null,
      bitrate: level?.bitrate || this.fragmentBitrate,
      ...(level?.frameRate && { fps: level.frameRate }),
      workerActive: this.buffered ? hls.config.enableWorker && typeof Worker !== 'undefined' : null,
    };
  }

  protected detach() {
    clearTimeout(this.retry);
    this.hls?.destroy();
  }
}
