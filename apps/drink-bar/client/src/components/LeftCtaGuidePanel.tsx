import React, { useEffect, useState } from 'react';
import { MessageCircle, UserPlus } from 'lucide-react';
import { MENU_TAB_CYCLE_MS } from '@shared/config';
import { DrinkProductThumb } from '@shared/DrinkProductThumb';
import { getMessages } from '@shared/i18n';
import { DRINK_CATEGORIES, getRecipesByCategory } from '@shared/recipes';
import { getDrinkBarTheme } from '@shared/themes';
import { ToppingProductThumb } from '@shared/ToppingProductThumb';
import { TOPPING_LIST } from '@shared/toppings';
import { selectActiveThemeId, useDrinkBarStore } from '../store/drinkBarStore';
import { BoardLinkStrings, CafeBoard, WallSignHanger } from './CafeWallBoard';
import { RightGuideBoard } from './RightGuideBoard';

export const LeftCtaGuidePanel: React.FC = () => {
  const language = useDrinkBarStore((s) => s.config.language);
  const themeId = useDrinkBarStore(selectActiveThemeId);
  const activeMenuCategory = useDrinkBarStore((s) => s.activeMenuCategory);
  const menuTabHoldUntil = useDrinkBarStore((s) => s.menuTabHoldUntil);
  const toppingBoardFlashUntil = useDrinkBarStore((s) => s.toppingBoardFlashUntil);
  const advanceMenuCategory = useDrinkBarStore((s) => s.advanceMenuCategory);
  const [isToppingFlashing, setIsToppingFlashing] = useState(false);
  const msg = getMessages(language);
  const theme = getDrinkBarTheme(themeId);
  const boardCap = theme.slots.boardCap;

  useEffect(() => {
    const remainingFlashMs = toppingBoardFlashUntil - Date.now();
    if (remainingFlashMs <= 0) {
      setIsToppingFlashing(false);
      return undefined;
    }
    setIsToppingFlashing(true);
    const timerId = window.setTimeout(() => {
      setIsToppingFlashing(false);
    }, remainingFlashMs);
    return () => window.clearTimeout(timerId);
  }, [toppingBoardFlashUntil]);

  // Auto-flip through the tabs while keeping any controller-selected category visible for the hold window
  useEffect(() => {
    const remainingHoldMs = menuTabHoldUntil - Date.now();
    const delayMs =
      remainingHoldMs > MENU_TAB_CYCLE_MS ? remainingHoldMs : MENU_TAB_CYCLE_MS;
    const timerId = window.setTimeout(() => {
      advanceMenuCategory();
    }, delayMs);
    return () => window.clearTimeout(timerId);
  }, [activeMenuCategory, menuTabHoldUntil, advanceMenuCategory]);

  const foundIndex = DRINK_CATEGORIES.findIndex((cat) => cat.id === activeMenuCategory);
  const slideIndex = foundIndex >= 0 ? foundIndex : 0;
  const activeCategory = DRINK_CATEGORIES[slideIndex] ?? DRINK_CATEGORIES[0];
  const categoryRecipes = getRecipesByCategory(activeCategory.id);
  const slideTitle = language === 'EN' ? activeCategory.slideTitleEn : activeCategory.slideTitleVi;

  return (
    <div aria-label="Order menu and dance guide" className="pointer-events-none">
      {/* Left column: Menu board on a wall nail; Topping board hangs from the Menu board on two strings.
          Every category has the same pill count and pills have a fixed height, so the Topping board never jumps between slides. */}
      <aside className="absolute top-[82px] left-[8px] w-[192px] z-10 flex flex-col items-center">
        <WallSignHanger width={42} height={10} />
        <div className="w-full">
          <CafeBoard
            title={msg.ctaOrderTitle}
            Icon={MessageCircle}
            iconColor={theme.palette.menuIconColor}
            headerFrom={theme.palette.menuHeaderFrom}
            headerTo={theme.palette.menuHeaderTo}
            bodyFrom={theme.palette.boardBodyFrom}
            bodyTo={theme.palette.boardBodyTo}
            dashedBorderColor={theme.palette.boardDashedBorder}
            boardCap={boardCap}
          >
            <div className="space-y-1">
              {/* Category name + slide dots */}
              <div
                className="flex items-center justify-between gap-1 rounded-full border-[1.4px] border-[#3B2820] pl-1.5 pr-1 py-[1px]"
                style={{ backgroundColor: activeCategory.headerBg }}
              >
                {/* Line height above 1: a clipped (truncate) line box would cut the Vietnamese marks off capitals */}
                <span className="inline-flex items-center gap-1 min-w-0 text-[11px] font-black text-[#3B2820] leading-[1.45]">
                  <span aria-hidden="true">{activeCategory.icon}</span>
                  <span className="truncate leading-[1.45]">{slideTitle}</span>
                </span>

                <div className="flex items-center gap-[1.5px] shrink-0" aria-hidden="true">
                  {DRINK_CATEGORIES.map((cat, idx) => {
                    const isActiveDot = idx === slideIndex;
                    return (
                      <span
                        key={cat.id}
                        className={`h-[5px] rounded-full border border-[#3B2820] transition-all duration-300 ${
                          isActiveDot ? 'w-[10px] bg-[#F48BA3]' : 'w-[5px] bg-[#FFFDF9]'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Auto-sliding 2-column drink pills */}
              <div key={activeCategory.id} className="grid grid-cols-2 gap-[4px] animate-order-slide">
                {categoryRecipes.map((recipe) => {
                  const displayLabel =
                    language === 'EN' ? recipe.shortNameEn : recipe.menuCommand;
                  const labelSizeClass =
                    displayLabel.length > 13 ? 'text-[9.5px]' : 'text-[10.8px]';
                  return (
                    <div
                      key={recipe.id}
                      className="flex items-center justify-start gap-1 px-1 rounded-[8px] overflow-hidden h-[36px] border border-[#3B2820]/15"
                      style={{ backgroundColor: activeCategory.pillBg }}
                    >
                      <span className="w-[22px] h-[32px] shrink-0 flex items-center justify-center">
                        <DrinkProductThumb recipeId={recipe.id} alt={displayLabel} tight />
                      </span>
                      {/* Nunito: Fredoka has no Vietnamese glyphs, so accented names would lose their marks */}
                      <span
                        className={`font-black ${labelSizeClass} tracking-tight text-[#3B2820] leading-[1.15] break-words line-clamp-2 min-w-0`}
                      >
                        {displayLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </CafeBoard>
        </div>

        {/* Left-aligned under the wider Menu board so it keeps an 8px gap from the tea dispensers on the shelf (x=158) */}
        <div className="w-[142px] self-start">
          <BoardLinkStrings insetPx={16} lengthPx={10} />
          <CafeBoard
            title={msg.ctaToppingTitle}
            Icon={UserPlus}
            iconClass="text-[#1E6A54]"
            headerFrom={theme.palette.toppingHeaderFrom}
            headerTo={theme.palette.toppingHeaderTo}
            bodyFrom={theme.palette.boardBodyFrom}
            bodyTo={theme.palette.boardBodyTo}
            dashedBorderColor={theme.palette.boardDashedBorder}
            size="sm"
            isHighlighted={isToppingFlashing}
          >
            <div className="space-y-1">
              {/* Thumb + name (max 2 lines) so viewers know what to type */}
              <div className="flex flex-wrap justify-center gap-x-[3px] gap-y-[3px]">
                {TOPPING_LIST.map((topping) => {
                  const toppingName = language === 'VI' ? topping.nameVi : topping.nameEn;
                  return (
                    <div key={topping.id} className="w-[38px] flex flex-col items-center gap-[2px]">
                      <div className="w-[30px] h-[30px] rounded-[9px] bg-[#FFF8FA] border-[1.4px] border-[#3B2820] shadow-[0_1.5px_0_rgba(59,40,32,0.18)] flex items-center justify-center p-[2px] overflow-hidden">
                        <ToppingProductThumb toppingId={topping.id} alt={toppingName} className="w-full h-full" />
                      </div>
                      <span className="w-full text-center font-display font-black text-[7.2px] leading-[1.05] tracking-tight text-[#3B2820] line-clamp-2 break-words">
                        {toppingName}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div
                className="rounded-[7px] border-[1.2px] border-dashed px-1.5 py-[2.5px] text-center transition-colors duration-300"
                style={{
                  backgroundColor: theme.palette.headerBadgeBg,
                  borderColor: theme.palette.boardDashedBorder,
                }}
              >
                <p
                  className="text-[7.5px] font-black leading-[1.15]"
                  style={{ color: theme.palette.headerBadgeText }}
                >
                  {msg.ctaToppingUnlockHint}
                </p>
                <p
                  className="text-[6.7px] font-bold leading-[1.1] opacity-85 mt-[1px]"
                  style={{ color: theme.palette.headerBadgeText }}
                >
                  {msg.ctaToppingUnlockSubHint}
                </p>
              </div>
            </div>
          </CafeBoard>
        </div>
      </aside>

      {/* Right wall-mounted board: auto-slides between Dance gifts and Owner/Honorary Owner tiers */}
      <RightGuideBoard />
    </div>
  );
};
