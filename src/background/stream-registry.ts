import { MAX_HOSTS, MAX_STREAMS_PER_TAB, STREAM_TTL_MS } from '../shared/constants';
import {
  canonicalStreamKey,
  classifyStreamCandidate,
  normalizeMimeType,
} from '../shared/media-types';
import {
  isSensitiveHeaderName,
  shouldCaptureRequestHeader,
  validHttpUrl,
} from '../shared/redaction';
import type {
  HostHeaderProfile,
  RequestHeader,
  StreamCandidate,
  StreamObservation,
  StreamRequestContext,
} from '../shared/types';

const STORAGE_PREFIX = 'wp.streams.v2.';

type Frame = { frameId: number; documentId?: string };

interface TabState {
  streams: StreamCandidate[];
  profiles: (HostHeaderProfile & Frame)[];
}

function sameDocument(a: Frame, b: Frame): boolean {
  if (a.frameId !== b.frameId) return false;
  if (a.documentId && b.documentId) return a.documentId === b.documentId;
  return true;
}

function rank(a: StreamCandidate, b: StreamCandidate): number {
  const protoRank = (p: StreamCandidate['protocol']) =>
    p === 'hls' || p === 'dash' ? 3 : p === 'mpegts' ? 2 : p === 'direct' ? 1 : 0;
  const pDiff = protoRank(b.protocol) - protoRank(a.protocol);
  if (pDiff !== 0) return pDiff;
  if (a.isMaster !== b.isMaster) return a.isMaster ? -1 : 1;
  const cDiff = b.confidence - a.confidence;
  if (Math.abs(cDiff) >= 8) return cDiff;
  return b.lastSeenAt - a.lastSeenAt;
}

function extractOrigin(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const o = new URL(raw).origin;
    return o === 'null' ? undefined : o;
  } catch {
    return undefined;
  }
}

function mergeHeaders(base: readonly RequestHeader[], incoming: readonly RequestHeader[]): RequestHeader[] {
  const map = new Map<string, RequestHeader>();
  for (const h of base) map.set(h.name.toLowerCase(), h);
  for (const h of incoming) {
    if (h.value !== '') map.set(h.name.toLowerCase(), h);
  }
  return Array.from(map.values());
}

function findHeader(headers: readonly RequestHeader[] | undefined, nameLower: string): string | undefined {
  return headers?.find((h) => h.name.toLowerCase() === nameLower)?.value;
}

export class StreamRegistry {
  private readonly tabs = new Map<number, TabState>();

  private state(tabId: number): TabState {
    let state = this.tabs.get(tabId);
    if (!state) {
      state = { streams: [], profiles: [] };
      this.tabs.set(tabId, state);
    }
    return state;
  }

  hasTab(tabId: number): boolean {
    return this.tabs.has(tabId);
  }

  get tabIds(): number[] {
    return Array.from(this.tabs.keys());
  }

  /**
   * Records per-host request headers (Referer, Origin, User-Agent, Authorization, custom X-*)
   * strictly isolated per hostname so manifest-only auth headers never leak to separate segment CDNs.
   */
  recordHostHeaders(
    tabId: number,
    rawUrl: string,
    headers: readonly RequestHeader[],
    frameId = 0,
    documentId?: string,
    initiator?: string
  ): boolean {
    if (tabId < 0) return false;
    const address = validHttpUrl(rawUrl);
    if (!address) return false;
    const host = new URL(address).hostname.toLowerCase();
    const state = this.state(tabId);
    const frame: Frame = { frameId, documentId };
    const idx = state.profiles.findIndex((p) => p.host === host && sameDocument(p, frame));
    const prev = idx >= 0 ? state.profiles[idx] : undefined;

    let referer = prev?.referer;
    let origin = prev?.origin;
    let userAgent = prev?.userAgent;
    let hasCookie = prev?.hasCookie ?? false;
    let hasAuth = prev?.hasAuth ?? false;
    const incomingCustom: RequestHeader[] = [];

    for (const h of headers) {
      const lower = h.name.trim().toLowerCase();
      if (!lower) continue;
      if (lower === 'referer') referer = h.value || referer;
      else if (lower === 'origin') origin = h.value || origin;
      else if (lower === 'user-agent') userAgent = h.value || userAgent;
      else if (lower === 'cookie') hasCookie = hasCookie || Boolean(h.value);
      else if (shouldCaptureRequestHeader(h.name)) {
        if (lower === 'authorization' || isSensitiveHeaderName(lower)) hasAuth = true;
        incomingCustom.push({ name: h.name, value: h.value });
      }
    }

    if (!origin && initiator) {
      origin = extractOrigin(initiator) ?? origin;
    }

    const customHeaders = mergeHeaders(prev?.customHeaders ?? [], incomingCustom);
    const profile: HostHeaderProfile & Frame = {
      ...frame,
      host,
      referer,
      origin,
      userAgent,
      customHeaders,
      hasCookie,
      hasAuth: hasAuth || customHeaders.some((h) => isSensitiveHeaderName(h.name)),
      updatedAt: Date.now(),
    };

    if (idx >= 0) state.profiles.splice(idx, 1);
    state.profiles.unshift(profile);
    state.profiles.splice(MAX_HOSTS);
    return true;
  }

  observeStream(input: StreamObservation): StreamCandidate | undefined {
    const address = validHttpUrl(input.finalUrl || input.url);
    if (!address) return undefined;

    const { tabId, frameId, documentId, captureSource } = input;
    const rawHeaders = input.headers ?? [];
    const now = Date.now();
    const key = canonicalStreamKey(address);

    const existingList = this.tabs.get(tabId)?.streams;
    const idx =
      existingList?.findIndex(
        (s) =>
          sameDocument(s, input) &&
          canonicalStreamKey(s.finalUrl || s.url) === key &&
          now - s.lastSeenAt < STREAM_TTL_MS
      ) ?? -1;
    const prev = idx >= 0 ? existingList?.[idx] : undefined;

    const mimeType = normalizeMimeType(input.mimeType) || prev?.mimeType;
    const classification = classifyStreamCandidate(address, mimeType, input.statusCode);
    if (!classification.eligible) return undefined;

    const state = this.state(tabId);
    const host = new URL(address).hostname.toLowerCase();

    // Update host header profile for this stream's own host
    const hostHeadersForRecord: RequestHeader[] = [...rawHeaders];
    if (input.referer) hostHeadersForRecord.push({ name: 'Referer', value: input.referer });
    if (input.origin) hostHeadersForRecord.push({ name: 'Origin', value: input.origin });
    if (input.userAgent) hostHeadersForRecord.push({ name: 'User-Agent', value: input.userAgent });
    if (input.hasCookie) hostHeadersForRecord.push({ name: 'Cookie', value: 'present' });
    this.recordHostHeaders(tabId, address, hostHeadersForRecord, frameId, documentId, input.pageUrl);

    const incomingCustom = rawHeaders.filter((h) => {
      const l = h.name.toLowerCase();
      return (
        l !== 'referer' &&
        l !== 'origin' &&
        l !== 'user-agent' &&
        l !== 'cookie' &&
        shouldCaptureRequestHeader(h.name)
      );
    });
    const mergedHeaders = mergeHeaders(prev?.requestContext.headers ?? [], incomingCustom);

    const payload = input.payload ?? prev?.requestContext.payload;
    const method =
      input.payload && input.method
        ? input.method.toUpperCase()
        : prev?.requestContext.method === 'POST'
          ? 'POST'
          : (input.method ?? prev?.requestContext.method ?? 'GET').toUpperCase();

    const referer =
      input.referer ??
      findHeader(rawHeaders, 'referer') ??
      prev?.requestContext.referer ??
      (input.pageUrl && /^https?:\/\//.test(input.pageUrl) ? input.pageUrl : undefined);
    const origin =
      input.origin ??
      findHeader(rawHeaders, 'origin') ??
      prev?.requestContext.origin ??
      extractOrigin(input.pageUrl);
    const userAgent =
      input.userAgent ?? findHeader(rawHeaders, 'user-agent') ?? prev?.requestContext.userAgent;

    const requestContext: StreamRequestContext = {
      method,
      referer,
      origin,
      userAgent,
      headers: mergedHeaders,
      payload,
      credentialsMode: 'include',
      hostProfiles: {},
    };

    const stream: StreamCandidate = {
      ...classification,
      confidence: Math.max(classification.confidence, prev?.confidence ?? 0),
      isMaster: classification.isMaster || (prev?.isMaster ?? false),
      isLive: classification.isLive || (prev?.isLive ?? false),
      id: prev?.id ?? crypto.randomUUID(),
      tabId,
      frameId,
      documentId: documentId ?? prev?.documentId,
      url: prev?.url ?? validHttpUrl(input.url) ?? address,
      finalUrl: address,
      mediaHost: host,
      pageUrl: input.pageUrl ?? prev?.pageUrl ?? referer,
      pageTitle: input.pageTitle?.trim().slice(0, 180) || prev?.pageTitle,
      mimeType,
      statusCode: input.statusCode ?? prev?.statusCode,
      captureSources: Array.from(new Set([...(prev?.captureSources ?? []), captureSource])),
      firstSeenAt: prev?.firstSeenAt ?? now,
      lastSeenAt: now,
      hasAuthHeaders: mergedHeaders.some((h) => isSensitiveHeaderName(h.name)),
      hasPayload: Boolean(payload),
      hasRefererOrOrigin: Boolean(referer || origin),
      requestContext,
    };

    if (idx >= 0) state.streams.splice(idx, 1);
    state.streams.unshift(stream);
    state.streams.sort(rank).splice(MAX_STREAMS_PER_TAB);

    return this.hydrateProfiles(stream, state);
  }

  private hydrateProfiles(stream: StreamCandidate, state: TabState): StreamCandidate {
    const now = Date.now();
    const profiles = state.profiles.filter(
      (p) => sameDocument(p, stream) && now - p.updatedAt < STREAM_TTL_MS
    );
    const hostProfiles: Record<string, HostHeaderProfile> = {};
    for (const p of profiles) {
      hostProfiles[p.host] = {
        host: p.host,
        referer: p.referer,
        origin: p.origin,
        userAgent: p.userAgent,
        customHeaders: p.customHeaders,
        hasCookie: p.hasCookie,
        hasAuth: p.hasAuth,
        updatedAt: p.updatedAt,
      };
    }

    const primary = hostProfiles[stream.mediaHost];
    const headers = mergeHeaders(primary?.customHeaders ?? [], stream.requestContext.headers);
    const referer = stream.requestContext.referer ?? primary?.referer;
    const origin = stream.requestContext.origin ?? primary?.origin;
    const userAgent = stream.requestContext.userAgent ?? primary?.userAgent;

    const requestContext: StreamRequestContext = {
      ...stream.requestContext,
      referer,
      origin,
      userAgent,
      headers,
      hostProfiles,
    };

    return {
      ...stream,
      hasAuthHeaders:
        headers.some((h) => isSensitiveHeaderName(h.name)) ||
        Object.values(hostProfiles).some((p) => p.hasAuth),
      hasPayload: Boolean(requestContext.payload),
      hasRefererOrOrigin: Boolean(referer || origin),
      requestContext,
    };
  }

  getStreamsForTab(tabId: number): StreamCandidate[] {
    const state = this.tabs.get(tabId);
    if (!state) return [];
    const now = Date.now();
    return state.streams
      .filter((s) => now - s.lastSeenAt < STREAM_TTL_MS)
      .map((s) => this.hydrateProfiles(s, state));
  }

  selectBestStream(tabId: number, frameId?: number, fallbackSrc?: string): StreamCandidate | undefined {
    const streams = this.getStreamsForTab(tabId);
    if (!streams.length) return undefined;
    if (fallbackSrc && /^https?:\/\//.test(fallbackSrc)) {
      const exact = streams.find((s) => s.url === fallbackSrc || s.finalUrl === fallbackSrc);
      if (exact) return exact;
    }
    if (typeof frameId === 'number' && frameId >= 0) {
      const sameFrame = streams.find((s) => s.frameId === frameId);
      if (sameFrame) return sameFrame;
    }
    return streams[0];
  }

  updateTabPageMetadata(tabId: number, pageUrl?: string, pageTitle?: string): void {
    const state = this.tabs.get(tabId);
    if (!state) return;
    for (const s of state.streams) {
      if (pageUrl && !s.pageUrl) s.pageUrl = pageUrl;
      if (pageTitle && !s.pageTitle) s.pageTitle = pageTitle.trim().slice(0, 180);
    }
  }

  clearTab(tabId: number, frameId = 0): void {
    const state = this.tabs.get(tabId);
    if (!state) return;
    if (frameId === 0) {
      this.tabs.delete(tabId);
      return;
    }
    state.streams = state.streams.filter((s) => s.frameId !== frameId);
    state.profiles = state.profiles.filter((p) => p.frameId !== frameId);
    if (!state.streams.length && !state.profiles.length) this.tabs.delete(tabId);
  }

  expire(now = Date.now()): number[] {
    const changed: number[] = [];
    for (const [tabId, state] of this.tabs) {
      const before = state.streams.length + state.profiles.length;
      state.streams = state.streams.filter((s) => now - s.lastSeenAt < STREAM_TTL_MS);
      state.profiles = state.profiles.filter((p) => now - p.updatedAt < STREAM_TTL_MS);
      if (before !== state.streams.length + state.profiles.length) changed.push(tabId);
      if (!state.streams.length && !state.profiles.length) this.tabs.delete(tabId);
    }
    return changed;
  }

  restore(entries: Record<string, unknown>): void {
    for (const [key, state] of Object.entries(entries)) {
      if (!key.startsWith(STORAGE_PREFIX)) continue;
      const tabId = Number(key.slice(STORAGE_PREFIX.length));
      if (Number.isInteger(tabId) && state && typeof state === 'object') {
        this.tabs.set(tabId, state as TabState);
      }
    }
  }

  async persist(tabId: number): Promise<void> {
    const key = STORAGE_PREFIX + tabId;
    const state = this.tabs.get(tabId);
    if (!state?.streams.length) {
      await chrome.storage.session.remove(key).catch(() => {});
      return;
    }
    await chrome.storage.session.set({ [key]: state }).catch(() => {});
  }
}
