import React from 'react';
import { Crown, Sparkles } from 'lucide-react';
import { getMessages } from '@shared/i18n';
import { formatCategoryTopBarHint, getRecipeLabel, RECIPE_MAP } from '@shared/recipes';
import { getDrinkBarTheme } from '@shared/themes';
import type { DrinkOrder, Language, RecipeId } from '@shared/types';
import { selectActiveThemeId, useDrinkBarStore } from '../store/drinkBarStore';

function resolveCustomerBadge(isVip?: boolean, isFollower?: boolean): string {
  if (isVip) return '👑 ';
  if (isFollower) return '❤️ ';
  return '';
}

const CompactActiveBrewBar: React.FC<{
  nickname: string;
  recipeId: RecipeId;
  /** Flavour mix / secret combo name ("Matcha Dâu"), shown instead of the plain drink name. */
  specialName?: string;
  pct: number;
  language: Language;
  hasVipBadge?: boolean;
  hasFollowerBadge?: boolean;
}> = React.memo(({ nickname, recipeId, specialName, pct, language, hasVipBadge, hasFollowerBadge }) => {
  const recipeShort = specialName || getRecipeLabel(recipeId, language, true);
  const barColor = RECIPE_MAP[recipeId].baseColor;
  const activeBadge = resolveCustomerBadge(hasVipBadge, hasFollowerBadge);

  return (
    <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
      <div className="flex items-center justify-between gap-2 text-[12px] font-black leading-none">
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full border-[1.5px] border-[#3B2820] shrink-0"
            style={{ backgroundColor: barColor }}
          />
          <span className="text-[#2B1B15] truncate">
            {activeBadge}
            {nickname}
          </span>
          <span className="text-[#7A3548] text-[11px] font-black shrink-0">
            · {recipeShort}
          </span>
        </span>
        <span className="text-[#9E3A5A] text-[11px] font-black shrink-0">{pct}%</span>
      </div>

      <div className="w-full h-[6px] rounded-full bg-[#F5DCE4] border border-[#3B2820]/25 overflow-hidden relative">
        <div
          className="h-full rounded-full transition-[width] duration-150 relative"
          style={{ width: `${pct}%`, backgroundColor: barColor }}
        >
          <span className="absolute inset-x-0 top-0 h-[1.5px] bg-white/45 rounded-full" />
        </div>
      </div>
    </div>
  );
});

const NextQueueStrip: React.FC<{
  vipQueue: readonly DrinkOrder[];
  normalQueue: readonly DrinkOrder[];
  emptyHint: string;
  nextLabel: string;
}> = React.memo(({ vipQueue, normalQueue, emptyHint, nextLabel }) => {
  const visibleQueue: DrinkOrder[] = [];
  for (let i = 0; i < vipQueue.length && visibleQueue.length < 3; i += 1) {
    visibleQueue.push(vipQueue[i]);
  }
  for (let i = 0; i < normalQueue.length && visibleQueue.length < 3; i += 1) {
    visibleQueue.push(normalQueue[i]);
  }

  if (visibleQueue.length === 0) {
    return (
      <div className="flex-1 min-w-0 rounded-full border border-dashed border-[#3B2820]/20 py-1 px-2.5 text-center bg-[#FFFDF9]/70">
        <span className="text-[10.5px] font-bold text-[#855E68] truncate block">{emptyHint}</span>
      </div>
    );
  }

  return (
    <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-hidden">
      <span className="text-[9.5px] font-black uppercase tracking-wide text-[#8C6D60] shrink-0">
        {nextLabel}:
      </span>
      <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-hidden">
        {visibleQueue.map((order, index) => {
          const isTopOne = index === 0 && order.isSignature;
          const swatch = RECIPE_MAP[order.recipeId].baseColor;
          const hasVip = order.isVip || Boolean(order.hasVipBadge);
          const hasFollower = Boolean(order.hasFollowerBadge);
          const customerBadge = resolveCustomerBadge(hasVip, hasFollower);
          const chipTone = order.isVip
            ? 'bg-[#FFF5D6] border-[#3B2820]/70'
            : 'bg-[#FFFDF9] border-[#3B2820]/25';

          return (
            <div
              key={order.orderId}
              className={`flex-1 min-w-0 flex items-center justify-between gap-1 px-2 py-[3px] rounded-full border-[1.5px] ${chipTone}`}
            >
              <span className="inline-flex items-center gap-1 min-w-0">
                <span
                  className="w-2 h-2 rounded-full border border-[#3B2820] shrink-0"
                  style={{ backgroundColor: swatch }}
                />
                <span className="text-[10px] font-black text-[#3B2820] truncate">
                  {customerBadge}
                  {/* 🎲 = the bar picked this drink (quick random order) */}
                  {order.isHousePick && '🎲 '}
                  {order.user.nickname}
                </span>
              </span>
              {isTopOne && (
                <Crown className="w-3 h-3 text-[#C47C0E] shrink-0" strokeWidth={2.8} />
              )}
              {!isTopOne && order.isVip && (
                <Sparkles className="w-3 h-3 text-[#C47C0E] shrink-0" strokeWidth={2.6} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
});

export const LeftGiftAndQueuePanel: React.FC = () => {
  const language = useDrinkBarStore((s) => s.config.language);
  const themeId = useDrinkBarStore(selectActiveThemeId);
  const activeMenuCategory = useDrinkBarStore((s) => s.activeMenuCategory);
  const ordersPaused = useDrinkBarStore((s) => Boolean(s.config.ordersPaused));
  const hasActiveDrink = useDrinkBarStore((s) => s.activeDrink !== null);
  const activeNickname = useDrinkBarStore((s) => s.activeDrink?.user.nickname ?? '');
  const activeHasVipBadge = useDrinkBarStore((s) =>
    Boolean(s.activeDrink?.isVip || s.activeDrink?.hasVipBadge)
  );
  const activeHasFollowerBadge = useDrinkBarStore((s) =>
    Boolean(s.activeDrink?.hasFollowerBadge)
  );
  const activeRecipeId = useDrinkBarStore((s) => s.activeDrink?.recipeId ?? 'matcha');
  const activeSpecialName = useDrinkBarStore((s) => s.activeDrink?.secretComboName);
  const activePct = useDrinkBarStore((s) => {
    const d = s.activeDrink;
    if (!d) return 0;
    if (d.phase === 'SHOWCASE') return 100;
    return Math.min(100, Math.max(0, Math.round(d.progress)));
  });
  const vipQueue = useDrinkBarStore((s) => s.vipQueue);
  const normalQueue = useDrinkBarStore((s) => s.normalQueue);

  const msg = getMessages(language);
  const theme = getDrinkBarTheme(themeId);
  const emptyHint = ordersPaused
    ? msg.ordersPausedQueueEmptyHint
    : formatCategoryTopBarHint(activeMenuCategory, language);

  return (
    <section
      aria-label="Docked active brew strip"
      className="absolute top-[42px] left-0 right-0 pointer-events-none z-30 flex flex-col"
    >
      {/* Tier 2: Docked Active Brew + Next-Up Strip */}
      <div
        className="h-[44px] px-3 border-b-[2px] border-[#3B2820] shadow-[0_2px_0_rgba(59,40,32,0.1)] flex items-center gap-2.5 transition-colors duration-300"
        style={{ backgroundColor: theme.palette.dockBg }}
      >
        <div className="flex-1 min-w-0 flex items-center">
          {hasActiveDrink ? (
            <CompactActiveBrewBar
              nickname={activeNickname}
              recipeId={activeRecipeId}
              specialName={activeSpecialName}
              pct={activePct}
              language={language}
              hasVipBadge={activeHasVipBadge}
              hasFollowerBadge={activeHasFollowerBadge}
            />
          ) : (
            <div
              className={`w-full rounded-full border px-3 py-1 text-center ${
                ordersPaused
                  ? 'bg-[#FDE2E6]/90 border-[#C23B5A]/45'
                  : 'bg-[#FFFDF9]/80 border-[#3B2820]/20'
              }`}
            >
              <span
                className={`text-[10.5px] font-extrabold ${
                  ordersPaused ? 'text-[#9F1239]' : 'text-[#855E68]'
                }`}
              >
                {ordersPaused
                  ? msg.ordersPausedIdleShort
                  : `${msg.stationIdleLabel} · ${msg.waitingIdle}`}
              </span>
            </div>
          )}
        </div>

        <span className="w-[1.5px] h-[24px] bg-[#3B2820]/15 shrink-0" aria-hidden="true" />

        <NextQueueStrip
          vipQueue={vipQueue}
          normalQueue={normalQueue}
          emptyHint={emptyHint}
          nextLabel={msg.nextUpLabel}
        />
      </div>
    </section>
  );
};
