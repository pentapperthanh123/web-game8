import { create } from 'zustand';
import { STORAGE_KEYS } from '../constants/stage';
import { loadFlag, saveFlag } from '../core/settingsStorage';
import type { BotPace, ServiceCategoryFilter } from '../core/types';

export type ControlTab = 'orders' | 'camera' | 'audio' | 'system';

interface AdminStoreState {
  activeTab: ControlTab;
  isPreviewVisible: boolean;
  isBotRunning: boolean;
  botPace: BotPace;
  botFilter: ServiceCategoryFilter;
  setActiveTab: (tab: ControlTab) => void;
  togglePreview: () => void;
  setBotRunning: (isRunning: boolean) => void;
  setBotPace: (pace: BotPace) => void;
  setBotFilter: (filter: ServiceCategoryFilter) => void;
}

/** Admin-only UI state (never broadcast to the Mirror window). */
export const useAdminStore = create<AdminStoreState>((set) => ({
  activeTab: 'orders',
  isPreviewVisible: loadFlag(STORAGE_KEYS.SHOW_PREVIEW, true),
  isBotRunning: false,
  botPace: 'normal',
  botFilter: 'all',
  setActiveTab: (activeTab) => set({ activeTab }),
  togglePreview: () =>
    set((state) => {
      const isPreviewVisible = !state.isPreviewVisible;
      saveFlag(STORAGE_KEYS.SHOW_PREVIEW, isPreviewVisible);
      return { isPreviewVisible };
    }),
  setBotRunning: (isBotRunning) => set({ isBotRunning }),
  setBotPace: (botPace) => set({ botPace }),
  setBotFilter: (botFilter) => set({ botFilter }),
}));
