import type { TechnicianClipName } from '../constants/scene';
import { MIRROR_WINDOW, ROUTE_PARAMS, ROUTE_PATHS } from '../constants/stage';
import { autoBot, queueEngine } from '../core/spaRuntime';
import type { BotPace, CameraSettings, ChatbotSettings, ServiceCategoryFilter, SpaSettings } from '../core/types';
import { useAdminStore } from '../store/adminStore';
import { useSpaStore } from '../store/spaStore';

/** Thin command layer between admin widgets and the host engine. */

export function updateSettings(patch: Partial<SpaSettings>): void {
  queueEngine.updateSettings(patch);
}

export function toggleSetting(
  key:
    | 'isChatbotEnabled'
    | 'isGreetingEnabled'
    | 'isVirtualGuestsEnabled'
    | 'isOrdersPaused'
    | 'isDebug3d'
    | 'isSfxEnabled'
    | 'isTtsEnabled'
    | 'isStageHudVisible'
    | 'isStageGuideVisible'
): void {
  const current = useSpaStore.getState().snapshot.settings[key];
  queueEngine.updateSettings({ [key]: !current });
}

export function updateCamera(patch: Partial<CameraSettings>): void {
  const camera = useSpaStore.getState().snapshot.settings.camera;
  queueEngine.updateSettings({ camera: { ...camera, ...patch } });
}

export function updateChatbot(patch: Partial<ChatbotSettings>): void {
  const chatbot = useSpaStore.getState().snapshot.settings.chatbot;
  queueEngine.updateSettings({ chatbot: { ...chatbot, ...patch } });
}

export function testTechnicianClip(clip: TechnicianClipName): void {
  queueEngine.testTechnicianClip(clip);
}

export function toggleAutoBot(): void {
  const admin = useAdminStore.getState();
  if (admin.isBotRunning) {
    autoBot.stop();
    admin.setBotRunning(false);
    return;
  }
  autoBot.start(admin.botPace, admin.botFilter);
  admin.setBotRunning(true);
}

export function setBotPace(pace: BotPace): void {
  const admin = useAdminStore.getState();
  admin.setBotPace(pace);
  autoBot.update(pace, admin.botFilter);
}

export function setBotFilter(filter: ServiceCategoryFilter): void {
  const admin = useAdminStore.getState();
  admin.setBotFilter(filter);
  autoBot.update(admin.botPace, filter);
}

/** Opens the clean 720x1280 window (no toolbar, no borders) for OBS / TikTok LIVE Studio capture. */
export function openMirrorWindow(): void {
  const url = `${ROUTE_PATHS.PREVIEW}?${ROUTE_PARAMS.MIRROR}=${ROUTE_PARAMS.MIRROR_ON}`;
  const mirror = window.open(url, MIRROR_WINDOW.NAME, MIRROR_WINDOW.FEATURES);
  mirror?.focus();
}
