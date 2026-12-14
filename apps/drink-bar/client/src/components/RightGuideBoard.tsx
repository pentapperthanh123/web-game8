import React, { useEffect, useState } from 'react';
import { Crown, MessageCircle, Music } from 'lucide-react';
import { CHAT_DANCE_TRIGGER, DANCE_BOARD_CYCLE_MS } from '@shared/config';
import { DANCE_CATALOG_MAP } from '@shared/danceCatalog';
import { getDanceDisplayName, getMessages } from '@shared/i18n';
import { getDrinkBarTheme } from '@shared/themes';
import type { DanceStyle, FreeToppingTreat, HonoraryOwner, ThemeTreat } from '@shared/types';
import { selectActiveThemeId, useDrinkBarStore } from '../store/drinkBarStore';
import { CafeBoard, WallSignHanger } from './CafeWallBoard';
import { DonorAvatarBadge } from './DonorAvatarBadge';
import { resolveGiftAssetUrl } from '../engine/giftIconRain';
// Shop treat & Owner tier gift icons
import GIFT_IMAGE_PEACH from '@shared/assets/gifts/peach.webp';
import GIFT_IMAGE_ROSA from '@shared/assets/gifts/rosa.webp';
import GIFT_IMAGE_DOUGHNUT from '@shared/assets/gifts/doughnut.webp';
import GIFT_IMAGE_LITTLE_CROWN from '@shared/assets/gifts/little-crown.webp';
import GIFT_IMAGE_HAND_HEARTS from '@shared/assets/gifts/hand-hearts.webp';

interface DanceGuideRow {
  style: DanceStyle;
  /**
   * True = the dance starts from a free chat keyword (CHAT_DANCE_TRIGGER): chat icon, keyword in the tooltip.
   * Gift-started dances show the real TikTok gift icon only (no coin price on stream: TikTok policy).
   */
  isChatStarted: boolean;
  rowClass: string;
}

/** Icon of the TikTok gift that starts a dance (its first catalog gift name), or null when it has none. */
function resolveDanceGiftImage(style: DanceStyle): string | null {
  const giftName = DANCE_CATALOG_MAP[style].giftNames[0];
  return giftName ? resolveGiftAssetUrl(giftName, 0) : null;
}

/** The keyword shown on the chat-started dance row (the first of CHAT_DANCE_TRIGGER.KEYWORDS). */
const CHAT_DANCE_KEYWORD = CHAT_DANCE_TRIGGER.KEYWORDS[0];

interface OwnerGuideTierRow {
  id: string;
  roleKey:
    | 'treatFreeToppingTitle'
    | 'treatThemeSwitchTitle'
    | 'ownerRoleHonorary'
    | 'ownerRoleFull';
  /** How long the perk / role lasts, shown on the row's right chip ("15p"). */
  durationMinutes: number;
  giftKey:
    | 'treatGiftPeach'
    | 'treatGiftRosa'
    | 'ownerGiftDoughnut'
    | 'ownerGiftLittleCrown'
    | 'ownerGiftHandHearts';
  giftImage: string;
  rowClass: string;
}

const RIGHT_BOARD_SLIDES = ['dance', 'owner'] as const;

/** The active dances (same order as ACTIVE_DANCE_CATALOG). */
const DANCE_GUIDE_ROWS: readonly DanceGuideRow[] = [
  { style: 'heart_sway', isChatStarted: false, rowClass: 'bg-[#FFF2F6] text-[#9E3A5A]' },
  { style: 'hay_hay', isChatStarted: false, rowClass: 'bg-[#EAF7FB] text-[#1E6A7E]' },
  { style: 'lang_la', isChatStarted: true, rowClass: 'bg-[#EDF8E6] text-[#3F6B22]' },
  { style: 'apt', isChatStarted: false, rowClass: 'bg-[#FFEAF2] text-[#B02A62]' },
  { style: 'cuoi_ngua', isChatStarted: false, rowClass: 'bg-[#FFF3DF] text-[#8A4B0F]' },
  { style: 'super_spin', isChatStarted: false, rowClass: 'bg-[#FFF0F7] text-[#9B295F]' },
];

/**
 * Gift tiers on Slide 2: shop-wide treats + Honorary Owner / Owner tiers, shown as gift icon + role only (no coin
 * prices or price-like chips on stream: TikTok policy). Each gift is the cheapest real TikTok gift that reaches
 * its GIFT_REWARD_LADDER rung: Peach (free topping 5m), Rosa (theme 10m), Doughnut (Honorary 15m), Little Crown
 * (Honorary 20m), Hand Hearts (Owner 30m).
 */
const OWNER_GUIDE_TIERS: readonly OwnerGuideTierRow[] = [
  {
    id: 'treat_free_topping',
    roleKey: 'treatFreeToppingTitle',
    durationMinutes: 5,
    giftKey: 'treatGiftPeach',
    giftImage: GIFT_IMAGE_PEACH,
    rowClass: 'bg-[#FFF0EE] text-[#9E3228]',
  },
  {
    id: 'treat_theme_switch',
    roleKey: 'treatThemeSwitchTitle',
    durationMinutes: 10,
    giftKey: 'treatGiftRosa',
    giftImage: GIFT_IMAGE_ROSA,
    rowClass: 'bg-[#EEF8F2] text-[#226B46]',
  },
  {
    id: 'honorary_doughnut',
    roleKey: 'ownerRoleHonorary',
    durationMinutes: 15,
    giftKey: 'ownerGiftDoughnut',
    giftImage: GIFT_IMAGE_DOUGHNUT,
    rowClass: 'bg-[#FFF1F6] text-[#9E2459]',
  },
  {
    id: 'honorary_little_crown',
    roleKey: 'ownerRoleHonorary',
    durationMinutes: 20,
    giftKey: 'ownerGiftLittleCrown',
    giftImage: GIFT_IMAGE_LITTLE_CROWN,
    rowClass: 'bg-[#FFF4E0] text-[#8B4A08]',
  },
  {
    id: 'owner_hand_hearts',
    roleKey: 'ownerRoleFull',
    durationMinutes: 30,
    giftKey: 'ownerGiftHandHearts',
    giftImage: GIFT_IMAGE_HAND_HEARTS,
    rowClass: 'bg-[#FFF7D6] text-[#6B3700]',
  },
];

interface OwnerSlideBodyProps {
  activeOwner: HonoraryOwner | null;
  activeFreeTopping: FreeToppingTreat | null;
  activeThemeTreat: ThemeTreat | null;
  language: 'VI' | 'EN';
  badgeBg: string;
  badgeText: string;
  dashedBorderColor: string;
}

function resolveActiveTreatBanner(
  activeFreeTopping: FreeToppingTreat | null,
  activeThemeTreat: ThemeTreat | null,
  msg: ReturnType<typeof getMessages>
): string | null {
  if (activeFreeTopping) {
    return msg.treatActiveFreeToppingLabel.replace('{name}', activeFreeTopping.nickname);
  }
  if (activeThemeTreat) {
    return msg.treatActiveThemeSwitchLabel.replace('{name}', activeThemeTreat.nickname);
  }
  return null;
}

/** Slide 2 body: displays shop-wide treats, Honorary Owner / Shop Owner gift tiers, and active status. */
const OwnerSlideBody: React.FC<OwnerSlideBodyProps> = ({
  activeOwner,
  activeFreeTopping,
  activeThemeTreat,
  language,
  badgeBg,
  badgeText,
  dashedBorderColor,
}) => {
  const msg = getMessages(language);
  const activeTitle = activeOwner
    ? msg.ownerActiveCrownLabel.replace('{name}', activeOwner.nickname)
    : null;
  const activeTreatBanner = resolveActiveTreatBanner(activeFreeTopping, activeThemeTreat, msg);

  return (
    <div key="owner" className="min-h-[195px] flex flex-col justify-between gap-[4px] animate-order-slide">
      <div className="space-y-[3px]">
        {OWNER_GUIDE_TIERS.map((tier) => {
          const giftName = msg[tier.giftKey];
          const roleName = msg[tier.roleKey];
          const durationLabel = msg.ownerTierDurationLabel.replace('{mins}', String(tier.durationMinutes));
          return (
            <div
              key={tier.id}
              className={`rounded-full border border-[#3B2820]/35 pl-[2px] pr-2 py-[1.5px] flex items-center gap-1 ${tier.rowClass}`}
            >
              <img
                src={tier.giftImage}
                alt={giftName}
                draggable={false}
                className="w-[24px] h-[24px] object-contain shrink-0 drop-shadow-[0_1px_1px_rgba(59,40,32,0.28)]"
              />
              <span className="truncate flex-1 text-[10.2px] font-black tracking-tight leading-[1.2]">
                {roleName}
              </span>
              <span className="shrink-0 rounded-full bg-[#FFFDF9] border border-[#3B2820]/35 px-[5px] text-[9.5px] font-black leading-[1.35]">
                {durationLabel}
              </span>
            </div>
          );
        })}
      </div>

      <div
        className="rounded-[9px] border-[1.2px] border-dashed px-1.5 py-[3px] text-center"
        style={{ backgroundColor: badgeBg, borderColor: dashedBorderColor }}
      >
        {activeOwner && activeTitle ? (
          <div className="flex items-center justify-center gap-1.5 text-left">
            <DonorAvatarBadge
              nickname={activeOwner.nickname}
              avatarUrl={activeOwner.avatarUrl}
              sizePx={20}
              hasCrown
              borderColor="#D99526"
              bgColor="#FFF1C2"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[8.8px] font-black leading-[1.2]" style={{ color: badgeText }}>
                {activeTitle}
              </p>
              <p className="text-[7.5px] font-bold leading-[1.15] opacity-90 mt-[1px]" style={{ color: badgeText }}>
                {activeTreatBanner ?? msg.ownerOutbidHint}
              </p>
            </div>
          </div>
        ) : (
          <p className="truncate text-[8.2px] font-black leading-[1.25]" style={{ color: badgeText }}>
            {activeTreatBanner ?? msg.ownerPerksSummary}
          </p>
        )}
      </div>
    </div>
  );
};

/** Right wall-mounted board auto-sliding between Dance gifts and Shop Owner tiers (gift icons, no coin prices). */
export const RightGuideBoard: React.FC = () => {
  const language = useDrinkBarStore((s) => s.config.language);
  const themeId = useDrinkBarStore(selectActiveThemeId);
  const honoraryOwner = useDrinkBarStore((s) => s.honoraryOwner ?? null);
  const freeToppingTreat = useDrinkBarStore((s) => s.freeToppingTreat ?? null);
  const themeTreat = useDrinkBarStore((s) => s.themeTreat ?? null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % RIGHT_BOARD_SLIDES.length);
      setNowMs(Date.now());
    }, DANCE_BOARD_CYCLE_MS);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setNowMs(Date.now());
    if (!honoraryOwner) return undefined;
    const remainingMs = honoraryOwner.until - Date.now();
    if (remainingMs <= 0) return undefined;
    const expiryTimer = window.setTimeout(() => setNowMs(Date.now()), remainingMs);
    return () => window.clearTimeout(expiryTimer);
  }, [honoraryOwner]);

  const msg = getMessages(language);
  const theme = getDrinkBarTheme(themeId);
  const currentSlide = RIGHT_BOARD_SLIDES[slideIndex];
  const isOwnerSlide = currentSlide === 'owner';
  const activeOwner = honoraryOwner && nowMs < honoraryOwner.until ? honoraryOwner : null;
  const activeFreeTopping =
    freeToppingTreat && nowMs < freeToppingTreat.until ? freeToppingTreat : null;
  const activeThemeTreat = themeTreat && nowMs < themeTreat.until ? themeTreat : null;

  return (
    <aside className="absolute top-[82px] right-[8px] w-[192px] z-10">
      <WallSignHanger width={46} height={11} />
      <CafeBoard
        title={msg.ctaDonateTitle}
        Icon={isOwnerSlide ? Crown : Music}
        iconClass={isOwnerSlide ? 'text-[#A66300]' : 'text-[#8A5200]'}
        headerFrom={theme.palette.danceHeaderFrom}
        headerTo={theme.palette.danceHeaderTo}
        bodyFrom={theme.palette.boardBodyFrom}
        bodyTo={theme.palette.boardBodyTo}
        dashedBorderColor={theme.palette.boardDashedBorder}
        boardCap={theme.slots.boardCap}
        isCompactBody
      >
        <div className="space-y-[4px]">
          {isOwnerSlide ? (
            <OwnerSlideBody
              activeOwner={activeOwner}
              activeFreeTopping={activeFreeTopping}
              activeThemeTreat={activeThemeTreat}
              language={language}
              badgeBg={theme.palette.headerBadgeBg}
              badgeText={theme.palette.headerBadgeText}
              dashedBorderColor={theme.palette.boardDashedBorder}
            />
          ) : (
            <div key="dance" className="min-h-[195px] space-y-[3px] leading-tight animate-order-slide">
              {DANCE_GUIDE_ROWS.map(({ style, isChatStarted, rowClass }) => {
                const danceName = getDanceDisplayName(style, language);
                // Every row reads "Nhảy {dance}": gift icon (or chat icon) + name, no price / keyword chip
                const rowLabel = msg.ctaDanceRowLabel.replace('{dance}', danceName);
                const giftImage = isChatStarted ? null : resolveDanceGiftImage(style);
                const labelSizeClass = rowLabel.length > 16 ? 'text-[9.8px]' : 'text-[11px]';
                const chatHint = msg.danceChatRowHint
                  .replace('{keyword}', CHAT_DANCE_KEYWORD)
                  .replace('{dance}', danceName);
                return (
                  <div
                    key={style}
                    title={isChatStarted ? chatHint : undefined}
                    className={`rounded-full border border-[#3B2820]/35 pl-[2px] pr-2 py-[1px] flex items-center gap-1 ${rowClass}`}
                  >
                    {giftImage ? (
                      <img
                        src={giftImage}
                        alt={rowLabel}
                        draggable={false}
                        className="w-[26px] h-[26px] object-contain shrink-0 drop-shadow-[0_1px_1px_rgba(59,40,32,0.3)]"
                      />
                    ) : (
                      <span
                        role="img"
                        aria-label={isChatStarted ? chatHint : rowLabel}
                        className="w-[26px] h-[26px] shrink-0 rounded-full bg-[#FFFDF9] border border-[#3B2820]/35 flex items-center justify-center"
                      >
                        {isChatStarted ? (
                          <MessageCircle className="w-[15px] h-[15px]" strokeWidth={2.6} />
                        ) : (
                          <Music className="w-[15px] h-[15px]" strokeWidth={2.6} />
                        )}
                      </span>
                    )}
                    <span className={`truncate ${labelSizeClass} font-black tracking-tight leading-[1.3]`}>
                      {rowLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Slide indicator dots */}
          <div className="flex items-center justify-center gap-1 pt-[1px]" aria-hidden="true">
            {RIGHT_BOARD_SLIDES.map((slideKey, idx) => {
              const isActive = idx === slideIndex;
              return (
                <span
                  key={slideKey}
                  className={`h-[5px] rounded-full border border-[#3B2820] transition-all duration-300 ${
                    isActive ? 'w-[12px] bg-[#F7C95B]' : 'w-[5px] bg-[#FFFDF9]'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </CafeBoard>
    </aside>
  );
};
