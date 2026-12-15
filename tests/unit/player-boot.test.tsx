import { act, cleanup, render, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createPlaybackEngine } from '../../src/player/engine/factory';
import type { PlaybackEngine } from '../../src/player/engine/types';
import { getPlayer, usePlayerStore } from '../../src/player/store/player-store';
import type { PlaybackControls } from '../../src/player/use-playback';
import { DEFAULT_SETTINGS } from '../../src/shared/constants';

vi.mock('../../src/player/engine/factory', () => ({ createPlaybackEngine: vi.fn() }));
vi.mock('../../src/player/components/InspectorSidebar', () => ({ InspectorSidebar: () => null }));
vi.mock('../../src/player/components/VideoStage', () => ({
  VideoStage: ({ videoRef }: PlaybackControls) => <video ref={videoRef} />,
}));
vi.mock('sonner', () => ({ toast: vi.fn(), Toaster: () => null }));

const launchId = '87452d03-4f76-4ac4-a5b4-914bbc04a437';
const response = {
  ok: true, session: { launchId, stream: { protocol: 'hls' }, activeHosts: [], dnrRuleIds: [] },
  settings: DEFAULT_SETTINGS,
};
let App: typeof import('../../src/player/App').App;

beforeAll(async () => {
  window.history.replaceState(null, '', '/player.html#' + launchId);
  ({ App } = await import('../../src/player/App'));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  usePlayerStore.setState(usePlayerStore.getInitialState(), true);
});

it('keeps the launch ID through StrictMode cleanup and destroys only the attached engine', async () => {
  const sendMessage = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('chrome', { runtime: { sendMessage } });
  const engine: PlaybackEngine = {
    load: vi.fn(), destroy: vi.fn(), seekToLive: vi.fn(),
    setQuality: vi.fn(), setAudio: vi.fn(), setSubtitle: vi.fn(),
  };
  vi.mocked(createPlaybackEngine).mockResolvedValue(engine);
  const view = render(<StrictMode><App /></StrictMode>);
  await waitFor(() => expect(engine.load).toHaveBeenCalledOnce());
  expect(window.location.hash).toBe('');
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'WP_PLAYER_HELLO', launchId });
  expect(engine.destroy).not.toHaveBeenCalled();
  view.unmount();
  expect(engine.destroy).toHaveBeenCalledOnce();
});

it('discards a late HELLO response after unmount', async () => {
  let finish!: (value: typeof response) => void;
  const sendMessage = vi.fn(() => new Promise<typeof response>((resolve) => { finish = resolve; }));
  vi.stubGlobal('chrome', { runtime: { sendMessage } });
  const view = render(<StrictMode><App /></StrictMode>);
  await waitFor(() => expect(sendMessage).toHaveBeenCalledOnce());
  view.unmount();
  await act(async () => finish(response));
  expect(getPlayer().session).toBeNull();
  expect(createPlaybackEngine).not.toHaveBeenCalled();
});
