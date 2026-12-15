import { BADGE_COLOR, CLEANUP_ALARM, DEFAULT_SETTINGS } from '../shared/constants';
import { RuntimeMessageSchema, SettingsSchema } from '../shared/messages';
import type { RuntimeResponse, ValidatedMessage } from '../shared/messages';
import type { StreamCandidate, StreamObservation, WatchPartySettings } from '../shared/types';
import { registerNetworkObserver } from './network-observer';
import { canLaunch, manualStream, SessionManager } from './session-manager';
import { StreamRegistry } from './stream-registry';

const registry = new StreamRegistry();
const sessions = new SessionManager();
const settingsKey = 'wp.settings.v1';
const popupPage = chrome.runtime.getURL('popup.html');
const playerPage = chrome.runtime.getURL('player.html');
let settings: WatchPartySettings = { ...DEFAULT_SETTINGS };

const fail = (error: string): RuntimeResponse => ({ ok: false, error });
const available = (tabId: number) => registry.getStreamsForTab(tabId).filter(canLaunch);
const summaries = (streams: StreamCandidate[]) =>
  streams.map(({ id, protocol, isMaster, isLive }) => ({ id, protocol, isMaster, isLive }));

async function publish(tabId: number): Promise<void> {
  const streams = available(tabId);
  await registry.persist(tabId);
  await chrome.action
    .setBadgeText({ tabId, text: streams.length ? String(Math.min(streams.length, 99)) : '' })
    .catch(() => {});
  void chrome.tabs
    .sendMessage(tabId, { type: 'WP_STREAMS_UPDATED', streams: summaries(streams) })
    .catch(() => {});
}

async function reconcile(): Promise<void> {
  const tabs = await chrome.tabs.query({});
  await sessions.reconcile(tabs);
  const changed = new Set(registry.expire());
  const remaining = new Set(tabs.map((tab) => tab.id));
  for (const tabId of registry.tabIds) {
    if (!remaining.has(tabId)) {
      registry.clearTab(tabId);
      changed.add(tabId);
    }
  }
  for (const tabId of changed) {
    if (remaining.has(tabId)) await publish(tabId);
    else await registry.persist(tabId);
  }
  if (!(await chrome.alarms.get(CLEANUP_ALARM))) {
    await chrome.alarms.create(CLEANUP_ALARM, { periodInMinutes: 2 });
  }
}

async function initialize(): Promise<void> {
  const [stored, ephemeral] = await Promise.all([
    chrome.storage.local.get(settingsKey),
    chrome.storage.session.get(null),
    chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR }),
  ]);
  chrome.action.setBadgeTextColor({ color: '#FFFFFF' }).catch(() => {});
  registry.restore(ephemeral);
  sessions.restore(ephemeral);
  const parsed = SettingsSchema.safeParse(stored[settingsKey]);
  if (parsed.success) settings = parsed.data;
  await reconcile();
}

// Serialize updates so a fast player HELLO never races tab creation, DNR rules, or storage hydration.
let pending = initialize().catch(() => console.warn('WatchParty initialization failed'));
function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const result = pending.then(work);
  pending = result.then(
    () => {},
    () => console.warn('WatchParty operation failed')
  );
  return result;
}

function observe(input: StreamObservation): void {
  void enqueue(async () => {
    const stream = registry.observeStream(input);
    if (stream && canLaunch(stream)) {
      chrome.tabs
        .get(input.tabId)
        .then((tab) => {
          if (tab) registry.updateTabPageMetadata(input.tabId, tab.url, tab.title);
        })
        .catch(() => {});
      await publish(input.tabId);
    }
  });
}

registerNetworkObserver({
  observeStream: observe,
  recordHostHeaders(tabId, url, headers, frameId, documentId, initiator) {
    void enqueue(async () => {
      if (
        registry.recordHostHeaders(tabId, url, headers, frameId, documentId, initiator) &&
        registry.getStreamsForTab(tabId).length
      ) {
        await registry.persist(tabId);
      }
    });
  },
});

type Sender = chrome.runtime.MessageSender;

function isWebTab(tab: chrome.tabs.Tab): boolean {
  return Boolean(tab.url && /^https?:\/\//.test(tab.url));
}

async function resolveTab(sender: Sender, requested: number | undefined, fallback: boolean) {
  const tabs = await chrome.tabs.query({});
  const active =
    requested === undefined
      ? (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]
      : tabs.find((tab) => tab.id === requested);
  const incognito = sender.tab?.incognito ?? active?.incognito ?? false;
  if (active && active.incognito === incognito && isWebTab(active)) return active.id;
  if (!fallback || !active?.url?.startsWith(chrome.runtime.getURL(''))) return undefined;
  return tabs
    .filter(
      (tab) =>
        tab.id !== undefined &&
        tab.incognito === incognito &&
        isWebTab(tab) &&
        available(tab.id).length > 0
    )
    .sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0]?.id;
}

async function route(message: ValidatedMessage, sender: Sender): Promise<RuntimeResponse> {
  const page = sender.url?.split('#', 1)[0]?.split('?', 1)[0];
  const ui = page === popupPage || page === playerPage;
  const senderTabId = sender.tab?.id;
  const denied = fail('INVALID_SENDER');
  if (!ui && (senderTabId === undefined || !/^https?:\/\//.test(sender.origin ?? sender.url ?? ''))) {
    return denied;
  }

  switch (message.type) {
    case 'WP_GET_SETTINGS':
      return { ok: true, settings };

    case 'WP_UPDATE_SETTINGS': {
      if (!ui) return denied;
      const next = SettingsSchema.parse({ ...settings, ...message.patch });
      await chrome.storage.local.set({ [settingsKey]: next });
      settings = next;
      return { ok: true, settings };
    }

    case 'WP_REPORT_HOOK_REQUEST': {
      if (ui || senderTabId === undefined) return denied;
      const d = message.data;
      const stream = registry.observeStream({
        tabId: senderTabId,
        frameId: sender.frameId ?? 0,
        documentId: sender.documentId,
        url: d.url,
        method: d.method,
        mimeType: d.mimeType,
        statusCode: d.statusCode,
        headers: d.headers,
        payload: d.payload,
        pageUrl: d.pageUrl || sender.url || sender.tab?.url,
        pageTitle: d.pageTitle || sender.tab?.title,
        captureSource: 'pageHook',
      });
      if (stream && canLaunch(stream)) await publish(senderTabId);
      return { ok: true };
    }

    case 'WP_REPORT_DOM_VIDEO': {
      if (ui || senderTabId === undefined) return denied;
      const stream = registry.observeStream({
        tabId: senderTabId,
        frameId: sender.frameId ?? 0,
        documentId: sender.documentId,
        url: message.data.currentSrc,
        pageUrl: message.data.pageUrl || sender.url || sender.tab?.url,
        pageTitle: message.data.pageTitle || sender.tab?.title,
        captureSource: 'dom',
      });
      if (stream && canLaunch(stream)) await publish(senderTabId);
      return { ok: true };
    }

    case 'WP_GET_TAB_STREAMS': {
      const tabId = ui ? await resolveTab(sender, message.tabId, true) : senderTabId;
      const streams = tabId === undefined ? [] : available(tabId);
      if (!ui) return { ok: true, tabId, streams: summaries(streams), settings };
      return { ok: true, tabId, streams, settings };
    }

    case 'WP_CLEAR_TAB_STREAMS': {
      if (!ui) return denied;
      const tabId = await resolveTab(sender, message.tabId, true);
      if (tabId !== undefined) {
        registry.clearTab(tabId);
        await publish(tabId);
      }
      return { ok: true };
    }

    case 'WP_OPEN_STREAM': {
      const tabId = ui ? await resolveTab(sender, message.tabId, true) : senderTabId;
      let stream: StreamCandidate | undefined;
      let streams: StreamCandidate[] = [];

      if (tabId !== undefined) {
        streams = available(tabId);
        stream = message.streamId
          ? streams.find((s) => s.id === message.streamId)
          : registry.selectBestStream(tabId, sender.frameId, message.fallbackVideoSrc);
      }

      if (!stream && message.fallbackVideoSrc && /^https?:\/\//.test(message.fallbackVideoSrc)) {
        stream = manualStream({
          url: message.fallbackVideoSrc,
          title: sender.tab?.title,
          referer: sender.tab?.url,
          method: 'GET',
          credentialsMode: 'include',
        });
      }

      if (!stream) return fail('NO_STREAM');
      const session = await sessions.open(stream, streams);
      return { ok: true, launchId: session.launchId, playerTabId: session.playerTabId };
    }

    case 'WP_OPEN_MANUAL_STREAM': {
      if (!ui) return denied;
      const session = await sessions.open(manualStream(message.data), []);
      return { ok: true, launchId: session.launchId, playerTabId: session.playerTabId };
    }
  }

  // Player-tab-only RPCs
  if (page !== playerPage || senderTabId === undefined || sender.frameId !== 0) {
    return denied;
  }

  switch (message.type) {
    case 'WP_PLAYER_HELLO':
      return { ok: true, settings, session: await sessions.hello(senderTabId, message.launchId) };
    case 'WP_PLAYER_SWITCH_STREAM':
      return {
        ok: true,
        session: await sessions.switchStream(senderTabId, message.launchId, message.streamId),
      };
    case 'WP_PLAYER_REGISTER_HOST':
      return {
        ok: true,
        session: await sessions.registerHost(senderTabId, message.launchId, message.host),
      };
    case 'WP_PLAYER_OPEN_MANUAL_IN_TAB':
      return {
        ok: true,
        session: await sessions.openManualInTab(senderTabId, message.launchId, message.data),
      };
  }
}

chrome.runtime.onMessage.addListener((raw: unknown, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return false;
  const parsed = RuntimeMessageSchema.safeParse(raw);
  if (!parsed.success) {
    reply(fail('INVALID_MESSAGE'));
    return false;
  }
  void enqueue(() => route(parsed.data, sender)).then(reply, (err) =>
    reply(fail(err instanceof Error ? err.message : 'REQUEST_FAILED'))
  );
  return true;
});

chrome.tabs.onRemoved.addListener((tabId) => {
  void enqueue(async () => {
    await sessions.close(tabId);
    registry.clearTab(tabId);
    await registry.persist(tabId);
  });
});

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.url) void enqueue(() => sessions.onNavigate(tabId, change.url!));
});

chrome.webNavigation.onCommitted.addListener(({ tabId, frameId, url }) => {
  void enqueue(async () => {
    if (frameId === 0) await sessions.onNavigate(tabId, url);
    if (!registry.hasTab(tabId)) return;
    registry.clearTab(tabId, frameId);
    await publish(tabId);
  });
});

chrome.runtime.onStartup.addListener(() => {
  void enqueue(reconcile);
});
chrome.runtime.onInstalled.addListener(() => {
  void enqueue(reconcile);
});
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === CLEANUP_ALARM) void enqueue(reconcile);
});
