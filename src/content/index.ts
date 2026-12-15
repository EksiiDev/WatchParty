import { DEFAULT_SETTINGS, HOOK_CHANNEL, MAX_URL_LENGTH } from '../shared/constants';
import { controlLabels } from '../shared/control-labels';
import { classifyStreamCandidate } from '../shared/media-types';
import type { RuntimeMessage, RuntimeResponse, StreamsUpdatedMessage } from '../shared/messages';
import type { PageHookNetworkEvent, WatchPartySettings } from '../shared/types';
import { hasControlBarAdapterMatch, mountWatchPartyControl, type MountedControl } from './adapters';
import { WP_CONTROL_ATTR } from './button-ui';

let settings: WatchPartySettings | undefined;
let streams: StreamsUpdatedMessage['streams'] = [];
let receivedUpdate = false;
const controllers = new WeakMap<HTMLVideoElement, VideoController>();
const videos = new Set<HTMLVideoElement>();
const ownNodes = `[${WP_CONTROL_ATTR}], #watchparty-injected-styles, #watchparty-toast-notice`;

async function send(message: RuntimeMessage): Promise<RuntimeResponse | undefined> {
  try {
    return await chrome.runtime.sendMessage(message);
  } catch {
    // An extension reload can invalidate a content script in a still-open tab.
    return undefined;
  }
}

window.addEventListener('message', (event: MessageEvent<PageHookNetworkEvent>) => {
  if (event.source !== window || event.origin !== window.origin || event.data?.channel !== HOOK_CHANNEL) return;
  const { url, method, headers, payload, mimeType, statusCode, pageUrl, pageTitle, timestamp } = event.data;
  if (typeof url !== 'string' || (mimeType !== undefined && typeof mimeType !== 'string')) return;
  if (!classifyStreamCandidate(url, mimeType, statusCode).eligible) return;
  void send({
    type: 'WP_REPORT_HOOK_REQUEST',
    data: { url, method, headers, payload, mimeType, statusCode, pageUrl, pageTitle, timestamp },
  });
});

let noticeTimer: number;
const notice = document.createElement('div');
function showNotice(message: string) {
  notice.id = 'watchparty-toast-notice';
  notice.setAttribute('role', 'status');
  notice.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:2147483647;pointer-events:none;background:#121417;border:1px solid #262A32;border-radius:8px;color:#F1F3F5;padding:8px 12px;font:500 13px/1.4 "IBM Plex Sans",sans-serif';
  notice.textContent = message;
  (document.fullscreenElement ?? document.body).append(notice);
  clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => notice.remove(), 3000);
}

function sourceOf(video: HTMLVideoElement) {
  const src = video.currentSrc || video.src || video.querySelector('source')?.src;
  return src && src.length <= MAX_URL_LENGTH ? src : undefined;
}

class VideoController {
  private mounted?: MountedControl;
  private lastSrc?: string;
  private opening = false;

  constructor(readonly video: HTMLVideoElement) {
    resize.observe(video);
    video.addEventListener('loadedmetadata', schedule);
    video.addEventListener('loadstart', schedule);
  }

  private open = async (event: MouseEvent) => {
    if (!event.isTrusted || this.opening) return;
    this.opening = true;
    const { video } = this;
    const fallbackVideoSrc = sourceOf(video);
    const wasPlaying = !video.paused;
    if (wasPlaying) video.pause();
    const response = await send({ type: 'WP_OPEN_STREAM', fallbackVideoSrc });
    this.opening = false;
    if (!response?.ok) {
      if (wasPlaying && video.isConnected && fallbackVideoSrc === sourceOf(video)) {
        void video.play().catch(() => {});
      }
      const labels = controlLabels[settings?.language ?? DEFAULT_SETTINGS.language];
      showNotice(response?.error === 'NO_STREAM' ? labels.noStreamsDetected : labels.reloadHint);
    }
  };

  refresh() {
    const src = sourceOf(this.video);
    if (src !== this.lastSrc) {
      this.lastSrc = src;
      if (src && /^https?:\/\//i.test(src)) {
        void send({
          type: 'WP_REPORT_DOM_VIDEO',
          data: { currentSrc: src, pageUrl: location.href.slice(0, MAX_URL_LENGTH), pageTitle: document.title.slice(0, 512) },
        });
      }
    }
    if (!settings?.showInPageButton) {
      this.mounted?.handle.destroy();
      this.mounted = undefined;
      return;
    }
    const options = {
      label: controlLabels[settings.language].watchFromSource,
      shortLabel: controlLabels[settings.language].watchFromSourceShort,
      streamCount: streams.length,
      hasLiveStream: streams.some((s) => s.isLive),
      onClick: this.open,
    };
    // Preserve the shadow root, focus and idle timer until an actual bar becomes available.
    if (this.mounted?.adapterId === 'overlay-fallback' && !hasControlBarAdapterMatch(this.video)) {
      this.mounted.handle.update(options);
      this.mounted.handle.reposition?.();
      return;
    }
    this.mounted = mountWatchPartyControl(this.video, options);
  }

  destroy() {
    resize.unobserve(this.video);
    this.video.removeEventListener('loadedmetadata', schedule);
    this.video.removeEventListener('loadstart', schedule);
    this.mounted?.handle.destroy();
  }
}

let queued = false;
function schedule() {
  if (queued || !videos.size) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    for (const video of videos) {
      const controller = controllers.get(video)!;
      if (!video.isConnected) {
        controller.destroy();
        controllers.delete(video);
        videos.delete(video);
      } else {
        controller.refresh();
      }
    }
  });
}

const resize = new ResizeObserver(schedule);
const observer = new MutationObserver((records) => {
  const added = new Set<Element>();
  let changed = false;
  for (const record of records) {
    if (record.target instanceof Element && record.target.closest(ownNodes)) continue;
    if (record.type === 'attributes') {
      changed = true;
      continue;
    }
    for (const node of record.addedNodes) {
      if (node instanceof Element && node.isConnected && !node.matches(ownNodes)) added.add(node);
    }
    for (const node of record.removedNodes) {
      if (node instanceof Element && !node.matches(ownNodes)) changed = true;
    }
  }
  // A single document parse can report both a whole subtree and each descendant.
  for (const node of added) {
    if (!node.parentElement || !added.has(node.parentElement)) discover(node);
  }
  if (changed || added.size) schedule();
});

function discover(element: Element) {
  if (element.matches(ownNodes)) return;
  if (element instanceof HTMLVideoElement && !controllers.has(element)) {
    controllers.set(element, new VideoController(element));
    videos.add(element);
  }
  if (element instanceof HTMLElement && (element.localName.includes('-') || element.localName === 'div')) {
    const shadow = element.shadowRoot ?? chrome.dom?.openOrClosedShadowRoot(element);
    if (shadow) observe(shadow);
  }
  for (const child of element.children) discover(child);
}

function observe(root: Document | ShadowRoot) {
  observer.observe(root, {
    subtree: true, childList: true, attributes: true,
    attributeFilter: ['src', 'controls', 'aria-label', 'title'],
  });
  for (const child of root.children) discover(child);
}

chrome.runtime.onMessage.addListener((message: StreamsUpdatedMessage) => {
  if (message.type !== 'WP_STREAMS_UPDATED') return;
  receivedUpdate = true;
  streams = message.streams;
  schedule();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes['wp.settings.v1']) return;
  settings = (changes['wp.settings.v1'].newValue as WatchPartySettings | undefined) ?? DEFAULT_SETTINGS;
  schedule();
});

observe(document);
document.addEventListener('fullscreenchange', schedule);
window.addEventListener('resize', schedule);
schedule();
void send({ type: 'WP_GET_TAB_STREAMS' }).then((response) => {
  if (!response?.ok) return;
  settings ??= response.settings ?? DEFAULT_SETTINGS;
  if (!receivedUpdate) streams = response.streams ?? [];
  schedule();
});
