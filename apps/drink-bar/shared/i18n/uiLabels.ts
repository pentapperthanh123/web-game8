import type { AutoBotPace, DanceStyle, Language, TikTokConnectionState } from '../types';
import { EN_MESSAGES } from './en';
import type { DrinkBarMessages } from './types';
import { VI_MESSAGES } from './vi';

const DICTIONARY: Record<Language, DrinkBarMessages> = {
  EN: EN_MESSAGES,
  VI: VI_MESSAGES,
};

export function getMessages(language: Language): DrinkBarMessages {
  return DICTIONARY[language];
}

export function getPaceLabel(pace: AutoBotPace, language: Language): string {
  const msg = getMessages(language);
  const paceMap: Record<AutoBotPace, string> = {
    SLOW: msg.paceSlow,
    NORMAL: msg.paceNormal,
    FAST: msg.paceFast,
  };
  return paceMap[pace];
}

export function getConnectionStatusLabel(
  status: TikTokConnectionState,
  language: Language
): string {
  const msg = getMessages(language);
  const statusMap: Record<TikTokConnectionState, string> = {
    CONNECTED: msg.statusConnected,
    CONNECTING: msg.statusConnecting,
    RECONNECTING: msg.statusReconnecting,
    ERROR: msg.statusError,
    DISCONNECTED: msg.statusDisconnected,
  };
  return statusMap[status];
}

export function formatShortThanks(
  nickname: string,
  language: Language,
  maxChars: number
): string {
  const prefix = getMessages(language).thanksPrefix;
  const trimmedName = nickname.trim() || 'VIP';
  const raw = `${prefix} ${trimmedName}! ✨`;
  if (raw.length <= maxChars) {
    return raw;
  }
  const availableForName = Math.max(3, maxChars - prefix.length - 5);
  const shortName = trimmedName.slice(0, availableForName).trim();
  return `${prefix} ${shortName}! ✨`;
}

export function getDanceDisplayName(style: DanceStyle, language: Language): string {
  const msg = getMessages(language);
  const nameMap: Record<DanceStyle, string> = {
    heart_sway: msg.danceNameHeart,
    groove_wave: msg.danceNameWave,
    party_hype: msg.danceNameHype,
    super_spin: msg.danceNameSuper,
    hay_hay: msg.danceNameHayHay,
    lang_la: msg.danceNameLangLa,
    meo_meo: msg.danceNameMeoMeo,
    rua_tay: msg.danceNameRuaTay,
    chat_thit: msg.danceNameChatThit,
    tinh_tang: msg.danceNameTinhTang,
    cuoi_ngua: msg.danceNameCuoiNgua,
    apt: msg.danceNameApt,
  };
  return nameMap[style];
}

/** Dance name as the voice reads it: same as the display name unless the name needs spelling out. */
export function getDanceSpokenName(style: DanceStyle, language: Language): string {
  if (style === 'apt') return getMessages(language).danceNameAptSpoken;
  return getDanceDisplayName(style, language);
}
