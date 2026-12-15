import { IconArrowDown, IconArrowUp, IconBrandGithub } from '@tabler/icons-react';
import { WatchPartyMark } from '../../components/WatchPartyMark';
import { Button } from '../../components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '../../components/ui/dialog';
import { Separator } from '../../components/ui/separator';
import { AUTHOR_GITHUB_URL, AUTHOR_HANDLE, EXTENSION_VERSION } from '../../shared/constants';
import { useLabels } from '../labels';
import { setPlayer, usePlayerStore } from '../store/player-store';

export function AuthorLink() {
  return (
    <Button asChild variant="ghost" size="sm">
      <a href={AUTHOR_GITHUB_URL} target="_blank" rel="noopener noreferrer" aria-label={AUTHOR_HANDLE}>
        <IconBrandGithub size={16} stroke={1.75} aria-hidden />
        <span>{AUTHOR_HANDLE}</span>
      </a>
    </Button>
  );
}

const libraries = ['hls.js', 'dash.js', 'mpegts.js', 'Media Chrome', 'Radix UI', 'uPlot', 'Tabler Icons', 'Sonner', 'IBM Plex'];

export function PlayerDialogs() {
  const text = useLabels();
  const about = usePlayerStore((s) => s.aboutOpen);
  const shortcuts = usePlayerStore((s) => s.shortcutsOpen);
  const keys = [
    [text.play + ' / ' + text.pause, text.space + ' / K'],
    [text.catchUpLive, 'L'], [text.mute + ' / ' + text.unmute, 'M'],
    [text.fullscreen, 'F'], [text.theaterMode, 'T'], [text.pip, 'P'], [text.inspector, 'I'],
    [text.volume, null],
  ] as const;
  return (
    <>
      <Dialog open={shortcuts} onOpenChange={(shortcutsOpen) => setPlayer({ shortcutsOpen })}>
        <DialogContent className="max-w-sm" closeLabel={text.close} aria-describedby={undefined}>
          <DialogTitle>{text.shortcutsTitle}</DialogTitle>
          <dl className="divide-y divide-[#262A32]">
            {keys.map(([label, key]) => (
              <div key={label} className="flex items-center justify-between py-2">
                <dt>{label}</dt>
                <dd><kbd className="flex min-w-7 items-center justify-center gap-1 rounded-[6px] border border-[#363C47] bg-[#191C21] px-2 py-1 font-mono text-[12px]">
                  {key ?? <><IconArrowUp size={16} stroke={1.75} /><IconArrowDown size={16} stroke={1.75} /></>}
                </kbd></dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>
      <Dialog open={about} onOpenChange={(aboutOpen) => setPlayer({ aboutOpen })}>
        <DialogContent closeLabel={text.close} className="max-w-sm">
          <DialogHeader className="flex items-center gap-3">
            <WatchPartyMark size={38} />
            <div>
              <DialogTitle>{text.aboutTitle}</DialogTitle>
              <DialogDescription>v{EXTENSION_VERSION} &middot; MIT</DialogDescription>
            </div>
          </DialogHeader>
          <div className="flex items-center justify-between">
            <span>{text.craftedBy}</span><AuthorLink />
          </div>
          <Separator />
          <div>
            <h3 className="mb-2 text-[14px] font-medium">{text.libraries}</h3>
            <ul className="grid grid-cols-3 gap-y-2 text-[#A2AAB6]">
              {libraries.map((name) => <li key={name}>{name}</li>)}
            </ul>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
