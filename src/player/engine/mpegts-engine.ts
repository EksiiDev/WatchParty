import mpegts from 'mpegts.js';
import type { PlayerSession } from '../../shared/types';
import { BaseEngine } from './base-engine';
import { getScopedHeadersForHost } from './request-helpers';

export class MpegtsEngine extends BaseEngine {
  private player?: ReturnType<typeof mpegts.createPlayer>;
  private target = 0.6;
  private bitrate: number | null = null;

  protected attach({ stream, primaryMediaHost }: PlayerSession, url: string) {
    if (!mpegts.isSupported()) return this.fail('MSE');
    const ctx = stream.requestContext;
    if (ctx.method === 'POST') return this.fail('MPEG-TS / POST');
    const headers = getScopedHeadersForHost(ctx, new URL(url).hostname, primaryMediaHost);
    this.target = { ultra: 0.6, balanced: 1.5, stable: 3 }[this.settings.latencyPreset];
    const player = this.player = mpegts.createPlayer({
      type: /\.flv$/i.test(new URL(url).pathname) || stream.mimeType === 'video/x-flv' ? 'flv' : 'mpegts',
      url, isLive: true, withCredentials: ctx.credentialsMode === 'include',
    }, {
      headers: Object.fromEntries(headers.map(({ name, value }) => [name, value])),
      enableWorker: false, enableStashBuffer: this.settings.latencyPreset !== 'ultra',
      liveBufferLatencyChasing: true, liveBufferLatencyMaxLatency: this.target + 2,
      liveBufferLatencyMinRemain: this.target, autoCleanupSourceBuffer: true, lazyLoad: false,
    });
    player.on(mpegts.Events.ERROR, (type: string) => this.fail(type));
    player.on(mpegts.Events.MEDIA_INFO, (info: { videoDataRate?: number }) => {
      if (info.videoDataRate) this.bitrate = info.videoDataRate * 1000;
    });
    player.attachMediaElement(this.video);
    player.load();
    this.autoplay();
  }

  private edge() {
    const { buffered } = this.video;
    if (!buffered.length) return null;
    const last = buffered.length - 1;
    return { start: buffered.start(last), end: buffered.end(last) };
  }

  override seekToLive() {
    const edge = this.edge();
    if (edge) this.video.currentTime = Math.max(edge.start, edge.end - this.target);
  }

  protected measure() {
    const edge = this.edge();
    return {
      isLive: true, latency: edge ? edge.end - this.video.currentTime : null,
      targetLatency: this.target, bitrate: this.bitrate, workerActive: false,
    };
  }

  protected detach() {
    this.player?.destroy();
    this.player = undefined;
  }
}
