/** Gift name as compared with the board lists: lowercase, without accents or "(...)" notes. */
export function normalizeGiftName(name: string): string {
  return name
    .replace(/\(.*?\)/g, ' ')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * True when a gift tick costs exactly `unitCoins` per gift. A tick may carry one gift's price or, for a combo
 * that arrives as one tick, the price of all `repeatCount` gifts.
 */
export function isGiftPriceMatch(coins: number, unitCoins: number, repeatCount = 1): boolean {
  return coins === unitCoins || (repeatCount > 1 && coins === unitCoins * repeatCount);
}

/** A board gift: one of its names at exactly its price. */
export interface PricedGift {
  names: readonly string[];
  coins: number;
}

export function isPricedGiftMatch(
  gift: PricedGift,
  giftName: string | undefined,
  coins: number,
  repeatCount = 1
): boolean {
  if (!giftName) return false;
  return gift.names.includes(normalizeGiftName(giftName)) && isGiftPriceMatch(coins, gift.coins, repeatCount);
}
