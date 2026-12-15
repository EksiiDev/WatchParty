import { MAX_URL_LENGTH } from './constants';
import type { RequestHeader, SerializedPayload } from './types';

const privateName =
  /auth|cookie|token|secret|password|passwd|passphrase|credential|signature|(?:^|[-_])sig(?:$|[-_])|session|bearer|key|jwt|csrf|xsrf|ticket|hmac|policy|hdnts|hdnea|access[-_]?id|^sid$|^sso$|^code$|^hash$|^expires?$|^exp$|^x-(?:amz|goog)-/i;
const opaque =
  /[A-Za-z0-9_-]{36,}|eyJ[\w-]+\.[\w-]+|(?:^|\/)(?:token|signature|auth|session|secret|key)[=/:]/i;
const headerToken = /^[!#$%&'*+.^_\x60|~\w-]+$/;

const forbiddenFetch =
  /^(?:accept-(?:charset|encoding)|access-control-request-.+|connection|content-length|cookie2?|date|dnt|expect|host|keep-alive|origin|permissions-policy|proxy-.*|referer|sec-.*|set-cookie2?|te|trailer|transfer-encoding|upgrade|user-agent|via|x-http-method(?:-override)?|x-method-override)$/i;

const skipCapture = new Set([
  'host',
  'connection',
  'content-length',
  'access-control-request-method',
  'access-control-request-headers',
  'accept',
  'accept-encoding',
  'accept-language',
  'sec-fetch-dest',
  'sec-fetch-mode',
  'sec-fetch-site',
  'sec-fetch-user',
  'sec-ch-ua',
  'sec-ch-ua-mobile',
  'sec-ch-ua-platform',
  'upgrade-insecure-requests',
  'cache-control',
  'pragma',
  'range',
  'if-none-match',
  'if-modified-since',
  'te',
  'dnt',
  'priority',
]);

export function isSensitiveHeaderName(name: string): boolean {
  return privateName.test(name) || /^x-/i.test(name);
}

export function isFetchSafeHeader(name: string): boolean {
  return headerToken.test(name) && !forbiddenFetch.test(name);
}

export function shouldCaptureRequestHeader(name: string): boolean {
  const lower = name.trim().toLowerCase();
  if (!lower || lower.startsWith(':') || !headerToken.test(name)) return false;
  return !skipCapture.has(lower);
}

export function validHttpUrl(raw: string): string | undefined {
  if (!raw || raw.length > MAX_URL_LENGTH) return;
  try {
    const url = new URL(raw);
    if (!/^https?:$/.test(url.protocol)) return;
    url.hash = '';
    return url.href;
  } catch {
    return;
  }
}

export function redactHeaderValue(name: string, value: string): string {
  if (/^(?:referer|origin|location)$/i.test(name)) return redactUrlForDisplay(value);
  if (!isSensitiveHeaderName(name)) {
    return value.length > 120 ? `${value.slice(0, 117)}...` : value;
  }
  const scheme = /^(?:Bearer|Basic|Digest|Negotiate)\s+/i.exec(value)?.[0] ?? '';
  const suffix =
    !/cookie|basic/i.test(name + scheme) && value.length - scheme.length > 8
      ? value.slice(-4)
      : '';
  return `${scheme}••••••••${suffix}`;
}

export function redactHeaders(headers: readonly RequestHeader[]): RequestHeader[] {
  return headers.map(({ name, value }) => ({ name, value: redactHeaderValue(name, value) }));
}

export function redactUrlForDisplay(raw: string): string {
  try {
    const url = new URL(raw);
    if (!/^https?:$/.test(url.protocol)) return 'REDACTED';
    url.username = url.password = url.hash = '';
    if (opaque.test(decodeURIComponent(url.pathname))) url.pathname = '/REDACTED';
    const safe = new URLSearchParams();
    for (const [name, value] of url.searchParams) {
      safe.append(
        name,
        privateName.test(name) || opaque.test(value) || /[:?&=]/.test(value) ? 'REDACTED' : value
      );
    }
    url.search = safe.toString();
    return url.href;
  } catch {
    return 'REDACTED';
  }
}

function previewField(name: string, value: unknown): unknown {
  if (value && typeof value === 'object' && !privateName.test(name)) return value;
  if (
    /^(?:channel(?:Id)?|quality|format|language|streamId)$/i.test(name) &&
    /^(?:string|number|boolean)$/.test(typeof value) &&
    /^[\w.-]{1,32}$/.test(String(value))
  ) {
    return value;
  }
  return 'REDACTED';
}

export function redactPayloadPreview(payload?: SerializedPayload, limit = 512): string {
  if (!payload) return '';
  if (payload.value.length > 65_536) return 'REDACTED';
  try {
    if (payload.kind === 'json') {
      const parsed: unknown = JSON.parse(payload.value);
      if (parsed && typeof parsed === 'object') {
        return JSON.stringify(parsed, previewField, 2).slice(0, limit);
      }
    } else if (payload.kind === 'form') {
      const output = new URLSearchParams();
      for (const [name, value] of new URLSearchParams(payload.value)) {
        output.append(name, String(previewField(name, value)));
      }
      return output.toString().slice(0, limit);
    }
  } catch {
    // Non-JSON payload stays redacted
  }
  return `[${payload.kind.toUpperCase()} • ${payload.byteLength} B]`;
}
