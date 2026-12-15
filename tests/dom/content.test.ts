import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, HOOK_CHANNEL } from '../../src/shared/constants';
import type { StreamsUpdatedMessage } from '../../src/shared/messages';

const sendMessage = vi.fn().mockResolvedValue({ ok: true, streams: [], settings: DEFAULT_SETTINGS });
const onMessage = vi.fn<(callback: (message: StreamsUpdatedMessage) => void) => void>();
const onChange = vi.fn();
const unobserve = vi.fn();
const frames: FrameRequestCallback[] = [];

async function flushFrame() {
  await Promise.resolve(); // Deliver the pending mutation records first.
  for (const frame of frames.splice(0)) frame(0);
  await Promise.resolve();
}

beforeAll(async () => {
  vi.stubGlobal('chrome', {
    runtime: { sendMessage, onMessage: { addListener: onMessage } },
    storage: { onChanged: { addListener: onChange } },
  });
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame));
  vi.stubGlobal('ResizeObserver', class {
    observe = vi.fn();
    unobserve = unobserve;
  });
  await import('../../src/content/index');
  await flushFrame();
});

afterAll(() => {
  vi.unstubAllGlobals();
});

it('hydrates and forwards same-window manifest metadata without dropping POST fields', () => {
  expect(sendMessage).toHaveBeenCalledWith({ type: 'WP_GET_TAB_STREAMS' });
  const data = {
    url: 'https://media.example.test/playlist',
    method: 'POST',
    headers: [{ name: 'Content-Type', value: 'application/json' }],
    payload: { kind: 'json', contentType: 'application/json', value: '{}', byteLength: 2 },
    mimeType: 'application/vnd.apple.mpegurl',
    statusCode: 200,
    pageTitle: 'Example',
    pageUrl: location.href,
    timestamp: 1234,
  };
  const dispatch = (source: Window | null, channel: string) => window.dispatchEvent(
    new MessageEvent('message', { data: { channel, ...data }, origin: window.origin, source }),
  );
  sendMessage.mockClear();
  dispatch(null, HOOK_CHANNEL);
  dispatch(window, 'unrelated');
  expect(sendMessage).not.toHaveBeenCalled();
  dispatch(window, HOOK_CHANNEL);
  expect(sendMessage).toHaveBeenCalledWith({ type: 'WP_REPORT_HOOK_REQUEST', data });
});

it('keeps the same overlay during page churn, promotes it once, and cleans up on removal', async () => {
  const root = document.createElement('div');
  const video = document.createElement('video');
  root.append(video);
  document.body.append(root);
  await flushFrame();
  const overlay = root.querySelector('[data-watchparty-control="overlay"]')!;
  const button = overlay.shadowRoot!.querySelector('button')!;
  expect(frames).toHaveLength(0);
  expect(button.hasAttribute('data-live')).toBe(false);

  onMessage.mock.calls[0]![0]({
    type: 'WP_STREAMS_UPDATED',
    streams: [{ id: 'one', protocol: 'dash', isMaster: true, isLive: true }],
  });
  root.append(document.createElement('div'));
  document.dispatchEvent(new Event('fullscreenchange'));
  await flushFrame();
  expect(overlay.isConnected).toBe(true);
  expect(button.hasAttribute('data-live')).toBe(true);
  expect(frames).toHaveLength(0);

  const bar = document.createElement('div');
  bar.innerHTML = '<button aria-label="Play"></button><button aria-label="Full screen"></button>';
  root.append(bar);
  await flushFrame();
  expect(overlay.isConnected).toBe(false);
  expect(root.querySelectorAll('[data-watchparty-control]')).toHaveLength(1);
  const inserted = bar.querySelector('[data-watchparty-control="bar"]')!;
  expect(inserted.nextElementSibling?.getAttribute('aria-label')).toBe('Full screen');
  expect(frames).toHaveLength(0);

  const bubbled = vi.fn();
  for (const type of ['pointerdown', 'mousedown', 'click']) {
    root.addEventListener(type, bubbled);
    inserted.dispatchEvent(new MouseEvent(type, { bubbles: true }));
  }
  expect(bubbled).not.toHaveBeenCalled();
  bar.remove();
  await flushFrame();
  expect(root.querySelector('[data-watchparty-control="overlay"]')).toBeTruthy();
  const change = (showInPageButton: boolean) => onChange.mock.calls[0]![0]({
    'wp.settings.v1': { newValue: { ...DEFAULT_SETTINGS, showInPageButton } },
  }, 'local');
  change(false);
  await flushFrame();
  expect(root.querySelector('[data-watchparty-control]')).toBeNull();
  change(true);
  await flushFrame();
  expect(root.querySelectorAll('[data-watchparty-control]')).toHaveLength(1);
  root.remove();
  await flushFrame();
  expect(unobserve).toHaveBeenCalledWith(video);
  expect(root.querySelector('[data-watchparty-control]')).toBeNull();
  expect(frames).toHaveLength(0);
});
