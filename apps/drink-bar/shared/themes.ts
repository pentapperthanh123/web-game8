export type DrinkBarThemeId = 'default' | 'noel' | 'tet';

export type ThemeWindowSceneVariant = 'none' | 'pastel_cafe' | 'winter_snow' | 'tet_fireworks';
export type ThemeWallTopVariant = 'none' | 'pine_garland' | 'tet_lanterns';
export type ThemePlaqueFrameVariant = 'none' | 'holly_wreath' | 'tet_scroll';
export type ThemeWallRightVariant = 'none' | 'pine_wreath' | 'tet_coin_wreath';
export type ThemeCornerPropVariant = 'none' | 'mini_tree' | 'peach_blossom_tree';
export type ThemeShelfAccentVariant = 'none' | 'poinsettia' | 'apricot_pot';
export type ThemeCounterFrontVariant = 'none' | 'noel_swag' | 'tet_envelopes';
export type ThemeSurfaceCapVariant = 'none' | 'snow' | 'tet_blossom';
export type ThemeForegroundLightsVariant = 'none' | 'fairy_lights' | 'tet_lantern_string';
export type ThemeCharacterHatVariant = 'none' | 'santa' | 'tet_headpiece';
export type ThemeCharacterNeckVariant = 'none' | 'noel_scarf' | 'tet_silk_scarf';
export type ThemeBoardCapVariant = 'none' | 'snow' | 'tet_blossom';
export type ThemeAmbientParticleVariant = 'none' | 'snow' | 'tet_petals';
export type ThemeBgmProfile = 'cafe' | 'noel' | 'tet';
/** Decor on the cup being brewed (straw, coaster, topping cream). */
export type ThemeCupDecorVariant = 'none' | 'noel';

export interface DrinkBarThemePalette {
  /** Wall & panoramic arch alcove */
  wallTop: string;
  wallBottom: string;
  wallEdge: string;
  archTop: string;
  archMid: string;
  archBottom: string;
  archBorder: string;
  archInnerRim: string;
  wainscotTop: string;
  wainscotBottom: string;
  /** Countertop & front paneling */
  counterTop: string;
  counterHighlight: string;
  counterFront: string;
  counterPanel: string;
  counterStripeLight: string;
  counterKickplate: string;
  counterScallopFill: string;
  counterScallopAccent: string;
  counterMatTint: string;
  /** Pendant lamps */
  lampShade: string;
  lampStripe: string | null;
  lampTrim: string;
  lampGlowInner: string;
  lampGlowMid: string;
  lampGlowOuter: string;
  /** Wall shelves */
  shelfBg: string;
  shelfBracket: string;
  shelfHighlight: string;
  /** VIP leaderboard & counter bulletin accents */
  vipRibbonTop: string;
  vipRibbonBottom: string;
  vipRibbonTail: string;
  vipRibbonStroke: string;
  vipDashBorder: string;
  bulletinDotBorder: string;
  bulletinBadgeTop: string;
  bulletinBadgeBottom: string;
  bulletinBadgeText: string;
  bulletinBow: string;
  bulletinHeart: string;
  /** Full-bottom lobby waiting mat */
  matTop: string;
  matBottom: string;
  matStripeV: string;
  matStripeH: string;
  matRim: string;
  matLaceStroke: string;
  matCharmBottom: string;
  matPawTint: string;
  /** Barista apron outfit */
  apronFill: string;
  apronTrim: string;
  apronBow: string;
  apronHasFurTrim: boolean;
  /** Café plaque & UI overlay accents */
  plaqueInnerBg: string;
  plaqueText: string;
  headerBg: string;
  headerAccent: string;
  headerBadgeBg: string;
  headerBadgeText: string;
  bannerAccent: string;
  dockBg: string;
  boardBodyFrom: string;
  boardBodyTo: string;
  boardDashedBorder: string;
  menuHeaderFrom: string;
  menuHeaderTo: string;
  menuIconColor: string;
  toppingHeaderFrom: string;
  toppingHeaderTo: string;
  danceHeaderFrom: string;
  danceHeaderTo: string;
}

export interface DrinkBarThemeSlots {
  windowScene: ThemeWindowSceneVariant;
  wallTop: ThemeWallTopVariant;
  plaqueFrame: ThemePlaqueFrameVariant;
  wallRight: ThemeWallRightVariant;
  cornerProp: ThemeCornerPropVariant;
  shelfAccent: ThemeShelfAccentVariant;
  counterFront: ThemeCounterFrontVariant;
  surfaceCap: ThemeSurfaceCapVariant;
  foregroundLights: ThemeForegroundLightsVariant;
  characterHat: ThemeCharacterHatVariant;
  characterNeck: ThemeCharacterNeckVariant;
  boardCap: ThemeBoardCapVariant;
  ambientParticle: ThemeAmbientParticleVariant;
  bgmProfile: ThemeBgmProfile;
  cupDecor: ThemeCupDecorVariant;
}

export interface DrinkBarThemeConfig {
  id: DrinkBarThemeId;
  label: string;
  labelEn: string;
  badgeEmoji: string;
  palette: DrinkBarThemePalette;
  slots: DrinkBarThemeSlots;
}

export const DEFAULT_DRINK_BAR_THEME_ID: DrinkBarThemeId = 'default';
export const DRINK_BAR_THEME_STORAGE_KEY = 'drink_bar_theme_v1';

export const DRINK_BAR_THEMES: Readonly<Record<DrinkBarThemeId, DrinkBarThemeConfig>> = {
  default: {
    id: 'default',
    label: '🌸 Pastel Mặc Định',
    labelEn: '🌸 Pastel Default',
    badgeEmoji: '🌸',
    palette: {
      wallTop: '#FFF8FA',
      wallBottom: '#FDE8EF',
      wallEdge: '#F7D5E0',
      archTop: '#FFFBF8',
      archMid: '#FDEEF3',
      archBottom: '#F8DCE6',
      archBorder: '#E6BCCB',
      archInnerRim: 'rgba(255, 255, 255, 0.8)',
      wainscotTop: 'rgba(217, 155, 156, 0.04)',
      wainscotBottom: 'rgba(217, 155, 156, 0.16)',
      counterTop: '#F7C6D7',
      counterHighlight: '#FFE4EE',
      counterFront: '#E8A5B8',
      counterPanel: '#D98CA3',
      counterStripeLight: 'rgba(255, 242, 246, 0.38)',
      counterKickplate: '#8C5156',
      counterScallopFill: '#FFF8FA',
      counterScallopAccent: '#F4A6BE',
      counterMatTint: 'rgba(181, 115, 120, 0.34)',
      lampShade: '#F4A6BE',
      lampStripe: null,
      lampTrim: '#FFF9FA',
      lampGlowInner: 'rgba(255, 245, 206, 0.36)',
      lampGlowMid: 'rgba(255, 232, 188, 0.14)',
      lampGlowOuter: 'rgba(255, 232, 188, 0)',
      shelfBg: '#E8B8C2',
      shelfBracket: '#D99BA7',
      shelfHighlight: 'rgba(255, 250, 252, 0.72)',
      vipRibbonTop: '#F9A8BE',
      vipRibbonBottom: '#F48BA3',
      vipRibbonTail: '#E07592',
      vipRibbonStroke: '#B83E63',
      vipDashBorder: '#F7C6D7',
      bulletinDotBorder: 'rgba(244, 139, 163, 0.55)',
      bulletinBadgeTop: '#FFE0EA',
      bulletinBadgeBottom: '#F7AFC4',
      bulletinBadgeText: '#7A2340',
      bulletinBow: '#F7A8BF',
      bulletinHeart: '#F48BA3',
      matTop: '#FFF9FB',
      matBottom: '#FDEAF1',
      matStripeV: 'rgba(247, 168, 191, 0.16)',
      matStripeH: 'rgba(247, 168, 191, 0.16)',
      matRim: '#E7A3B8',
      matLaceStroke: 'rgba(231, 163, 184, 0.85)',
      matCharmBottom: '#F7A8BF',
      matPawTint: 'rgba(231, 140, 166, 0.30)',
      apronFill: '#F29BB5',
      apronTrim: '#E5809E',
      apronBow: '#F0788C',
      apronHasFurTrim: false,
      plaqueInnerBg: '#FDEBF1',
      plaqueText: '#9E3A5A',
      headerBg: 'rgba(255, 249, 250, 0.95)',
      headerAccent: '#F4A6BE',
      headerBadgeBg: '#FDE4EC',
      headerBadgeText: '#9E3A5A',
      bannerAccent: '#F48BA3',
      dockBg: 'rgba(255, 244, 247, 0.94)',
      boardBodyFrom: '#FFFDF8',
      boardBodyTo: '#FFF4F7',
      boardDashedBorder: '#F7C6D7',
      menuHeaderFrom: '#FFDCE7',
      menuHeaderTo: '#F8BCD0',
      menuIconColor: '#9E3A5A',
      toppingHeaderFrom: '#E8F7EE',
      toppingHeaderTo: '#BFE8CF',
      danceHeaderFrom: '#FFF1BF',
      danceHeaderTo: '#FAD878',
    },
    slots: {
      windowScene: 'pastel_cafe',
      wallTop: 'none',
      plaqueFrame: 'none',
      wallRight: 'none',
      cornerProp: 'none',
      shelfAccent: 'none',
      counterFront: 'none',
      surfaceCap: 'none',
      foregroundLights: 'none',
      characterHat: 'none',
      characterNeck: 'none',
      boardCap: 'none',
      ambientParticle: 'none',
      bgmProfile: 'cafe',
      cupDecor: 'none',
    },
  },
  noel: {
    id: 'noel',
    label: '🎄 Noel Giáng Sinh',
    labelEn: '🎄 Cozy Christmas',
    badgeEmoji: '🎄',
    palette: {
      wallTop: '#FDF7F2',
      wallBottom: '#F7ECE3',
      wallEdge: '#EEDCD0',
      archTop: '#FFFDF9',
      archMid: '#FBF3EB',
      archBottom: '#F1E4D8',
      archBorder: '#8FB996',
      archInnerRim: 'rgba(255, 250, 240, 0.9)',
      wainscotTop: 'rgba(143, 185, 150, 0.05)',
      wainscotBottom: 'rgba(143, 185, 150, 0.16)',
      counterTop: '#C89F81',
      counterHighlight: '#DFBFA5',
      counterFront: '#D97B84',
      counterPanel: '#C4646F',
      counterStripeLight: 'rgba(255, 245, 238, 0.32)',
      counterKickplate: '#6C3D42',
      counterScallopFill: '#FFFDF9',
      counterScallopAccent: '#8FB996',
      counterMatTint: 'rgba(110, 74, 58, 0.34)',
      lampShade: '#E06B74',
      lampStripe: '#FFFDF9',
      lampTrim: '#F7C95B',
      lampGlowInner: 'rgba(255, 236, 179, 0.42)',
      lampGlowMid: 'rgba(255, 214, 153, 0.18)',
      lampGlowOuter: 'rgba(255, 214, 153, 0)',
      shelfBg: '#C89F81',
      shelfBracket: '#A67C5E',
      shelfHighlight: 'rgba(255, 248, 238, 0.72)',
      vipRibbonTop: '#E8737E',
      vipRibbonBottom: '#CE5663',
      vipRibbonTail: '#A93F4C',
      vipRibbonStroke: '#7A202B',
      vipDashBorder: '#8FB996',
      bulletinDotBorder: 'rgba(143, 185, 150, 0.72)',
      bulletinBadgeTop: '#F9CFD4',
      bulletinBadgeBottom: '#E38A94',
      bulletinBadgeText: '#7A1E2A',
      bulletinBow: '#8FB996',
      bulletinHeart: '#D95A68',
      matTop: '#FFFBF5',
      matBottom: '#F7EDE2',
      matStripeV: 'rgba(217, 102, 114, 0.17)',
      matStripeH: 'rgba(131, 176, 139, 0.19)',
      matRim: '#8FB996',
      matLaceStroke: 'rgba(143, 185, 150, 0.85)',
      matCharmBottom: '#D95A68',
      matPawTint: 'rgba(196, 100, 111, 0.28)',
      apronFill: '#D95A68',
      apronTrim: '#BF4452',
      apronBow: '#8FB996',
      apronHasFurTrim: true,
      plaqueInnerBg: '#F4F9F2',
      plaqueText: '#8E2D38',
      headerBg: 'rgba(253, 247, 242, 0.96)',
      headerAccent: '#D97B84',
      headerBadgeBg: '#FCE6E8',
      headerBadgeText: '#8E2D38',
      bannerAccent: '#8FB996',
      dockBg: 'rgba(251, 242, 236, 0.95)',
      boardBodyFrom: '#FFFDF9',
      boardBodyTo: '#FBF3EC',
      boardDashedBorder: '#8FB996',
      menuHeaderFrom: '#F7C2C7',
      menuHeaderTo: '#DF8992',
      menuIconColor: '#8E2D38',
      toppingHeaderFrom: '#DDF0E1',
      toppingHeaderTo: '#A7D0AE',
      danceHeaderFrom: '#FFEBB0',
      danceHeaderTo: '#F4C967',
    },
    slots: {
      windowScene: 'winter_snow',
      wallTop: 'pine_garland',
      plaqueFrame: 'holly_wreath',
      wallRight: 'pine_wreath',
      cornerProp: 'mini_tree',
      shelfAccent: 'poinsettia',
      counterFront: 'noel_swag',
      surfaceCap: 'snow',
      foregroundLights: 'fairy_lights',
      characterHat: 'santa',
      characterNeck: 'noel_scarf',
      boardCap: 'snow',
      ambientParticle: 'snow',
      bgmProfile: 'noel',
      cupDecor: 'noel',
    },
  },
  tet: {
    id: 'tet',
    label: '🧧 Tết Hoa Đào',
    labelEn: '🧧 Lunar New Year',
    badgeEmoji: '🧧',
    palette: {
      wallTop: '#FFF7F2',
      wallBottom: '#FDE4DA',
      wallEdge: '#F5CBBF',
      archTop: '#FFFBF7',
      archMid: '#FDEEE6',
      archBottom: '#F8D7CA',
      archBorder: '#E59A8B',
      archInnerRim: 'rgba(255, 250, 244, 0.92)',
      wainscotTop: '#F9DDD1',
      wainscotBottom: '#F1C5B4',
      counterTop: '#E5B285',
      counterHighlight: '#F1C79E',
      counterFront: '#D8524E',
      counterPanel: '#C63F3B',
      counterStripeLight: 'rgba(255, 232, 186, 0.24)',
      counterKickplate: '#9B302C',
      counterScallopFill: '#FFF3DA',
      counterScallopAccent: '#F6C85F',
      counterMatTint: 'rgba(246, 200, 95, 0.34)',
      lampShade: '#DF5550',
      lampStripe: '#F6C85F',
      lampTrim: '#F6C85F',
      lampGlowInner: 'rgba(255, 236, 175, 0.50)',
      lampGlowMid: 'rgba(255, 214, 130, 0.22)',
      lampGlowOuter: 'rgba(255, 214, 130, 0)',
      shelfBg: '#D89E68',
      shelfBracket: '#B27A48',
      shelfHighlight: 'rgba(255, 245, 224, 0.45)',
      vipRibbonTop: '#DF5550',
      vipRibbonBottom: '#C13B37',
      vipRibbonTail: '#A32D29',
      vipRibbonStroke: '#F6C85F',
      vipDashBorder: '#F2B8A2',
      bulletinDotBorder: 'rgba(223, 85, 80, 0.46)',
      bulletinBadgeTop: '#DF5550',
      bulletinBadgeBottom: '#C13B37',
      bulletinBadgeText: '#FFF8EB',
      bulletinBow: '#F6C85F',
      bulletinHeart: '#DF5550',
      matTop: '#FFFBF4',
      matBottom: '#FAEBDD',
      matStripeV: 'rgba(223, 85, 80, 0.16)',
      matStripeH: 'rgba(246, 200, 95, 0.22)',
      matRim: '#E58A7E',
      matLaceStroke: 'rgba(229, 138, 126, 0.85)',
      matCharmBottom: '#DF5550',
      matPawTint: 'rgba(223, 85, 80, 0.26)',
      apronFill: '#DF5550',
      apronTrim: '#C13B37',
      apronBow: '#F6C85F',
      apronHasFurTrim: false,
      plaqueInnerBg: '#FFF4DE',
      plaqueText: '#8E2522',
      headerBg: 'rgba(255, 247, 242, 0.96)',
      headerAccent: '#DF5550',
      headerBadgeBg: '#FCE6E2',
      headerBadgeText: '#8E2522',
      bannerAccent: '#F6C85F',
      dockBg: 'rgba(255, 242, 236, 0.95)',
      boardBodyFrom: '#FFFDF8',
      boardBodyTo: '#FDF2EA',
      boardDashedBorder: '#F2B8A2',
      menuHeaderFrom: '#FFD8D4',
      menuHeaderTo: '#F49D96',
      menuIconColor: '#8E2522',
      toppingHeaderFrom: '#FFF1C7',
      toppingHeaderTo: '#F6D172',
      danceHeaderFrom: '#FFE5B8',
      danceHeaderTo: '#F5B95E',
    },
    slots: {
      windowScene: 'tet_fireworks',
      wallTop: 'tet_lanterns',
      plaqueFrame: 'tet_scroll',
      wallRight: 'tet_coin_wreath',
      cornerProp: 'peach_blossom_tree',
      shelfAccent: 'apricot_pot',
      counterFront: 'tet_envelopes',
      surfaceCap: 'tet_blossom',
      foregroundLights: 'tet_lantern_string',
      characterHat: 'tet_headpiece',
      characterNeck: 'tet_silk_scarf',
      boardCap: 'tet_blossom',
      ambientParticle: 'tet_petals',
      bgmProfile: 'tet',
      cupDecor: 'none',
    },
  },
};

export const DRINK_BAR_THEME_LIST: readonly DrinkBarThemeConfig[] = [
  DRINK_BAR_THEMES.default,
  DRINK_BAR_THEMES.noel,
  DRINK_BAR_THEMES.tet,
];

export function isDrinkBarThemeId(value: unknown): value is DrinkBarThemeId {
  return typeof value === 'string' && value in DRINK_BAR_THEMES;
}

export function getDrinkBarTheme(themeId: DrinkBarThemeId | undefined): DrinkBarThemeConfig {
  if (themeId && isDrinkBarThemeId(themeId)) {
    return DRINK_BAR_THEMES[themeId];
  }
  return DRINK_BAR_THEMES[DEFAULT_DRINK_BAR_THEME_ID];
}

export function readStoredDrinkBarTheme(): DrinkBarThemeId {
  try {
    if (typeof window === 'undefined') return DEFAULT_DRINK_BAR_THEME_ID;
    const raw = window.localStorage.getItem(DRINK_BAR_THEME_STORAGE_KEY);
    return isDrinkBarThemeId(raw) ? raw : DEFAULT_DRINK_BAR_THEME_ID;
  } catch {
    return DEFAULT_DRINK_BAR_THEME_ID;
  }
}

export function saveStoredDrinkBarTheme(themeId: DrinkBarThemeId): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(DRINK_BAR_THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore blocked storage in private browser frames
  }
}

/** Resolves initial concept theme: URL query `?theme=noel` first, then `localStorage`, then `'default'`. */
export function resolveInitialDrinkBarTheme(): DrinkBarThemeId {
  try {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const queryTheme = params.get('theme')?.trim().toLowerCase();
      if (isDrinkBarThemeId(queryTheme)) {
        return queryTheme;
      }
    }
  } catch {
    // Fallback to stored theme
  }
  return readStoredDrinkBarTheme();
}

