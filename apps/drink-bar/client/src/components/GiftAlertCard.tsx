import React, { useEffect, useRef } from 'react';
import { GIFT_OVERLAY_RULES } from '@shared/config';
import { DANCE_CATALOG_MAP } from '@shared/danceCatalog';
import type { DrinkBarMessages } from '@shared/i18n';
import { GIFT_CARD_LAYOUT, resolveGiftCardOffsetY } from '../engine/giftOverlayLayout';
import type { GiftAlertCard as GiftAlertCardModel } from '../store/giftOverlayStore';
import { DonorAvatarBadge } from './DonorAvatarBadge';

const CARD_BUMP = {
  KEYFRAMES: [
    { transform: 'scale(1)' },
    { transform: 'scale(1.075)', offset: 0.35 },
    { transform: 'scale(0.988)', offset: 0.72 },
    { transform: 'scale(1)' },
  ] as Keyframe[],
  OPTIONS: { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' } as KeyframeAnimationOptions,
} as const;
const AVATAR_SIZE_PX = 36;

interface GiftAlertCardProps {
  card: GiftAlertCardModel;
  slot: number;
  msg: DrinkBarMessages;
}

/** "Avatar · Lan Anh · đã tặng 🌹 Rose · COMBO x12" card. Bounces on every new gift of its combo. */
export const GiftAlertCard: React.FC<GiftAlertCardProps> = React.memo(({ card, slot, msg }) => {
  const bumpRef = useRef<HTMLDivElement | null>(null);
  const bumpAnimRef = useRef<Animation | null>(null);
  const firstCountRef = useRef(card.count);

  // Whole-card bounce on each combo tick (not on the first render: the card is already sliding in)
  useEffect(() => {
    if (card.count === firstCountRef.current) return;
    bumpAnimRef.current?.cancel();
    bumpAnimRef.current = bumpRef.current?.animate(CARD_BUMP.KEYFRAMES, CARD_BUMP.OPTIONS) ?? null;
  }, [card.count]);

  const accent = DANCE_CATALOG_MAP[card.danceStyle].accentColors[0];
  const isCombo = card.count >= 2;
  const isGlowing = card.count >= GIFT_OVERLAY_RULES.COMBO_GLOW_MIN;
  const isShaking = card.count >= GIFT_OVERLAY_RULES.COMBO_FIREWORK_MIN;
  const giftLabel = card.giftName.trim() || msg.giftAlertFallbackGiftName;

  return (
    <div
      className="absolute left-0 top-0 transition-transform ease-out"
      style={{
        width: GIFT_CARD_LAYOUT.WIDTH,
        transform: `translateY(${resolveGiftCardOffsetY(slot)}px)`,
        transitionDuration: `${GIFT_CARD_LAYOUT.SLIDE_MS}ms`,
      }}
    >
      <div ref={bumpRef}>
        <div className={card.leavingAt > 0 ? 'gift-card-leave' : 'gift-card-enter'}>
          <div
            className={`relative flex items-center gap-2 pl-1.5 pr-2.5 rounded-[16px] border-[2.5px] border-[#4A3525] shadow-[0_3px_0_#4A3525] ${
              isGlowing ? 'gift-card-glow' : ''
            }`}
            style={{
              height: GIFT_CARD_LAYOUT.HEIGHT,
              backgroundImage: isGlowing
                ? 'linear-gradient(180deg, #FFF6D6, #FFE7A8)'
                : 'linear-gradient(180deg, #FFFBF4, #FFE9F0)',
            }}
          >
            {/* Bright ring around the real donor photo */}
            <span
              className="inline-flex items-center justify-center rounded-full p-[2.5px] shrink-0 shadow-[0_0_8px_rgba(255,255,255,0.95)]"
              style={{ backgroundColor: accent }}
            >
              <DonorAvatarBadge
                nickname={card.nickname}
                avatarUrl={card.avatarUrl}
                sizePx={AVATAR_SIZE_PX}
                borderColor="#FFFFFF"
                bgColor="#FFE4EC"
              />
            </span>

            {/* Nunito (not Fredoka) so Vietnamese marks render; line height > 1 keeps marks unclipped */}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-black leading-[1.3] text-[#4A3525]">{card.nickname}</p>
              <p className="flex items-center gap-1 min-w-0 text-[11px] font-extrabold leading-[1.3] text-[#9E3A5A]">
                <span className="shrink-0">{msg.giftAlertSentLabel}</span>
                <img
                  src={card.giftImageUrl}
                  alt=""
                  draggable={false}
                  className="w-[18px] h-[18px] object-contain shrink-0 drop-shadow-[0_1px_1px_rgba(74,53,37,0.3)]"
                />
                <span className="truncate">{giftLabel}</span>
              </p>
            </div>

            <div className="shrink-0 flex flex-col items-end justify-center leading-none">
              {isCombo && (
                <span className="text-[8.5px] font-black tracking-[0.14em] text-[#B0476A] mb-[1px]">
                  {msg.giftAlertComboLabel}
                </span>
              )}
              <span className={isShaking ? 'gift-combo-shake' : 'inline-block'}>
                <span
                  key={card.count}
                  className={`gift-combo-bump font-display font-bold text-[21px] leading-none [-webkit-text-stroke:3px_#FFFDF9] [paint-order:stroke_fill] drop-shadow-[0_1.5px_0_rgba(74,53,37,0.22)] ${
                    isShaking ? 'text-[#D92B68]' : 'text-[#E8335E]'
                  }`}
                >
                  x{card.count}
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
