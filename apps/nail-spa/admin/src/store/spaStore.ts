import { create } from 'zustand';
import { DEFAULT_SETTINGS } from '@shared/core/settingsStorage';
import type { LiveStatus, SpaSettings, SpaSnapshot } from '@shared/core/types';
import { DEFAULT_BOT_STATE, type BotState, type HostIdentity, type HostStatePayload, type HostTelemetry } from '@shared/protocol';

const EMPTY_SNAPSHOT: SpaSnapshot = {
  queue: [],
  active: null,
  completed: [],
  leavingQueue: [],
  nailShelf: [],
  servedCount: 0,
  happyHourProgress: 0,
  happyHourEndsAt: 0,
  speech: null,
  commentLog: [],
  chatbotLog: [],
  celebrationSeq: 0,
  clipTest: null,
  settings: DEFAULT_SETTINGS,
  updatedAt: 0,
};

const EMPTY_TELEMETRY: HostTelemetry = { fps: 0, drawCalls: 0, triangles: 0, models: [] };

interface SpaStoreState {
  /** Latest snapshot of the game client that runs the engine (the "host"). */
  snapshot: SpaSnapshot;
  liveStatus: LiveStatus;
  bot: BotState;
  telemetry: HostTelemetry;
  host: HostIdentity | null;
  /** Date.now() of the last host state, 0 before the first one. */
  lastStateAt: number;
  applyHostState: (payload: HostStatePayload) => void;
  setLiveStatus: (status: LiveStatus) => void;
  /** Optimistic local echo while the command travels to the host. */
  patchSettings: (patch: Partial<SpaSettings>) => void;
  patchBot: (bot: BotState) => void;
}

/** Admin-side mirror of the game client's state (read-only except optimistic echoes). */
export const useSpaStore = create<SpaStoreState>((set) => ({
  snapshot: EMPTY_SNAPSHOT,
  liveStatus: { status: 'DISCONNECTED', username: '' },
  bot: DEFAULT_BOT_STATE,
  telemetry: EMPTY_TELEMETRY,
  host: null,
  lastStateAt: 0,
  applyHostState: (payload) =>
    set({
      snapshot: payload.snapshot,
      liveStatus: payload.liveStatus,
      bot: payload.bot,
      telemetry: payload.telemetry,
      host: { hostId: payload.hostId, rank: payload.rank, startedAt: payload.startedAt },
      lastStateAt: Date.now(),
    }),
  setLiveStatus: (liveStatus) => set({ liveStatus }),
  patchSettings: (patch) => set((state) => ({ snapshot: { ...state.snapshot, settings: { ...state.snapshot.settings, ...patch } } })),
  patchBot: (bot) => set({ bot }),
}));
