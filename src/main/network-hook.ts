import { HOOK_CHANNEL } from '../shared/constants';
import { isInterestingMediaUrlForHook, normalizeMimeType } from '../shared/media-types';
import { shouldCaptureRequestHeader } from '../shared/redaction';
import type { PageHookNetworkEvent, RequestHeader, SerializedPayload } from '../shared/types';

declare global {
  interface Window {
    __WATCHPARTY_HOOK_INSTALLED__?: boolean;
  }
}

(function installWatchPartyNetworkHook() {
  if (typeof window === 'undefined' || window.__WATCHPARTY_HOOK_INSTALLED__) {
    return;
  }
  window.__WATCHPARTY_HOOK_INSTALLED__ = true;

  const MAX_PAYLOAD_BYTES = 65_536;

  function resolveUrl(input: string): string {
    try {
      return new URL(input, document.baseURI || window.location.href).href;
    } catch {
      return input;
    }
  }

  function extractHeaders(headers?: HeadersInit): RequestHeader[] {
    const out: RequestHeader[] = [];
    if (!headers) return out;
    try {
      if (headers instanceof Headers) {
        headers.forEach((value, name) => {
          if (shouldCaptureRequestHeader(name)) out.push({ name, value });
        });
      } else if (Array.isArray(headers)) {
        for (const pair of headers) {
          if (pair && pair.length >= 2 && pair[0] && shouldCaptureRequestHeader(pair[0])) {
            out.push({ name: pair[0], value: String(pair[1]) });
          }
        }
      } else if (typeof headers === 'object') {
        for (const [name, value] of Object.entries(headers)) {
          if (shouldCaptureRequestHeader(name) && value !== undefined) {
            out.push({ name, value: String(value) });
          }
        }
      }
    } catch {
      // Never interfere with host page
    }
    return out;
  }

  function serializeBody(
    body: BodyInit | Document | null | undefined,
    contentType?: string
  ): SerializedPayload | undefined {
    if (body == null) return undefined;
    try {
      if (typeof body === 'string') {
        const byteLength = new TextEncoder().encode(body).byteLength;
        if (byteLength === 0 || byteLength > MAX_PAYLOAD_BYTES) return undefined;
        let kind: SerializedPayload['kind'] = 'text';
        const ct = (contentType || '').toLowerCase();
        if (ct.includes('json') || body.trimStart().startsWith('{') || body.trimStart().startsWith('[')) {
          try {
            JSON.parse(body);
            kind = 'json';
          } catch {
            kind = 'text';
          }
        } else if (ct.includes('x-www-form-urlencoded')) {
          kind = 'form';
        }
        return {
          kind,
          contentType: contentType || (kind === 'json' ? 'application/json' : 'text/plain'),
          value: body,
          byteLength,
        };
      }

      if (body instanceof URLSearchParams) {
        const value = body.toString();
        const byteLength = new TextEncoder().encode(value).byteLength;
        if (byteLength === 0 || byteLength > MAX_PAYLOAD_BYTES) return undefined;
        return {
          kind: 'form',
          contentType: contentType || 'application/x-www-form-urlencoded;charset=UTF-8',
          value,
          byteLength,
        };
      }

      if (body instanceof FormData) {
        const params = new URLSearchParams();
        body.forEach((v, k) => {
          if (typeof v === 'string') params.append(k, v);
        });
        const value = params.toString();
        const byteLength = new TextEncoder().encode(value).byteLength;
        if (byteLength === 0 || byteLength > MAX_PAYLOAD_BYTES) return undefined;
        return {
          kind: 'form',
          contentType: contentType || 'application/x-www-form-urlencoded',
          value,
          byteLength,
        };
      }

      if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) {
        const view =
          body instanceof ArrayBuffer
            ? new Uint8Array(body)
            : new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
        if (view.byteLength === 0 || view.byteLength > MAX_PAYLOAD_BYTES) return undefined;
        const ct = (contentType || '').toLowerCase();
        if (ct.includes('json') || ct.includes('text') || ct.includes('form') || ct.includes('xml')) {
          const text = new TextDecoder('utf-8', { fatal: false }).decode(view);
          let kind: SerializedPayload['kind'] = ct.includes('form') ? 'form' : 'text';
          if (ct.includes('json') || text.trimStart().startsWith('{')) {
            try {
              JSON.parse(text);
              kind = 'json';
            } catch {
              // keep text
            }
          }
          return { kind, contentType: contentType || 'text/plain', value: text, byteLength: view.byteLength };
        }
        let binary = '';
        for (let i = 0; i < view.byteLength; i++) binary += String.fromCharCode(view[i]!);
        return {
          kind: 'base64',
          contentType: contentType || 'application/octet-stream',
          value: btoa(binary),
          byteLength: view.byteLength,
        };
      }
    } catch {
      return undefined;
    }
    return undefined;
  }

  function isManifestMime(mime?: string): boolean {
    const n = normalizeMimeType(mime);
    return (
      n === 'application/vnd.apple.mpegurl' ||
      n === 'application/x-mpegurl' ||
      n === 'audio/mpegurl' ||
      n === 'audio/x-mpegurl' ||
      n === 'application/dash+xml' ||
      n === 'video/x-flv'
    );
  }

  function emit(
    url: string,
    method: string,
    headers: RequestHeader[],
    payload: SerializedPayload | undefined,
    mimeType?: string,
    statusCode?: number
  ) {
    if (!url || (!url.startsWith('http://') && !url.startsWith('https://'))) return;
    try {
      const event: PageHookNetworkEvent = {
        channel: HOOK_CHANNEL,
        url,
        method: (method || 'GET').toUpperCase(),
        headers,
        payload,
        mimeType: mimeType ? normalizeMimeType(mimeType) : undefined,
        statusCode,
        pageUrl: window.location.href,
        pageTitle: document.title || '',
        timestamp: Date.now(),
      };
      window.postMessage(event, '*');
    } catch {
      // Never affect host page
    }
  }

  const findContentType = (headers: RequestHeader[]) =>
    headers.find((h) => h.name.toLowerCase() === 'content-type')?.value;

  // Passive fetch observer (never clones or consumes response stream)
  const nativeFetch = window.fetch;
  if (typeof nativeFetch === 'function') {
    window.fetch = function watchPartyFetch(input: RequestInfo | URL, init?: RequestInit) {
      let url = '';
      let method = 'GET';
      let headers: RequestHeader[] = [];
      let payload: SerializedPayload | undefined;

      try {
        if (typeof input === 'string') url = resolveUrl(input);
        else if (input instanceof URL) url = input.href;
        else if (input instanceof Request) {
          url = resolveUrl(input.url);
          method = input.method || 'GET';
          headers = extractHeaders(input.headers);
        }
        if (init) {
          if (init.method) method = init.method;
          if (init.headers) {
            const map = new Map<string, RequestHeader>();
            for (const h of headers) map.set(h.name.toLowerCase(), h);
            for (const h of extractHeaders(init.headers)) map.set(h.name.toLowerCase(), h);
            headers = Array.from(map.values());
          }
          if (init.body !== undefined) {
            payload = serializeBody(init.body, findContentType(headers));
          }
        }
      } catch {
        // Ignore inspection failure
      }

      const interesting = isInterestingMediaUrlForHook(url);
      if (interesting) emit(url, method, headers, payload);

      const pending = nativeFetch.apply(this, arguments as unknown as [RequestInfo | URL, RequestInit?]);
      pending.then(
        (res) => {
          try {
            const finalUrl = res.url ? resolveUrl(res.url) : url;
            const ct = res.headers.get('content-type') ?? undefined;
            if (interesting || isManifestMime(ct) || isInterestingMediaUrlForHook(finalUrl)) {
              emit(finalUrl, method, headers, payload, ct, res.status);
            }
          } catch {
            // Ignore
          }
        },
        () => {}
      );
      return pending;
    };
  }

  // Passive XMLHttpRequest observer
  interface XhrMeta {
    url: string;
    method: string;
    headers: RequestHeader[];
    payload?: SerializedPayload;
  }

  const xhrMeta = new WeakMap<XMLHttpRequest, XhrMeta>();
  const origOpen = XMLHttpRequest.prototype.open;
  const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
  const origSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function watchPartyOpen(method: string, url: string | URL) {
    try {
      xhrMeta.set(this, {
        method: (method || 'GET').toUpperCase(),
        url: resolveUrl(typeof url === 'string' ? url : url.href),
        headers: [],
      });
    } catch {
      // Ignore
    }
    return origOpen.apply(this, arguments as unknown as Parameters<typeof origOpen>);
  };

  XMLHttpRequest.prototype.setRequestHeader = function watchPartySetHeader(
    name: string,
    value: string
  ) {
    try {
      const meta = xhrMeta.get(this);
      if (meta && shouldCaptureRequestHeader(name)) {
        const lower = name.toLowerCase();
        const existing = meta.headers.find((h) => h.name.toLowerCase() === lower);
        if (existing) existing.value = `${existing.value}, ${value}`;
        else meta.headers.push({ name, value });
      }
    } catch {
      // Ignore
    }
    return origSetHeader.apply(this, arguments as unknown as Parameters<typeof origSetHeader>);
  };

  XMLHttpRequest.prototype.send = function watchPartySend(
    body?: Document | XMLHttpRequestBodyInit | null
  ) {
    try {
      const meta = xhrMeta.get(this);
      if (meta) {
        meta.payload = serializeBody(body, findContentType(meta.headers));
        const interesting = isInterestingMediaUrlForHook(meta.url);
        if (interesting) emit(meta.url, meta.method, meta.headers, meta.payload);
        this.addEventListener(
          'readystatechange',
          () => {
            if (this.readyState !== 2 && this.readyState !== 4) return;
            try {
              const ct = this.getResponseHeader('content-type') ?? undefined;
              const finalUrl = this.responseURL ? resolveUrl(this.responseURL) : meta.url;
              if (interesting || isManifestMime(ct) || isInterestingMediaUrlForHook(finalUrl)) {
                emit(finalUrl, meta.method, meta.headers, meta.payload, ct, this.status || undefined);
              }
            } catch {
              // Ignore
            }
          },
          { passive: true }
        );
      }
    } catch {
      // Ignore
    }
    return origSend.apply(this, arguments as unknown as Parameters<typeof origSend>);
  };
})();
