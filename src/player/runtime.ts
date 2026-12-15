import { toast } from 'sonner';
import type { RuntimeMessage, RuntimeResponse } from '../shared/messages';
import type { ManualStreamLaunch, WatchPartySettings } from '../shared/types';
import { labels } from './labels';
import { getPlayer, setPlayer } from './store/player-store';

export async function request(message: RuntimeMessage) {
  const response: RuntimeResponse = await chrome.runtime.sendMessage(message);
  if (!response?.ok) throw new Error('WatchParty request failed');
  return response;
}

export function notifyFailure() {
  toast(labels[getPlayer().settings.language].requestFailed);
}

export async function updateSettings(patch: Partial<WatchPartySettings>) {
  try {
    const { settings } = await request({ type: 'WP_UPDATE_SETTINGS', patch });
    if (settings) setPlayer({ settings });
  } catch {
    notifyFailure();
  }
}

export async function changeSource(source: ManualStreamLaunch | string) {
  const launchId = getPlayer().session?.launchId;
  try {
    const response = typeof source === 'string'
      ? await request({ type: 'WP_PLAYER_SWITCH_STREAM', launchId: launchId!, streamId: source })
      : await request({ type: 'WP_PLAYER_OPEN_MANUAL_IN_TAB', launchId, data: source });
    if (!response.session) throw new Error('Missing player session');
    getPlayer().resetPlayback();
    setPlayer({ session: response.session, activeTab: 'live' });
  } catch {
    notifyFailure();
  }
}
