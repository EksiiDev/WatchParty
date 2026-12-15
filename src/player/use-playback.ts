import { useEffect, useRef, useState } from 'react';
import { MAX_HOSTS } from '../shared/constants';
import { createPlaybackEngine } from './engine/factory';
import type { PlaybackEngine } from './engine/types';
import { notifyFailure, request, updateSettings } from './runtime';
import { getPlayer, setPlayer, toggleSidebar, toggleTheater, usePlayerStore } from './store/player-store';

function togglePlay(video: HTMLVideoElement) {
  if (video.paused) void video.play().catch(notifyFailure);
  else video.pause();
}

function handleShortcut(event: KeyboardEvent, video: HTMLVideoElement | null, seek: () => void) {
  const state = getPlayer();
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
      state.aboutOpen || state.shortcutsOpen) return;
  if (event.composedPath().some((node) => node instanceof HTMLElement &&
      (node.isContentEditable || node.matches('input, textarea, select, [role="slider"], [role="combobox"], [role="dialog"], [role="listbox"]')))) return;
  const key = event.key.toLowerCase();
  if (key === ' ' && event.target instanceof Element && event.target.closest(
    'button, a, [role="button"], [role="tab"]',
  )) return;
  if (event.repeat && key !== 'arrowup' && key !== 'arrowdown') return;
  if (key === 'i') toggleSidebar();
  else if (!video) return;
  else switch (key) {
    case ' ':
    case 'k': togglePlay(video); break;
    case 'l': seek(); break;
    case 'm': video.muted = !video.muted; break;
    case 't': toggleTheater(); break;
    case 'f':
      if (document.fullscreenElement) void document.exitFullscreen().catch(notifyFailure);
      else void video.closest('.stage')?.requestFullscreen().catch(notifyFailure);
      break;
    case 'p':
      if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(notifyFailure);
      else if (document.pictureInPictureEnabled) void video.requestPictureInPicture().catch(notifyFailure);
      else notifyFailure();
      break;
    case 'arrowup':
    case 'arrowdown':
      video.volume = Math.min(1, Math.max(0, video.volume + (key === 'arrowup' ? 0.05 : -0.05)));
      if (key === 'arrowup') video.muted = false;
      break;
    default: return;
  }
  event.preventDefault();
}

export function usePlayback() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const engineRef = useRef<PlaybackEngine | null>(null);
  const [revision, reload] = useState(0);
  const stream = usePlayerStore((s) => s.session?.stream);
  const preset = usePlayerStore((s) => s.settings.latencyPreset);

  function seek() {
    if (!getPlayer().telemetry.isLive) return;
    engineRef.current?.seekToLive();
    if (videoRef.current?.paused) togglePlay(videoRef.current);
  }

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleShortcut(event, videoRef.current, seek);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    const { session, settings, resetPlayback, sample } = getPlayer();
    if (!video || !session || !stream) return;
    let cancelled = false;
    let engine: PlaybackEngine | undefined;
    const pending = new Map<string, Promise<void>>();
    function register(host: string) {
      const current = getPlayer().session;
      if (cancelled || !host || !current || current.stream !== stream || current.activeHosts.includes(host)) {
        return Promise.resolve();
      }
      const existing = pending.get(host);
      if (existing) return existing;
      if (current.activeHosts.length + pending.size >= MAX_HOSTS) return Promise.resolve();
      const registration = request({ type: 'WP_PLAYER_REGISTER_HOST', launchId: current.launchId, host })
        .then(({ session: result }) => {
          if (cancelled || !result || getPlayer().session?.stream !== stream) return;
          // Registration updates diagnostics without replacing the playing stream.
          setPlayer({ session: { ...current, activeHosts: result.activeHosts, dnrRuleIds: result.dnrRuleIds } });
        })
        .catch(notifyFailure)
        .finally(() => pending.delete(host));
      pending.set(host, registration);
      return registration;
    }
    resetPlayback();
    setPlayer({ engineState: 'connecting' });
    void createPlaybackEngine(stream.protocol).then((instance) => {
      if (cancelled) return;
      engineRef.current = engine = instance;
      instance.load(video, session, settings, {
        onState(engineState, errorMessage = '') {
          if (cancelled) return;
          setPlayer({ engineState, errorMessage, ...(engineState === 'playing' && { autoplayBlocked: false }) });
        },
        onTelemetry: (data) => { if (!cancelled) sample(data); },
        onTracks: (tracks) => { if (!cancelled) setPlayer(tracks); },
        onAutoplayBlocked: () => { if (!cancelled) setPlayer({ autoplayBlocked: true }); },
        onStallSuggestion: () => { if (!cancelled) setPlayer({ stallSuggestion: true }); },
        onDiscoverHost: register,
      });
    }).catch(() => {
      if (!cancelled) setPlayer({ engineState: 'error' });
    });

    let volumeTimer: number | undefined;
    const rememberVolume = () => {
      clearTimeout(volumeTimer);
      volumeTimer = window.setTimeout(() => {
        const { volume, muted } = video;
        const saved = getPlayer().settings;
        if (volume !== saved.volume || muted !== saved.muted) void updateSettings({ volume, muted });
      }, 300);
    };
    video.addEventListener('volumechange', rememberVolume);
    return () => {
      cancelled = true;
      clearTimeout(volumeTimer);
      video.removeEventListener('volumechange', rememberVolume);
      engineRef.current = null;
      engine?.destroy();
    };
  }, [stream, preset, revision]);

  return { videoRef, engineRef, seek, reload: () => reload((n) => n + 1) };
}

export type PlaybackControls = ReturnType<typeof usePlayback>;
