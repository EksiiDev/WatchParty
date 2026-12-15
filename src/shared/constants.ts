export const HOOK_CHANNEL = 'WATCHPARTY_NET_EVENT_V1';
export const EXTENSION_VERSION = '1.0.0';
export const AUTHOR_HANDLE = 'EksiiDev';
export const AUTHOR_GITHUB_URL = 'https://github.com/EksiiDev';

export const BADGE_COLOR = '#E5484D';
export const STREAM_TTL_MS = 30 * 60_000;
export const LAUNCH_TTL_MS = 2 * 60_000;
export const CLEANUP_ALARM = 'wp-expire-streams';
export const MAX_STREAMS_PER_TAB = 32;
export const MAX_HOSTS = 32;
export const MAX_URL_LENGTH = 2048;

export const DEFAULT_SETTINGS = {
  language: 'tr',
  latencyPreset: 'ultra',
  autoPlay: true,
  showInPageButton: true,
  enableStatsSidebar: true,
  volume: 1,
  muted: false,
} as const;
