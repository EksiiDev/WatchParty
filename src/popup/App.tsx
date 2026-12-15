import { IconBrandGithub, IconExternalLink } from '@tabler/icons-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { WatchPartyMark } from '../components/WatchPartyMark';
import { Button } from '../components/ui/button';
import { Separator } from '../components/ui/separator';
import { Switch } from '../components/ui/switch';
import { TooltipProvider } from '../components/ui/tooltip';
import { AUTHOR_GITHUB_URL, AUTHOR_HANDLE, DEFAULT_SETTINGS, EXTENSION_VERSION } from '../shared/constants';
import { t, type TranslationKey } from '../shared/i18n';
import type { RuntimeMessage, RuntimeResponse } from '../shared/messages';
import type { Language, LatencyPreset, StreamCandidate, WatchPartySettings } from '../shared/types';
import { ManualLauncher } from './ManualLauncher';
import { StreamList } from './StreamList';

async function request(message: RuntimeMessage) {
  const response: RuntimeResponse = await chrome.runtime.sendMessage(message);
  if (!response?.ok) throw new Error('WatchParty request failed');
  return response;
}

interface SegmentsProps<T extends string> {
  label: string;
  value: T;
  options: [T, string, string?][];
  onChange(value: T): void;
  compact?: boolean;
}

function Segments<T extends string>({ label, value, options, onChange, compact }: SegmentsProps<T>) {
  return (
    <fieldset className="min-w-0">
      <legend className={compact ? 'sr-only' : 'mb-2 text-[14px] font-medium'}>{label}</legend>
      <div className="flex gap-0.5 rounded-[6px] border border-[#262A32] bg-[#0B0C0E] p-0.5">
        {options.map(([id, text, description]) => (
          <label key={id} className={compact ? 'segment' : 'segment h-8 flex-auto'} title={description}>
            <input
              className="sr-only" type="radio" name={label} value={id}
              checked={id === value} onChange={() => onChange(id)}
            />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function App() {
  const [settings, setSettings] = useState<WatchPartySettings>(DEFAULT_SETTINGS);
  const [streams, setStreams] = useState<StreamCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<TranslationKey>();
  const tabId = useRef<number>(undefined);
  const noticeTimer = useRef<number>(undefined);
  const { language } = settings;

  const notify = useCallback((key: TranslationKey) => {
    clearTimeout(noticeTimer.current);
    setNotice(key);
    noticeTimer.current = window.setTimeout(() => setNotice(undefined), 2600);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const result = await request({ type: 'WP_GET_TAB_STREAMS', tabId: tabId.current });
      tabId.current = result.tabId;
      if (result.settings) setSettings(result.settings);
      setStreams((result.streams ?? []).filter((s): s is StreamCandidate => 'requestContext' in s));
    } catch {
      notify('requestFailed');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    void refresh();
    // The worker sends summaries to content scripts. The popup reads full rows on session changes.
    let pending: number | undefined;
    function onChange(changes: Record<string, chrome.storage.StorageChange>, area: string) {
      if (area !== 'session' || !changes['wp.streams.v2.' + tabId.current] || pending !== undefined) return;
      pending = window.setTimeout(() => {
        pending = undefined;
        void refresh();
      }, 250);
    }
    chrome.storage.onChanged.addListener(onChange);
    return () => {
      chrome.storage.onChanged.removeListener(onChange);
      clearTimeout(pending);
      clearTimeout(noticeTimer.current);
    };
  }, [refresh]);

  async function update(patch: Partial<WatchPartySettings>) {
    try {
      const result = await request({ type: 'WP_UPDATE_SETTINGS', patch });
      if (result.settings) setSettings(result.settings);
    } catch {
      notify('requestFailed');
    }
  }

  async function openPlayer(message?: Extract<RuntimeMessage, { type: 'WP_OPEN_STREAM' | 'WP_OPEN_MANUAL_STREAM' }>) {
    if (busy) return;
    setBusy(true);
    try {
      if (message) await request(message);
      else await chrome.tabs.create({ url: chrome.runtime.getURL('player.html') });
    } catch {
      notify('requestFailed');
    } finally {
      setBusy(false);
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      notify('copied');
    } catch {
      notify('copyFailed');
    }
  }

  return (
    <TooltipProvider delayDuration={350}>
      <div className="relative bg-[#121417]">
        <header className="flex h-[62px] items-center gap-2 border-b border-[#262A32] px-4">
          <WatchPartyMark />
          <h1 className="mr-auto text-[18px] font-semibold">WatchParty</h1>
          <Segments<Language>
            compact label={t(language, 'language')} value={language}
            options={[['tr', 'TR', 'Türkçe'], ['en', 'EN', 'English']]}
            onChange={(language) => void update({ language })}
          />
          <Button variant="secondary" disabled={busy} onClick={() => void openPlayer()}>
            {t(language, 'openPlayerEmpty')}
            <IconExternalLink size={15} stroke={1.75} aria-hidden />
          </Button>
        </header>
        <main className="max-h-[490px] overflow-y-auto">
          <StreamList
            language={language} streams={streams} loading={loading} busy={busy}
            onRefresh={() => {
              setLoading(true);
              void refresh();
            }}
            onCopy={copy}
            onWatch={(stream) => void openPlayer({ type: 'WP_OPEN_STREAM', tabId: stream.tabId, streamId: stream.id })}
          />
          <Separator />
          <div className="px-4 py-3.5">
            <Segments<LatencyPreset>
              label={t(language, 'latencyMode')}
              value={settings.latencyPreset}
              options={[
                ['ultra', t(language, 'presetUltra'), t(language, 'presetUltraDesc')],
                ['balanced', t(language, 'presetBalanced'), t(language, 'presetBalancedDesc')],
                ['stable', t(language, 'presetStable'), t(language, 'presetStableDesc')],
              ]}
              onChange={(latencyPreset) => void update({ latencyPreset })}
            />
          </div>
          <Separator />
          <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-3">
            <label className="cursor-pointer text-[13px] font-medium" htmlFor="in-page">
              {t(language, 'inPageButtonLabel')}
            </label>
            <Switch
              id="in-page" checked={settings.showInPageButton}
              onCheckedChange={(showInPageButton) => void update({ showInPageButton })}
            />
          </div>
          <Separator />
          <ManualLauncher
            language={language} busy={busy}
            onLaunch={(data) => void openPlayer({ type: 'WP_OPEN_MANUAL_STREAM', data })}
          />
        </main>
        <footer className="flex h-11 items-center justify-between border-t border-[#262A32] bg-[#0B0C0E] px-4 text-[12px] text-[#A2AAB6]">
          <span className="font-mono">v{EXTENSION_VERSION} &middot; MIT</span>
          <Button asChild variant="ghost" size="sm" className="-mr-2">
            <a href={AUTHOR_GITHUB_URL} target="_blank" rel="noopener noreferrer">
              <IconBrandGithub size={16} stroke={1.75} aria-hidden />
              {AUTHOR_HANDLE}
            </a>
          </Button>
        </footer>
        {notice && (
          <p role="status" className="pointer-events-none absolute right-3 bottom-12 rounded-[8px] bg-[#22262D] px-3 py-2 text-[13px] shadow-[0_8px_24px_rgba(0,0,0,0.5)]">
            {t(language, notice)}
          </p>
        )}
      </div>
    </TooltipProvider>
  );
}
