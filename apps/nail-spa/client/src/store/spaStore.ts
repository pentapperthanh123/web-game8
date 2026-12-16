import { create } from 'zustand';
import { DEFAULT_SETTINGS } from '@shared/core/settingsStorage';
import type { LiveStatus, SpaSnapshot } from '@shared/core/types';

export type RuntimeRole = 'host' | 'follower';

interface SpaStoreState {
  snapshot: SpaSnapshot;
  role: RuntimeRole;
  liveStatus: LiveStatus;
  /** Running inside the admin's preview iframe. */
  isEmbedded: boolean;
  /** Preview iframe only: the admin's "show info" toggle (info panels hidden by default). */
  isPreviewHudVisible: boolean;
  setEmbedded: (isEmbedded: boolean) => void;
  setPreviewHudVisible: (isVisible: boolean) => void;
  setSnapshot: (snapshot: SpaSnapshot) => void;
  setRole: (role: RuntimeRole) => void;
  setLiveStatus: (status: LiveStatus) => void;
}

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

/**
 * Read-only mirror of the engine snapshot for React. 3D per-frame code reads it with
 * `useSpaStore.getState()` inside useFrame instead of subscribing.
 */
export const useSpaStore = create<SpaStoreState>((set) => ({
  snapshot: EMPTY_SNAPSHOT,
  role: 'follower',
  isEmbedded: false,
  isPreviewHudVisible: false,
  setEmbedded: (isEmbedded) => set({ isEmbedded }),
  setPreviewHudVisible: (isPreviewHudVisible) => set({ isPreviewHudVisible }),
  liveStatus: { status: 'DISCONNECTED', username: '' },
  setSnapshot: (snapshot) => set({ snapshot }),
  setRole: (role) => set({ role }),
  setLiveStatus: (liveStatus) => set({ liveStatus }),
}));

export const selectSettings = (state: SpaStoreState) => state.snapshot.settings;
export const selectActive = (state: SpaStoreState) => state.snapshot.active;
export const selectQueue = (state: SpaStoreState) => state.snapshot.queue;
