import { ACTIVE_DANCE_CATALOG } from '@shared/danceCatalog';
import type { DanceStyle } from '@shared/types';
import { announceGiftDance, ingestGiftTick } from './giftOverlayDirector';

/**
 * Overlay-only gift simulations for checking the look and the frame rate before going live.
 * They feed the overlay directly: no orders, VIP board, dance or TTS change in the real game.
 */

interface TestViewer {
  id: string;
  nickname: string;
  avatarUrl: string;
}

const TEST_VIEWERS: readonly TestViewer[] = [
  { id: 'gift_test_lan', nickname: 'Lan Anh', avatarUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Lan%20Anh&backgroundColor=ffd5dc' },
  { id: 'gift_test_minh', nickname: 'Minh Khang', avatarUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Minh%20Khang&backgroundColor=d1d4f9' },
  { id: 'gift_test_vy', nickname: 'Khánh Vy', avatarUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Khanh%20Vy&backgroundColor=b6e3f4' },
];

/** TikTok's own names of the board gifts (data sent by TikTok, not UI text). */
const TEST_GIFT_NAMES: Readonly<Partial<Record<DanceStyle, string>>> = {
  heart_sway: 'Rose',
  hay_hay: 'TikTok',
  lang_la: 'GG',
  apt: 'Ice Cream Cone',
  cuoi_ngua: 'Finger Heart',
  super_spin: 'Drip Brewing',
};

/** The board's gifts, in board order (Shift+1 ... Shift+6). */
export const GIFT_TEST_STYLES: readonly DanceStyle[] = ACTIVE_DANCE_CATALOG.map((entry) => entry.style);

const TEST_TIMING = {
  /** Gap between the card and the dance ribbon, like a real gift waiting for its thank-you line. */
  DANCE_DELAY_MS: 1200,
  COMBO_TICKS: 12,
  COMBO_TICK_GAP_MS: 170,
} as const;

let testSeq = 0;

export function getTestGiftName(style: DanceStyle): string {
  return TEST_GIFT_NAMES[style] ?? style;
}

function sendTestGift(viewer: TestViewer, style: DanceStyle, countDelta = 1): void {
  const entry = ACTIVE_DANCE_CATALOG.find((item) => item.style === style);
  ingestGiftTick({
    userId: viewer.id,
    nickname: viewer.nickname,
    avatarUrl: viewer.avatarUrl,
    giftName: getTestGiftName(style),
    countDelta,
    unitCoins: entry?.giftCoins ?? 1,
    seed: `${viewer.id}_${testSeq}`,
  });
}

/** One gift of the board's n-th dance (0-based), then its dance ribbon and thank-you bubble. */
export function simulateSingleGift(index: number): void {
  const style = GIFT_TEST_STYLES[index];
  if (!style) return;
  testSeq += 1;
  const viewer = TEST_VIEWERS[testSeq % TEST_VIEWERS.length];
  sendTestGift(viewer, style);
  window.setTimeout(() => announceGiftDance(style, viewer.nickname), TEST_TIMING.DANCE_DELAY_MS);
}

/** One viewer spams roses: the card counts up to COMBO x12 (gold glow at x5, fireworks at x10). */
export function simulateComboSpam(): void {
  testSeq += 1;
  const viewer = TEST_VIEWERS[0];
  const style = GIFT_TEST_STYLES[0];
  for (let i = 0; i < TEST_TIMING.COMBO_TICKS; i += 1) {
    window.setTimeout(() => sendTestGift(viewer, style), i * TEST_TIMING.COMBO_TICK_GAP_MS);
  }
}

/** Three viewers gift at the same moment: two cards show, the third waits in line. */
export function simulateCrowdGifts(): void {
  testSeq += 1;
  TEST_VIEWERS.forEach((viewer, i) => {
    sendTestGift(viewer, GIFT_TEST_STYLES[(i * 2 + testSeq) % GIFT_TEST_STYLES.length]);
  });
}
