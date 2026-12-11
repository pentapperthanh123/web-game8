import React, { useEffect, useState } from 'react';
import { Clock, Coffee, Crown, PauseCircle, Sparkles, Users, Zap } from 'lucide-react';
import { GAMEPLAY_LIMITS, resolveHonoraryOwnerTier } from '@shared/config';
import { getMessages } from '@shared/i18n';
import { getDrinkBarTheme } from '@shared/themes';
import { selectActiveThemeId, useDrinkBarStore } from '../store/drinkBarStore';
import { DonorAvatarBadge } from './DonorAvatarBadge';

const TICKER_MAX_CHARS = 32;

function formatClockDateTime(ms: number): string {
  const date = new Date(ms);
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${dd}/${mo} · ${hh}:${mm}:${ss}`;
}

function formatTickerText(text: string, kind: 'join' | 'chat' | 'gift' | 'like'): string {
  const trimmed = text.trim();
  if (kind === 'gift' || trimmed.length <= TICKER_MAX_CHARS) return trimmed;
  return `${trimmed.slice(0, TICKER_MAX_CHARS - 1)}…`;
}

export const TopHeaderAndShelf: React.FC = () => {
  const language = useDrinkBarStore((s) => s.config.language);
  const themeId = useDrinkBarStore(selectActiveThemeId);
  const todayDoneCount = useDrinkBarStore((s) => s.todayDoneCount);
  const vipCount = useDrinkBarStore((s) => s.vipQueue.length);
  const sessionVipCount = useDrinkBarStore((s) => s.sessionVipCount ?? 0);
  const normalCount = useDrinkBarStore((s) => s.normalQueue.length);
  const turboUntil = useDrinkBarStore((s) => s.turboUntil ?? 0);
  const turboPausedRemainingMs = useDrinkBarStore((s) => s.turboPausedRemainingMs);
  const ordersPaused = useDrinkBarStore((s) => Boolean(s.config.ordersPaused));
  const honoraryOwner = useDrinkBarStore((s) => s.honoraryOwner ?? null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [clockMs, setClockMs] = useState<number>(() => Date.now());
  const [isOwnerSignActive, setIsOwnerSignActive] = useState<boolean>(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // The shop sign carries the honorary owner's name until their time runs out
  useEffect(() => {
    const remainingMs = honoraryOwner ? honoraryOwner.until - Date.now() : 0;
    setIsOwnerSignActive(remainingMs > 0);
    if (remainingMs <= 0) return undefined;
    const timer = window.setTimeout(() => setIsOwnerSignActive(false), remainingMs);
    return () => window.clearTimeout(timer);
  }, [honoraryOwner]);

  useEffect(() => {
    const current = Date.now();
    setNowMs(current);
    if (turboPausedRemainingMs !== undefined || turboUntil <= current) {
      return;
    }
    const timer = window.setInterval(() => {
      const tickNow = Date.now();
      setNowMs(tickNow);
      if (tickNow >= turboUntil) {
        window.clearInterval(timer);
      }
    }, 400);
    return () => {
      window.clearInterval(timer);
    };
  }, [turboUntil, turboPausedRemainingMs]);

  const msg = getMessages(language);
  const theme = getDrinkBarTheme(themeId);
  const totalQueue = vipCount + normalCount;
  const turboRemainingMs =
    turboPausedRemainingMs !== undefined ? 0 : Math.max(0, turboUntil - nowMs);
  const isTurboActive = turboRemainingMs > 0;
  const turboSecondsLeft = Math.ceil(turboRemainingMs / 1000);

  const isFullOwner =
    isOwnerSignActive &&
    Boolean(honoraryOwner) &&
    (honoraryOwner?.tier ?? resolveHonoraryOwnerTier(honoraryOwner?.coins ?? 0)) === 'OWNER';

  const renderBrandTitle = () => {
    if (!isOwnerSignActive || !honoraryOwner) {
      return (
        <span className="font-display font-bold text-[15.5px] tracking-wide leading-none text-[#3B2820] truncate">
          {msg.brandTitle}
        </span>
      );
    }
    const upperName = honoraryOwner.nickname.toUpperCase();
    if (isFullOwner) {
      return (
        <span className="inline-flex items-center gap-1 min-w-0 rounded-full bg-[#FFE48C] border-[1.5px] border-[#3B2820] px-2 py-[2px] font-black text-[12px] tracking-wide leading-[1.2] text-[#6B3700] truncate shadow-[0_1.5px_0_rgba(59,40,32,0.2)]">
          <Crown className="w-3.5 h-3.5 shrink-0 text-[#B76E00]" strokeWidth={2.6} />
          <span className="truncate">{msg.ownerBrandTitle.replace('{name}', upperName)}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 min-w-0 font-black text-[13.5px] tracking-wide leading-[1.3] text-[#6B1F8A] truncate">
        <span className="truncate">{msg.honoraryBrandTitle.replace('{name}', upperName)}</span>
      </span>
    );
  };

  return (
    <header
      className="absolute top-0 left-0 right-0 h-[42px] px-3 border-b-[1.5px] border-[#3B2820]/20 pointer-events-none z-30 flex items-center justify-between gap-2 transition-colors duration-300"
      style={{ backgroundColor: theme.palette.headerBg }}
    >
      {/* Left Brand Title & Done Counter */}
      <div className="flex items-center gap-2 min-w-0">
        {isOwnerSignActive && honoraryOwner ? (
          <DonorAvatarBadge
            nickname={honoraryOwner.nickname}
            avatarUrl={honoraryOwner.avatarUrl}
            sizePx={26}
            hasCrown
            borderColor="#D99526"
            bgColor="#FFF1C2"
          />
        ) : (
          <span
            className="w-6 h-6 rounded-full border-[2px] border-[#3B2820] flex items-center justify-center shrink-0 transition-colors duration-300"
            style={{ backgroundColor: theme.palette.headerAccent }}
          >
            <Coffee className="w-3.5 h-3.5 text-[#3B2820]" strokeWidth={2.6} />
          </span>
        )}
        {renderBrandTitle()}
        <span
          className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#3B2820]/30 px-2 py-[3px] text-[11px] font-black leading-none shrink-0 transition-colors duration-300"
          style={{
            backgroundColor: theme.palette.headerBadgeBg,
            color: theme.palette.headerBadgeText,
          }}
        >
          <Sparkles
            className="w-3 h-3"
            style={{ color: theme.palette.headerBadgeText }}
            strokeWidth={2.6}
          />
          {msg.doneBadge}: {todayDoneCount}
        </span>

        {ordersPaused && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FAD7DC] border-[1.5px] border-[#3B2820] px-2 py-[3px] text-[10.5px] font-black leading-none text-[#8E2536] shrink-0">
            <PauseCircle className="w-3 h-3 text-[#8E2536]" strokeWidth={2.5} />
            {msg.ordersPausedBadge}
          </span>
        )}

        {isTurboActive && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FFE799] border-[1.5px] border-[#3B2820]/50 px-2 py-[3px] text-[10.5px] font-black leading-none text-[#8A4B00] animate-pulse shrink-0">
            <Zap className="w-3 h-3 text-[#D97706] fill-[#F59E0B]" strokeWidth={2.5} />
            TURBO x{GAMEPLAY_LIMITS.TURBO_BREW_MULTIPLIER} · {turboSecondsLeft}s
          </span>
        )}
      </div>

      {/* Right Real-time Clock + Combined Queue & VIP Status */}
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FFFDF9] border-[1.5px] border-[#3B2820]/30 px-2 py-[3px] text-[10.5px] font-black leading-none text-[#3B2820] tabular-nums shrink-0">
          <Clock className="w-3 h-3 text-[#C5834B] shrink-0" strokeWidth={2.5} />
          {formatClockDateTime(clockMs)}
        </span>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFDF9] border-[1.5px] border-[#3B2820]/30 px-2.5 py-[3px] shrink-0">
          <Users className="w-3.5 h-3.5 text-[#3B2820] shrink-0" strokeWidth={2.4} />
          <span className="font-display font-bold text-[13px] leading-none text-[#3B2820]">
            {msg.queueBadge}: {totalQueue}
          </span>
          <span className="inline-flex items-center gap-0.5 px-1.5 py-[2px] rounded-full bg-[#FFF1C2] border-[1.5px] border-[#3B2820]/50 text-[10.5px] font-black leading-none text-[#8A5200]">
            <Crown className="w-2.5 h-2.5 text-[#C47C0E]" strokeWidth={2.8} />
            {msg.vipBadge} {Math.max(sessionVipCount, vipCount)}
          </span>
        </div>
      </div>
    </header>
  );
};
