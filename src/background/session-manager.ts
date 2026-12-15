import { LAUNCH_TTL_MS, MAX_HOSTS } from '../shared/constants';
import { classifyStreamCandidate, isAdOrTelemetryUrl } from '../shared/media-types';
import { isSensitiveHeaderName, validHttpUrl } from '../shared/redaction';
import type { ManualStreamLaunch, PlayerSession, StreamCandidate } from '../shared/types';
import { applyRulesForPlayerTab, clearRulesForPlayerTab, reconcileRules } from './dnr-manager';

const PREFIX = 'wp.player.session.v2.';
const playerPage = () => chrome.runtime.getURL('player.html');
const playerUrl = (launchId: string) => `${playerPage()}#${launchId}`;
const pendingExpired = (session: PlayerSession) =>
  !session.ready && Date.now() - session.createdAt >= LAUNCH_TTL_MS;

export function canLaunch(stream: StreamCandidate): boolean {
  return Boolean(validHttpUrl(stream.finalUrl || stream.url));
}

export function manualStream(input: ManualStreamLaunch): StreamCandidate {
  const valid = validHttpUrl(input.url);
  if (!valid) throw new Error('Unsupported media URL');

  const mediaHost = new URL(valid).hostname.toLowerCase();
  const mimeHints = {
    hls: 'application/vnd.apple.mpegurl',
    dash: 'application/dash+xml',
    mpegts: 'video/x-flv',
    direct: 'video/mp4',
  };
  const cls = classifyStreamCandidate(valid, input.protocol ? mimeHints[input.protocol] : undefined);
  const protocol =
    input.protocol ??
    (cls.protocol !== 'unknown'
      ? cls.protocol
      : valid.toLowerCase().includes('.mpd')
        ? 'dash'
        : valid.toLowerCase().includes('.flv')
          ? 'mpegts'
          : valid.toLowerCase().includes('.mp4') || valid.toLowerCase().includes('.webm')
            ? 'direct'
            : 'hls');

  const referer = input.referer?.trim() || undefined;
  let origin = input.origin?.trim() || undefined;
  if (!origin && referer) {
    try {
      const o = new URL(referer).origin;
      if (o !== 'null') origin = o;
    } catch {
      // ignore
    }
  }

  const headers = input.headers ?? [];
  const credentialsMode = input.credentialsMode ?? 'include';
  const now = Date.now();

  return {
    id: crypto.randomUUID(),
    tabId: -1,
    frameId: 0,
    url: valid,
    finalUrl: valid,
    mediaHost,
    pageUrl: referer ?? valid,
    pageTitle: input.title?.trim() || mediaHost,
    protocol,
    eligible: true,
    isMaster: true,
    isLive: protocol !== 'direct',
    confidence: 100,
    captureSources: ['manual'],
    firstSeenAt: now,
    lastSeenAt: now,
    hasAuthHeaders: headers.some((h) => isSensitiveHeaderName(h.name)),
    hasPayload: Boolean(input.payload),
    hasRefererOrOrigin: Boolean(referer || origin),
    requestContext: {
      method: (input.method ?? 'GET').toUpperCase(),
      referer,
      origin,
      headers,
      payload: input.payload,
      credentialsMode,
      hostProfiles: {
        [mediaHost]: {
          host: mediaHost,
          referer,
          origin,
          customHeaders: headers,
          hasCookie: credentialsMode === 'include',
          hasAuth: headers.some((h) => isSensitiveHeaderName(h.name)),
          updatedAt: now,
        },
      },
    },
  };
}

function buildSession(
  tabId: number,
  launchId: string,
  stream: StreamCandidate,
  siblings: StreamCandidate[]
): PlayerSession {
  const uniqueSiblings = siblings.filter((s) => s.id !== stream.id && canLaunch(s));
  const activeHosts = Array.from(
    new Set([stream.mediaHost, ...Object.keys(stream.requestContext.hostProfiles || {})])
  ).slice(0, MAX_HOSTS);

  return {
    playerTabId: tabId,
    launchId,
    stream,
    siblingStreams: [stream, ...uniqueSiblings],
    sourceTabId: stream.tabId >= 0 ? stream.tabId : undefined,
    primaryMediaHost: stream.mediaHost,
    activeHosts,
    dnrRuleIds: [],
    createdAt: Date.now(),
    ready: false,
  };
}

export class SessionManager {
  private readonly sessions = new Map<number, PlayerSession>();

  restore(entries: Record<string, unknown>): void {
    for (const [key, value] of Object.entries(entries)) {
      if (!key.startsWith(PREFIX)) continue;
      const session = value as PlayerSession;
      if (key === PREFIX + session.playerTabId) {
        this.sessions.set(session.playerTabId, session);
      }
    }
  }

  private async save(session: PlayerSession): Promise<void> {
    await chrome.storage.session.set({ [PREFIX + session.playerTabId]: session });
    this.sessions.set(session.playerTabId, session);
  }

  async open(stream: StreamCandidate, streams: StreamCandidate[]): Promise<PlayerSession> {
    if (!canLaunch(stream)) throw new Error('Unavailable source');
    const launchId = crypto.randomUUID();
    const tab = await chrome.tabs.create({ url: playerUrl(launchId), active: true });
    if (tab.id === undefined) throw new Error('No player tab');

    const session = buildSession(tab.id, launchId, stream, streams);
    try {
      const applied = await applyRulesForPlayerTab(
        tab.id,
        session.primaryMediaHost,
        session.stream.requestContext,
        session.activeHosts
      );
      session.dnrRuleIds = applied.ruleIds;
      session.activeHosts = applied.hosts;
      await this.save(session);
    } catch (error) {
      await chrome.tabs.remove(tab.id).catch(() => {});
      throw error;
    }
    return session;
  }

  private async bound(tabId: number, launchId: string): Promise<PlayerSession> {
    const session = this.sessions.get(tabId);
    if (!session || session.launchId !== launchId || pendingExpired(session)) {
      throw new Error('Session expired');
    }
    const tab = await chrome.tabs.get(tabId);
    const base = playerPage();
    if (!tab.url?.startsWith(base)) {
      throw new Error('Player has navigated');
    }
    return session;
  }

  private async activate(session: PlayerSession): Promise<PlayerSession> {
    const applied = await applyRulesForPlayerTab(
      session.playerTabId,
      session.primaryMediaHost,
      session.stream.requestContext,
      session.activeHosts
    );
    const ready: PlayerSession = {
      ...session,
      dnrRuleIds: applied.ruleIds,
      activeHosts: applied.hosts,
      ready: true,
    };
    try {
      await this.save(ready);
    } catch (error) {
      await this.close(session.playerTabId);
      throw error;
    }
    return ready;
  }

  async hello(tabId: number, launchId: string): Promise<PlayerSession> {
    return this.activate(await this.bound(tabId, launchId));
  }

  async switchStream(tabId: number, launchId: string, streamId: string): Promise<PlayerSession> {
    const session = await this.bound(tabId, launchId);
    const stream = session.siblingStreams.find((s) => s.id === streamId);
    if (!stream) throw new Error('Unknown stream');
    return this.activate(buildSession(tabId, launchId, stream, session.siblingStreams));
  }

  async registerHost(tabId: number, launchId: string, host: string): Promise<PlayerSession> {
    const session = await this.bound(tabId, launchId);
    const clean = host.trim().toLowerCase();
    if (!clean || isAdOrTelemetryUrl(`https://${clean}`)) throw new Error('Invalid host');
    if (session.activeHosts.includes(clean)) return session;
    return this.activate({ ...session, activeHosts: [...session.activeHosts, clean] });
  }

  async openManualInTab(
    tabId: number,
    launchId: string | undefined,
    input: ManualStreamLaunch
  ): Promise<PlayerSession> {
    const stream = manualStream(input);
    let existingSiblings: StreamCandidate[] = [];
    let resolvedLaunchId = launchId;

    if (resolvedLaunchId && this.sessions.get(tabId)?.launchId === resolvedLaunchId) {
      existingSiblings = this.sessions.get(tabId)?.siblingStreams ?? [];
    } else {
      const tab = await chrome.tabs.get(tabId);
      if (!tab.url?.startsWith(playerPage())) throw new Error('Invalid player tab');
      resolvedLaunchId = crypto.randomUUID();
    }

    return this.activate(buildSession(tabId, resolvedLaunchId, stream, existingSiblings));
  }

  async close(tabId: number): Promise<void> {
    await clearRulesForPlayerTab(tabId).catch(() => {});
    if (!this.sessions.has(tabId)) return;
    await chrome.storage.session.remove(PREFIX + tabId).catch(() => {});
    this.sessions.delete(tabId);
  }

  async onNavigate(tabId: number, url: string): Promise<void> {
    const session = this.sessions.get(tabId);
    if (session && !url.startsWith(playerPage())) {
      await this.close(tabId);
    }
  }

  async reconcile(tabs: readonly chrome.tabs.Tab[]): Promise<void> {
    const base = playerPage();
    const open = new Map(tabs.map((t) => [t.id, t.pendingUrl || t.url || '']));
    const keep = new Map<number, number[]>();
    const expired: number[] = [];

    for (const [id, session] of this.sessions) {
      const currentUrl = open.get(id) ?? '';
      if (currentUrl.startsWith(base) && !pendingExpired(session)) {
        keep.set(id, session.dnrRuleIds);
      } else {
        expired.push(id);
      }
    }

    await reconcileRules(keep);
    if (expired.length) {
      await chrome.storage.session.remove(expired.map((id) => PREFIX + id)).catch(() => {});
      for (const id of expired) this.sessions.delete(id);
    }
  }
}
