import React, { useEffect, useState } from 'react';
import { Crown, MessageCircle, Music } from 'lucide-react';
import { CHAT_DANCE_TRIGGER, DANCE_BOARD_CYCLE_MS } from '@shared/config';
import { getDanceDisplayName, getMessages } from '@shared/i18n';
import { getDrinkBarTheme } from '@shared/themes';
import type { DanceStyle, FreeToppingTreat, HonoraryOwner, ThemeTreat } from '@shared/types';
import { selectActiveThemeId, useDrinkBarStore } from '../store/drinkBarStore';
import { CafeBoard, WallSignHanger } from './CafeWallBoard';
import { DonorAvatarBadge } from './DonorAvatarBadge';
// Real TikTok gift icons (1 / 5 / 10 coins) + Shop treat & Owner tier icons
import GIFT_IMAGE_ROSE from '@shared/assets/gifts/rose.webp';
import GIFT_IMAGE_TIKTOK from '@shared/assets/gifts/tiktok.webp';
import GIFT_IMAGE_ICE_CREAM_CONE from '@shared/assets/gifts/ice-cream-cone.webp';
import GIFT_IMAGE_FINGER_HEART from '@shared/assets/gifts/finger-heart.webp';
import GIFT_IMAGE_DRIP_BREWING from '@shared/assets/gifts/drip-brewing.webp';
import GIFT_IMAGE_PEACH from '@shared/assets/gifts/peach.webp';
import GIFT_IMAGE_ROSA from '@shared/assets/gifts/rosa.webp';
import GIFT_IMAGE_HAND_HEARTS from '@shared/assets/gifts/hand-hearts.webp';
import GIFT_IMAGE_CORGI from '@shared/assets/gifts/corgi.webp';
import GIFT_IMAGE_GALAXY from '@shared/assets/gifts/galaxy.webp';

interface DanceGuideRow {
  style: DanceStyle;
  /**
   * The real TikTok gift that starts this dance (see DANCE_CATALOG in shared/danceCatalog.ts). Null = the dance
   * starts from a free chat keyword (CHAT_DANCE_TRIGGER): the row shows the keyword, never a gift or a price.
   */
  giftImage: string | null;
  rowClass: string;
}

/** The keyword shown on the chat-started dance row (the first of CHAT_DANCE_TRIGGER.KEYWORDS). */
const CHAT_DANCE_KEYWORD = CHAT_DANCE_TRIGGER.KEYWORDS[0];

interface OwnerGuideTierRow {
  id: string;
  durationMinutes: number;
  roleKey:
    | 'treatFreeToppingTitle'
    | 'treatThemeSwitchTitle'
    | 'ownerRoleHonorary'
    | 'ownerRoleFull';
  giftKey:
    | 'treatGiftPeach'
    | 'treatGiftRosa'
    | 'ownerGiftHandHearts'
    | 'ownerGiftCorgi'
    | 'ownerGiftGalaxy';
  giftImage: string;
  rowClass: string;
  badgeClass: string;
}

const RIGHT_BOARD_SLIDES = ['dance', 'owner'] as const;

/** The active dances (same order as ACTIVE_DANCE_CATALOG). */
const DANCE_GUIDE_ROWS: readonly DanceGuideRow[] = [
  { style: 'heart_sway', giftImage: GIFT_IMAGE_ROSE, rowClass: 'bg-[#FFF2F6] text-[#9E3A5A]' },
  { style: 'hay_hay', giftImage: GIFT_IMAGE_TIKTOK, rowClass: 'bg-[#EAF7FB] text-[#1E6A7E]' },
  { style: 'lang_la', giftImage: null, rowClass: 'bg-[#EDF8E6] text-[#3F6B22]' },
  { style: 'apt', giftImage: GIFT_IMAGE_ICE_CREAM_CONE, rowClass: 'bg-[#FFEAF2] text-[#B02A62]' },
  { style: 'cuoi_ngua', giftImage: GIFT_IMAGE_FINGER_HEART, rowClass: 'bg-[#FFF3DF] text-[#8A4B0F]' },
  { style: 'super_spin', giftImage: GIFT_IMAGE_DRIP_BREWING, rowClass: 'bg-[#FFF0F7] text-[#9B295F]' },
];

/** Gift tiers on Slide 2: shop-wide treats (5m/10m) + Honorary Owner / Owner tiers (15m–30m). */
const OWNER_GUIDE_TIERS: readonly OwnerGuideTierRow[] = [
  {
    id: 'treat_free_topping',
    durationMinutes: 5,
    roleKey: 'treatFreeToppingTitle',
    giftKey: 'treatGiftPeach',
    giftImage: GIFT_IMAGE_PEACH,
    rowClass: 'bg-[#FFF0EE] text-[#9E3228]',
    badgeClass: 'bg-[#FFD4CE] text-[#8A2218]',
  },
  {
    id: 'treat_theme_switch',
    durationMinutes: 10,
    roleKey: 'treatThemeSwitchTitle',
    giftKey: 'treatGiftRosa',
    giftImage: GIFT_IMAGE_ROSA,
    rowClass: 'bg-[#EEF8F2] text-[#226B46]',
    badgeClass: 'bg-[#CBEED9] text-[#155736]',
  },
  {
    id: 'honorary_hand_hearts',
    durationMinutes: 15,
    roleKey: 'ownerRoleHonorary',
    giftKey: 'ownerGiftHandHearts',
    giftImage: GIFT_IMAGE_HAND_HEARTS,
    rowClass: 'bg-[#FFF1F6] text-[#9E2459]',
    badgeClass: 'bg-[#FFD6E7] text-[#8E1C4E]',
  },
  {
    id: 'honorary_corgi',
    durationMinutes: 20,
    roleKey: 'ownerRoleHonorary',
    giftKey: 'ownerGiftCorgi',
    giftImage: GIFT_IMAGE_CORGI,
    rowClass: 'bg-[#FFF4E0] text-[#8B4A08]',
    badgeClass: 'bg-[#FFE0A6] text-[#7A3B00]',
  },
  {
    id: 'owner_galaxy',
    durationMinutes: 30,
    roleKey: 'ownerRoleFull',
    giftKey: 'ownerGiftGalaxy',
    giftImage: GIFT_IMAGE_GALAXY,
    rowClass: 'bg-[#FFF7D6] text-[#6B3700]',
    badgeClass: 'bg-[#FFD24A] text-[#5A2D00]',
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
          const durationLabel = msg.ownerTierDurationLabel.replace('{mins}', String(tier.durationMinutes));
          const giftName = msg[tier.giftKey];
          const roleName = msg[tier.roleKey];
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
              <span
                className={`shrink-0 rounded-full border border-[#3B2820]/25 px-1.5 py-[1.5px] text-[8.4px] font-black leading-none ${tier.badgeClass}`}
              >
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

/** Right wall-mounted board auto-sliding between Dance gifts (1–10 coins) and Shop Owner tiers (30–100+ coins). */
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
              {DANCE_GUIDE_ROWS.map(({ style, giftImage, rowClass }) => {
                const danceName = getDanceDisplayName(style, language);
                // Chat-started dance: name + keyword chip only (no gift icon, no price next to it)
                const rowLabel = giftImage ? msg.ctaDanceRowLabel.replace('{dance}', danceName) : danceName;
                const labelSizeClass = rowLabel.length > 18 ? 'text-[10.2px]' : 'text-[11px]';
                const chatHint = msg.danceChatRowHint
                  .replace('{keyword}', CHAT_DANCE_KEYWORD)
                  .replace('{dance}', danceName);
                return (
                  <div
                    key={style}
                    title={giftImage ? undefined : chatHint}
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
                        aria-label={chatHint}
                        className="w-[26px] h-[26px] shrink-0 rounded-full bg-[#FFFDF9] border border-[#3B2820]/35 flex items-center justify-center"
                      >
                        <MessageCircle className="w-[15px] h-[15px]" strokeWidth={2.6} />
                      </span>
                    )}
                    <span className={`truncate ${labelSizeClass} font-black tracking-tight leading-[1.3]`}>
                      {rowLabel}
                    </span>
                    {!giftImage && (
                      <span className="ml-auto shrink-0 rounded-full bg-[#FFFDF9] border border-[#3B2820]/35 px-[5px] text-[9.5px] font-black leading-[1.35]">
                        {CHAT_DANCE_KEYWORD}
                      </span>
                    )}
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
