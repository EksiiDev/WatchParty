import {
  createControlBarButton, createOverlayControl, WP_CONTROL_ATTR,
  type ControlHandle, type ControlOptions,
} from './button-ui';

export const PLAYER_ADAPTERS = [
  { id: 'videojs', priority: 100, bar: '.vjs-control-bar', full: '.vjs-fullscreen-control' },
  { id: 'shaka', priority: 95, bar: '.shaka-controls-button-panel', full: '.shaka-fullscreen-button' },
  { id: 'jwplayer', priority: 90, bar: '.jw-button-container', full: '.jw-icon-fullscreen' },
  { id: 'plyr', priority: 85, bar: '.plyr__controls', full: '[data-plyr="fullscreen"]' },
  { id: 'clappr', priority: 80, bar: '.media-control-right-panel, [data-media-control] .media-control-layer', full: '[data-fullscreen], [data-fullscreen-button]' },
  { id: 'bitmovin', priority: 75, bar: '.bmpui-ui-controlbar', full: '.bmpui-ui-fullscreentogglebutton' },
  { id: 'generic-bar', priority: 50 },
  { id: 'overlay-fallback', priority: 10 },
] as const;

type AdapterId = (typeof PLAYER_ADAPTERS)[number]['id'];
export interface MountedControl {
  adapterId: AdapterId;
  handle: ControlHandle;
}

interface Target {
  adapterId: AdapterId;
  bar: Element;
  before: Element | null;
}

const mounted = new WeakMap<HTMLVideoElement, MountedControl>();
const labels = [
  /full[ -]?screen|tam\s*ekran/i,
  /\b(play|pause|oynat|duraklat|durdur)\b/i,
  /volume|mute|\bses(?:i|siz|li)?\b/i,
];

function genericTarget(scope: ParentNode, video: HTMLVideoElement): Target | undefined {
  const groups = new Map<Element, Map<number, Element>>();
  for (const button of scope.querySelectorAll('button, [role="button"], input[type="button"]')) {
    if (button.hasAttribute(WP_CONTROL_ATTR)) continue;
    const label = button.getAttribute('aria-label') || button.getAttribute('title') || button.textContent || '';
    const kind = labels.findIndex((pattern) => pattern.test(label));
    if (kind < 0) continue;
    let parent = button.parentElement;
    for (let i = 0; i < 4 && parent && !parent.contains(video); i++, parent = parent.parentElement) {
      let group = groups.get(parent);
      if (!group) groups.set(parent, group = new Map());
      group.set(kind, button);
    }
  }

  let best: Target | undefined;
  let bestScore = 0;
  for (const [bar, group] of groups) {
    if (group.size < 2) continue;
    const toolbar = bar.matches('[role="toolbar"], [class*="control" i], [class*="bar" i]');
    const score = group.size * 4 + (group.has(0) ? 2 : 0) + Number(toolbar);
    if (score <= bestScore) continue;
    bestScore = score;
    const before = group.get(0) ?? null;
    best = { adapterId: 'generic-bar', bar: before?.parentElement ?? bar, before };
  }
  return best;
}

function findTarget(video: HTMLVideoElement): Target | undefined {
  // Stay inside one player's tree, even on pages with several adjacent video players.
  const parent = video.parentElement;
  if (!parent || parent === document.body) return;
  let scope: HTMLElement = parent;
  for (let depth = 0; depth < 5; depth++) {
    const outer = scope.parentElement;
    if (!outer || outer === document.body || outer.querySelectorAll('video').length > 1) break;
    if (scope.matches('.video-js, .shaka-video-container, .jwplayer, .plyr, [data-player], [role="application"]')) break;
    scope = outer;
  }

  for (const adapter of PLAYER_ADAPTERS) {
    if (!('bar' in adapter)) break;
    const bar = scope.querySelector(adapter.bar);
    if (!bar) continue;
    const before = bar.querySelector(adapter.full);
    const fallback = adapter.id === 'bitmovin' ? bar.querySelector('.bmpui-container-wrapper') : null;
    return { adapterId: adapter.id, bar: before?.parentElement ?? fallback ?? bar, before };
  }
  return genericTarget(scope, video);
}

export function hasControlBarAdapterMatch(video: HTMLVideoElement) {
  return Boolean(findTarget(video));
}

export function mountWatchPartyControl(video: HTMLVideoElement, options: ControlOptions): MountedControl | undefined {
  if (!video.parentNode) return;
  const previous = mounted.get(video);
  const target = findTarget(video);
  const adapterId = target?.adapterId ?? 'overlay-fallback';
  if (previous?.adapterId === adapterId && previous.handle.element.isConnected) {
    const { handle } = previous;
    if (target && (handle.element.parentNode !== target.bar || handle.element.nextElementSibling !== target.before)) {
      target.bar.insertBefore(handle.element, target.before);
    }
    handle.update(options);
    handle.reposition?.();
    return previous;
  }
  previous?.handle.destroy();
  const tree = target?.bar.getRootNode();
  const handle = target
    ? createControlBarButton(options, tree instanceof ShadowRoot ? tree : document)
    : createOverlayControl(video, options);
  if (target) target.bar.insertBefore(handle.element, target.before);
  handle.reposition?.();
  const result = { adapterId, handle };
  mounted.set(video, result);
  return result;
}
