import {
  IconBroadcast, IconCheck, IconEye, IconEyeOff, IconPlayerPlay,
} from '@tabler/icons-react';
import { useState, type ReactNode } from 'react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { ScrollArea } from '../../components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select';
import { Separator } from '../../components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import { protocolLabel } from '../../shared/media-types';
import { redactHeaders, redactPayloadPreview, redactUrlForDisplay } from '../../shared/redaction';
import type { LatencyPreset, PlayerSession } from '../../shared/types';
import { useLabels } from '../labels';
import { changeSource, updateSettings } from '../runtime';
import { setPlayer, usePlayerStore, type InspectorTab } from '../store/player-store';
import { ExportActions } from './ExportActions';
import { ManualForm } from './ManualForm';
import { TelemetryChart } from './TelemetryChart';

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="max-w-[52%] text-[#A2AAB6] [overflow-wrap:anywhere]">{name}</dt>
      <dd className="min-w-0 text-right font-mono text-[12px] [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function LatencySelector() {
  const text = useLabels();
  const preset = usePlayerStore((s) => s.settings.latencyPreset);
  const choices = [
    ['ultra', text.presetUltra, text.presetUltraDesc],
    ['balanced', text.presetBalanced, text.presetBalancedDesc],
    ['stable', text.presetStable, text.presetStableDesc],
  ] as const;
  return (
    <section className="px-4 py-3">
      <label className="mb-2 block text-[14px] font-medium" htmlFor="latency-preset">{text.latencyMode}</label>
      <Select value={preset} onValueChange={(latencyPreset: LatencyPreset) => void updateSettings({ latencyPreset })}>
        <SelectTrigger id="latency-preset"><SelectValue /></SelectTrigger>
        <SelectContent>
          {choices.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
      <p className="mt-1.5 text-[12px] text-[#A2AAB6]">{choices.find(([value]) => value === preset)?.[2]}</p>
    </section>
  );
}

function Telemetry({ session, seek }: { session: PlayerSession; seek(): void }) {
  const text = useLabels();
  const data = usePlayerStore((s) => s.telemetry);
  const state = usePlayerStore((s) => s.engineState);
  const { stream } = session;
  const { latency, targetLatency, bitrate, fps, workerActive } = data;
  const live = data.isLive && state === 'playing';
  return (
    <>
      <section className="space-y-3 px-4 py-4">
        <div className="flex items-center gap-2">
          <h2 className="mr-auto text-[14px] font-medium">{text.latency}</h2>
          {live && <Badge variant="live">{text.live}</Badge>}
          {data.isLive === false && <Badge>{text.vod}</Badge>}
          <Badge className="text-[12px]">{protocolLabel(stream.protocol)}</Badge>
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="font-mono text-[24px] leading-[1.2] font-semibold tabular-nums">
            {latency == null ? '--' : latency.toFixed(2)}<span className="ml-1.5 text-[14px] font-medium text-[#A2AAB6]">s</span>
          </div>
          <Button variant="live" onClick={seek} disabled={!data.isLive || state === 'error'}>
            <IconBroadcast size={16} stroke={1.75} aria-hidden />{text.catchUpLive}
          </Button>
        </div>
        <TelemetryChart />
      </section>
      <Separator />
      <dl className="divide-y divide-[#262A32] px-4 py-1">
        {targetLatency != null && Number.isFinite(targetLatency) && <Row name={text.targetLatency}>{targetLatency.toFixed(2)} s</Row>}
        <Row name={text.buffer}>{data.buffer.toFixed(2)} s</Row>
        <Row name={text.resolution}>{data.width ? `${data.width} × ${data.height}` : '--'}</Row>
        <Row name={text.bitrate}>{bitrate ? `${(bitrate / 1e6).toFixed(2)} Mb/s` : '--'}</Row>
        <Row name={text.fps}>{fps && Number.isFinite(fps) ? `${fps.toFixed(1)} fps` : '--'}</Row>
        <Row name={text.droppedFrames}>{data.droppedFrames != null ? `${data.droppedFrames} / ${data.totalFrames}` : '--'}</Row>
        <Row name={text.worker}>
          {workerActive == null ? '--' : workerActive
            ? <span className="text-[#2EA043]" title={text.workerActive}>{text.workerOn}</span>
            : <span title={text.workerFallback}>{text.workerOff}</span>}
        </Row>
      </dl>
      <Separator />
      <LatencySelector />
      <Separator />
      <ExportActions url={stream.finalUrl || stream.url} />
    </>
  );
}

function Network({ session }: { session: PlayerSession }) {
  const text = useLabels();
  const [revealed, setRevealed] = useState(false);
  const { requestContext: ctx } = session.stream;
  const headers = revealed ? ctx.headers : redactHeaders(ctx.headers);
  const { payload } = ctx;
  const Eye = revealed ? IconEyeOff : IconEye;
  return (
    <section className="px-4 py-4">
      <h2 className="mb-2 text-[16px] font-semibold">{text.networkTitle}</h2>
      <dl className="divide-y divide-[#262A32]">
        <Row name={text.requestMethod}><Badge variant={ctx.method === 'POST' ? 'warn' : 'neutral'}>{ctx.method}</Badge></Row>
        <Row name={text.manifestHost}>{session.primaryMediaHost}</Row>
        <Row name="Referer">{ctx.referer ? redactUrlForDisplay(ctx.referer) : text.none}</Row>
        <Row name="Origin">{ctx.origin ? redactUrlForDisplay(ctx.origin) : text.none}</Row>
        <Row name={text.credentialsLabel}>{ctx.credentialsMode}</Row>
        <Row name={text.dnrRulesActive}>{session.dnrRuleIds.length}</Row>
        <Row name={text.activeHosts}>{session.activeHosts.map((host) => <p key={host}>{host}</p>)}</Row>
      </dl>
      <Separator className="my-3" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[14px] font-medium">{text.customHeaders}</h3>
        <Button
          size="sm" variant="secondary" disabled={!payload && !headers.length}
          aria-pressed={revealed} onClick={() => setRevealed(!revealed)}
        >
          <Eye size={15} stroke={1.75} aria-hidden />{revealed ? text.hideSensitive : text.revealSensitive}
        </Button>
      </div>
      {headers.length ? (
        <dl className="mt-2 divide-y divide-[#262A32]">
          {headers.map(({ name, value }, i) => <Row key={name + i} name={name}>{value}</Row>)}
        </dl>
      ) : <p className="mt-2 text-[#A2AAB6]">{text.none}</p>}
      <Separator className="my-3" />
      <h3 className="mb-2 text-[14px] font-medium">{text.postBody}</h3>
      {payload ? (
        <>
          <p className="mb-2 font-mono text-[12px] break-all text-[#A2AAB6]">{payload.contentType} / {payload.byteLength} B</p>
          <pre className="font-mono text-[12px] whitespace-pre-wrap [overflow-wrap:anywhere]">
            {revealed ? payload.value : redactPayloadPreview(payload)}
          </pre>
        </>
      ) : <p className="text-[#A2AAB6]">{text.none}</p>}
    </section>
  );
}

function Streams({ session }: { session: PlayerSession }) {
  const text = useLabels();
  const [pending, setPending] = useState(false);
  return (
    <ul className="divide-y divide-[#262A32]">
      {session.siblingStreams.map((stream) => {
        const active = session.stream.id === stream.id;
        return (
          <li key={stream.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex gap-2">
                <Badge>{protocolLabel(stream.protocol)}</Badge>
                {active && <Badge variant="ok">{text.active}</Badge>}
              </div>
              <p className="truncate text-[14px] font-medium">{stream.pageTitle || stream.mediaHost}</p>
              <p className="mt-1 line-clamp-2 font-mono text-[12px] break-all text-[#A2AAB6]">
                {redactUrlForDisplay(stream.finalUrl || stream.url)}
              </p>
            </div>
            {active ? <IconCheck size={18} stroke={1.75} aria-hidden /> : (
              <Button size="sm" variant="secondary" disabled={pending} onClick={async () => {
                setPending(true);
                await changeSource(stream.id);
                setPending(false);
              }}>
                <IconPlayerPlay size={15} stroke={1.75} aria-hidden />{text.watch}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function InspectorSidebar({ seek }: { seek(): void }) {
  const text = useLabels();
  const session = usePlayerStore((s) => s.session);
  const activeTab = usePlayerStore((s) => s.activeTab);
  const tabs = [
    ['live', text.liveTab], ['auth', 'Auth'], ['streams', text.streamsTab], ['manual', text.manualTab],
  ] as const;
  return (
    <aside className="w-[348px] shrink-0 border-l border-[#262A32] bg-[#121417]" aria-label={text.inspector}>
      <Tabs
        className="flex h-full min-h-0 flex-col" value={activeTab}
        onValueChange={(value) => setPlayer({ activeTab: value as InspectorTab })}
      >
        <TabsList className="m-3 grid shrink-0 grid-cols-4 border border-[#262A32]" aria-label={text.inspector}>
          {tabs.map(([key, label]) => <TabsTrigger key={key} value={key} className="px-1">{label}</TabsTrigger>)}
        </TabsList>
        <Separator />
        {tabs.map(([key]) => (
          <TabsContent key={key} value={key} className="min-h-0 flex-1 focus-visible:-outline-offset-2">
            <ScrollArea className="h-full" type="auto">
              {key === 'manual' ? <ManualForm />
                : !session ? <p className="p-4 text-[#A2AAB6]">{text.noSource}</p>
                : key === 'live' ? <Telemetry session={session} seek={seek} />
                : key === 'auth' ? <Network key={session.stream.id} session={session} />
                : <Streams session={session} />}
            </ScrollArea>
          </TabsContent>
        ))}
      </Tabs>
    </aside>
  );
}
