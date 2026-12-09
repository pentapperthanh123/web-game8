/**
 * Where the gift overlay sits on the 720x1080 stage.
 * - Cards: the free column between the MENU board (x <= 200) and the DANCE board (x >= 520), under the
 *   docked brew bar (y = 86), in the top speech banner's slot (the banner hides while a card shows).
 * - Ribbon: on the lower shelf edge, above the barista's head.
 * - Thank-you bubble: right of the barista's head (she stands at the center while dancing), clear of her face.
 */
export const GIFT_CARD_LAYOUT = {
  CENTER_X: 360,
  TOP_Y: 92,
  /** At the 1.15x combo bounce the card still fits between the boards (x 199-521). */
  WIDTH: 280,
  HEIGHT: 48,
  GAP: 6,
  SLIDE_MS: 280,
} as const;

export const GIFT_RIBBON_LAYOUT = { TOP_Y: 376 } as const;

export const GIFT_THANKS_LAYOUT = { LEFT_X: 410, TOP_Y: 430, MAX_WIDTH: 188, NAME_MAX_CHARS: 16 } as const;

export function resolveGiftCardOffsetY(slot: number): number {
  return slot * (GIFT_CARD_LAYOUT.HEIGHT + GIFT_CARD_LAYOUT.GAP);
}

export function resolveGiftCardCenterY(slot: number): number {
  return GIFT_CARD_LAYOUT.TOP_Y + resolveGiftCardOffsetY(slot) + GIFT_CARD_LAYOUT.HEIGHT * 0.5;
}
