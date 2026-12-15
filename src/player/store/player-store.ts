import { create } from 'zustand';
import { DEFAULT_SETTINGS } from '../../shared/constants';
import type { PlayerSession, WatchPartySettings } from '../../shared/types';
import { EMPTY_TELEMETRY, type EngineState, type PlaybackTelemetry, type Tracks } from '../engine/types';

export type InspectorTab = 'live' | 'auth' | 'streams' | 'manual';

export interface TelemetrySeries {
  timestamps: number[];
  latencies: (number | null)[];
  buffers: number[];
}

interface PlayerState extends Tracks {
  session: PlayerSession | null;
  settings: WatchPartySettings;
  engineState: EngineState;
  errorMessage: string;
  autoplayBlocked: boolean;
  stallSuggestion: boolean;
  telemetry: PlaybackTelemetry;
  telemetrySeries: TelemetrySeries;
  theaterMode: boolean;
  sidebarOpen: boolean;
  activeTab: InspectorTab;
  aboutOpen: boolean;
  shortcutsOpen: boolean;
  resetPlayback(): void;
  sample(telemetry: PlaybackTelemetry): void;
}

function initialPlayback() {
  return {
    engineState: 'idle' as const, errorMessage: '', autoplayBlocked: false, stallSuggestion: false,
    telemetry: EMPTY_TELEMETRY, telemetrySeries: { timestamps: [], latencies: [], buffers: [] },
    qualities: [], audioTracks: [], subtitleTracks: [],
  };
}

export const usePlayerStore = create<PlayerState>((set) => ({
  ...initialPlayback(),
  session: null, settings: { ...DEFAULT_SETTINGS },
  theaterMode: false, sidebarOpen: DEFAULT_SETTINGS.enableStatsSidebar,
  activeTab: 'live', aboutOpen: false, shortcutsOpen: false,
  resetPlayback: () => set(initialPlayback()),
  sample: (telemetry) => set(({ telemetrySeries: series }) => ({
    telemetry,
    telemetrySeries: {
      timestamps: [...series.timestamps.slice(-119), (performance.timeOrigin + performance.now()) / 1000],
      latencies: [...series.latencies.slice(-119), telemetry.latency],
      buffers: [...series.buffers.slice(-119), telemetry.buffer],
    },
  })),
}));

export const setPlayer = usePlayerStore.setState;
export const getPlayer = usePlayerStore.getState;

export function toggleSidebar() {
  setPlayer(({ sidebarOpen, theaterMode }) => ({ sidebarOpen: theaterMode || !sidebarOpen, theaterMode: false }));
}

export function toggleTheater() {
  setPlayer(({ theaterMode }) => ({ theaterMode: !theaterMode }));
}

export function openManual() {
  setPlayer({ activeTab: 'manual', theaterMode: false, sidebarOpen: true });
  requestAnimationFrame(() => document.getElementById('manual-url')?.focus());
}
