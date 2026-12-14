import React, { useState } from 'react';
import { Crown, Heart } from 'lucide-react';
import { useAvatarSrc } from '../useAvatarSrc';
import { StandingChibiSvg } from './GuestChibiSvg';
import {
  GUEST_TIER_STYLES,
  OUTLINE_COLOR,
  resolveGuestVisualTier,
  resolveTierPillLabel,
  SKIN_COLOR,
} from './guestTierSpecs';

import { BLUSH_COLOR, type GuestVisualTier, type VipRank } from './guestTierSpecs';
const ChibiFallbackPortrait: React.FC<{ bgColor: string }> = ({ bgColor }) => (
  <svg
    viewBox="0 0 52 52"
    className="w-full h-full block"
    aria-hidden="true"
    style={{ width: '100%', height: '100%', aspectRatio: '1 / 1' }}
  >
    <rect width="52" height="52" fill={bgColor} />
    <circle cx="26" cy="27" r="14.5" fill={SKIN_COLOR} stroke={OUTLINE_COLOR} strokeWidth="2.2" />
    <path
      d="M11.5 23 C12 10, 40 10, 40.5 23 C36 17, 29 19, 26 16 C22 19, 16 17, 11.5 23 Z"
      fill="#4B3227"
      stroke={OUTLINE_COLOR}
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <circle cx="20.5" cy="27.5" r="2.2" fill={OUTLINE_COLOR} />
    <circle cx="31.5" cy="27.5" r="2.2" fill={OUTLINE_COLOR} />
    <circle cx="20" cy="26.8" r="0.8" fill="#FFFFFF" />
    <circle cx="31" cy="26.8" r="0.8" fill="#FFFFFF" />
    <ellipse cx="16.8" cy="30.5" rx="2.6" ry="1.5" fill={BLUSH_COLOR} opacity="0.7" />
    <ellipse cx="35.2" cy="30.5" rx="2.6" ry="1.5" fill={BLUSH_COLOR} opacity="0.7" />
    <path
      d="M22.5 32.5 Q26 35.5 29.5 32.5"
      fill="none"
      stroke={OUTLINE_COLOR}
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

export const AvatarPortraitImg: React.FC<{
  nickname: string;
  avatarUrl?: string;
  bgColor: string;
}> = ({ nickname, avatarUrl, bgColor }) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const src = useAvatarSrc(avatarUrl);
  const showPhoto = Boolean(src && failedUrl !== avatarUrl);

  if (showPhoto) {
    return (
      <img
        src={src}
        alt={nickname}
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setFailedUrl(avatarUrl ?? null)}
        className="w-full h-full object-cover object-center rounded-full block"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          borderRadius: '9999px',
          aspectRatio: '1 / 1',
        }}
      />
    );
  }
  return <ChibiFallbackPortrait bgColor={bgColor} />;
};

const GuestHeadAvatarBadge: React.FC<{
  nickname: string;
  avatarUrl?: string;
  bgColor: string;
  tier: GuestVisualTier;
}> = ({ nickname, avatarUrl, bgColor, tier }) => {
  const tierSpec = GUEST_TIER_STYLES[tier];

  return (
    <div
      className="absolute top-[14px] left-1/2 -translate-x-1/2 w-[52px] h-[52px] aspect-square shrink-0 rounded-full overflow-hidden z-20 flex items-center justify-center"
      style={{
        width: '52px',
        height: '52px',
        minWidth: '52px',
        minHeight: '52px',
        maxWidth: '52px',
        maxHeight: '52px',
        border: `${tierSpec.avatarRingWidthPx}px solid ${tierSpec.avatarRingColor}`,
        backgroundColor: avatarUrl ? '#FFFDF9' : bgColor,
        borderRadius: '9999px',
        aspectRatio: '1 / 1',
        boxShadow: tierSpec.avatarGlowShadow
          ? `0 2px 0 rgba(59, 40, 32, 0.32), ${tierSpec.avatarGlowShadow}`
          : '0 2px 0 rgba(59, 40, 32, 0.32)',
      }}
    >
      <AvatarPortraitImg nickname={nickname} avatarUrl={avatarUrl} bgColor={bgColor} />
    </div>
  );
};

interface GuestCharacterViewProps {
  nickname: string;
  avatarUrl?: string;
  shirtColor: string;
  bottomColor: string;
  styleIdx: number;
  isVip: boolean;
  hasVipBadge?: boolean;
  hasFollowerBadge?: boolean;
  isSignature: boolean;
  vipRank?: VipRank;
  /** VIP (gift donor) badge label shown above the name. */
  vipGuestLabel?: string;
  isHeadOfQueue?: boolean;
  cupCount?: number;
  isHappy?: boolean;
  isPartyCheering?: boolean;
  isReaching?: boolean;
  holdingCupColor?: string;
  bobClass?: string;
  bobDelaySec?: number;
  bubbleText?: string;
  bubbleKey?: string;
  bubblePositionClass?: string;
  keepBubbleVisible?: boolean;
  /** Hit by the Bắn Tim arrow: start time of the swoon (restarts the hearts), undefined otherwise. */
  cupidHitAt?: number;
}

/** Hearts floating up around a guest hit by the Cupid arrow: x offset (px) and start delay (s). */
const CUPID_HIT_HEARTS: readonly { x: number; delaySec: number; size: number }[] = [
  { x: -30, delaySec: 0, size: 16 },
  { x: 26, delaySec: 0.18, size: 13 },
  { x: -10, delaySec: 0.42, size: 12 },
  { x: 14, delaySec: 0.7, size: 15 },
  { x: -24, delaySec: 1.0, size: 11 },
  { x: 30, delaySec: 1.3, size: 12 },
];

const GuestCupidHearts: React.FC = () => (
  <div className="absolute top-[18px] left-1/2 w-0 h-0 z-40" aria-hidden="true">
    {CUPID_HIT_HEARTS.map((heart) => (
      <Heart
        key={`${heart.x}_${heart.delaySec}`}
        className="absolute text-[#FF5E7E] fill-[#FF5E7E] animate-guest-cupid-heart"
        strokeWidth={2.2}
        style={{
          left: `${heart.x - heart.size / 2}px`,
          width: `${heart.size}px`,
          height: `${heart.size}px`,
          animationDelay: `${heart.delaySec}s`,
        }}
      />
    ))}
  </div>
);

export const GuestCharacterView: React.FC<GuestCharacterViewProps> = React.memo(({
  nickname,
  avatarUrl,
  shirtColor,
  bottomColor,
  styleIdx,
  isVip,
  hasVipBadge = false,
  hasFollowerBadge = false,
  isSignature,
  vipRank,
  vipGuestLabel,
  isHeadOfQueue = false,
  cupCount = 1,
  isHappy = false,
  isPartyCheering = false,
  isReaching = false,
  holdingCupColor,
  bobClass = 'animate-guest-eager',
  bobDelaySec = 0,
  bubbleText,
  bubbleKey,
  bubblePositionClass = 'top-[6px] -right-[78px]',
  keepBubbleVisible = false,
  cupidHitAt,
}) => {
  const isCupidHit = cupidHitAt !== undefined;
  const bubbleAnimClass = keepBubbleVisible ? 'animate-bubble-pop' : 'animate-guest-bubble';
  const tier = resolveGuestVisualTier(vipRank, isVip, hasVipBadge, isSignature);
  const tierSpec = GUEST_TIER_STYLES[tier];
  const pillText = resolveTierPillLabel(tier, tierSpec, vipGuestLabel);
  return (
    <>
      {bubbleText && (
        <div
          key={bubbleKey}
          className={`absolute min-w-[78px] max-w-[168px] bg-[#FFFDF9] border-[2.4px] border-[#3B2820] rounded-[12px] px-2.5 py-[3.5px] shadow-[0_2px_0_#3B2820] z-40 ${bubbleAnimClass} ${bubblePositionClass}`}
        >
          <p className="text-[12.5px] font-black text-[#2B1B15] tracking-tight leading-tight text-center whitespace-nowrap truncate">
            {bubbleText}
          </p>
        </div>
      )}

      {isCupidHit && <GuestCupidHearts key={cupidHitAt} />}
      <div className={`flex flex-col items-center ${isCupidHit ? 'animate-guest-cupid-swoon' : ''}`}>
      <div
        className={`relative flex flex-col items-center ${bobClass}`}
        style={bobDelaySec > 0 ? { animationDelay: `${bobDelaySec}s` } : undefined}
      >
        {isHeadOfQueue && (
          <span
            className={`absolute -top-[6px] left-[8px] px-1.5 py-[1px] rounded-full border-[1.8px] border-[#3B2820] text-[9px] font-black text-[#2B1B15] leading-none z-30 shadow-[0_1.5px_0_#3B2820] ${
              isVip ? 'bg-[#FFF1C2]' : 'bg-[#FDE8EE]'
            }`}
          >
            #1
          </span>
        )}
        {tier !== 'NORMAL' ? (
          <span
            className={`absolute -top-[6px] right-[12px] w-5 h-5 rounded-full border-[2px] flex items-center justify-center z-30 shadow-[0_1.5px_0_#3B2820] ${tierSpec.cornerPillClass}`}
          >
            <Crown className={`w-3 h-3 ${tierSpec.cornerIconClass}`} strokeWidth={2.8} />
          </span>
        ) : (
          hasFollowerBadge && (
            <span className="absolute -top-[6px] right-[12px] w-5 h-5 rounded-full bg-[#FFE4EC] border-[2px] border-[#3B2820] flex items-center justify-center z-30 shadow-[0_1.5px_0_#3B2820]">
              <Heart className="w-2.5 h-2.5 text-[#E84A6F] fill-[#E84A6F]" strokeWidth={2.6} />
            </span>
          )
        )}

        <StandingChibiSvg
          shirtColor={shirtColor}
          bottomColor={bottomColor}
          styleIdx={styleIdx}
          tier={tier}
          isSignature={isSignature}
          isHappy={isHappy}
          isPartyCheering={isPartyCheering}
          isReaching={isReaching}
          holdingCupColor={holdingCupColor}
          hasMultiCupTray={cupCount > 1}
        />
        <GuestHeadAvatarBadge
          nickname={nickname}
          avatarUrl={avatarUrl}
          bgColor={shirtColor}
          tier={tier}
        />
      </div>
      </div>

      {pillText && (
        <div className="-mt-[6px] mb-[2px] z-10 flex items-center justify-center gap-1 flex-wrap">
          <span
            className={`rounded-full border-[1.6px] px-1.5 py-[1.5px] text-[9px] font-black leading-none whitespace-nowrap ${tierSpec.tierPillClass}`}
          >
            {pillText}
          </span>
        </div>
      )}
      <div
        className={`-mt-[4px] px-2.5 py-[3px] rounded-full border-[2.4px] max-w-[162px] flex items-center justify-center gap-1 ${tierSpec.nameplateClass}`}
      >
        <span className="text-[12.5px] font-black tracking-tight text-[#2B1B15] truncate leading-none">
          {nickname}
        </span>
        {cupCount > 1 && (
          <span className="shrink-0 rounded-full bg-[#F7C95B] border-[1.5px] border-[#3B2820] px-1.5 py-[1px] text-[10px] font-black text-[#2B1B15] leading-none">
            x{cupCount}
          </span>
        )}
      </div>
    </>
  );
});
