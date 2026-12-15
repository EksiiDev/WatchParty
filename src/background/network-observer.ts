import {
  classifyStreamCandidate,
  isAdOrTelemetryUrl,
  isLikelySegmentUrl,
  normalizeMimeType,
} from '../shared/media-types';
import { shouldCaptureRequestHeader, validHttpUrl } from '../shared/redaction';
import type { RequestHeader, SerializedPayload, StreamObservation } from '../shared/types';

const MAX_PAYLOAD_BYTES = 65_536;
const PENDING_TTL_MS = 20_000;

interface PendingRequest {
  requestId: string;
  tabId: number;
  frameId: number;
  documentId?: string;
  url: string;
  method: string;
  initiator?: string;
  referer?: string;
  origin?: string;
  userAgent?: string;
  headers: RequestHeader[];
  payload?: SerializedPayload;
  hasCookie: boolean;
  createdAt: number;
}

interface NetworkObserverCallbacks {
  observeStream(input: StreamObservation): void;
  recordHostHeaders(
    tabId: number,
    url: string,
    headers: RequestHeader[],
    frameId: number,
    documentId: string | undefined,
    initiator: string | undefined
  ): void;
}

function eligible(details: { tabId: number; initiator?: string; url: string; method: string }): boolean {
  // Preflights can share the manifest URL with the actual stream request.
  if (details.method === 'OPTIONS') return false;
  if (details.tabId < 0) return false;
  if (details.initiator?.startsWith('chrome-extension://')) return false;
  if (isAdOrTelemetryUrl(details.url)) return false;
  return true;
}

export function parseWebRequestBody(
  requestBody?: chrome.webRequest.OnBeforeRequestDetails['requestBody']
): SerializedPayload | undefined {
  if (!requestBody) return undefined;

  if (requestBody.formData) {
    const params = new URLSearchParams();
    for (const [key, values] of Object.entries(requestBody.formData)) {
      if (!Array.isArray(values)) continue;
      for (const v of values) params.append(key, String(v));
    }
    const value = params.toString();
    const byteLength = new TextEncoder().encode(value).byteLength;
    if (byteLength > 0 && byteLength <= MAX_PAYLOAD_BYTES) {
      return {
        kind: 'form',
        contentType: 'application/x-www-form-urlencoded',
        value,
        byteLength,
      };
    }
  }

  if (requestBody.raw && requestBody.raw.length > 0) {
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (const item of requestBody.raw) {
      if (!item.bytes) continue;
      const view = new Uint8Array(item.bytes);
      total += view.byteLength;
      if (total > MAX_PAYLOAD_BYTES) return undefined;
      chunks.push(view);
    }
    if (total === 0) return undefined;
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const text = new TextDecoder('utf-8', { fatal: false }).decode(merged);
    const trimmed = text.trimStart();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        JSON.parse(text);
        return { kind: 'json', contentType: 'application/json', value: text, byteLength: total };
      } catch {
        // treat as plain text
      }
    }
    return { kind: 'text', contentType: 'text/plain', value: text, byteLength: total };
  }

  return undefined;
}

export function registerNetworkObserver(callbacks: NetworkObserverCallbacks): void {
  const api = chrome.webRequest;
  const filter: chrome.webRequest.RequestFilter = {
    urls: ['http://*/*', 'https://*/*'],
    types: ['xmlhttprequest', 'media', 'other', 'sub_frame'],
  };
  const pending = new Map<string, PendingRequest>();

  api.onBeforeRequest.addListener(
    (details): undefined => {
      if (!eligible(details)) return;
      const payload = parseWebRequestBody(details.requestBody);
      const req: PendingRequest = {
        requestId: details.requestId,
        tabId: details.tabId,
        frameId: details.frameId,
        documentId: details.documentId,
        url: details.url,
        method: (details.method || 'GET').toUpperCase(),
        initiator: details.initiator,
        headers: [],
        payload,
        hasCookie: false,
        createdAt: Date.now(),
      };
      pending.set(details.requestId, req);

      if (!isLikelySegmentUrl(details.url) && classifyStreamCandidate(details.url).eligible) {
        callbacks.observeStream({
          tabId: details.tabId,
          frameId: details.frameId,
          documentId: details.documentId,
          url: details.url,
          method: req.method,
          pageUrl: details.initiator,
          payload,
          captureSource: 'webRequest',
        });
      }

      if (pending.size > 400) {
        const now = Date.now();
        for (const [id, item] of pending) {
          if (now - item.createdAt > PENDING_TTL_MS) pending.delete(id);
        }
      }
    },
    filter,
    ['requestBody']
  );

  api.onBeforeSendHeaders.addListener(
    (details): undefined => {
      if (!eligible(details)) return;
      const allHeaders: RequestHeader[] = [];
      let referer: string | undefined;
      let origin: string | undefined;
      let userAgent: string | undefined;
      let hasCookie = false;

      for (const h of details.requestHeaders ?? []) {
        const name = h.name || '';
        const value = h.value ?? '';
        const lower = name.toLowerCase();
        if (!lower) continue;
        if (lower === 'referer') referer = value;
        else if (lower === 'origin') origin = value;
        else if (lower === 'user-agent') userAgent = value;
        else if (lower === 'cookie') hasCookie = Boolean(value);

        if (
          lower === 'referer' ||
          lower === 'origin' ||
          lower === 'user-agent' ||
          lower === 'cookie' ||
          shouldCaptureRequestHeader(name)
        ) {
          allHeaders.push({ name, value });
        }
      }

      // Always record per-host headers (including segment CDNs!)
      callbacks.recordHostHeaders(
        details.tabId,
        details.url,
        allHeaders,
        details.frameId,
        details.documentId,
        details.initiator
      );

      const req = pending.get(details.requestId);
      if (req) {
        req.referer = referer ?? req.referer;
        req.origin = origin ?? req.origin;
        req.userAgent = userAgent ?? req.userAgent;
        req.hasCookie = hasCookie || req.hasCookie;
        req.headers = allHeaders.filter((h) => {
          const l = h.name.toLowerCase();
          return (
            l !== 'referer' &&
            l !== 'origin' &&
            l !== 'user-agent' &&
            l !== 'cookie' &&
            shouldCaptureRequestHeader(h.name)
          );
        });
        if (req.payload && req.payload.contentType === 'text/plain') {
          const ct = allHeaders.find((h) => h.name.toLowerCase() === 'content-type')?.value;
          if (ct) req.payload.contentType = ct;
        }
      }
    },
    filter,
    ['requestHeaders', 'extraHeaders']
  );

  api.onBeforeRedirect.addListener((details) => {
    const req = pending.get(details.requestId);
    if (req && details.redirectUrl && !isAdOrTelemetryUrl(details.redirectUrl)) {
      req.url = details.redirectUrl;
    }
  }, filter);

  api.onHeadersReceived.addListener(
    (details): undefined => {
      if (!eligible(details)) return;
      const mimeType = normalizeMimeType(
        details.responseHeaders?.find((h) => h.name.toLowerCase() === 'content-type')?.value
      );
      const finalUrl = validHttpUrl(details.url);
      if (!finalUrl || !classifyStreamCandidate(finalUrl, mimeType, details.statusCode).eligible) {
        return;
      }

      const req = pending.get(details.requestId);
      callbacks.observeStream({
        tabId: details.tabId,
        frameId: details.frameId,
        documentId: details.documentId,
        url: req?.url ?? finalUrl,
        finalUrl,
        method: req?.method ?? details.method ?? 'GET',
        mimeType,
        statusCode: details.statusCode,
        pageUrl: req?.referer ?? details.initiator,
        referer: req?.referer,
        origin: req?.origin,
        userAgent: req?.userAgent,
        headers: req?.headers,
        payload: req?.payload,
        hasCookie: req?.hasCookie,
        captureSource: 'webRequest',
      });
    },
    filter,
    ['responseHeaders']
  );

  api.onCompleted.addListener((details) => {
    pending.delete(details.requestId);
  }, filter);

  api.onErrorOccurred.addListener((details) => {
    pending.delete(details.requestId);
  }, filter);
}
