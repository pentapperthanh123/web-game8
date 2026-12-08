import dripBrewingImg from '../../../shared/assets/gifts/drip-brewing.webp';
import fingerHeartImg from '../../../shared/assets/gifts/finger-heart.webp';
import ggImg from '../../../shared/assets/gifts/gg.webp';
import iceCreamConeImg from '../../../shared/assets/gifts/ice-cream-cone.webp';
import okayImg from '../../../shared/assets/gifts/okay.webp';
import peachImg from '../../../shared/assets/gifts/peach.webp';
import rosaImg from '../../../shared/assets/gifts/rosa.webp';
import roseImg from '../../../shared/assets/gifts/rose.webp';
import thumbsUpImg from '../../../shared/assets/gifts/thumbs-up.webp';
import { GIFT_TIER_COINS } from '../../../shared/constants/clashConfig';
import type { PushMultipliers, PushTier, TeamId } from '../../../shared/types/clash';

/** Gift tier from the total coins of one gift event (coin value × repeat count). */
export function resolveGiftTier(totalCoins: number): PushTier {
  if (totalCoins >= GIFT_TIER_COINS.LARGE) return 'LARGE';
  if (totalCoins >= GIFT_TIER_COINS.MEDIUM) return 'MEDIUM';
  return 'SMALL';
}

/** Push % for a gift event: proportional to coins (no cap), rounded to 0.1. */
export function resolveGiftPushPercent(totalCoins: number, multipliers: PushMultipliers): number {
  return Math.round(Math.max(1, totalCoins) * multipliers.giftPushPerCoin * 10) / 10;
}

/** Real gift .webp assets bundled from shared/assets/gifts (excludes TikTok logo for OCR safety). */
const GIFT_IMAGES: Record<string, string> = {
  rose: roseImg,
  'finger heart': fingerHeartImg,
  'ice cream cone': iceCreamConeImg,
  gg: ggImg,
  rosa: rosaImg,
  peach: peachImg,
  'thumbs up': thumbsUpImg,
  okay: okayImg,
  ok: okayImg,
  'drip brewing': dripBrewingImg,
  coffee: dripBrewingImg,
};

/** Emoji stand-ins for events without a bundled .webp image (neutral lightning for "tiktok"). */
const GIFT_ICONS: Record<string, string> = {
  rose: '🌹',
  tiktok: '⚡',
  'finger heart': '🫰',
  'hand heart': '🫶',
  'heart me': '💗',
  heart: '❤️',
  'love you': '💕',
  doughnut: '🍩',
  bouquet: '💐',
  'ice cream cone': '🍦',
  coffee: '☕',
  'drip brewing': '☕',
  gg: '🎮',
  rosa: '🌺',
  peach: '🍑',
  'thumbs up': '👍',
  okay: '👌',
  ok: '👌',
  perfume: '🧴',
  'tiny diny': '🦖',
  cap: '🧢',
  sunglasses: '🕶️',
  'mirror ball': '🪩',
  'hand wave': '👋',
  corgi: '🐶',
  panda: '🐼',
  swan: '🦢',
  rainbow: '🌈',
  fireworks: '🎆',
  crown: '👑',
  hat: '🎩',
  diamond: '💎',
  'money gun': '💸',
  rocket: '🚀',
  'sports car': '🏎️',
  train: '🚂',
  galaxy: '🌌',
  lion: '🦁',
  universe: '🪐',
  star: '⭐',
};

const TIER_FALLBACK_ICONS: Record<PushTier, string> = {
  SMALL: '🎁',
  MEDIUM: '💝',
  LARGE: '💎',
};

export function normalizeGiftName(giftName: string): string {
  return giftName.trim().toLowerCase();
}

export function resolveGiftImage(giftName: string): string | undefined {
  return GIFT_IMAGES[normalizeGiftName(giftName)];
}

export function resolveGiftIcon(giftName: string, tier: PushTier): string {
  return GIFT_ICONS[normalizeGiftName(giftName)] ?? TIER_FALLBACK_ICONS[tier];
}

export type GiftMenuKey =
  | 'rose'
  | 'iceCreamCone'
  | 'gg'
  | 'thumbsUp'
  | 'fingerHeart'
  | 'peach'
  | 'rosa'
  | 'dripBrewing'
  | 'perfume'
  | 'tinyDiny'
  | 'crown'
  | 'diamond';

export interface GiftMenuItem {
  key: GiftMenuKey;
  /** Dedicated team side for equal-tier 2-side gift board. */
  team: TeamId;
  /** Lower-case incoming gift name used to match backend events (never rendered on UI). */
  matchName: string;
  icon: string;
  imageUrl?: string;
  coins: number;
  tier: PushTier;
}

/**
 * 6 equal-value pairs split cleanly between LEFT (Team A) and RIGHT (Team B):
 * 1c (+1%), 1c (+1%), 5c (+5%), 10c (+10%), 20c (+20%), 50c (+50% ULT).
 */
export const GIFT_MENU: readonly GiftMenuItem[] = [
  // Team A (LEFT)
  { key: 'rose', team: 'LEFT', matchName: 'rose', icon: '🌹', imageUrl: roseImg, coins: 1, tier: 'SMALL' },
  { key: 'gg', team: 'LEFT', matchName: 'gg', icon: '🎮', imageUrl: ggImg, coins: 1, tier: 'SMALL' },
  {
    key: 'fingerHeart',
    team: 'LEFT',
    matchName: 'finger heart',
    icon: '🫰',
    imageUrl: fingerHeartImg,
    coins: 5,
    tier: 'MEDIUM',
  },
  { key: 'rosa', team: 'LEFT', matchName: 'rosa', icon: '🌺', imageUrl: rosaImg, coins: 10, tier: 'MEDIUM' },
  { key: 'perfume', team: 'LEFT', matchName: 'perfume', icon: '🧴', coins: 20, tier: 'MEDIUM' },
  { key: 'crown', team: 'LEFT', matchName: 'crown', icon: '👑', coins: 50, tier: 'LARGE' },

  // Team B (RIGHT)
  {
    key: 'iceCreamCone',
    team: 'RIGHT',
    matchName: 'ice cream cone',
    icon: '🍦',
    imageUrl: iceCreamConeImg,
    coins: 1,
    tier: 'SMALL',
  },
  {
    key: 'thumbsUp',
    team: 'RIGHT',
    matchName: 'thumbs up',
    icon: '👍',
    imageUrl: thumbsUpImg,
    coins: 1,
    tier: 'SMALL',
  },
  { key: 'peach', team: 'RIGHT', matchName: 'peach', icon: '🍑', imageUrl: peachImg, coins: 5, tier: 'MEDIUM' },
  {
    key: 'dripBrewing',
    team: 'RIGHT',
    matchName: 'drip brewing',
    icon: '☕',
    imageUrl: dripBrewingImg,
    coins: 10,
    tier: 'MEDIUM',
  },
  { key: 'tinyDiny', team: 'RIGHT', matchName: 'tiny diny', icon: '🦖', coins: 20, tier: 'MEDIUM' },
  { key: 'diamond', team: 'RIGHT', matchName: 'diamond', icon: '💎', coins: 50, tier: 'LARGE' },
];

const GIFT_SIDE_BY_NAME: Record<string, TeamId> = Object.fromEntries(
  GIFT_MENU.map((item) => [item.matchName, item.team])
);

/** Returns the dedicated team for a 2-side menu gift, or undefined for neutral gifts. */
export function resolveGiftTeam(giftName: string): TeamId | undefined {
  return GIFT_SIDE_BY_NAME[normalizeGiftName(giftName)];
}
