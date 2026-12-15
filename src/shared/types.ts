import type { HOOK_CHANNEL } from './constants';

export type StreamProtocol = 'hls' | 'dash' | 'mpegts' | 'direct' | 'unknown';
export type CaptureSource = 'webRequest' | 'pageHook' | 'dom' | 'manual';
export type Language = 'tr' | 'en';
export type LatencyPreset = 'ultra' | 'balanced' | 'stable';

export interface WatchPartySettings {
  language: Language;
  latencyPreset: LatencyPreset;
  autoPlay: boolean;
  showInPageButton: boolean;
  enableStatsSidebar: boolean;
  volume: number;
  muted: boolean;
}

export interface StreamClassification {
  protocol: StreamProtocol;
  eligible: boolean;
  isMaster: boolean;
  isLive: boolean;
  confidence: number;
}

export interface RequestHeader {
  name: string;
  value: string;
}

export interface SerializedPayload {
  kind: 'json' | 'form' | 'text' | 'base64';
  contentType: string;
  value: string;
  byteLength: number;
}

export interface HostHeaderProfile {
  host: string;
  referer?: string;
  origin?: string;
  userAgent?: string;
  customHeaders: RequestHeader[];
  hasCookie: boolean;
  hasAuth: boolean;
  updatedAt: number;
}

export interface StreamRequestContext {
  method: string;
  referer?: string;
  origin?: string;
  userAgent?: string;
  headers: RequestHeader[];
  payload?: SerializedPayload;
  credentialsMode: 'include' | 'omit';
  hostProfiles: Record<string, HostHeaderProfile>;
}

export interface PageHookNetworkEvent {
  channel: typeof HOOK_CHANNEL;
  url: string;
  method: string;
  headers: RequestHeader[];
  payload?: SerializedPayload;
  mimeType?: string;
  statusCode?: number;
  pageUrl: string;
  pageTitle: string;
  timestamp: number;
}

export interface StreamObservation {
  tabId: number;
  frameId: number;
  documentId?: string;
  url: string;
  finalUrl?: string;
  method?: string;
  mimeType?: string;
  statusCode?: number;
  pageUrl?: string;
  pageTitle?: string;
  referer?: string;
  origin?: string;
  userAgent?: string;
  headers?: RequestHeader[];
  payload?: SerializedPayload;
  hasCookie?: boolean;
  captureSource: CaptureSource;
}

export interface StreamCandidate extends StreamClassification {
  id: string;
  tabId: number;
  frameId: number;
  documentId?: string;
  url: string;
  finalUrl?: string;
  mediaHost: string;
  pageUrl?: string;
  pageTitle?: string;
  mimeType?: string;
  statusCode?: number;
  captureSources: CaptureSource[];
  firstSeenAt: number;
  lastSeenAt: number;
  hasAuthHeaders: boolean;
  hasPayload: boolean;
  hasRefererOrOrigin: boolean;
  requestContext: StreamRequestContext;
}

export interface ManualStreamLaunch {
  url: string;
  title?: string;
  method?: 'GET' | 'POST';
  protocol?: Exclude<StreamProtocol, 'unknown'>;
  referer?: string;
  origin?: string;
  headers?: RequestHeader[];
  payload?: SerializedPayload;
  credentialsMode?: 'include' | 'omit';
}

export interface PlayerSession {
  launchId: string;
  playerTabId: number;
  sourceTabId?: number;
  stream: StreamCandidate;
  siblingStreams: StreamCandidate[];
  primaryMediaHost: string;
  activeHosts: string[];
  dnrRuleIds: number[];
  createdAt: number;
  ready: boolean;
}
