import { DEFAULT_CAMERA_SETTINGS } from '../constants/scene';
import { STORAGE_KEYS } from '../constants/stage';
import type { CompletedCard, SpaSettings } from './types';

export const DEFAULT_CHATBOT_REPLY_COOLDOWN_MS = 6000;

export const DEFAULT_SETTINGS: SpaSettings = {
  language: 'vi',
  themeId: 'pastel',
  ambianceId: 'auto',
  characterId: 'chibiRigged',
  outfitId: 'concept',
  customModelUrl: null,
  customModelName: null,
  isDebug3d: false,
  isNavDebugVisible: false,
  isChatbotEnabled: true,
  isGreetingEnabled: true,
  isVirtualGuestsEnabled: true,
  isOrdersPaused: false,
  isSfxEnabled: true,
  isTtsEnabled: true,
  sfxVolume: 0.7,
  isServiceAsmrEnabled: true,
  isLofiMusicEnabled: false,
  graphicsLevel: 'high',
  isStageHudVisible: true,
  isStageGuideVisible: true,
  camera: DEFAULT_CAMERA_SETTINGS,
  chatbot: {
    personaName: 'Bé Mây',
    replyCooldownMs: DEFAULT_CHATBOT_REPLY_COOLDOWN_MS,
    faqs: [],
  },
};

function readJson<T>(key: string): Partial<T> | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<T>;
  } catch (error) {
    console.warn(`[nail-spa] Ignoring unreadable storage key "${key}"`, error);
    return null;
  }
}

function writeValue(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    console.warn(`[nail-spa] Could not persist "${key}"`, error);
  }
}

export function loadSettings(): SpaSettings {
  const stored = readJson<SpaSettings>(STORAGE_KEYS.SETTINGS);
  if (!stored) return DEFAULT_SETTINGS;
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    // Blob URLs of uploaded models die with the page that created them
    customModelUrl: null,
    customModelName: null,
    characterId: stored.characterId === 'customUpload' ? DEFAULT_SETTINGS.characterId : stored.characterId ?? DEFAULT_SETTINGS.characterId,
    camera: {
      ...DEFAULT_SETTINGS.camera,
      ...stored.camera,
      zoomScale: stored.camera?.zoomScale ?? DEFAULT_SETTINGS.camera.zoomScale,
    },
    chatbot: { ...DEFAULT_SETTINGS.chatbot, ...stored.chatbot },
  };
}

export function saveSettings(settings: SpaSettings): void {
  writeValue(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
}

export function loadServedCount(): number {
  const raw = Number(localStorage.getItem(STORAGE_KEYS.SERVED_COUNT));
  return Number.isFinite(raw) ? raw : 0;
}

export function saveServedCount(count: number): void {
  writeValue(STORAGE_KEYS.SERVED_COUNT, String(count));
}

export function loadFlag(key: string, fallback: boolean): boolean {
  const raw = localStorage.getItem(key);
  if (raw === null) return fallback;
  return raw === 'true';
}

export function saveFlag(key: string, value: boolean): void {
  writeValue(key, String(value));
}

export function loadText(key: string, fallback: string): string {
  return localStorage.getItem(key) ?? fallback;
}

export function saveText(key: string, value: string): void {
  writeValue(key, value);
}

interface StoredNailShelf {
  day: string;
  cards: CompletedCard[];
}

/** Local calendar day, so the nail shelf starts empty every morning. */
export function getShelfDay(nowMs: number = Date.now()): string {
  const date = new Date(nowMs);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

export function loadNailShelf(day: string = getShelfDay()): CompletedCard[] {
  const stored = readJson<StoredNailShelf>(STORAGE_KEYS.NAIL_SHELF);
  if (!stored || stored.day !== day || !Array.isArray(stored.cards)) return [];
  return stored.cards;
}

export function saveNailShelf(cards: CompletedCard[], day: string = getShelfDay()): void {
  const stored: StoredNailShelf = { day, cards };
  writeValue(STORAGE_KEYS.NAIL_SHELF, JSON.stringify(stored));
}
