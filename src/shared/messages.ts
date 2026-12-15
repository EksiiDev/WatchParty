import { z } from 'zod';
import { MAX_URL_LENGTH } from './constants';
import { validHttpUrl } from './redaction';
import type {
  PlayerSession,
  RequestHeader,
  SerializedPayload,
  StreamCandidate,
  WatchPartySettings,
} from './types';

// Import message types with "import type" in page and content bundles to keep Zod out.
const url = z.string().max(MAX_URL_LENGTH).refine((value) => !!validHttpUrl(value));
const tabId = z.number().int().nonnegative();
const launchId = z.string().uuid();
const streamId = z.string().min(1).max(128);

export const RequestHeaderSchema = z.object({
  name: z.string().min(1).max(128),
  value: z.string().max(8192),
});

export const SerializedPayloadSchema = z.object({
  kind: z.enum(['json', 'form', 'text', 'base64']),
  contentType: z.string().max(256),
  value: z.string().max(65_536),
  byteLength: z.number().int().nonnegative().max(65_536),
});

export const HookReportPayloadSchema = z.object({
  url,
  method: z.string().min(1).max(16).default('GET'),
  headers: z.array(RequestHeaderSchema).max(64).default([]),
  payload: SerializedPayloadSchema.optional(),
  mimeType: z.string().max(256).optional(),
  statusCode: z.number().int().min(100).max(599).optional(),
  pageUrl: z.string().max(MAX_URL_LENGTH).optional(),
  pageTitle: z.string().max(512).optional(),
  timestamp: z.number().finite().optional(),
});

export const ManualStreamLaunchSchema = z.object({
  url,
  title: z.string().max(200).optional(),
  method: z.enum(['GET', 'POST']).default('GET'),
  protocol: z.enum(['hls', 'dash', 'mpegts', 'direct']).optional(),
  referer: z.string().max(MAX_URL_LENGTH).optional(),
  origin: z.string().max(1024).optional(),
  headers: z.array(RequestHeaderSchema).max(32).default([]),
  payload: SerializedPayloadSchema.optional(),
  credentialsMode: z.enum(['include', 'omit']).default('include'),
});

export const SettingsSchema = z
  .object({
    language: z.enum(['tr', 'en']),
    latencyPreset: z.enum(['ultra', 'balanced', 'stable']),
    autoPlay: z.boolean(),
    showInPageButton: z.boolean(),
    enableStatsSidebar: z.boolean(),
    volume: z.number().min(0).max(1),
    muted: z.boolean(),
  })
  .strict();

const host = z
  .string()
  .max(253)
  .refine((value) => {
    try {
      return (
        /^[a-z0-9.[\]:-]+$/i.test(value) &&
        new URL('https://' + value).hostname === value.toLowerCase()
      );
    } catch {
      return false;
    }
  })
  .transform((value) => value.toLowerCase());

export const RuntimeMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('WP_REPORT_HOOK_REQUEST'), data: HookReportPayloadSchema }),
  z.object({
    type: z.literal('WP_REPORT_DOM_VIDEO'),
    data: z.object({
      currentSrc: url,
      pageUrl: z.string().max(MAX_URL_LENGTH).optional(),
      pageTitle: z.string().max(512).optional(),
    }),
  }),
  z.object({ type: z.literal('WP_GET_SETTINGS') }),
  z.object({ type: z.literal('WP_UPDATE_SETTINGS'), patch: SettingsSchema.partial() }),
  z.object({ type: z.literal('WP_GET_TAB_STREAMS'), tabId: tabId.optional() }),
  z.object({ type: z.literal('WP_CLEAR_TAB_STREAMS'), tabId: tabId.optional() }),
  z.object({
    type: z.literal('WP_OPEN_STREAM'),
    tabId: tabId.optional(),
    streamId: streamId.optional(),
    fallbackVideoSrc: z.string().max(MAX_URL_LENGTH).optional(),
  }),
  z.object({ type: z.literal('WP_OPEN_MANUAL_STREAM'), data: ManualStreamLaunchSchema }),
  z.object({ type: z.literal('WP_PLAYER_HELLO'), launchId }),
  z.object({ type: z.literal('WP_PLAYER_SWITCH_STREAM'), launchId, streamId }),
  z.object({ type: z.literal('WP_PLAYER_REGISTER_HOST'), launchId, host }),
  z.object({
    type: z.literal('WP_PLAYER_OPEN_MANUAL_IN_TAB'),
    launchId: launchId.optional(),
    data: ManualStreamLaunchSchema,
  }),
]);

export type RuntimeMessage = z.input<typeof RuntimeMessageSchema>;
export type ValidatedMessage = z.output<typeof RuntimeMessageSchema>;
export type StreamSummary = Pick<StreamCandidate, 'id' | 'protocol' | 'isMaster' | 'isLive'>;
export type StreamsUpdatedMessage = { type: 'WP_STREAMS_UPDATED'; streams: StreamSummary[] };
export type RuntimeResponse =
  | { ok: false; error: string }
  | {
      ok: true;
      tabId?: number;
      playerTabId?: number;
      launchId?: string;
      streams?: StreamCandidate[] | StreamSummary[];
      session?: PlayerSession;
      settings?: WatchPartySettings;
    };

export function parseManualHeadersText(raw: string): RequestHeader[] {
  const out: RequestHeader[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const idx = trimmed.indexOf(':');
    if (idx <= 0) continue;
    const name = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    if (name && value) out.push({ name, value });
  }
  return out;
}

export function buildManualPayload(
  rawBody: string,
  contentType?: string
): SerializedPayload | undefined {
  const trimmed = rawBody.trim();
  if (!trimmed) return undefined;
  const byteLength = new TextEncoder().encode(trimmed).byteLength;
  let kind: SerializedPayload['kind'] = 'text';
  if (
    (contentType && contentType.includes('json')) ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[')
  ) {
    try {
      JSON.parse(trimmed);
      kind = 'json';
    } catch {
      kind = 'text';
    }
  } else if (contentType && contentType.includes('x-www-form-urlencoded')) {
    kind = 'form';
  }
  return {
    kind,
    contentType: contentType?.trim() || (kind === 'json' ? 'application/json' : 'text/plain'),
    value: trimmed,
    byteLength,
  };
}
