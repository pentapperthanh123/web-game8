import { create } from 'zustand';
import type { DanceStyle } from '@shared/types';

/** One gift alert card ("Lan đã tặng Rose · COMBO x12"); same viewer + same gift merges into one card. */
export interface GiftAlertCard {
  id: string;
  /** `${userId}|${gift key}`: ticks with the same key inside the merge window add to this card. */
  mergeKey: string;
  userId: string;
  nickname: string;
  avatarUrl?: string;
  giftName: string;
  giftImageUrl: string;
  /** Dance of this gift: picks the card accent and the gift's particle scene. */
  danceStyle: DanceStyle;
  count: number;
  /** Highest combo milestone (10, 20, ...) already celebrated with fireworks; 0 = none. */
  fireworkMilestone: number;
  createdAt: number;
  lastTickAt: number;
  /** Set when the card starts its exit animation. */
  leavingAt: number;
}

export interface GiftDanceRibbon {
  id: number;
  danceStyle: DanceStyle;
}

export interface GiftThanksBubble {
  id: number;
  nickname: string;
}

interface GiftOverlayState {
  /** Cards on screen, top slot first (at most GIFT_OVERLAY_RULES.MAX_VISIBLE_CARDS). */
  visibleCards: GiftAlertCard[];
  /** Cards waiting for a free slot, oldest first. */
  queuedCards: GiftAlertCard[];
  ribbon: GiftDanceRibbon | null;
  thanks: GiftThanksBubble | null;
  /** A real TikTok event arrived: test shortcuts and the test button switch off for the session. */
  isLiveDetected: boolean;
}

export const useGiftOverlayStore = create<GiftOverlayState>(() => ({
  visibleCards: [],
  queuedCards: [],
  ribbon: null,
  thanks: null,
  isLiveDetected: false,
}));

export function markGiftOverlayLiveDetected(): void {
  if (useGiftOverlayStore.getState().isLiveDetected) return;
  useGiftOverlayStore.setState({ isLiveDetected: true });
}

/** Read every frame by the canvas loop to keep the top speech banner out from under the cards. */
export function isGiftAlertOnScreen(): boolean {
  return useGiftOverlayStore.getState().visibleCards.length > 0;
}
