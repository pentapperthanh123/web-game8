import { GAMEPLAY_LIMITS } from '../config';
import { DANCE_CATALOG_MAP, getDanceRoutineMs } from '../danceCatalog';
import type {
  DanceStyle,
  GiftSpectacleKind,
  GiftStingerId,
  GiftTier,
  IceLevel,
  MishapKind,
  RecipeId,
  RushBanterKind,
  SfxKind,
  SocialActionKind,
  SugarLevel,
  ToppingId,
  ViewerProfile,
  DrinkBarLiveState,
} from '../types';

export const TIER_RANK: Record<GiftTier, number> = {
  SMALL: 1,
  MEDIUM: 2,
  LARGE: 3,
  SUPER: 4,
};

export const TIER_TO_DANCE_STYLE: Record<GiftTier, DanceStyle> = {
  SMALL: 'heart_sway',
  MEDIUM: 'hay_hay',
  LARGE: 'lang_la',
  SUPER: 'super_spin',
};

/** Default dance per tier (Admin tier tests); gifts pick their dance by gift name (danceCatalog.ts). */

export function resolveDanceStyleForTier(tier: GiftTier): DanceStyle {
  return TIER_TO_DANCE_STYLE[tier];
}

export function resolveTierForDanceStyle(style: DanceStyle): GiftTier {
  return DANCE_CATALOG_MAP[style].manualTier;
}

export interface QueueTtsHint {
  kind:
    | 'donate'
    | 'order'
    | 'start_brew'
    | 'ready'
    | 'like'
    | 'switch'
    | 'fatigue'
    | 'turbo'
    | 'over_limit'
    | 'recruitment'
    | 'follow_hint'
    | 'brewing_active'
    | 'mishap'
    | 'gift_thanks'
    | 'gift_combo'
    | 'social_thanks';
  orderId?: string;
  /** social_thanks: which action, the first few names and how many viewers in total. */
  socialKind?: SocialActionKind;
  socialNames?: string[];
  socialTotal?: number;
  /** gift_combo: the gift and how many were sent in the combo. */
  giftName?: string;
  giftCount?: number;
  mishapKind?: MishapKind;
  nickname: string;
  recipeId?: RecipeId;
  /** order: every cup of the comment, so cup 2+ is spoken with its own mix name / toppings too. */
  cups?: OrderCupSummary[];
  danceStyle?: DanceStyle;
  tier?: GiftTier;
  isManual?: boolean;
  switchCount?: number;
  totalUserCups?: number;
  isFinalBatchCup?: boolean;
  batchCupsCount?: number;
  maxAllowed?: number;
  sugarLevel?: SugarLevel;
  iceLevel?: IceLevel;
  isHot?: boolean;
  isSeparateIce?: boolean;
  isExtraBold?: boolean;
  isExtraCreamy?: boolean;
  hasChatSizeRequest?: boolean;
  hasChatToppingRequest?: boolean;
  rushAction?: RushBanterKind;
  secretComboName?: string;
  toppings?: ToppingId[];
  /** Quick random order: the bar picked the drink (special TTS line). */
  isHousePick?: boolean;
  isRegularCustomer?: boolean;
  isSameRecipeAsLast?: boolean;
  /** Toppings a locked (no Follow/Share) viewer asked for and did not get; the barista names them. */
  lockedToppings?: ToppingId[];
}

export interface OrderCupSummary {
  recipeId: RecipeId;
  toppings: ToppingId[];
  secretComboName?: string;
  isHot: boolean;
}

export interface PendingDancePlan {
  tier: GiftTier;
  style: DanceStyle;
  durationMs: number;
  thanksText: string;
  /** Gift dances: the donor (normalized user id), see DrinkBarLiveState.danceDonorUserId. */
  donorUserId?: string;
  donorNickname?: string;
  donorAvatarUrl?: string;
}

export interface QueueStepSideEffects {
  sfxToPlay?: SfxKind;
  burstKind?: 'topping' | 'complete' | 'signature' | 'like';
  pendingDance?: PendingDancePlan;
  /** A big-gift show just started (announced on top of the gift's own thank-you). */
  spectacle?: { kind: GiftSpectacleKind; nickname: string };
  /** A gift combo reached a new reward rung: play its sting (the show announcement waits for it). */
  stinger?: { id: GiftStingerId };
  /** Gift burst size multiplier of the reward rung (1 = normal burst). */
  burstScale?: number;
  prewarmDonate?: {
    nickname: string;
    danceStyle: DanceStyle;
    isManual?: boolean;
  };
  ttsHint?: QueueTtsHint;
}

export interface QueueTransitionResult {
  state: DrinkBarLiveState;
  effects: QueueStepSideEffects;
}

let orderSequence = 100;

export function createOrderId(prefix: string): string {
  orderSequence += 1;
  return `${prefix}_${Date.now()}_${orderSequence}`;
}

export function normalizeUserId(user: ViewerProfile): string {
  const cleanId = user.id.trim().toLowerCase();
  if (cleanId) return cleanId;
  return `guest_${user.nickname.trim().toLowerCase().replace(/\s+/g, '_')}`;
}

// Queue already orders guests cleanly; keep steady configured pacing so animations and TTS stay 1:1 synchronized
export function computeCrowdSpeedMultiplier(_waitingCount: number): number {
  return 1;
}

export function computeCrowdShowcaseMs(_waitingCount: number, isTurboActive = false): number {
  return isTurboActive
    ? GAMEPLAY_LIMITS.TURBO_SHOWCASE_DURATION_MS
    : GAMEPLAY_LIMITS.SHOWCASE_DURATION_MS;
}

/** A dance lasts one full routine of its style, so the barista always finishes the moves before stopping. */
export function getDanceDurationMs(style: DanceStyle): number {
  return getDanceRoutineMs(style);
}
/** TikTok combo data of one gift tick ("Rose x12"). */
export interface GiftComboInfo {
  /** Streak count of this tick. */
  repeatCount?: number;
  /** TikTok marked this tick as the last one of the combo. */
  isStreakEnd?: boolean;
}
