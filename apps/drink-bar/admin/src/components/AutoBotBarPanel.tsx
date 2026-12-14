import React, { useState } from 'react';
import {
  Bot,
  Crown,
  Dices,
  Gift,
  Hand,
  Heart,
  MessageSquarePlus,
  Music,
  Play,
  PlusCircle,
  Send,
  Share2,
  Sparkles,
  Square,
  Star,
  Unlock,
  UserPlus,
} from 'lucide-react';
import { DANCE_TEST_TEMPO, GAMEPLAY_LIMITS, GIFT_REWARD_LADDER } from '@shared/config';
import { GIFT_STINGER_IDS } from '@shared/giftStingers';
import { pickVirtualGuestName } from '@shared/virtualGuests';
import { DrinkProductThumb } from '@shared/DrinkProductThumb';
import { getDanceDisplayName, getMessages, getPaceLabel } from '@shared/i18n';
import { ACTIVE_DANCE_CATALOG, DANCE_CATALOG_MAP } from '@shared/danceCatalog';
import {
  DRINK_CATEGORIES,
  getRecipesByCategory,
  MENU_RECIPE_LIST,
} from '@shared/recipes';
import type {
  AutoBotPace,
  DanceStyle,
  DrinkCategoryId,
  DrinkInventoryMap,
  GiftTier,
  IceLevel,
  Language,
} from '@shared/types';
import {
  triggerCustomChatSimulation,
  triggerFollowSimulation,
  triggerGiftLargeSimulation,
  triggerGiftMediumSimulation,
  triggerClearHonoraryOwner,
  triggerGiftSmallSimulation,
  triggerGiftRungSimulation,
  triggerRoseComboSimulation,
  previewGiftStinger,
  triggerGiftSuperSimulation,
  triggerJoinSimulation,
  triggerMenuCategorySwitch,
  triggerOrderSimulation,
  triggerShareSimulation,
  triggerSpecificOrderSimulation,
  triggerTikTokDanceTest,
  triggerUnlockUserToppings,
} from '../services/adminBridge';

interface AutoBotBarPanelProps {
  language: Language;
  inventory: DrinkInventoryMap | null;
  unlimitedInventory?: boolean;
  ordersPaused?: boolean;
  isBotEnabled: boolean;
  pace: AutoBotPace;
  onToggleBot: () => void;
  onChangePace: (pace: AutoBotPace) => void;
}

type CategoryFilter = 'all' | DrinkCategoryId;

const PACE_OPTIONS: readonly AutoBotPace[] = ['SLOW', 'NORMAL', 'FAST'];
const ICE_OPTIONS: readonly IceLevel[] = ['NORMAL', 'LESS', 'EXTRA', 'NONE'];

const QUICK_CHAT_PRESETS: readonly string[] = [
  'matcha trân châu',
  'cà phê kem muối',
  'trà đào thạch giòn',
  'trà sữa trân châu pudding',
  'matcha ít đá',
  'bạc xỉu ít đá',
  'thái xanh ít đường',
  'st đường đen',
  'soda chanh dây',
  'st bơ',
  'ép dưa hấu',
  'cho e order 1 matcha, 1 cà phê, 1 st xoài',
  'trà đào ít đường',
  'cà phê sốt socola',
  'soda nha đam',
];

/** One test button per dance (same order and names as the stage dance board). */
/** Button tint per gift reward rank (R1..R7, see GIFT_REWARD_LADDER); shows from R3 get warmer colors. */
const GIFT_RUNG_BUTTON_CLASSES: readonly string[] = [
  'bg-[#FFFDF9] hover:bg-[#F3ECE6]',
  'bg-[#FDE0C6] hover:bg-[#FBD1AC]',
  'bg-[#FFE799] hover:bg-[#FCDA6A]',
  'bg-[#FFD1E1] hover:bg-[#FDBBD1]',
  'bg-[#F3D5FF] hover:bg-[#E9B9FC]',
  'bg-[#D6D2FF] hover:bg-[#C2BCFF]',
  'bg-[#FFD24A] hover:bg-[#F5C21E]',
];

/** Roses in the combo test: enough to climb R1 -> R5 (Honorary Owner 30 xu) inside one combo. */
const ROSE_COMBO_TEST_COUNT = 30;

/** Dance checked by the tempo test buttons (Ảo thuật Ninja), solo at each DANCE_TEST_TEMPO preset. */
const TEMPO_TEST_DANCE = DANCE_CATALOG_MAP.lang_la;

const DANCE_BUTTON_CLASSES: Readonly<Record<DanceStyle, string>> = {
  heart_sway: 'bg-[#FDE0C6] hover:bg-[#FBD1AC] text-[#3B2820]',
  hay_hay: 'bg-[#D9F0F6] hover:bg-[#C3E7F0] text-[#235F70]',
  lang_la: 'bg-[#FFE7CC] hover:bg-[#FFD9AD] text-[#7A4210]',
  apt: 'bg-[#FFE0EC] hover:bg-[#FFCCE0] text-[#B02A62]',
  cuoi_ngua: 'bg-[#FFF0D6] hover:bg-[#FFE4B8] text-[#8A4B0F]',
  meo_meo: 'bg-[#FFE0EC] hover:bg-[#FFCFE0] text-[#8E3563]',
  rua_tay: 'bg-[#DDF0FF] hover:bg-[#C9E6FF] text-[#2A5F8A]',
  groove_wave: 'bg-[#D9F0F6] hover:bg-[#C3E7F0] text-[#235F70]',
  chat_thit: 'bg-[#FFE3D1] hover:bg-[#FFD3B8] text-[#8A3E18]',
  tinh_tang: 'bg-[#FFE0E6] hover:bg-[#FFCCD6] text-[#9A3550]',
  party_hype: 'bg-[#F0788C] hover:bg-[#E5667B] text-[#FFFDF9]',
  super_spin: 'bg-[#AB47BC] hover:bg-[#9C27B0] text-[#FFFDF9]',
};

export const AutoBotBarPanel: React.FC<AutoBotBarPanelProps> = ({
  language,
  inventory,
  unlimitedInventory = true,
  ordersPaused = false,
  isBotEnabled,
  pace,
  onToggleBot,
  onChangePace,
}) => {
  const [selectedIce, setSelectedIce] = useState<IceLevel>('NORMAL');
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [viewerName, setViewerName] = useState<string>('Minh Anh');
  const [commentText, setCommentText] = useState<string>('st bơ ít đá');
  const msg = getMessages(language);
  const filteredRecipes =
    selectedCategory === 'all' ? MENU_RECIPE_LIST : getRecipesByCategory(selectedCategory);

  const handleRandomViewerName = () => {
    setViewerName(pickVirtualGuestName());
  };

  const handleSendTestComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    triggerCustomChatSimulation(viewerName, commentText);
  };

  const handleClickPresetChip = (presetText: string) => {
    setCommentText(presetText);
    triggerCustomChatSimulation(viewerName, presetText);
  };

  const iceLabelMap: Record<IceLevel, string> = {
    NORMAL: msg.iceNormal,
    LESS: msg.iceLess,
    EXTRA: msg.iceExtra,
    NONE: msg.iceNone,
  };

  return (
    <section className="bar-panel p-3.5 space-y-3">
      {/* Header & Main Toggle + Pace */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2 border-[#3B2820]/12">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-[12px] bg-[#A7D397] border-[2.5px] border-[#3B2820] flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4 text-[#3B2820]" strokeWidth={2.6} />
          </div>
          <div className="min-w-0">
            <h2 className="font-display font-bold text-[15px] leading-tight text-[#3B2820] truncate">
              {msg.autoBotTitle}
            </h2>
            <p className="text-[11px] font-bold text-[#7A5F52] truncate">
              {msg.autoBotSubtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-[#F9EFE2] p-1 rounded-[10px] border-2 border-[#3B2820]/20">
            {PACE_OPTIONS.map((option) => {
              const isSelected = pace === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => onChangePace(option)}
                  className={`px-2 py-0.5 rounded-[7px] text-[11px] font-black cursor-pointer ${
                    isSelected
                      ? 'bg-[#F7C95B] text-[#3B2820] border border-[#3B2820]'
                      : 'text-[#7A5F52] hover:text-[#3B2820]'
                  }`}
                >
                  {getPaceLabel(option, language)}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleBot}
            className={`bar-btn px-3.5 py-1.5 text-[12px] font-black inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
              isBotEnabled
                ? 'bg-[#F0788C] hover:bg-[#E7647B] text-[#FFFDF9]'
                : 'bg-[#A7D397] hover:bg-[#93C780] text-[#3B2820]'
            }`}
          >
            {isBotEnabled ? (
              <Square className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>{isBotEnabled ? msg.autoBotOn : msg.autoBotOff}</span>
          </button>
        </div>
      </div>

      {/* Clickable 20-Drink Order Menu (4 Categories) + Ice Level Picker */}
      <div className="space-y-2 p-2.5 rounded-[12px] bg-[#F9EFE2] border-2 border-[#3B2820]/15">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <p className="text-[11px] font-black uppercase tracking-wide text-[#3B2820]">
              {msg.orderMenuLabel}
            </p>
            {ordersPaused && (
              <span className="px-2 py-0.5 rounded-full bg-[#FAD7DC] border border-[#3B2820] text-[10px] font-black text-[#8E2536]">
                {msg.ordersPausedBadge}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-black text-[#7A5F52] mr-0.5">
              {msg.icePickerLabel}:
            </span>
            {ICE_OPTIONS.map((ice) => {
              const isSelected = selectedIce === ice;
              return (
                <button
                  key={ice}
                  type="button"
                  onClick={() => setSelectedIce(ice)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black border-[1.5px] cursor-pointer ${
                    isSelected
                      ? 'bg-[#D9F0F6] border-[#3B2820] text-[#235F70]'
                      : 'bg-[#FFFDF9] border-[#3B2820]/30 text-[#7A5F52]'
                  }`}
                >
                  {iceLabelMap[ice]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-2.5 py-1 rounded-full text-[10.5px] font-black border-[1.6px] cursor-pointer transition-colors ${
              selectedCategory === 'all'
                ? 'bg-[#F7C95B] border-[#3B2820] text-[#3B2820]'
                : 'bg-[#FFFDF9] border-[#3B2820]/30 text-[#7A5F52] hover:text-[#3B2820]'
            }`}
          >
            {msg.categoryAllLabel} ({MENU_RECIPE_LIST.length})
          </button>
          {DRINK_CATEGORIES.map((category) => {
            const isSelected = selectedCategory === category.id;
            const tabLabel = language === 'EN' ? category.tabLabelEn : category.tabLabelVi;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(category.id);
                  triggerMenuCategorySwitch(category.id);
                }}
                className={`px-2.5 py-1 rounded-full text-[10.5px] font-black border-[1.6px] inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[#F8C8DC] border-[#3B2820] text-[#3B2820]'
                    : 'bg-[#FFFDF9] border-[#3B2820]/30 text-[#7A5F52] hover:text-[#3B2820]'
                }`}
              >
                <span aria-hidden="true">{category.icon}</span>
                <span>{tabLabel}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-9 gap-1">
          {filteredRecipes.map((recipe) => {
            const slot = inventory?.[recipe.id];
            const currentMl = slot?.currentMl ?? GAMEPLAY_LIMITS.DEFAULT_CAPACITY_ML;
            const isSoldOut = !unlimitedInventory && currentMl < GAMEPLAY_LIMITS.COST_PER_DRINK_ML;
            const isDisabled = isSoldOut || ordersPaused;
            const label = language === 'EN' ? recipe.shortNameEn : recipe.nameVi;
            let stockCaption = `${currentMl}ml`;
            if (unlimitedInventory) {
              stockCaption = '∞';
            } else if (isSoldOut) {
              stockCaption = msg.soldOutBadge;
            }

            return (
              <button
                key={recipe.id}
                type="button"
                disabled={isDisabled}
                onClick={() =>
                  triggerSpecificOrderSimulation(recipe.id, selectedIce, 'SIMULATOR')
                }
                className={`bar-btn px-1.5 py-0.5 text-[9.5px] font-black flex items-center gap-1.5 text-left transition-transform ${
                  isDisabled
                    ? 'bg-[#EFE0CC] text-[#9A7F70] opacity-60 cursor-not-allowed'
                    : 'bg-[#FFFDF9] hover:bg-[#FFF5E6] text-[#3B2820] cursor-pointer active:scale-95'
                }`}
              >
                <div className="w-[22px] h-[26px] rounded-[5px] bg-[#FBE7EE] border border-[#3B2820]/20 overflow-hidden flex items-center justify-center shrink-0">
                  <DrinkProductThumb recipeId={recipe.id} alt={label} tight />
                </div>
                <div className="min-w-0 flex-1 flex flex-col">
                  <span className="truncate leading-tight">{label}</span>
                  <span className="text-[8px] font-extrabold text-[#7A5F52] leading-none">
                    {stockCaption}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={ordersPaused}
          onClick={() => triggerOrderSimulation('SIMULATOR')}
          className={`w-full bar-btn px-3 py-1.5 text-[11.5px] font-black flex items-center justify-center gap-1.5 ${
            ordersPaused
              ? 'bg-[#EFE0CC] text-[#9A7F70] opacity-60 cursor-not-allowed'
              : 'bg-[#CBEAD2] hover:bg-[#B7E1C0] text-[#245B3A] cursor-pointer'
          }`}
        >
          <PlusCircle className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {ordersPaused ? msg.ordersPausedBadge : msg.btnAddOrder}
          </span>
        </button>
      </div>

      {/* Custom Viewer Comment Simulator (Test chat commands, modifiers & same-user multi-cup queueing) */}
      <div className="space-y-2 p-2.5 rounded-[12px] bg-[#F9EFE2] border-2 border-[#3B2820]/15">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-[#3B2820]">
            <MessageSquarePlus className="w-3.5 h-3.5 text-[#C5834B]" />
            <span>{msg.testChatTitle}</span>
          </span>
          <button
            type="button"
            onClick={handleRandomViewerName}
            className="px-2 py-0.5 rounded-full bg-[#FFFDF9] hover:bg-[#FFF5E6] border-[1.5px] border-[#3B2820] text-[10px] font-black text-[#3B2820] inline-flex items-center gap-1 cursor-pointer"
          >
            <Dices className="w-3 h-3 text-[#C5834B]" />
            <span>{msg.btnRandomViewer}</span>
          </button>
        </div>

        <form onSubmit={handleSendTestComment} className="flex flex-wrap gap-1.5">
          <input
            type="text"
            value={viewerName}
            onChange={(e) => setViewerName(e.target.value)}
            placeholder={msg.testChatNamePlaceholder}
            className="w-[128px] sm:w-[144px] bg-[#FFFDF9] border-2 border-[#3B2820] rounded-[10px] px-2.5 py-1 text-[11.5px] font-black text-[#3B2820] placeholder:text-[#9A7F70] focus:outline-none"
          />
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder={msg.testChatTextPlaceholder}
            className="flex-1 min-w-[180px] bg-[#FFFDF9] border-2 border-[#3B2820] rounded-[10px] px-2.5 py-1 text-[11.5px] font-bold text-[#3B2820] placeholder:text-[#9A7F70] focus:outline-none"
          />
          <button
            type="submit"
            className="bar-btn bg-[#F4A6BE] hover:bg-[#EE8FA9] px-3 py-1 text-[11.5px] font-black text-[#3B2820] inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{msg.btnSendTestChat}</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => triggerJoinSimulation(viewerName, false)}
            className="px-2.5 py-1 rounded-[8px] bg-[#FFF4D6] hover:bg-[#FCE6AE] border-[1.5px] border-[#C5834B] text-[10.5px] font-black text-[#7A4400] inline-flex items-center gap-1 cursor-pointer shadow-sm active:scale-95"
          >
            <Hand className="w-3.5 h-3.5" />
            <span>{msg.btnTestJoin}</span>
          </button>
          <button
            type="button"
            onClick={() => triggerJoinSimulation(viewerName, true)}
            className="px-2.5 py-1 rounded-[8px] bg-[#FFEBC2] hover:bg-[#FDDD99] border-[1.5px] border-[#D9821E] text-[10.5px] font-black text-[#8A4B00] inline-flex items-center gap-1 cursor-pointer shadow-sm active:scale-95"
          >
            <Heart className="w-3.5 h-3.5 text-[#D9821E] fill-[#F7C95B]" />
            <span>{msg.btnTestFollowerJoin}</span>
          </button>
          <button
            type="button"
            onClick={() => triggerFollowSimulation(viewerName)}
            className="px-2.5 py-1 rounded-[8px] bg-[#FFF2F6] hover:bg-[#FDE2EC] border-[1.5px] border-[#E84A6F] text-[10.5px] font-black text-[#9E3A5A] inline-flex items-center gap-1 cursor-pointer shadow-sm active:scale-95"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{msg.btnTestFollow}</span>
          </button>
          <button
            type="button"
            onClick={() => triggerShareSimulation(viewerName)}
            className="px-2.5 py-1 rounded-[8px] bg-[#E8F6FA] hover:bg-[#D5EEF5] border-[1.5px] border-[#2E7E94] text-[10.5px] font-black text-[#1E6A7E] inline-flex items-center gap-1 cursor-pointer shadow-sm active:scale-95"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{msg.btnTestShare}</span>
          </button>
          <button
            type="button"
            onClick={() => triggerUnlockUserToppings(viewerName, true)}
            className="px-2.5 py-1 rounded-[8px] bg-[#FFF4C8] hover:bg-[#FEE99A] border-[1.5px] border-[#C47C0E] text-[10.5px] font-black text-[#8A5200] inline-flex items-center gap-1 cursor-pointer shadow-sm active:scale-95"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>{msg.btnUnlockToppings}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {QUICK_CHAT_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => handleClickPresetChip(preset)}
              className="px-2 py-0.5 rounded-full bg-[#FFFDF9] hover:bg-[#FFF1C2] border-[1.5px] border-[#3B2820]/60 text-[10px] font-mono font-black text-[#3B2820] cursor-pointer transition-colors"
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {/* Donate Gifts + Direct Barista TikTok Dance Tiers */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-black uppercase tracking-wide text-[#7A5F52]">
          {msg.donateDanceTitle}
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => triggerGiftSmallSimulation('SIMULATOR', viewerName)}
            className="bar-btn bg-[#FDE0C6] hover:bg-[#FBD1AC] px-2 py-1.5 text-[11.5px] font-black text-[#3B2820] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Gift className="w-3.5 h-3.5 shrink-0 text-[#B85719]" />
            <span className="truncate">{msg.btnGift1}</span>
          </button>

          <button
            type="button"
            onClick={() => triggerGiftMediumSimulation('SIMULATOR', viewerName)}
            className="bar-btn bg-[#D9F0F6] hover:bg-[#C3E7F0] px-2 py-1.5 text-[11.5px] font-black text-[#3B2820] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#2E7E94]" />
            <span className="truncate">{msg.btnGift2}</span>
          </button>

          <button
            type="button"
            onClick={() => triggerGiftLargeSimulation('SIMULATOR', viewerName)}
            className="bar-btn bg-[#FFF1C2] hover:bg-[#FCE49A] px-2 py-1.5 text-[11.5px] font-black text-[#3B2820] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Crown className="w-3.5 h-3.5 shrink-0 text-[#B57400]" />
            <span className="truncate">{msg.btnGift3}</span>
          </button>

          <button
            type="button"
            onClick={() => triggerGiftSuperSimulation('SIMULATOR', viewerName)}
            className="bar-btn bg-[#F3D5FF] hover:bg-[#E9B9FC] px-2 py-1.5 text-[11.5px] font-black text-[#3B2820] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Star className="w-3.5 h-3.5 shrink-0 text-[#8E24AA] fill-[#FFD54F]" />
            <span className="truncate">{msg.btnGift4}</span>
          </button>
        </div>

        {/* Gift reward ladder: one anchor TikTok gift per rung, a cheap-gift combo and the sting previews */}
        <p className="text-[10.5px] font-black text-[#8A6A5A]">{msg.giftLadderTitle}</p>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
          {GIFT_REWARD_LADDER.map((rung) => (
            <button
              key={rung.rank}
              type="button"
              onClick={() => triggerGiftRungSimulation(rung.anchorGifts[0], rung.anchorCoins, viewerName)}
              className={`bar-btn ${GIFT_RUNG_BUTTON_CLASSES[rung.rank - 1]} px-1.5 py-1 text-[10px] font-black text-[#3B2820] inline-flex items-center justify-center gap-1 cursor-pointer`}
            >
              <Gift className="w-3 h-3 shrink-0 text-[#B57400]" />
              <span className="truncate">
                {msg.btnGiftRung
                  .replace('{rank}', String(rung.rank))
                  .replace('{gift}', rung.anchorGifts[0])
                  .replace('{coins}', rung.anchorCoins.toLocaleString())}
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => triggerRoseComboSimulation(ROSE_COMBO_TEST_COUNT, viewerName)}
            className="bar-btn bg-[#FFE0EC] hover:bg-[#FFCCE0] px-1.5 py-1 text-[10px] font-black text-[#3B2820] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Heart className="w-3 h-3 shrink-0 text-[#D6336C]" />
            <span className="truncate">{msg.btnGiftRoseCombo.replace('{count}', String(ROSE_COMBO_TEST_COUNT))}</span>
          </button>
        </div>
        <p className="text-[10.5px] font-black text-[#8A6A5A]">{msg.stingerPreviewTitle}</p>
        <div className="grid grid-cols-3 sm:grid-cols-7 gap-1">
          {GIFT_STINGER_IDS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => previewGiftStinger(id)}
              className="bar-btn bg-[#FFFDF9] hover:bg-[#F3ECE6] px-1.5 py-1 text-[10px] font-black text-[#3B2820] inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Music className="w-3 h-3 shrink-0 text-[#8A6A5A]" />
              <span className="truncate">{id}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={triggerClearHonoraryOwner}
            className="bar-btn bg-[#FFFDF9] hover:bg-[#F3ECE6] px-2 py-1 text-[10.5px] font-black text-[#3B2820] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Square className="w-3 h-3 shrink-0 text-[#8A6A5A]" />
            <span className="truncate">{msg.btnClearHonoraryOwner}</span>
          </button>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
          {ACTIVE_DANCE_CATALOG.map((entry) => (
            <button
              key={entry.style}
              type="button"
              onClick={() => triggerTikTokDanceTest(entry.manualTier, entry.style)}
              className={`bar-btn ${DANCE_BUTTON_CLASSES[entry.style]} px-1.5 py-1 text-[10.5px] font-black inline-flex items-center justify-center gap-1 cursor-pointer`}
            >
              <Music className="w-3 h-3 shrink-0" />
              <span className="truncate">{getDanceDisplayName(entry.style, language)}</span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1">
          {DANCE_TEST_TEMPO.PRESETS.map((tempoScale) => (
            <button
              key={tempoScale}
              type="button"
              onClick={() =>
                triggerTikTokDanceTest(TEMPO_TEST_DANCE.manualTier, TEMPO_TEST_DANCE.style, tempoScale)
              }
              className={`bar-btn ${DANCE_BUTTON_CLASSES[TEMPO_TEST_DANCE.style]} px-1.5 py-1 text-[10.5px] font-black inline-flex items-center justify-center gap-1 cursor-pointer`}
            >
              <Music className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {msg.btnNinjaTempoPreview.replace('{speed}', tempoScale.toFixed(1))}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
