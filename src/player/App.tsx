import { IconInfoCircle, IconKeyboard, IconLayoutSidebarRight, type TablerIcon } from '@tabler/icons-react';
import { useEffect } from 'react';
import { Toaster } from 'sonner';
import { WatchPartyMark } from '../components/WatchPartyMark';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Separator } from '../components/ui/separator';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../components/ui/tooltip';
import { EXTENSION_VERSION } from '../shared/constants';
import { protocolLabel } from '../shared/media-types';
import { InspectorSidebar } from './components/InspectorSidebar';
import { AuthorLink, PlayerDialogs } from './components/PlayerDialogs';
import { VideoStage } from './components/VideoStage';
import { useLabels } from './labels';
import { request, updateSettings } from './runtime';
import { setPlayer, toggleSidebar, usePlayerStore } from './store/player-store';
import { usePlayback } from './use-playback';

const INITIAL_LAUNCH_ID = window.location.hash.slice(1);
if (INITIAL_LAUNCH_ID) {
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
}

function Tool({
  icon: Icon, label, action, pressed,
}: { icon: TablerIcon; label: string; action(): void; pressed?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost" size="icon" aria-label={label} aria-pressed={pressed}
          className="aria-pressed:bg-[#22262D] aria-pressed:text-[#F1F3F5]" onClick={action}
        >
          <Icon size={18} stroke={1.75} aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function StudioBar({ expanded }: { expanded: boolean }) {
  const text = useLabels();
  const stream = usePlayerStore((s) => s.session?.stream);
  const language = usePlayerStore((s) => s.settings.language);
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-[#262A32] bg-[#121417] px-4 max-sm:gap-1 max-sm:px-2">
      <WatchPartyMark size={28} className="shrink-0" />
      <h1 className="text-[16px] font-semibold max-[480px]:hidden">WatchParty</h1>
      {stream && (
        <>
          <Separator orientation="vertical" className="mx-2 h-5 max-sm:hidden" />
          <p className="truncate text-[14px] font-medium">{stream.pageTitle || stream.mediaHost}</p>
          <Badge className="text-[12px] max-sm:hidden">{protocolLabel(stream.protocol)}</Badge>
        </>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        <div role="group" aria-label={text.language} className="mr-2 flex gap-0.5 rounded-[6px] border border-[#262A32] bg-[#0B0C0E] p-0.5">
          {(['tr', 'en'] as const).map((lang) => (
            <Button
              key={lang} variant="ghost" size="sm" className="h-[26px] min-w-[30px] px-1.5 aria-pressed:border-[#363C47] aria-pressed:bg-[#22262D] aria-pressed:text-[#F1F3F5]"
              aria-pressed={language === lang} onClick={() => void updateSettings({ language: lang })}
            >
              {lang.toUpperCase()}
            </Button>
          ))}
        </div>
        <Tool icon={IconKeyboard} label={text.shortcutsTitle} action={() => setPlayer({ shortcutsOpen: true })} />
        <Tool icon={IconInfoCircle} label={text.aboutTitle} action={() => setPlayer({ aboutOpen: true })} />
        <Tool icon={IconLayoutSidebarRight} label={text.inspector} action={toggleSidebar} pressed={expanded} />
        <Separator orientation="vertical" className="mx-2 h-5 max-sm:hidden" />
        <div className="max-sm:hidden"><AuthorLink /></div>
      </div>
    </header>
  );
}

function StatusBar() {
  const text = useLabels();
  const state = usePlayerStore((s) => s.engineState);
  const width = usePlayerStore((s) => s.telemetry.width);
  const height = usePlayerStore((s) => s.telemetry.height);
  const rules = usePlayerStore((s) => s.session?.dnrRuleIds.length ?? 0);
  return (
    <footer className="flex h-8 shrink-0 items-center gap-4 border-t border-[#262A32] bg-[#0B0C0E] px-4 text-[12px] text-[#A2AAB6] max-sm:gap-2 max-sm:px-2">
      <span role="status" className={state === 'error' ? 'text-[#D29922]' : 'truncate'}>{text[state]}</span>
      {width > 0 && <span className="shrink-0 font-mono">{width} × {height}</span>}
      <span title={text.dnrRulesActive} className="shrink-0 font-mono">DNR {rules}</span>
      <div className="ml-auto -mr-2 flex items-center gap-2">
        <span className="font-mono whitespace-nowrap max-sm:hidden">WatchParty v{EXTENSION_VERSION} &middot; MIT</span>
        <AuthorLink />
      </div>
    </footer>
  );
}

export function App() {
  const controls = usePlayback();
  const theater = usePlayerStore((s) => s.theaterMode);
  const expanded = usePlayerStore((s) => s.sidebarOpen && !s.theaterMode);
  const language = usePlayerStore((s) => s.settings.language);
  const title = usePlayerStore((s) => s.session?.stream.pageTitle);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = title ? title + ' | WatchParty' : 'WatchParty';
  }, [language, title]);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      // Let StrictMode's initial cleanup run before sending the tab-bound handshake.
      await Promise.resolve();
      if (cancelled) return;
      if (INITIAL_LAUNCH_ID) setPlayer({ engineState: 'connecting' });
      try {
        const response = await request(INITIAL_LAUNCH_ID
          ? { type: 'WP_PLAYER_HELLO', launchId: INITIAL_LAUNCH_ID }
          : { type: 'WP_GET_SETTINGS' });
        if (cancelled) return;
        const { settings, session } = response;
        setPlayer({
          ...(settings && { settings, sidebarOpen: settings.enableStatsSidebar }),
          session: session ?? null, activeTab: session ? 'live' : 'manual',
          engineState: session ? 'connecting' : INITIAL_LAUNCH_ID ? 'error' : 'idle',
        });
      } catch {
        if (!cancelled) setPlayer({ engineState: INITIAL_LAUNCH_ID ? 'error' : 'idle', activeTab: 'manual' });
      }
    }
    void boot();
    return () => { cancelled = true; };
  }, []);

  return (
    <TooltipProvider delayDuration={350}>
      <div className="flex h-dvh flex-col">
        {!theater && <StudioBar expanded={expanded} />}
        <main className="monitor flex min-h-0 flex-1">
          <VideoStage {...controls} />
          {expanded && <InspectorSidebar seek={controls.seek} />}
        </main>
        {!theater && <StatusBar />}
      </div>
      <PlayerDialogs />
      <Toaster theme="dark" position="bottom-right" />
    </TooltipProvider>
  );
}
