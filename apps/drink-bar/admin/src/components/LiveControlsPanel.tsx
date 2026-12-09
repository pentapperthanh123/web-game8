import React, { useEffect, useState } from 'react';
import {
  BatteryLow,
  CheckCircle2,
  Crown,
  CloudLightning,
  FlaskConical,
  Droplets,
  Gift,
  Globe,
  Heart,
  Layers,
  Mic,
  MicOff,
  Moon,
  Music,
  Plus,
  RefreshCw,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  BARISTA_EXPRESSIONS,
  DEFAULT_MISHAP_RATE,
  GAMEPLAY_LIMITS,
  GIFT_OVERLAY_RULES,
  LIKE_TEST_BATCHES,
  MAX_ORDERS_PER_USER_OPTIONS,
  MISHAP_KINDS,
  MISHAP_RULES,
} from '@shared/config';
import { getMessages } from '@shared/i18n';
import { FrogMascotControls } from './FrogMascotControls';
import { MENU_RECIPE_LIST } from '@shared/recipes';
import { sharedSoundEngine } from '@shared/soundEngine';
import { sharedTtsPlayer } from '@shared/ttsPlayer';
import type {
  BaristaExpression,
  DrinkBarConfig,
  MishapKind,
  DrinkInventoryMap,
  Language,
  TikTokStatusPayload,
} from '@shared/types';
import {
  drinkBarAdminBridge,
  loadStoredMishapRate,
  setMishapRate,
  triggerBaristaExpressionTest,
  triggerJumpBrewStep,
  triggerLikeSimulation,
  triggerMishapTest,
  triggerOrderStormTest,
} from '../services/adminBridge';
import { TikTokConnectCard } from './TikTokConnectCard';

interface LiveControlsPanelProps {
  config: DrinkBarConfig;
  inventory: DrinkInventoryMap | null;
  tiktokStatus: TikTokStatusPayload;
  onChangeLanguage: (language: Language) => void;
  onChangeBrewDuration: (sec: number) => void;
  onChangeMaxOrdersPerUser: (maxCups: number) => void;
  onChangeDefaultCapacity: (ml: number) => void;
  onToggleAutoRestock: () => void;
  onToggleUnlimitedInventory: () => void;
  onToggleSfx: () => void;
  onToggleMusic: () => void;
  onToggleBgm: () => void;
  onToggleTts: () => void;
  onChangeMasterVolume: (volume: number) => void;
  onChangeGiftOverlaySfxVolume: (volume: number) => void;
  onToggleMicMode: () => void;
  onToggleSafeZone: () => void;
  onToggleVipLeaderboard: () => void;
  onToggleSpeechBannerDonateOnly: () => void;
}

function resolveAutoRestockBtnClass(isUnlimited: boolean, isAutoRestock: boolean): string {
  if (isUnlimited) {
    return 'bg-[#EFE0CC] text-[#9A7F70] opacity-55 cursor-not-allowed';
  }
  if (isAutoRestock) {
    return 'bg-[#CBEAD2] text-[#245B3A] cursor-pointer';
  }
  return 'bg-[#FFFDF9] text-[#7A5F52] cursor-pointer';
}

export const LiveControlsPanel: React.FC<LiveControlsPanelProps> = ({
  config,
  inventory,
  tiktokStatus,
  onChangeLanguage,
  onChangeBrewDuration,
  onChangeMaxOrdersPerUser,
  onChangeDefaultCapacity,
  onToggleAutoRestock,
  onToggleUnlimitedInventory,
  onToggleSfx,
  onToggleMusic,
  onToggleBgm,
  onToggleTts,
  onChangeMasterVolume,
  onChangeGiftOverlaySfxVolume,
  onToggleMicMode,
  onToggleSafeZone,
  onToggleVipLeaderboard,
  onToggleSpeechBannerDonateOnly,
}) => {
  const [isAudioUnlocked, setIsAudioUnlocked] = useState<boolean>(() =>
    sharedSoundEngine.isUnlocked()
  );
  const [testExpression, setTestExpression] = useState<BaristaExpression>('dizzy');
  const [testMishapKind, setTestMishapKind] = useState<MishapKind | 'random'>('random');
  // Slider follows the overlay's config; before the first snapshot arrives use this admin's saved value
  const [mishapRate, setMishapRateLocal] = useState<number>(
    () => config.mishapRatePercent ?? loadStoredMishapRate() ?? DEFAULT_MISHAP_RATE
  );
  useEffect(() => {
    if (typeof config.mishapRatePercent === 'number') {
      setMishapRateLocal(config.mishapRatePercent);
    }
  }, [config.mishapRatePercent]);
  const applyMishapRate = (raw: number): void => {
    if (!Number.isFinite(raw)) return;
    const clamped = Math.max(
      MISHAP_RULES.MIN_RATE_PERCENT,
      Math.min(MISHAP_RULES.MAX_RATE_PERCENT, Math.round(raw / MISHAP_RULES.RATE_STEP_PERCENT) * MISHAP_RULES.RATE_STEP_PERCENT)
    );
    setMishapRateLocal(clamped);
    setMishapRate(clamped);
  };

  useEffect(() => {
    return sharedSoundEngine.subscribeUnlocked(setIsAudioUnlocked);
  }, []);

  const handleTestAudio = () => {
    void sharedSoundEngine.unlock(true).then((ok) => {
      if (!ok || !config.ttsEnabled) return;
      const sampleText =
        config.language === 'EN'
          ? 'Drink bar audio and voice ready!'
          : 'Âm thanh quầy pha chế và giọng chị Google đã sẵn sàng!';
      void sharedTtsPlayer.speak({
        text: sampleText,
        language: config.language,
        volume: config.masterVolume,
        onFinish: () => {},
      });
    });
  };

  const msg = getMessages(config.language);
  const giftOverlaySfxVolume = config.giftOverlaySfxVolume ?? GIFT_OVERLAY_RULES.SFX_DEFAULT_VOLUME;

  return (
    <section className="bar-panel p-3.5 space-y-3">
      {/* Header + EN / VI Language Switch */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-[#3B2820]/12">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-[12px] bg-[#F49E60] border-[2.5px] border-[#3B2820] flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-4 h-4 text-[#3B2820]" strokeWidth={2.6} />
          </div>
          <h2 className="font-display font-bold text-[15px] text-[#3B2820]">
            {msg.liveControlsTitle}
          </h2>
        </div>

        <div className="flex items-center gap-1 bg-[#F9EFE2] p-1 rounded-[12px] border-2 border-[#3B2820]">
          <Globe className="w-3.5 h-3.5 text-[#7A5F52] ml-1 mr-0.5" />
          {(['EN', 'VI'] as const).map((lang) => {
            const isSelected = config.language === lang;
            return (
              <button
                key={lang}
                type="button"
                onClick={() => onChangeLanguage(lang)}
                className={`px-2.5 py-0.5 rounded-[8px] text-[11px] font-black cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[#D89B63] text-[#3B2820] border-[1.5px] border-[#3B2820]'
                    : 'text-[#7A5F52] hover:text-[#3B2820]'
                }`}
              >
                {lang}
              </button>
            );
          })}
        </div>
      </div>

      {/* Brew Duration Slider (12s - 30s) */}
      <div className="rounded-[14px] bg-[#F9EFE2] border-2 border-[#3B2820]/25 px-3 py-2 space-y-1.5">
        <div className="flex items-center justify-between text-[12px] font-black">
          <span className="text-[#3B2820]">{msg.brewDurationLabel}</span>
          <span className="px-2 py-0.5 rounded-full bg-[#FFFDF9] border-2 border-[#3B2820] font-display text-[12px]">
            {config.brewDurationSec}s
          </span>
        </div>
        <input
          type="range"
          min={GAMEPLAY_LIMITS.MIN_BREW_DURATION_SEC}
          max={GAMEPLAY_LIMITS.MAX_BREW_DURATION_SEC}
          step={1}
          value={config.brewDurationSec}
          onChange={(e) => onChangeBrewDuration(Number(e.target.value))}
          className="w-full accent-[#C5834B] cursor-pointer"
        />
        <div className="flex justify-between text-[10px] font-extrabold text-[#7A5F52]">
          <span>{GAMEPLAY_LIMITS.MIN_BREW_DURATION_SEC}s</span>
          <span>{GAMEPLAY_LIMITS.DEFAULT_BREW_DURATION_SEC}s</span>
          <span>{GAMEPLAY_LIMITS.MAX_BREW_DURATION_SEC}s</span>
        </div>
      </div>

      {/* Max Orders Per Viewer Selector (1, 2, 3, 5, Unlimited) */}
      <div className="rounded-[14px] bg-[#F9EFE2] border-2 border-[#3B2820]/25 px-3 py-2 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="block text-[12px] font-black text-[#3B2820]">
              {msg.maxOrdersPerUserLabel}
            </span>
            <span className="block text-[10px] font-bold text-[#7A5F52]">
              {msg.maxOrdersPerUserHint}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {MAX_ORDERS_PER_USER_OPTIONS.map((limitVal) => {
              const isSelected = (config.maxOrdersPerUser ?? 1) === limitVal;
              const pillLabel =
                limitVal === 0
                  ? msg.unlimitedCupsPerUserLabel
                  : `${limitVal} ${msg.cupsPerUserUnit}`;
              return (
                <button
                  key={limitVal}
                  type="button"
                  onClick={() => onChangeMaxOrdersPerUser(limitVal)}
                  className={`px-2.5 py-0.5 rounded-full border-2 border-[#3B2820] text-[10.5px] font-black cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#D9F0F6] text-[#235F70]'
                      : 'bg-[#FFFDF9] text-[#7A5F52] hover:text-[#3B2820]'
                  }`}
                >
                  {pillLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4 Quick Actions */}
      <div className="space-y-1.5">
        <p className="text-[10.5px] font-black uppercase tracking-wide text-[#7A5F52]">
          {msg.quickActionsLabel}
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1">
          <button
            type="button"
            onClick={() => drinkBarAdminBridge.emitAdminAction('FORCE_IDLE_SLEEP')}
            className="bar-btn bg-[#D9F0F6] hover:bg-[#C3E7F0] px-2 py-1 text-[10.5px] font-black text-[#235463] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Moon className="w-3 h-3 shrink-0 text-[#235463]" />
            <span>{msg.btnTestSleep}</span>
          </button>

          <button
            type="button"
            onClick={() => drinkBarAdminBridge.emitAdminAction('TRIGGER_RUSH_FATIGUE')}
            className="bar-btn bg-[#FFE6D6] hover:bg-[#FFD6BD] px-2 py-1 text-[10.5px] font-black text-[#8A3A1B] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <BatteryLow className="w-3 h-3 shrink-0 text-[#8A3A1B]" />
            <span>{msg.btnTestFatigue}</span>
          </button>

          <button
            type="button"
            onClick={() => drinkBarAdminBridge.emitAdminAction('TRIGGER_TURBO_BOOST')}
            className="bar-btn bg-[#FFE799] hover:bg-[#FDE07B] px-2 py-1 text-[10.5px] font-black text-[#8A4B00] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Zap className="w-3 h-3 shrink-0 text-[#D97706] fill-[#F59E0B]" />
            <span>{msg.btnTestTurbo}</span>
          </button>

          {/* Like-cycle milestone tests (100 → Turbo, 500 → Nhảy 1 mini, 1000 → Nhảy 2 party) */}
          <button
            type="button"
            onClick={() => triggerLikeSimulation(LIKE_TEST_BATCHES.SMALL, 'SIMULATOR')}
            className="bar-btn bg-[#FFE4EC] hover:bg-[#FFD0DE] px-2 py-1 text-[10.5px] font-black text-[#9E3A5A] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Heart className="w-3 h-3 shrink-0 text-[#E84A6F] fill-[#F4A6BE]" />
            <span>{msg.btnTestLikes100}</span>
          </button>

          <button
            type="button"
            onClick={() => triggerLikeSimulation(LIKE_TEST_BATCHES.LARGE, 'SIMULATOR')}
            className="bar-btn bg-[#FFD0DE] hover:bg-[#FFBACF] px-2 py-1 text-[10.5px] font-black text-[#9E3A5A] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Heart className="w-3 h-3 shrink-0 text-[#E84A6F] fill-[#E84A6F]" />
            <span>{msg.btnTestLikes500}</span>
          </button>

          {/* Order storm: random orders → level 1 sweat → level 2 dizzy → exhausted flop once cleared */}
          <button
            type="button"
            onClick={triggerOrderStormTest}
            className="bar-btn bg-[#D9E4FF] hover:bg-[#C6D5FF] px-2 py-1 text-[10.5px] font-black text-[#2E3F8F] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <CloudLightning className="w-3 h-3 shrink-0 text-[#2E3F8F]" />
            <span>{msg.btnTestOrderStorm}</span>
          </button>

          {/* Barista face preview: holds the picked expression for a few seconds on the overlay */}
          <div className="col-span-2 flex items-center gap-1.5">
            <select
              value={testExpression}
              onChange={(e) => setTestExpression(e.target.value as BaristaExpression)}
              className="flex-1 min-w-0 rounded-[10px] border-2 border-[#3B2820]/30 bg-[#FFFDF9] px-2 py-2 text-[12px] font-black text-[#3B2820] cursor-pointer"
            >
              {BARISTA_EXPRESSIONS.map((expression) => (
                <option key={expression} value={expression}>
                  {msg.expressionNames[expression]}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => triggerBaristaExpressionTest(testExpression)}
              className="bar-btn bg-[#FDE4EC] hover:bg-[#FBD0DE] px-2.5 py-2 text-[12px] font-black text-[#9E3A5A] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Smile className="w-3.5 h-3.5 shrink-0 text-[#9E3A5A]" />
              <span>{msg.btnTestExpression}</span>
            </button>
          </div>

          {/* Funny brewing mishaps: rate (doubled during an order storm) + per-variant test */}
          <div className="col-span-2 space-y-1.5 rounded-[12px] border-2 border-[#3B2820]/15 bg-[#F4FBF7] p-2">
            <p className="text-[10.5px] font-black uppercase tracking-wide text-[#1E6A54]">
              {msg.mishapSectionTitle}
            </p>
            <div className="flex items-center gap-2">
              <span className="text-[11.5px] font-black text-[#3B2820] shrink-0">{msg.mishapRateLabel}</span>
              <input
                type="range"
                min={MISHAP_RULES.MIN_RATE_PERCENT}
                max={MISHAP_RULES.MAX_RATE_PERCENT}
                step={MISHAP_RULES.RATE_STEP_PERCENT}
                value={mishapRate}
                onChange={(e) => applyMishapRate(Number(e.target.value))}
                className="flex-1 min-w-0 accent-[#2E9E74] cursor-pointer"
              />
              <input
                type="number"
                min={MISHAP_RULES.MIN_RATE_PERCENT}
                max={MISHAP_RULES.MAX_RATE_PERCENT}
                step={MISHAP_RULES.RATE_STEP_PERCENT}
                value={mishapRate}
                onChange={(e) => applyMishapRate(Number(e.target.value))}
                className="w-[52px] rounded-[8px] border-2 border-[#3B2820]/30 bg-[#FFFDF9] px-1.5 py-1 text-[12px] font-black text-[#3B2820] text-center"
              />
              <span className="text-[11px] font-black text-[#3B2820]">%</span>
            </div>
            <p className="text-[10.5px] font-bold text-[#5C7A6C]">
              {msg.mishapStormLabel}: {Math.min(100, mishapRate * MISHAP_RULES.STORM_RATE_MULTIPLIER)}%
            </p>
            <div className="flex items-center gap-1.5">
              <select
                value={testMishapKind}
                onChange={(e) => setTestMishapKind(e.target.value as MishapKind | 'random')}
                className="flex-1 min-w-0 rounded-[10px] border-2 border-[#3B2820]/30 bg-[#FFFDF9] px-2 py-2 text-[12px] font-black text-[#3B2820] cursor-pointer"
              >
                <option value="random">{msg.mishapRandomOption}</option>
                {MISHAP_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {msg.mishapNames[kind]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => triggerMishapTest(testMishapKind)}
                className="bar-btn bg-[#CBEAD2] hover:bg-[#B6E0BF] px-2.5 py-2 text-[12px] font-black text-[#1E6A54] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <FlaskConical className="w-3.5 h-3.5 shrink-0 text-[#1E6A54]" />
                <span>{msg.btnTestMishap}</span>
              </button>
            </div>
          </div>

          <FrogMascotControls language={config.language} />
        </div>
      </div>

      {/* 5-Phase Fast Jump Controls */}
      <div className="space-y-1.5 p-2 rounded-[12px] bg-[#F9EFE2] border-2 border-[#3B2820]/15">
        <p className="text-[10.5px] font-black uppercase tracking-wide text-[#7A5F52]">
          {msg.stepJumpTitle}
        </p>
        <div className="grid grid-cols-5 gap-1">
          <button
            type="button"
            onClick={() => triggerJumpBrewStep(12)}
            className="bar-btn bg-[#FFFDF9] hover:bg-[#FFF5E6] py-1.5 px-1 text-[10px] font-black text-[#3B2820] text-center cursor-pointer truncate"
          >
            {msg.btnStep1}
          </button>
          <button
            type="button"
            onClick={() => triggerJumpBrewStep(34)}
            className="bar-btn bg-[#FFFDF9] hover:bg-[#FFF5E6] py-1.5 px-1 text-[10px] font-black text-[#3B2820] text-center cursor-pointer truncate"
          >
            {msg.btnStep2}
          </button>
          <button
            type="button"
            onClick={() => triggerJumpBrewStep(58)}
            className="bar-btn bg-[#FFFDF9] hover:bg-[#FFF5E6] py-1.5 px-1 text-[10px] font-black text-[#3B2820] text-center cursor-pointer truncate"
          >
            {msg.btnStep3}
          </button>
          <button
            type="button"
            onClick={() => triggerJumpBrewStep(82)}
            className="bar-btn bg-[#FFFDF9] hover:bg-[#FFF5E6] py-1.5 px-1 text-[10px] font-black text-[#3B2820] text-center cursor-pointer truncate"
          >
            {msg.btnStep4}
          </button>
          <button
            type="button"
            onClick={() => triggerJumpBrewStep(85)}
            className="bar-btn bg-[#FFFDF9] hover:bg-[#FFF5E6] py-1.5 px-1 text-[10px] font-black text-[#3B2820] text-center cursor-pointer truncate"
          >
            {msg.btnStep5}
          </button>
        </div>
      </div>

      {/* Inventory ML & Restock Controls */}
      <div className="space-y-2 p-2.5 rounded-[12px] bg-[#F9EFE2] border-2 border-[#3B2820]/15">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wide text-[#3B2820]">
            <Droplets className="w-3.5 h-3.5 text-[#52A6BC]" />
            <span>{msg.inventoryTitle}</span>
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleUnlimitedInventory}
              className={`px-2 py-0.5 rounded-full border-2 border-[#3B2820] text-[10px] font-black cursor-pointer ${
                config.unlimitedInventory
                  ? 'bg-[#D9F0F6] text-[#235F70]'
                  : 'bg-[#FFFDF9] text-[#7A5F52]'
              }`}
            >
              {msg.unlimitedInventoryLabel}
            </button>
            <button
              type="button"
              onClick={onToggleAutoRestock}
              disabled={config.unlimitedInventory}
              className={`px-2 py-0.5 rounded-full border-2 border-[#3B2820] text-[10px] font-black ${resolveAutoRestockBtnClass(
                config.unlimitedInventory,
                config.autoRestockEnabled
              )}`}
            >
              {msg.autoRestockLabel}
            </button>
            <button
              type="button"
              onClick={() => drinkBarAdminBridge.emitAdminAction('RESTOCK_ALL')}
              disabled={config.unlimitedInventory}
              className={`bar-btn px-2 py-0.5 text-[10px] font-black inline-flex items-center gap-1 ${
                config.unlimitedInventory
                  ? 'bg-[#EFE0CC] text-[#9A7F70] opacity-55 cursor-not-allowed'
                  : 'bg-[#FFF1C2] hover:bg-[#FCE397] text-[#3B2820] cursor-pointer'
              }`}
            >
              <RefreshCw className="w-3 h-3" />
              <span>{msg.btnRestockAll}</span>
            </button>
          </div>
        </div>

        {/* Default Tank Capacity Slider (1000ml - 3000ml) */}
        <div className={`space-y-1 ${config.unlimitedInventory ? 'opacity-50 pointer-events-none' : ''}`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-[#7A5F52]">
            <span>{msg.defaultCapacityLabel}</span>
            <span className="px-2 py-0.5 rounded-full bg-[#FFFDF9] border border-[#3B2820] font-display text-[11px] text-[#3B2820]">
              {config.unlimitedInventory ? '∞' : `${config.defaultCapacityMl}ml`}
            </span>
          </div>
          <input
            type="range"
            min={GAMEPLAY_LIMITS.MIN_CAPACITY_ML}
            max={GAMEPLAY_LIMITS.MAX_CAPACITY_ML}
            step={GAMEPLAY_LIMITS.CAPACITY_STEP_ML}
            value={config.defaultCapacityMl}
            disabled={config.unlimitedInventory}
            onChange={(e) => onChangeDefaultCapacity(Number(e.target.value))}
            className="w-full accent-[#52A6BC] cursor-pointer"
          />
        </div>

        {/* Recipe Stock Rows */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1 max-h-[180px] overflow-y-auto pr-0.5">
          {MENU_RECIPE_LIST.map((recipe) => {
            const slot = inventory?.[recipe.id];
            const currentMl = slot?.currentMl ?? config.defaultCapacityMl;
            const maxMl = slot?.maxMl ?? config.defaultCapacityMl;
            const pct = config.unlimitedInventory
              ? 100
              : Math.max(0, Math.min(100, Math.round((currentMl / Math.max(1, maxMl)) * 100)));
            const isEmpty = !config.unlimitedInventory && currentMl < GAMEPLAY_LIMITS.COST_PER_DRINK_ML;
            const name = config.language === 'EN' ? recipe.shortNameEn : recipe.nameVi;

            let stockText = `${currentMl}ml`;
            let stockColorClass = 'text-[#5C4033]';
            if (config.unlimitedInventory) {
              stockText = msg.unlimitedBadge;
              stockColorClass = 'text-[#235F70]';
            } else if (isEmpty) {
              stockText = msg.soldOutBadge;
              stockColorClass = 'text-[#8E2536]';
            }

            return (
              <div
                key={recipe.id}
                className="flex items-center justify-between gap-1.5 rounded-[10px] bg-[#FFFDF9] border-[1.8px] border-[#3B2820]/30 px-2 py-1"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-[10.5px] font-black text-[#3B2820]">
                    <span className="truncate">{name}</span>
                    <span className={stockColorClass}>{stockText}</span>
                  </div>
                  <div className="mt-0.5 h-[5px] w-full rounded-full bg-[#F5E7D6] overflow-hidden border border-[#3B2820]/30">
                    <div
                      className="h-full rounded-full transition-[width] duration-150"
                      style={{ width: `${pct}%`, backgroundColor: recipe.baseColor }}
                    />
                  </div>
                </div>

                {!config.unlimitedInventory && (
                  <button
                    type="button"
                    onClick={() =>
                      drinkBarAdminBridge.emitAdminAction('RESTOCK_RECIPE', {
                        recipeId: recipe.id,
                        addMl: 500,
                      })
                    }
                    className="shrink-0 px-1.5 py-1 rounded-[7px] bg-[#CBEAD2] hover:bg-[#B6E0BF] border-[1.5px] border-[#3B2820] text-[9.5px] font-black text-[#245B3A] inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    <span>500ml</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Master Volume + Audio Chill SFX + Music + micMode + Safe-Zone Guide */}
      <div className="space-y-2 p-2.5 rounded-[12px] bg-[#F9EFE2] border-2 border-[#3B2820]/15">
        <div className="flex items-center justify-between gap-1.5 text-[11px] font-black text-[#3B2820]">
          <span>{msg.masterVolumeLabel}</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleTestAudio}
              className={`px-2 py-0.5 rounded-full border-[1.5px] border-[#3B2820] text-[10px] font-black cursor-pointer ${
                isAudioUnlocked
                  ? 'bg-[#CBEAD2] text-[#245B3A]'
                  : 'bg-[#FFF1C2] text-[#8A5200]'
              }`}
            >
              {isAudioUnlocked ? `🔊 ${msg.btnTestAudio}` : `🔇 ${msg.btnTestAudio}`}
            </button>
            <span className="px-2 py-0.5 rounded-full bg-[#FFFDF9] border border-[#3B2820] font-display text-[11px]">
              {Math.round(config.masterVolume * 100)}%
              {config.micMode ? ' (Duck 25%)' : ''}
            </span>
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(config.masterVolume * 100)}
          onChange={(e) => onChangeMasterVolume(Number(e.target.value) / 100)}
          className="w-full accent-[#245B3A] cursor-pointer"
        />

        <div className="flex items-center justify-between gap-1.5 text-[11px] font-black text-[#3B2820]">
          <span>🎁 {msg.giftOverlaySfxVolumeLabel}</span>
          <span className="px-2 py-0.5 rounded-full bg-[#FFFDF9] border border-[#3B2820] font-display text-[11px]">
            {Math.round(giftOverlaySfxVolume * 100)}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(giftOverlaySfxVolume * 100)}
          onChange={(e) => onChangeGiftOverlaySfxVolume(Number(e.target.value) / 100)}
          className="w-full accent-[#C2477A] cursor-pointer"
        />

        <div className="grid grid-cols-4 sm:grid-cols-7 gap-1">
          <button
            type="button"
            onClick={onToggleSfx}
            className={`bar-btn px-1.5 py-2 text-[10.5px] font-black flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              config.sfxEnabled
                ? 'bg-[#CBEAD2] text-[#245B3A]'
                : 'bg-[#F5E7D6] text-[#7A5F52]'
            }`}
          >
            {config.sfxEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
            <span className="truncate max-w-full">{msg.sfxLabel}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMusic}
            aria-pressed={config.sfxMusicEnabled}
            className={`bar-btn px-1.5 py-2 text-[10.5px] font-black flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              config.sfxMusicEnabled
                ? 'bg-[#FDE0C6] text-[#9A4E1A]'
                : 'bg-[#F5E7D6] text-[#7A5F52] opacity-75'
            }`}
          >
            {config.sfxMusicEnabled ? (
              <Music className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
            <span className="truncate max-w-full">{msg.sfxMusicLabel}</span>
            <span className="text-[9px] font-extrabold opacity-80">
              {config.sfxMusicEnabled ? msg.voiceToggleOnLabel : msg.voiceToggleOffLabel}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleBgm}
            aria-pressed={config.bgmEnabled}
            className={`bar-btn px-1.5 py-2 text-[10.5px] font-black flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              config.bgmEnabled
                ? 'bg-[#D9F0F6] text-[#235F70]'
                : 'bg-[#F5E7D6] text-[#7A5F52] opacity-75'
            }`}
          >
            {config.bgmEnabled ? (
              <Music className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
            <span className="truncate max-w-full">{msg.bgmLabel}</span>
            <span className="text-[9px] font-extrabold opacity-80">
              {config.bgmEnabled ? msg.voiceToggleOnLabel : msg.voiceToggleOffLabel}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTts}
            className={`bar-btn px-1.5 py-2 text-[10.5px] font-black flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              config.ttsEnabled
                ? 'bg-[#FDE4EC] text-[#9E3A5A]'
                : 'bg-[#F5E7D6] text-[#7A5F52]'
            }`}
          >
            {config.ttsEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
            <span className="truncate max-w-full">{msg.voiceTtsLabel}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMicMode}
            title={msg.micModeHint}
            className={`bar-btn px-1.5 py-2 text-[10.5px] font-black flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              config.micMode
                ? 'bg-[#F7C95B] text-[#3B2820]'
                : 'bg-[#F5E7D6] text-[#7A5F52]'
            }`}
          >
            {config.micMode ? (
              <Mic className="w-4 h-4" />
            ) : (
              <MicOff className="w-4 h-4" />
            )}
            <span className="truncate max-w-full">{msg.micModeLabel}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSafeZone}
            className={`bar-btn px-1.5 py-2 text-[10.5px] font-black flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              config.showSafeZone
                ? 'bg-[#D9F0F6] text-[#235F70]'
                : 'bg-[#F5E7D6] text-[#7A5F52]'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span className="truncate max-w-full">Safe-Zone</span>
          </button>

          <button
            type="button"
            onClick={onToggleVipLeaderboard}
            title={msg.vipBoardHint}
            aria-pressed={config.showVipLeaderboard}
            className={`bar-btn px-1.5 py-2 text-[10.5px] font-black flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              config.showVipLeaderboard
                ? 'bg-[#FFF1C2] text-[#8A5200]'
                : 'bg-[#F5E7D6] text-[#7A5F52]'
            }`}
          >
            <Crown className="w-4 h-4" />
            <span className="truncate max-w-full">{msg.vipBoardLabel}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSpeechBannerDonateOnly}
            title={msg.speechDonateOnlyHint}
            aria-pressed={config.speechBannerDonateOnly ?? true}
            className={`bar-btn px-1.5 py-2 text-[10.5px] font-black flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              (config.speechBannerDonateOnly ?? true)
                ? 'bg-[#FDE4EC] text-[#9E3A5A]'
                : 'bg-[#F5E7D6] text-[#7A5F52]'
            }`}
          >
            <Gift className="w-4 h-4" />
            <span className="truncate max-w-full">{msg.speechDonateOnlyLabel}</span>
          </button>
        </div>
      </div>

      {/* Compact Core Connect Service (server/) Bar with 1-Click Room ID Resolver */}
      <TikTokConnectCard language={config.language} tiktokStatus={tiktokStatus} />
    </section>
  );
};
