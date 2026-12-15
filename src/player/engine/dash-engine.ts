import { MediaPlayer, type MediaPlayerClass } from 'dashjs';
import { canonicalStreamKey } from '../../shared/media-types';
import type { PlayerSession } from '../../shared/types';
import { BaseEngine } from './base-engine';
import { buildDashSettings } from './presets';
import { decodeCapturedPayload, getScopedHeadersForHost } from './request-helpers';
import { qualityLabel } from './types';

export class DashEngine extends BaseEngine {
  private player!: MediaPlayerClass;
  private ready = false;
  private quality = 'auto';

  protected attach({ stream, primaryMediaHost }: PlayerSession, url: string) {
    const player = this.player = MediaPlayer().create();
    const ctx = stream.requestContext;
    const manifest = canonicalStreamKey(url);
    const events = MediaPlayer.events;
    player.updateSettings(buildDashSettings(this.settings.latencyPreset));
    // v5.3 uses XHR for MPDs (including POST). FetchLoader is selected internally
    // only for incomplete media segments. There is no streaming.fetchLoader flag.
    player.setXHRWithCredentialsForType('', ctx.credentialsMode === 'include');
    player.addRequestInterceptor(async (request) => {
      const host = new URL(request.url).hostname;
      await this.callbacks.onDiscoverHost(host);
      this.lifetime.signal.throwIfAborted();
      const headers = new Headers(request.headers);
      const post = ctx.method === 'POST' && canonicalStreamKey(request.url) === manifest;
      for (const { name, value } of getScopedHeadersForHost(ctx, host, primaryMediaHost)) {
        if (ctx.method === 'POST' && !post && name.toLowerCase() === 'content-type') continue;
        headers.set(name, value);
      }
      if (post) {
        request.method = 'POST';
        request.body = decodeCapturedPayload(ctx.payload);
        if (ctx.payload?.contentType) headers.set('Content-Type', ctx.payload.contentType);
      }
      request.credentials = ctx.credentialsMode;
      request.headers = Object.fromEntries(headers);
      return request;
    });
    player.on(events.STREAM_INITIALIZED, () => {
      this.ready = true;
      this.tracks();
    });
    player.on(events.TRACK_CHANGE_RENDERED, this.tracks);
    player.on(events.QUALITY_CHANGE_RENDERED, this.tracks);
    player.on(events.TEXT_TRACKS_ADDED, this.tracks);
    player.on(events.PLAYBACK_NOT_ALLOWED, () => this.callbacks.onAutoplayBlocked());
    player.on(events.ERROR, ({ error }) => {
      this.fail(typeof error === 'object' && error && 'code' in error ? `DASH ${error.code}` : 'DASH');
    });
    player.initialize(this.video, url, this.settings.autoPlay);
  }

  private tracks = () => {
    if (!this.ready) return;
    const player = this.player;
    const audio = player.getCurrentTrackFor('audio');
    const text = player.getCurrentTextTrackIndex();
    this.callbacks.onTracks({
      qualities: player.getRepresentationsByType('video').map(({ id, height, bandwidth }) => ({
        id, height, bitrate: bandwidth, label: qualityLabel(height, bandwidth, id),
        selected: this.quality === id,
      })),
      audioTracks: player.getTracksFor('audio').map((track, i) => ({
        id: String(i), label: track.labels?.[0]?.text || track.lang || track.id || String(i + 1),
        selected: !!audio && audio.index === track.index,
      })),
      subtitleTracks: player.getTracksFor('text').map((track, i) => ({
        id: String(i), label: track.labels?.[0]?.text || track.lang || track.id || String(i + 1),
        selected: text === i,
      })),
    });
  };

  override setQuality(id: string) {
    this.quality = id;
    this.player.updateSettings({ streaming: { abr: { autoSwitchBitrate: { video: id === 'auto' } } } });
    if (id !== 'auto') this.player.setRepresentationForTypeById('video', id, true);
    this.tracks();
  }

  override setAudio(id: string) {
    const track = this.player.getTracksFor('audio')[Number(id)];
    if (track) this.player.setCurrentTrack(track);
    this.tracks();
  }

  override setSubtitle(id: string) {
    this.player.setTextTrack(id === 'off' ? -1 : Number(id));
    this.tracks();
  }

  override seekToLive() {
    if (this.ready && this.player.isDynamic()) this.player.seekToOriginalLive();
  }

  protected measure() {
    if (!this.ready) return {};
    const isLive = this.player.isDynamic();
    const video = this.player.getCurrentRepresentationForType('video');
    return {
      isLive, latency: isLive ? this.player.getCurrentLiveLatency() : null,
      targetLatency: isLive ? this.player.getTargetLiveDelay() : null,
      bitrate: video?.bandwidth || null, workerActive: false,
      ...(video?.frameRate && { fps: video.frameRate }),
    };
  }

  protected detach() {
    this.ready = false;
    this.player?.destroy();
  }
}
