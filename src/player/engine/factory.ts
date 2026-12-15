import type { StreamProtocol } from '../../shared/types';
import type { PlaybackEngine } from './types';

export async function createPlaybackEngine(protocol: StreamProtocol): Promise<PlaybackEngine> {
  switch (protocol) {
    case 'hls': return new (await import('./hls-engine')).HlsEngine();
    case 'dash': return new (await import('./dash-engine')).DashEngine();
    case 'mpegts': return new (await import('./mpegts-engine')).MpegtsEngine();
    default: return new (await import('./native-engine')).NativeEngine();
  }
}
