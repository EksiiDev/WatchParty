import { IconBroadcast, IconCopy, IconPlayerPlay, IconRefresh } from '@tabler/icons-react';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { ScrollArea } from '../components/ui/scroll-area';
import { Tooltip, TooltipContent, TooltipTrigger } from '../components/ui/tooltip';
import { t } from '../shared/i18n';
import { protocolLabel } from '../shared/media-types';
import { redactUrlForDisplay } from '../shared/redaction';
import type { Language, StreamCandidate } from '../shared/types';

interface StreamListProps {
  language: Language;
  streams: StreamCandidate[];
  loading: boolean;
  busy: boolean;
  onRefresh(): void;
  onWatch(stream: StreamCandidate): void;
  onCopy(url: string): void;
}

function StreamBadges({ stream, language }: { stream: StreamCandidate; language: Language }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Badge className="font-semibold text-[#F1F3F5]">{protocolLabel(stream.protocol).toUpperCase()}</Badge>
      {stream.isLive && <Badge variant="live">{t(language, 'live')}</Badge>}
      {stream.isMaster && <Badge>MASTER</Badge>}
      {stream.requestContext.method === 'POST' && <Badge>POST</Badge>}
      {stream.hasAuthHeaders && <Badge title={t(language, 'authProtected')}>Auth</Badge>}
      {stream.hasPayload && <Badge title={t(language, 'payloadAttached')}>Payload</Badge>}
      {stream.hasRefererOrOrigin && <Badge title={t(language, 'refererAttached')}>Referer</Badge>}
    </div>
  );
}

export function StreamList({ language, streams, loading, busy, onRefresh, onWatch, onCopy }: StreamListProps) {
  const copyLabel = t(language, 'copyUrl');
  return (
    <section aria-labelledby="streams-title" aria-busy={loading} className="bg-[#0B0C0E]">
      <div className="flex items-center gap-2 px-4 pt-3 pb-1">
        <h2 id="streams-title" className="text-[16px] font-semibold">{t(language, 'detectedStreamsCount')}</h2>
        <span className="font-mono text-[13px] text-[#A2AAB6]" aria-live="polite">{streams.length}</span>
        <Button
          variant="ghost" size="icon" className="ml-auto size-7"
          aria-label={t(language, 'refreshStreams')} title={t(language, 'refreshStreams')}
          onClick={onRefresh} disabled={loading}
        >
          <IconRefresh size={16} stroke={1.75} aria-hidden />
        </Button>
      </div>
      {streams.length ? (
        <ScrollArea type="auto" className="max-h-[248px]">
          <ul className="divide-y divide-[#262A32]">
            {streams.map((stream) => {
              const url = stream.finalUrl || stream.url;
              const display = redactUrlForDisplay(url);
              const path = display === 'REDACTED' ? display : new URL(display).pathname;
              return (
                <li key={stream.id} className="space-y-2 px-4 py-2.5">
                  <StreamBadges stream={stream} language={language} />
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1 font-mono" title={stream.mediaHost + path}>
                      <p className="truncate text-[13px] font-medium">{stream.mediaHost}</p>
                      <p className="truncate text-[12px] text-[#A2AAB6]">{path}</p>
                    </div>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={copyLabel} onClick={() => onCopy(url)}>
                          <IconCopy size={17} stroke={1.75} aria-hidden />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{copyLabel}</TooltipContent>
                    </Tooltip>
                    <Button
                      variant={stream.isLive ? 'live' : 'default'}
                      disabled={busy} onClick={() => onWatch(stream)}
                    >
                      <IconPlayerPlay size={15} stroke={1.75} aria-hidden />
                      {t(language, 'watch')}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </ScrollArea>
      ) : (
        <div className="flex items-start gap-3 px-4 pt-4 pb-6">
          <IconBroadcast className="mt-0.5 shrink-0 text-[#A2AAB6]" size={22} stroke={1.75} aria-hidden />
          <div>
            <p className="text-[14px] font-medium">{t(language, loading ? 'connecting' : 'noStreamsDetected')}</p>
            {!loading && <p className="mt-1 text-[#A2AAB6]">{t(language, 'noStreamsHint')}</p>}
          </div>
        </div>
      )}
    </section>
  );
}
