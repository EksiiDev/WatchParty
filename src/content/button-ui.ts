import { createWatchPartyLogo } from './logo-svg';

export const WP_CONTROL_ATTR = 'data-watchparty-control';

export interface ControlOptions {
  label: string;
  shortLabel: string;
  streamCount: number;
  hasLiveStream: boolean;
  onClick: (event: MouseEvent) => void;
}

export interface ControlHandle {
  element: HTMLElement;
  update(options: ControlOptions): void;
  reposition?(): void;
  destroy(): void;
}

const bar = 'button[data-watchparty-control="bar"]';
const sharedCss = (selector: string) => `
  ${selector} {
    all: unset; box-sizing: border-box; position: relative; display: inline-flex;
    flex: none; align-items: center; justify-content: center; color: #F1F3F5;
    cursor: pointer; pointer-events: auto; user-select: none;
    font: 500 13px/1.4 "IBM Plex Sans", sans-serif;
  }
  ${selector} svg { flex: none; pointer-events: none; }
  ${selector}:focus-visible { outline: 2px solid #F1F3F5; outline-offset: -2px; }
  ${selector}[data-live]::after {
    content: ""; position: absolute; top: 3px; right: 3px; width: 5px; height: 5px;
    background: #E5484D; border-radius: 50%; pointer-events: none;
  }
`;

function bindButton(button: HTMLButtonElement, initial: ControlOptions, text?: HTMLSpanElement) {
  let current = initial;
  function update(options: ControlOptions) {
    current = options;
    if (button.title !== options.label) {
      button.title = options.label;
      button.setAttribute('aria-label', options.label);
    }
    if (text && text.textContent !== options.shortLabel) text.textContent = options.shortLabel;
    button.toggleAttribute('data-live', options.streamCount > 0 && options.hasLiveStream);
  }
  button.type = 'button';
  button.append(createWatchPartyLogo(text ? 18 : 22));
  if (text) button.append(text);
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick']) {
    button.addEventListener(type, (event) => event.stopPropagation());
  }
  // Retain native Enter/Space activation while isolating the player's keyboard shortcuts.
  for (const type of ['keydown', 'keyup', 'keypress'] as const) {
    button.addEventListener(type, (event) => {
      if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
    });
  }
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    current.onClick(event);
  });
  update(initial);
  return update;
}

export function createControlBarButton(options: ControlOptions, root: Document | ShadowRoot = document): ControlHandle {
  if (!root.getElementById('watchparty-injected-styles')) {
    const style = document.createElement('style');
    style.id = 'watchparty-injected-styles';
    style.textContent = sharedCss(bar) + `
      ${bar} { width: 36px; height: 32px; align-self: center; border-radius: 6px; }
      ${bar}:hover { background: #22262D; }
      ${bar}:is(:hover,:focus-visible)::before {
        content: attr(aria-label); position: absolute; bottom: calc(100% + 6px); right: 0;
        padding: 5px 9px; border: 1px solid #262A32; border-radius: 6px; background: #121417;
        color: #F1F3F5; font: inherit; white-space: nowrap; pointer-events: none; z-index: 1;
      }
    `;
    (root instanceof Document ? root.head ?? root.documentElement : root).append(style);
  }
  const element = document.createElement('button');
  element.setAttribute(WP_CONTROL_ATTR, 'bar');
  return { element, update: bindButton(element, options), destroy: () => element.remove() };
}

export function createOverlayControl(video: HTMLVideoElement, options: ControlOptions): ControlHandle {
  const element = document.createElement('div');
  element.setAttribute(WP_CONTROL_ATTR, 'overlay');
  const shadow = element.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = sharedCss('button') + `
    :host {
      position: absolute; display: block; width: max-content; pointer-events: none;
      transform: translateX(-100%); z-index: 2147483646;
    }
    button {
      gap: 6px; height: 32px; padding: 0 12px 0 9px; white-space: nowrap;
      border-radius: 16px; background: #121417; border: 1px solid #363C47;
      transition: opacity 180ms ease;
    }
    button[data-idle]:not(:hover,:focus) { opacity: .42; }
    button:hover { background: #22262D; }
    button[data-live]::after { right: 6px; }
    @media (prefers-reduced-motion: reduce) { button { transition: none; } }
  `;
  const button = document.createElement('button');
  const label = document.createElement('span');
  const update = bindButton(button, options, label);
  shadow.append(style, button);

  let timer: number;
  const wake = () => {
    button.removeAttribute('data-idle');
    clearTimeout(timer);
    timer = window.setTimeout(() => button.toggleAttribute('data-idle', true), 2600);
  };
  let parent: ParentNode | null = null;
  function observe(next: ParentNode | null) {
    parent?.removeEventListener('pointermove', wake);
    parent?.removeEventListener('focusin', wake);
    parent = next;
    parent?.addEventListener('pointermove', wake, { passive: true });
    parent?.addEventListener('focusin', wake);
    if (parent) wake();
  }

  function reposition() {
    if (parent !== video.parentNode) observe(video.parentNode);
    if (element.parentNode !== parent) parent?.append(element);
    // Measure against the containing block without changing the site's positioning or wrapping the video.
    const rect = video.getBoundingClientRect();
    const block = element.offsetParent;
    const bounds = block?.getBoundingClientRect();
    const root = !block || (block === document.body && getComputedStyle(block).position === 'static');
    const x = root ? window.scrollX : block.scrollLeft - block.clientLeft - bounds!.left;
    const y = root ? window.scrollY : block.scrollTop - block.clientTop - bounds!.top;
    element.style.left = Math.round(rect.right + x - 12) + 'px';
    element.style.top = Math.round(rect.top + y + 12) + 'px';
    element.style.visibility = rect.width < 64 || rect.height < 48 ? 'hidden' : 'visible';
    label.hidden = rect.width < 200;
  }

  return {
    element, update, reposition,
    destroy() {
      clearTimeout(timer);
      observe(null);
      element.remove();
    },
  };
}
