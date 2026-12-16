import type { TechnicianClipName } from '@shared/constants/scene';
import { MIRROR_WINDOW } from '@shared/constants/stage';
import type { BotPace, CameraSettings, ChatbotSettings, ServiceCategoryFilter, SpaSettings, Viewer } from '@shared/core/types';
import type { BotState } from '@shared/protocol';
import { adminBridge, getClientStageUrl } from '../services/adminBridge';
import { useSpaStore } from '../store/spaStore';

/** Thin command layer between admin widgets and the game client that runs the engine. */

export function updateSettings(patch: Partial<SpaSettings>): void {
  useSpaStore.getState().patchSettings(patch);
  adminBridge.send({ type: 'updateSettings', patch });
}

export function toggleSetting(
  key:
    | 'isChatbotEnabled'
    | 'isGreetingEnabled'
    | 'isVirtualGuestsEnabled'
    | 'isOrdersPaused'
    | 'isDebug3d'
    | 'isNavDebugVisible'
    | 'isSfxEnabled'
    | 'isTtsEnabled'
    | 'isStageHudVisible'
    | 'isStageGuideVisible'
): void {
  const current = useSpaStore.getState().snapshot.settings[key];
  updateSettings({ [key]: !current });
}

export function updateCamera(patch: Partial<CameraSettings>): void {
  const camera = useSpaStore.getState().snapshot.settings.camera;
  updateSettings({ camera: { ...camera, ...patch } });
}

export function updateChatbot(patch: Partial<ChatbotSettings>): void {
  const chatbot = useSpaStore.getState().snapshot.settings.chatbot;
  updateSettings({ chatbot: { ...chatbot, ...patch } });
}

export function testTechnicianClip(clip: TechnicianClipName): void {
  adminBridge.send({ type: 'testClip', clip });
}

export function completeNow(): void {
  adminBridge.send({ type: 'completeNow' });
}

export function nextCustomer(): void {
  adminBridge.send({ type: 'nextCustomer' });
}

export function resetEmpty(): void {
  adminBridge.send({ type: 'resetEmpty' });
}

export function clearQueue(): void {
  adminBridge.send({ type: 'clearQueue' });
}

export function enqueueTestOrder(serviceId: string, viewer?: Viewer): void {
  adminBridge.send({ type: 'enqueueTestOrder', serviceId, viewer });
}

export function enqueueBulkTestOrders(count: number): void {
  adminBridge.send({ type: 'enqueueBulk', count });
}

export function sendTestComment(viewer: Viewer, text: string): void {
  adminBridge.send({ type: 'comment', viewer, text });
}

function setBot(next: BotState): void {
  useSpaStore.getState().patchBot(next);
  adminBridge.send({ type: 'setBot', bot: next });
}

export function toggleAutoBot(): void {
  const bot = useSpaStore.getState().bot;
  setBot({ ...bot, isRunning: !bot.isRunning });
}

export function setBotPace(pace: BotPace): void {
  setBot({ ...useSpaStore.getState().bot, pace });
}

export function setBotFilter(filter: ServiceCategoryFilter): void {
  setBot({ ...useSpaStore.getState().bot, filter });
}

/** Sends a local .vrm / .glb to the preview client (it becomes a same-origin blob URL there). */
export async function uploadCustomModel(file: File): Promise<boolean> {
  if (!adminBridge.hasPreviewFrame()) return false;
  const bytes = await file.arrayBuffer();
  adminBridge.send({ type: 'customModel', fileName: file.name, bytes });
  return true;
}

/** Opens the clean 720x1280 game window (no toolbar, no borders) for OBS / TikTok LIVE Studio capture. */
export function openMirrorWindow(): void {
  const mirror = window.open(getClientStageUrl(false), MIRROR_WINDOW.NAME, MIRROR_WINDOW.FEATURES);
  mirror?.focus();
}
