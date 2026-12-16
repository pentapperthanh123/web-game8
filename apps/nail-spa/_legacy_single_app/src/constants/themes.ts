import type { AmbianceId, OutfitId, ResolvedAmbianceId, ThemeId } from '../core/types';

export interface ThemePalette {
  id: ThemeId;
  emoji: string;
  /** DOM stage colours (header, cards). */
  uiPrimary: string;
  uiAccent: string;
  uiSurface: string;
  uiInk: string;
  /** 3D room colours. */
  wall: string;
  wallTrim: string;
  floor: string;
  floorAccent: string;
  decorPrimary: string;
  decorSecondary: string;
}

export const THEMES: Record<ThemeId, ThemePalette> = {
  pastel: {
    id: 'pastel',
    emoji: '🌸',
    uiPrimary: '#F49AC1',
    uiAccent: '#9ED8DB',
    uiSurface: '#FFF7FA',
    uiInk: '#5A3646',
    wall: '#FBE3EC',
    wallTrim: '#F6C6D8',
    floor: '#F3E6DA',
    floorAccent: '#E9D3C2',
    decorPrimary: '#A8DCC9',
    decorSecondary: '#F7B6CF',
  },
  noel: {
    id: 'noel',
    emoji: '🎄',
    uiPrimary: '#D3394C',
    uiAccent: '#2F8F5B',
    uiSurface: '#FFF8F2',
    uiInk: '#4A2426',
    wall: '#F6E7DF',
    wallTrim: '#C8394A',
    floor: '#EADCCB',
    floorAccent: '#D9C4AD',
    decorPrimary: '#2F8F5B',
    decorSecondary: '#E9C46A',
  },
  tet: {
    id: 'tet',
    emoji: '🧧',
    uiPrimary: '#D7263D',
    uiAccent: '#F2C14E',
    uiSurface: '#FFF6EA',
    uiInk: '#5C1F1F',
    wall: '#FCE9DC',
    wallTrim: '#E05A47',
    floor: '#F1DFC8',
    floorAccent: '#E5C9A6',
    decorPrimary: '#F7A8B8',
    decorSecondary: '#D7263D',
  },
};

export const THEME_ORDER: ThemeId[] = ['pastel', 'noel', 'tet'];

export interface AmbianceLighting {
  ambientColor: string;
  ambientIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  windowColor: string;
  windowGlow: number;
  lampIntensity: number;
  stageGradient: [string, string];
  isRaining: boolean;
}

export const AMBIANCE_LIGHTING: Record<ResolvedAmbianceId, AmbianceLighting> = {
  day: {
    ambientColor: '#FFF4F8',
    ambientIntensity: 0.55,
    sunColor: '#FFF1DC',
    sunIntensity: 1.25,
    sunPosition: [3, 7, 5],
    windowColor: '#BFE6FF',
    windowGlow: 0.9,
    lampIntensity: 0.15,
    stageGradient: ['#FFE6F0', '#FDF3EA'],
    isRaining: false,
  },
  sunset: {
    ambientColor: '#FFD9C7',
    ambientIntensity: 0.5,
    sunColor: '#FFB07A',
    sunIntensity: 1.15,
    sunPosition: [-5, 3.5, 4],
    windowColor: '#FFB38A',
    windowGlow: 1,
    lampIntensity: 0.5,
    stageGradient: ['#FFD3C2', '#F9E0EE'],
    isRaining: false,
  },
  night: {
    ambientColor: '#B9A9D9',
    ambientIntensity: 0.35,
    sunColor: '#9FB2FF',
    sunIntensity: 0.3,
    sunPosition: [2, 6, 3],
    windowColor: '#2B2F5C',
    windowGlow: 0.5,
    lampIntensity: 1.25,
    stageGradient: ['#3A3159', '#6E5A83'],
    isRaining: false,
  },
  rain: {
    ambientColor: '#CFD8E6',
    ambientIntensity: 0.45,
    sunColor: '#C9D6EA',
    sunIntensity: 0.55,
    sunPosition: [1, 7, 4],
    windowColor: '#7F93AE',
    windowGlow: 0.6,
    lampIntensity: 0.9,
    stageGradient: ['#B8C4D6', '#E6DDE8'],
    isRaining: true,
  },
};

export const AMBIANCE_ORDER: AmbianceId[] = ['auto', 'day', 'sunset', 'night', 'rain'];

const AUTO_AMBIANCE_HOURS = {
  DAY_START: 6,
  SUNSET_START: 16,
  NIGHT_START: 19,
} as const;

export function resolveAmbiance(ambianceId: AmbianceId, now: Date = new Date()): ResolvedAmbianceId {
  if (ambianceId !== 'auto') return ambianceId;
  const hour = now.getHours();
  if (hour < AUTO_AMBIANCE_HOURS.DAY_START || hour >= AUTO_AMBIANCE_HOURS.NIGHT_START) return 'night';
  if (hour >= AUTO_AMBIANCE_HOURS.SUNSET_START) return 'sunset';
  return 'day';
}

export const OUTFIT_ORDER: OutfitId[] = ['concept', 'spaRobe', 'noel', 'tet'];

/** "Theo Concept" resolves to the outfit that matches the active theme. */
export const OUTFIT_BY_THEME: Record<ThemeId, Exclude<OutfitId, 'concept'>> = {
  pastel: 'spaRobe',
  noel: 'noel',
  tet: 'tet',
};

export function resolveOutfit(outfitId: OutfitId, themeId: ThemeId): Exclude<OutfitId, 'concept'> {
  if (outfitId === 'concept') return OUTFIT_BY_THEME[themeId];
  return outfitId;
}
