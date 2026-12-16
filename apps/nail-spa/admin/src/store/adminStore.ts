import { create } from 'zustand';
import { STORAGE_KEYS } from '@shared/constants/stage';
import { loadFlag, saveFlag } from '@shared/core/settingsStorage';

export type ControlTab = 'main' | 'chatbot' | 'camera' | 'audio' | 'system';

interface AdminStoreState {
  activeTab: ControlTab;
  isPreviewVisible: boolean;
  /** Info panels inside the preview iframe (hidden by default; Mirror / OBS unaffected). */
  isPreviewHudVisible: boolean;
  togglePreviewHud: () => void;
  setActiveTab: (tab: ControlTab) => void;
  togglePreview: () => void;
}

/** Admin-only UI state. */
export const useAdminStore = create<AdminStoreState>((set) => ({
  activeTab: 'main',
  isPreviewVisible: loadFlag(STORAGE_KEYS.SHOW_PREVIEW, true),
  isPreviewHudVisible: loadFlag(STORAGE_KEYS.PREVIEW_HUD, false),
  togglePreviewHud: () =>
    set((state) => {
      const isPreviewHudVisible = !state.isPreviewHudVisible;
      saveFlag(STORAGE_KEYS.PREVIEW_HUD, isPreviewHudVisible);
      return { isPreviewHudVisible };
    }),
  setActiveTab: (activeTab) => set({ activeTab }),
  togglePreview: () =>
    set((state) => {
      const isPreviewVisible = !state.isPreviewVisible;
      saveFlag(STORAGE_KEYS.SHOW_PREVIEW, isPreviewVisible);
      return { isPreviewVisible };
    }),
}));
