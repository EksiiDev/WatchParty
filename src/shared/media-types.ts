import type { StreamClassification, StreamProtocol } from './types';

const reloadParams = /^(?:_hls_(?:msn|part|skip)|_t|cb|rnd)$/i;
const adHost = /(?:^|\.)(?:doubleclick|googlesyndication|googleadservices|google-analytics|googletagmanager|imasdk|adservice|adsystem|ads|adserver|adnxs|scorecardresearch|segment|analytics|telemetry|hotjar|sentry|moatads)(?:\.|$)/i;
const excludedMime = /^(?:image\/|font\/|text\/(?:html|css|javascript|json)|application\/(?:xhtml\+xml|javascript|pdf|(?:[\w.-]+\+)?json|(?:x-)?font|vnd\.ms-fontobject))/i;
const excludedAsset = /\.(?:jpe?g|webp|avif|gif|png|svg|ico|woff2?|ttf|otf|eot|html?|css|js|json|map)$/i;
const mimeProtocols: Record<string, StreamProtocol> = {
  'application/vnd.apple.mpegurl': 'hls',
  'application/x-mpegurl': 'hls',
  'audio/mpegurl': 'hls',
  'audio/x-mpegurl': 'hls',
  'application/dash+xml': 'dash',
  'video/x-flv': 'mpegts',
  'video/mp4': 'direct',
  'video/webm': 'direct',
};

function parseWebUrl(raw: string): URL | undefined {
  try {
    const url = new URL(raw);
    if (/^https?:$/.test(url.protocol)) return url;
  } catch { /* Malformed or relative input. */ }
}

export function normalizeMimeType(value?: string): string {
  return value?.split(';', 1)[0]?.trim().toLowerCase() ?? '';
}

export function isAdOrTelemetryUrl(raw: string): boolean {
  const url = parseWebUrl(raw);
  return !!url && adHost.test(url.hostname);
}

function continuous(url: URL): boolean {
  return /(?:^|[._/-])(?:live|continuous)(?:[-_]stream)?(?:\.ts)?$/i.test(url.pathname)
    || /[?&](?:continuous|live|isLive)=(?:1|true)(?:&|$)/i.test(url.search);
}

function segment(url: URL): boolean {
  const path = url.pathname;
  if (/\.(?:m4s|m4a|cmfv|cmfa|aac|vtt|srt|key)$/i.test(path)) return true;
  if (/(?:^|[./_-])(?:init|seg(?:ment)?|frag(?:ment)?|chunk|part)[-_.\d][^/]*\.(?:mp4|webm|ts)$/i.test(path)
      || /\/init(?:-stream\d+)?\.mp4$/i.test(path)) return true;
  return /\.ts$/i.test(path) && (/\d+\.ts$/i.test(path) || !continuous(url)
    || /[?&](?:seg(?:ment)?|chunk|part|seq(?:uence)?)=\d+(?:&|$)/i.test(url.search));
}

export function isLikelySegmentUrl(raw: string): boolean {
  const url = parseWebUrl(raw);
  return !!url && segment(url);
}

export function isInterestingMediaUrlForHook(raw: string): boolean {
  const url = parseWebUrl(raw);
  if (!url || adHost.test(url.hostname) || segment(url) || excludedAsset.test(url.pathname)) return false;
  return /\.(?:m3u8?|mpd|flv|ts|mp4|webm)$/i.test(url.pathname)
    || /(?:^|[./_-])(?:manifest|playlist|live|stream|hls|dash)(?:[./_-]|$)/i.test(url.pathname);
}

export function classifyStreamCandidate(
  raw: string,
  mimeType?: string,
  statusCode?: number,
): StreamClassification {
  const rejected: StreamClassification = {
    protocol: 'unknown', eligible: false, confidence: 0, isLive: false, isMaster: false,
  };
  const url = parseWebUrl(raw);
  const mime = normalizeMimeType(mimeType);
  if (!url || adHost.test(url.hostname) || segment(url) || excludedAsset.test(url.pathname)
      || excludedMime.test(mime) || mime === 'video/iso.segment'
      || (statusCode !== undefined && (statusCode < 200 || (statusCode >= 300 && statusCode !== 304)))) {
    return rejected;
  }

  const path = url.pathname;
  let protocol: StreamProtocol = 'unknown';
  if (Object.hasOwn(mimeProtocols, mime)) protocol = mimeProtocols[mime]!;
  else if (/\.m3u8?$/i.test(path)) protocol = 'hls';
  else if (/\.mpd$/i.test(path)) protocol = 'dash';
  else if (/\.flv$/i.test(path) || (continuous(url) && (/\.ts$/i.test(path) || mime === 'video/mp2t'))) protocol = 'mpegts';
  else if (/\.(?:mp4|webm)$/i.test(path)) protocol = 'direct';
  if (protocol === 'unknown') return rejected;

  const name = path.slice(path.lastIndexOf('/') + 1);
  const child = /(?:chunklist|rendition|variant|media[_-]|audio[_-]|\d{3,4}p(?:\D|$)|\d+kbit)/i.test(name);
  const isMaster = protocol === 'dash'
    || (protocol === 'hls' && !child && /(?:^|[._-])(?:master|multivariant|multi)(?:[._-]|$)/i.test(name));
  const isLive = !/(?:^|[./_-])(?:vod|archive|replay)(?:[./_-]|$)/i.test(path)
    && (protocol !== 'direct' || continuous(url));
  const confidence = isMaster ? 98 : protocol === 'hls' ? (child ? 75 : 89)
    : protocol === 'mpegts' ? 68 : 45;
  return { eligible: true, protocol, confidence, isMaster, isLive };
}

export function canonicalStreamKey(raw: string): string {
  const url = parseWebUrl(raw);
  if (!url) return raw;
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (reloadParams.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return url.href;
}

export function protocolLabel(protocol: StreamProtocol): string {
  return { hls: 'HLS', dash: 'DASH', mpegts: 'MPEG-TS', direct: 'Direct', unknown: 'Unknown' }[protocol];
}
