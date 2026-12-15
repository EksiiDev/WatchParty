import {
  IconAlertTriangle, IconArrowsMaximize, IconArrowsMinimize, IconAspectRatio, IconBroadcast,
  IconCheck, IconHeadphones, IconLink, IconLoader2, IconMovie, IconPictureInPicture,
  IconPictureInPictureOff, IconPlayerPause, IconPlayerPlay, IconRefresh, IconSubtitles,
  IconVolume, IconVolume2, IconVolumeOff, IconX, type TablerIcon,
} from '@tabler/icons-react';
import {
  MediaController, MediaControlBar, MediaPlayButton, MediaMuteButton, MediaVolumeRange,
  MediaTimeRange, MediaTimeDisplay, MediaPipButton, MediaFullscreenButton, MediaLoadingIndicator,
} from 'media-chrome/react';
import { useState, type ComponentRef } from 'react';
import { Button } from '../../components/ui/button';
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
import type { MediaTrack } from '../engine/types';
import { useLabels } from '../labels';
import { notifyFailure, updateSettings } from '../runtime';
import { openManual, setPlayer, toggleTheater, usePlayerStore } from '../store/player-store';
import type { PlaybackControls } from '../use-playback';

interface TrackMenuProps {
  label: string;
  icon: TablerIcon;
  tracks: MediaTrack[];
  fallback?: [string, string];
  select(id: string): void;
}

function TrackMenu({ label, icon: Icon, tracks, fallback, select }: TrackMenuProps) {
  const text = useLabels();
  const [open, setOpen] = useState(false);
  const items = fallback
    ? [{ id: fallback[0], label: fallback[1], selected: !tracks.some((track) => track.selected) }, ...tracks]
    : tracks;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="icon" variant="ghost" title={label} aria-label={label}>
          <Icon size={19} stroke={1.75} aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top" align="end" aria-label={label} className="w-56 p-1"
        container={document.fullscreenElement as HTMLElement | null}
      >
        <h3 className="border-b border-[#262A32] px-2.5 py-2 font-medium">{label}</h3>
        {!tracks.length ? <p className="p-2.5 text-[#A2AAB6]">{text.noTracks}</p> : items.map((item) => (
          <PopoverClose key={item.id} asChild>
            <Button
              variant="ghost" className="h-auto min-h-8 w-full justify-between py-2 text-left whitespace-normal"
              aria-pressed={item.selected} onClick={() => select(item.id)}
            >
              <span className="break-all">{item.label}</span>
              {item.selected && <IconCheck size={16} stroke={1.75} aria-hidden />}
            </Button>
          </PopoverClose>
        ))}
      </PopoverContent>
    </Popover>
  );
}

const iconProps = { size: 20, stroke: 1.75, 'aria-hidden': true } as const;

function bindFullscreen(controller: ComponentRef<typeof MediaController> | null) {
  if (controller?.parentElement) controller.fullscreenElement = controller.parentElement;
}

function Controls({ engineRef, seek, reload }: PlaybackControls) {
  const text = useLabels();
  const live = usePlayerStore((s) => s.telemetry.isLive);
  const theater = usePlayerStore((s) => s.theaterMode);
  const qualities = usePlayerStore((s) => s.qualities);
  const audio = usePlayerStore((s) => s.audioTracks);
  const subtitles = usePlayerStore((s) => s.subtitleTracks);
  return (
    <MediaControlBar>
      <MediaPlayButton>
        <IconPlayerPlay slot="play" {...iconProps} /><IconPlayerPause slot="pause" {...iconProps} />
        <span slot="tooltip-play">{text.play}</span><span slot="tooltip-pause">{text.pause}</span>
      </MediaPlayButton>
      <MediaMuteButton>
        <IconVolumeOff slot="off" {...iconProps} /><IconVolume2 slot="low" {...iconProps} />
        <IconVolume2 slot="medium" {...iconProps} /><IconVolume slot="high" {...iconProps} />
        <span slot="tooltip-mute">{text.mute}</span><span slot="tooltip-unmute">{text.unmute}</span>
      </MediaMuteButton>
      <MediaVolumeRange />
      <MediaTimeDisplay />
      <MediaTimeRange />
      <Button
        className="stage-live" size="sm" variant="ghost" title={text.catchUpLive}
        aria-label={text.catchUpLive} onClick={seek} disabled={!live}
      >
        <IconBroadcast size={17} stroke={1.75} aria-hidden /><span>{text.catchUpLive}</span>
      </Button>
      <TrackMenu
        label={text.quality} icon={IconAspectRatio} tracks={qualities} fallback={['auto', text.auto]}
        select={(id) => engineRef.current?.setQuality(id)}
      />
      <TrackMenu
        label={text.audio} icon={IconHeadphones} tracks={audio}
        select={(id) => engineRef.current?.setAudio(id)}
      />
      <TrackMenu
        label={text.subtitles} icon={IconSubtitles} tracks={subtitles} fallback={['off', text.off]}
        select={(id) => engineRef.current?.setSubtitle(id)}
      />
      <Button variant="ghost" size="icon" title={text.reloadSource} aria-label={text.reloadSource} onClick={reload}>
        <IconRefresh size={18} stroke={1.75} aria-hidden />
      </Button>
      <Button
        size="icon" variant="ghost" aria-pressed={theater} title={text.theaterMode}
        aria-label={text.theaterMode} onClick={toggleTheater}
      >
        <IconMovie size={19} stroke={1.75} aria-hidden />
      </Button>
      <MediaPipButton>
        <IconPictureInPicture slot="enter" {...iconProps} /><IconPictureInPictureOff slot="exit" {...iconProps} />
        <span slot="tooltip-content">{text.pip}</span>
      </MediaPipButton>
      <MediaFullscreenButton>
        <IconArrowsMaximize slot="enter" {...iconProps} /><IconArrowsMinimize slot="exit" {...iconProps} />
        <span slot="tooltip-enter">{text.fullscreen}</span><span slot="tooltip-exit">{text.exitFullscreen}</span>
      </MediaFullscreenButton>
    </MediaControlBar>
  );
}

export function VideoStage(controls: PlaybackControls) {
  const text = useLabels();
  const session = usePlayerStore((s) => s.session);
  const state = usePlayerStore((s) => s.engineState);
  const error = usePlayerStore((s) => s.errorMessage);
  const blocked = usePlayerStore((s) => s.autoplayBlocked);
  const suggestion = usePlayerStore((s) => s.stallSuggestion);
  const { videoRef, reload } = controls;
  if (!session) return (
    <section className="stage grid place-items-center overflow-auto px-5 py-4 text-center">
      {state === 'connecting' ? <p role="status">{text.connecting}</p> : (
        <div className="flex max-w-sm flex-col items-center gap-3">
          <IconBroadcast size={40} stroke={1.75} className="text-[#A2AAB6]" aria-hidden />
          <h2 className="text-[18px] font-semibold">{text.noSource}</h2>
          <p className="text-[14px] text-[#A2AAB6]">{state === 'error' ? text.sessionExpired : text.startHint}</p>
          <Button className="mt-1" onClick={openManual}>
            <IconLink size={17} stroke={1.75} aria-hidden />{text.openManual}
          </Button>
        </div>
      )}
    </section>
  );
  return (
    <section className="stage" aria-label={text.brandTagline}>
      <MediaController ref={bindFullscreen} noHotkeys noVolumePref noMutedPref noAutoSeekToLive>
        <video ref={videoRef} slot="media" playsInline />
        {state === 'error' ? (
          <div slot="centered-chrome" role="alert" className="flex max-h-full flex-col items-center gap-3 overflow-auto bg-black/90 p-5 text-center" {...{ noautohide: '' }}>
            <IconAlertTriangle size={30} stroke={1.75} className="text-[#D29922]" aria-hidden />
            <h2 className="text-[18px] font-semibold">{text.error}</h2>
            <p className="text-[#A2AAB6]">{text.retryHint}</p>
            {error && <code className="text-[12px]">{error}</code>}
            <Button onClick={reload}><IconRefresh size={16} stroke={1.75} aria-hidden />{text.retry}</Button>
          </div>
        ) : (
          <>
            {blocked ? (
              <div slot="centered-chrome" className="flex flex-col items-center gap-3 bg-[#0B0C0E] p-5 text-center">
                <p>{text.autoplayBlocked}</p>
                <Button onClick={() => void videoRef.current?.play().catch(notifyFailure)}>
                  <IconPlayerPlay size={17} stroke={1.75} aria-hidden />{text.play}
                </Button>
              </div>
            ) : (
              <MediaLoadingIndicator slot="centered-chrome">
                <IconLoader2 slot="icon" size={38} stroke={1.75} className="motion-safe:animate-spin" aria-hidden />
              </MediaLoadingIndicator>
            )}
            {suggestion && (
              <div slot="top-chrome" className="flex flex-wrap items-center gap-2 bg-[#121417] px-3 py-2" role="status" {...{ noautohide: '' }}>
                <p className="mr-auto text-[#D29922]">{text.stallDowngradeNotice}</p>
                <Button size="sm" variant="secondary" onClick={() => void updateSettings({ latencyPreset: 'balanced' })}>
                  {text.switchToBalanced}
                </Button>
                <Button size="icon" variant="ghost" aria-label={text.close} onClick={() => setPlayer({ stallSuggestion: false })}>
                  <IconX size={17} stroke={1.75} aria-hidden />
                </Button>
              </div>
            )}
            <Controls {...controls} />
          </>
        )}
      </MediaController>
    </section>
  );
}
