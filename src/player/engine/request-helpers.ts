import { isFetchSafeHeader } from '../../shared/redaction';
import type { RequestHeader, SerializedPayload, StreamRequestContext } from '../../shared/types';

export function decodeCapturedPayload(payload?: SerializedPayload): string | ArrayBuffer | undefined {
  if (!payload) return undefined;
  if (payload.kind !== 'base64') return payload.value;
  return Uint8Array.from(atob(payload.value), (value) => value.charCodeAt(0)).buffer;
}

export function getScopedHeadersForHost(
  ctx: StreamRequestContext, targetHost: string, primaryHost: string,
): RequestHeader[] {
  const host = targetHost.toLowerCase();
  const profile = Object.hasOwn(ctx.hostProfiles, host) ? ctx.hostProfiles[host] : undefined;
  const headers = new Map<string, RequestHeader>();
  function add(entries: RequestHeader[]) {
    for (const header of entries) {
      if (!isFetchSafeHeader(header.name) || /[\r\n\0]/.test(header.value)) continue;
      headers.set(header.name.toLowerCase(), header);
    }
  }
  if (profile?.host.toLowerCase() === host) add(profile.customHeaders);
  // A stream's own request takes precedence over the last request observed on its host.
  if (host && host === primaryHost.toLowerCase()) add(ctx.headers);
  return [...headers.values()];
}
