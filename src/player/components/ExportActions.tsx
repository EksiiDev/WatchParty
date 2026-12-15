import { IconBrandVlc, IconCopy, IconDownload, IconTerminal2 } from '@tabler/icons-react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button';
import { useLabels } from '../labels';

export function ExportActions({ url }: { url: string }) {
  const text = useLabels();
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast(text.copied);
    } catch {
      toast(text.copyFailed);
    }
  }

  function download() {
    const link = document.createElement('a');
    const playlist = new Blob(['#EXTM3U\n', url, '\n'], { type: 'audio/x-mpegurl' });
    link.href = URL.createObjectURL(playlist);
    link.download = 'WatchParty.m3u';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    toast(text.downloaded);
  }

  // URL-encode apostrophes inside the quoted argument for POSIX shells and PowerShell.
  const quoted = "'" + url.replaceAll("'", '%27') + "'";
  const actions = [
    [text.copyUrl, IconCopy, () => copy(url)],
    [text.downloadM3u, IconDownload, download],
    [text.copyVlc, IconBrandVlc, () => copy('vlc ' + quoted)],
    [text.copyFfmpeg, IconTerminal2, () => copy('ffmpeg -i ' + quoted + ' -c copy WatchParty.mkv')],
  ] as const;

  return (
    <section className="@container px-4 py-3">
      <h3 className="text-[14px] font-medium">{text.exportTitle}</h3>
      <div className="my-2 grid gap-2 @[19rem]:grid-cols-2">
        {actions.map(([label, Icon, action]) => (
          <Button
            key={label} variant="secondary" size="sm" onClick={action} title={label}
            className="h-9 justify-start"
          >
            <Icon size={16} stroke={1.75} aria-hidden />{label}
          </Button>
        ))}
      </div>
      <p className="text-[12px] text-[#A2AAB6]">{text.exportsHint}</p>
    </section>
  );
}
