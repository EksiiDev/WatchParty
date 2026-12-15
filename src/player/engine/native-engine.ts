import type { PlayerSession } from '../../shared/types';
import { BaseEngine } from './base-engine';
import { getSeekableBounds } from './types';

export class NativeEngine extends BaseEngine {
  protected attach({ stream }: PlayerSession, url: string) {
    if (stream.requestContext.method === 'POST') return this.fail('Direct / POST');
    this.video.crossOrigin = stream.requestContext.credentialsMode === 'include' ? 'use-credentials' : 'anonymous';
    this.video.src = url;
    this.autoplay();
  }

  protected measure() {
    const isLive = this.video.duration === Infinity;
    const bounds = getSeekableBounds(this.video);
    return { isLive, latency: isLive && bounds ? bounds.end - this.video.currentTime : null };
  }

  protected detach() {}
}
