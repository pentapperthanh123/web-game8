import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Coffee,
  Crown,
  Eye,
  EyeOff,
  Globe,
  Hand,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
  Users,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_DRINK_BAR_CONFIG,
  DEFAULT_TIKTOK_USERNAME,
  DRINK_BAR_STORAGE_KEYS,
  GIFT_OVERLAY_RULES,
  ROOM_JOIN_GREETING_RULES,
} from '@shared/config';
import { getMessages, SUPPORTED_LANGUAGES } from '@shared/i18n';
import { formatBrewStepBadge, getRecipeLabel } from '@shared/recipes';
import { sharedSoundEngine } from '@shared/soundEngine';
import {
  DEFAULT_DRINK_BAR_THEME_ID,
  isDrinkBarThemeId,
  type DrinkBarThemeId,
} from '@shared/themes';
import { sharedTtsPlayer } from '@shared/ttsPlayer';
import type {
  AutoBotPace,
  DrinkBarConfig,
  DrinkBarLiveState,
  Language,
  TikTokStatusPayload,
} from '@shared/types';
import { AutoBotBarPanel } from './components/AutoBotBarPanel';
import { CharacterSkinControls } from './components/CharacterSkinControls';
import { ChatbotPanel } from './components/ChatbotPanel';
import { LiveControlsPanel } from './components/LiveControlsPanel';
import { LivePreviewPanel } from './components/LivePreviewPanel';
import { ManualPoseTuner } from './components/ManualPoseTuner';
import { ManualVoicePanel } from './components/ManualVoicePanel';
import { ThemeSwitcherCard } from './components/ThemeSwitcherCard';
import { TtsVoicePanel } from './components/TtsVoicePanel';
import {
  drinkBarAdminBridge,
  emitChatbotConfig,
  loadServerChatbotConfig,
  loadStoredChatbotConfig,
  loadStoredIdleAutoOrder,
  loadStoredJoinGreeting,
  loadStoredTheme,
  saveServerChatbotConfig,
  saveStoredIdleAutoOrder,
  saveStoredJoinGreeting,
  saveStoredTheme,
} from './services/adminBridge';
import { autoBotBar } from './services/autoBotBar';

type ControlPanelTab = 'main' | 'chatbot' | 'poseTuner';

const CONTROL_PANEL_TAB_ACTIVE_CLASS = 'bg-[#FFE7B3] text-[#3B2820] ring-2 ring-[#3B2820]/25';
const CONTROL_PANEL_TAB_IDLE_CLASS = 'bg-[#FFFDF9] hover:bg-[#F9EFE2] text-[#6B5044]';

export const App: React.FC = () => {
  const [activeControlTab, setActiveControlTab] = useState<ControlPanelTab>('main');
  const [config, setConfig] = useState<DrinkBarConfig>(() => ({
    ...DEFAULT_DRINK_BAR_CONFIG,
    showSafeZone: false,
    idleAutoOrderEnabled: loadStoredIdleAutoOrder(),
    idleAutoOrderUpdatedAt: 0,
    joinGreetingEnabled: loadStoredJoinGreeting(),
    joinGreetingUpdatedAt: 0,
    themeId: loadStoredTheme(),
    themeUpdatedAt: 0,
    chatbot: loadStoredChatbotConfig(),
  }));
  const [liveSnapshot, setLiveSnapshot] = useState<DrinkBarLiveState | null>(null);
  const [tiktokStatus, setTiktokStatus] = useState<TikTokStatusPayload>({
    status: 'DISCONNECTED',
    username: '',
  });
  const [isBotEnabled, setIsBotEnabled] = useState<boolean>(false);
  const [botPace, setBotPace] = useState<AutoBotPace>('NORMAL');
  const [isPreviewVisible, setIsPreviewVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem(DRINK_BAR_STORAGE_KEYS.SHOW_LIVE_PREVIEW) !== 'false';
  });

  const handleTogglePreview = () => {
    setIsPreviewVisible((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(DRINK_BAR_STORAGE_KEYS.SHOW_LIVE_PREVIEW, String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  };

  useEffect(() => {
    autoBotBar.stop();
    sharedSoundEngine.enableAutoCafeBgm(true);
    drinkBarAdminBridge.start();
    drinkBarAdminBridge.emitAdminAction('SET_BREW_DURATION', {
      brewDurationSec: DEFAULT_DRINK_BAR_CONFIG.brewDurationSec,
    });
    drinkBarAdminBridge.emitAdminAction('SET_MAX_ORDERS_PER_USER', {
      maxOrdersPerUser: DEFAULT_DRINK_BAR_CONFIG.maxOrdersPerUser,
    });
    drinkBarAdminBridge.emitAdminAction('SET_UNLIMITED_INVENTORY', {
      unlimitedInventory: DEFAULT_DRINK_BAR_CONFIG.unlimitedInventory,
    });
    if (loadStoredIdleAutoOrder()) {
      drinkBarAdminBridge.emitAdminAction('SET_IDLE_AUTO_ORDER', {
        idleAutoOrderEnabled: true,
        idleAutoOrderUpdatedAt: 1,
      });
    }
    if (!loadStoredJoinGreeting()) {
      drinkBarAdminBridge.emitAdminAction('SET_JOIN_GREETING', {
        joinGreetingEnabled: false,
        joinGreetingUpdatedAt: 1,
      });
    }
    const storedTheme = loadStoredTheme();
    sharedSoundEngine.setTheme(storedTheme);
    if (storedTheme !== DEFAULT_DRINK_BAR_THEME_ID) {
      drinkBarAdminBridge.emitAdminAction('SET_THEME', {
        themeId: storedTheme,
        themeUpdatedAt: 1,
      });
    }
    const storedChatbot = loadStoredChatbotConfig();
    if (storedChatbot.enabled || storedChatbot.updatedAt) {
      emitChatbotConfig(storedChatbot);
    }
    void loadServerChatbotConfig().then(({ config: serverCfg }) => {
      if (serverCfg) {
        setConfig((prev) => ({ ...prev, chatbot: serverCfg }));
        emitChatbotConfig(serverCfg);
      }
    });
    const offSnapshot = drinkBarAdminBridge.subscribeSnapshot(setLiveSnapshot);
    const offStatus = drinkBarAdminBridge.subscribeTikTokStatus(setTiktokStatus);

    return () => {
      offSnapshot();
      offStatus();
      autoBotBar.stop();
      drinkBarAdminBridge.stop();
    };
  }, []);

  useEffect(() => {
    const snapTs = liveSnapshot?.config.ordersPausedUpdatedAt ?? 0;
    const localTs = config.ordersPausedUpdatedAt ?? 0;
    if (!liveSnapshot || snapTs <= localTs) {
      return;
    }
    setConfig((prev) => ({
      ...prev,
      ordersPaused: Boolean(liveSnapshot.config.ordersPaused),
      ordersPausedUpdatedAt: snapTs,
    }));
  }, [liveSnapshot, config.ordersPausedUpdatedAt]);

  useEffect(() => {
    const snapTs = liveSnapshot?.config.idleAutoOrderUpdatedAt ?? 0;
    const localTs = config.idleAutoOrderUpdatedAt ?? 0;
    if (!liveSnapshot || snapTs <= localTs) {
      return;
    }
    const nextEnabled = Boolean(liveSnapshot.config.idleAutoOrderEnabled);
    saveStoredIdleAutoOrder(nextEnabled);
    setConfig((prev) => ({
      ...prev,
      idleAutoOrderEnabled: nextEnabled,
      idleAutoOrderUpdatedAt: snapTs,
    }));
  }, [liveSnapshot, config.idleAutoOrderUpdatedAt]);

  useEffect(() => {
    const snapTs = liveSnapshot?.config.joinGreetingUpdatedAt ?? 0;
    const localTs = config.joinGreetingUpdatedAt ?? 0;
    if (!liveSnapshot || snapTs <= localTs) {
      return;
    }
    const nextEnabled =
      liveSnapshot.config.joinGreetingEnabled ?? ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED;
    saveStoredJoinGreeting(nextEnabled);
    setConfig((prev) => ({
      ...prev,
      joinGreetingEnabled: nextEnabled,
      joinGreetingUpdatedAt: snapTs,
    }));
  }, [liveSnapshot, config.joinGreetingUpdatedAt]);

  useEffect(() => {
    const snapTs = liveSnapshot?.config.themeUpdatedAt ?? 0;
    const localTs = config.themeUpdatedAt ?? 0;
    if (!liveSnapshot || snapTs <= localTs) {
      return;
    }
    const nextThemeId: DrinkBarThemeId = isDrinkBarThemeId(liveSnapshot.config.themeId)
      ? liveSnapshot.config.themeId
      : DEFAULT_DRINK_BAR_THEME_ID;
    saveStoredTheme(nextThemeId);
    setConfig((prev) => ({
      ...prev,
      themeId: nextThemeId,
      themeUpdatedAt: snapTs,
    }));
  }, [liveSnapshot, config.themeUpdatedAt]);

  // After an admin reload, adopt the overlay's current VIP board choice once instead of the default
  const hasAdoptedOverlayPrefsRef = useRef(false);
  useEffect(() => {
    if (!liveSnapshot || hasAdoptedOverlayPrefsRef.current) {
      return;
    }
    hasAdoptedOverlayPrefsRef.current = true;
    const showVipLeaderboard = liveSnapshot.config.showVipLeaderboard ?? true;
    const speechBannerDonateOnly = liveSnapshot.config.speechBannerDonateOnly ?? true;
    const giftOverlaySfxVolume = liveSnapshot.config.giftOverlaySfxVolume ?? GIFT_OVERLAY_RULES.SFX_DEFAULT_VOLUME;
    setConfig((prev) => ({
      ...prev,
      showVipLeaderboard,
      speechBannerDonateOnly,
      giftOverlaySfxVolume,
    }));
  }, [liveSnapshot]);

  useEffect(() => {
    sharedSoundEngine.setHostAudioSuspended(!isPreviewVisible);
    if (!isPreviewVisible) {
      sharedTtsPlayer.stopAll();
    }
  }, [isPreviewVisible]);

  const handleToggleBot = () => {
    if (isBotEnabled) {
      autoBotBar.stop();
      setIsBotEnabled(false);
    } else {
      autoBotBar.start(botPace);
      setIsBotEnabled(true);
    }
  };

  const handleChangePace = (nextPace: AutoBotPace) => {
    setBotPace(nextPace);
    autoBotBar.setPace(nextPace);
  };

  const handleChangeLanguage = (language: Language) => {
    setConfig((prev) => ({ ...prev, language }));
    drinkBarAdminBridge.emitAdminAction('SET_LANGUAGE', { language });
  };

  const handleChangeBrewDuration = (brewDurationSec: number) => {
    setConfig((prev) => ({ ...prev, brewDurationSec }));
    drinkBarAdminBridge.emitAdminAction('SET_BREW_DURATION', { brewDurationSec });
  };

  const handleChangeMaxOrdersPerUser = (maxOrdersPerUser: number) => {
    setConfig((prev) => ({ ...prev, maxOrdersPerUser }));
    drinkBarAdminBridge.emitAdminAction('SET_MAX_ORDERS_PER_USER', { maxOrdersPerUser });
  };

  const handleToggleSfx = () => {
    const next = !config.sfxEnabled;
    setConfig((prev) => ({ ...prev, sfxEnabled: next }));
    drinkBarAdminBridge.emitAdminAction('SET_SFX_ENABLED', { sfxEnabled: next });
  };

  const handleToggleMusic = () => {
    const next = !config.sfxMusicEnabled;
    setConfig((prev) => ({ ...prev, sfxMusicEnabled: next }));
    drinkBarAdminBridge.emitAdminAction('SET_MUSIC_ENABLED', { sfxMusicEnabled: next });
  };

  const handleToggleBgm = () => {
    const next = !config.bgmEnabled;
    setConfig((prev) => ({ ...prev, bgmEnabled: next }));
    drinkBarAdminBridge.emitAdminAction('SET_BGM_ENABLED', { bgmEnabled: next });
  };

  const handleToggleTts = () => {
    const next = !config.ttsEnabled;
    setConfig((prev) => ({ ...prev, ttsEnabled: next }));
    drinkBarAdminBridge.emitAdminAction('SET_TTS_ENABLED', { ttsEnabled: next });
  };

  const handleChangeMasterVolume = (masterVolume: number) => {
    setConfig((prev) => ({ ...prev, masterVolume }));
    drinkBarAdminBridge.emitAdminAction('SET_MASTER_VOLUME', { masterVolume });
  };

  const handleChangeGiftOverlaySfxVolume = (giftOverlaySfxVolume: number) => {
    setConfig((prev) => ({ ...prev, giftOverlaySfxVolume }));
    drinkBarAdminBridge.emitAdminAction('SET_GIFT_OVERLAY_SFX_VOLUME', { giftOverlaySfxVolume });
  };

  const handleToggleMicMode = () => {
    const next = !config.micMode;
    setConfig((prev) => ({ ...prev, micMode: next }));
    drinkBarAdminBridge.emitAdminAction('SET_MIC_MODE', { micMode: next });
  };

  const handleToggleSafeZone = () => {
    const next = !config.showSafeZone;
    setConfig((prev) => ({ ...prev, showSafeZone: next }));
    drinkBarAdminBridge.emitAdminAction('SET_SAFE_ZONE', { showSafeZone: next });
  };

  const handleToggleVipLeaderboard = () => {
    const next = !config.showVipLeaderboard;
    setConfig((prev) => ({ ...prev, showVipLeaderboard: next }));
    drinkBarAdminBridge.emitAdminAction('SET_VIP_LEADERBOARD', { showVipLeaderboard: next });
  };

  const handleToggleSpeechBannerDonateOnly = () => {
    const next = !(config.speechBannerDonateOnly ?? true);
    setConfig((prev) => ({ ...prev, speechBannerDonateOnly: next }));
    drinkBarAdminBridge.emitAdminAction('SET_SPEECH_BANNER_DONATE_ONLY', {
      speechBannerDonateOnly: next,
    });
  };

  const handleChangeDefaultCapacity = (defaultCapacityMl: number) => {
    setConfig((prev) => ({ ...prev, defaultCapacityMl }));
    drinkBarAdminBridge.emitAdminAction('SET_DEFAULT_CAPACITY', { defaultCapacityMl });
  };

  const handleToggleAutoRestock = () => {
    const next = !config.autoRestockEnabled;
    setConfig((prev) => ({ ...prev, autoRestockEnabled: next }));
    drinkBarAdminBridge.emitAdminAction('SET_AUTO_RESTOCK', { autoRestockEnabled: next });
  };

  const handleToggleUnlimitedInventory = () => {
    const next = !config.unlimitedInventory;
    setConfig((prev) => ({ ...prev, unlimitedInventory: next }));
    drinkBarAdminBridge.emitAdminAction('SET_UNLIMITED_INVENTORY', { unlimitedInventory: next });
  };

  const handleToggleOrdersPaused = () => {
    const next = !Boolean(config.ordersPaused);
    const ordersPausedUpdatedAt = Date.now();
    setConfig((prev) => ({ ...prev, ordersPaused: next, ordersPausedUpdatedAt }));
    drinkBarAdminBridge.emitAdminAction('SET_ORDERS_PAUSED', {
      ordersPaused: next,
      ordersPausedUpdatedAt,
    });
  };

  const handleToggleIdleAutoOrder = () => {
    const next = !Boolean(config.idleAutoOrderEnabled);
    const idleAutoOrderUpdatedAt = Date.now();
    saveStoredIdleAutoOrder(next);
    setConfig((prev) => ({
      ...prev,
      idleAutoOrderEnabled: next,
      idleAutoOrderUpdatedAt,
    }));
    drinkBarAdminBridge.emitAdminAction('SET_IDLE_AUTO_ORDER', {
      idleAutoOrderEnabled: next,
      idleAutoOrderUpdatedAt,
    });
  };

  const handleToggleJoinGreeting = () => {
    const current = config.joinGreetingEnabled ?? ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED;
    const next = !current;
    const joinGreetingUpdatedAt = Date.now();
    saveStoredJoinGreeting(next);
    setConfig((prev) => ({
      ...prev,
      joinGreetingEnabled: next,
      joinGreetingUpdatedAt,
    }));
    drinkBarAdminBridge.emitAdminAction('SET_JOIN_GREETING', {
      joinGreetingEnabled: next,
      joinGreetingUpdatedAt,
    });
  };

  const handleToggleChatbot = () => {
    const current = config.chatbot ?? DEFAULT_DRINK_BAR_CONFIG.chatbot!;
    const nextCfg = {
      ...current,
      enabled: !current.enabled,
    };
    setConfig((prev) => ({ ...prev, chatbot: nextCfg }));
    void saveServerChatbotConfig(nextCfg).then((masked) => {
      setConfig((prev) => ({ ...prev, chatbot: masked }));
    });
  };

  const handleChangeTheme = (themeId: DrinkBarThemeId) => {
    const themeUpdatedAt = Date.now();
    saveStoredTheme(themeId);
    setConfig((prev) => ({
      ...prev,
      themeId,
      themeUpdatedAt,
    }));
    drinkBarAdminBridge.emitAdminAction('SET_THEME', {
      themeId,
      themeUpdatedAt,
    });
  };

  const msg = getMessages(config.language);
  const isJoinGreetingEnabled =
    config.joinGreetingEnabled ?? ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED;
  const activeChatbotConfig = config.chatbot ?? DEFAULT_DRINK_BAR_CONFIG.chatbot!;
  const isChatbotEnabled = Boolean(activeChatbotConfig.enabled);
  const vipCount = liveSnapshot?.vipQueue.length ?? 0;
  const totalQueue = vipCount + (liveSnapshot?.normalQueue.length ?? 0);
  const activeDrink = liveSnapshot?.activeSlots?.[0] ?? liveSnapshot?.activeDrink ?? null;

  let activeSummary = msg.telemetryIdle;
  if (activeDrink) {
    const b1 = formatBrewStepBadge(activeDrink, config.language, msg.readyLabel);
    activeSummary = `${msg.station1Label}: ${activeDrink.user.nickname} · ${getRecipeLabel(activeDrink.recipeId, config.language, true)} (${b1.stepShort} ${b1.pct}%)`;
  }

  return (
    <div className="h-screen w-full overflow-hidden p-0 flex flex-col lg:flex-row gap-0 box-border">
      {/* CỘT TRÁI (Rộng linh hoạt ~68-74%): Điều khiển Host & Auto-Bot Bar */}
      <div className="flex-1 min-w-0 h-auto lg:h-full flex flex-col gap-2 min-h-0 overflow-hidden">
        {/* Compact Brand Header & Live Telemetry */}
        <header className="shrink-0 px-3.5 py-2 bg-[#FFF7EC] border-b-[2.5px] border-[#3B2820] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-[12px] bg-[#D89B63] border-[2.5px] border-[#3B2820] flex items-center justify-center shrink-0">
                <Coffee className="w-4 h-4 text-[#3B2820]" strokeWidth={2.6} />
              </div>
              <div className="min-w-0">
                <h1 className="font-display font-bold text-base leading-tight text-[#3B2820] truncate">
                  {msg.adminTitle}
                </h1>
                <p className="text-[10px] font-extrabold text-[#7A5F52] truncate">
                  {msg.adminSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (tiktokStatus.status === 'CONNECTED') {
                    drinkBarAdminBridge.disconnectTikTok();
                    return;
                  }
                  const savedPlatform = (typeof window !== 'undefined'
                    ? (localStorage.getItem(DRINK_BAR_STORAGE_KEYS.LAST_PLATFORM) as
                        | 'tiktok'
                        | 'youtube'
                        | 'twitch'
                        | 'nimotv'
                        | 'gateway'
                        | null)
                    : null) || 'tiktok';
                  const targetKey =
                    savedPlatform === 'tiktok'
                      ? DRINK_BAR_STORAGE_KEYS.LAST_TIKTOK_ID
                      : `${DRINK_BAR_STORAGE_KEYS.LAST_TIKTOK_ID}_${savedPlatform}`;
                  const storedId =
                    typeof window !== 'undefined' ? localStorage.getItem(targetKey) : null;
                  const fallback = savedPlatform === 'tiktok' ? DEFAULT_TIKTOK_USERNAME : '';
                  const target = (storedId || fallback).trim();
                  if (target) {
                    void drinkBarAdminBridge.connectPlatform(savedPlatform, target);
                  }
                }}
                disabled={
                  tiktokStatus.status === 'CONNECTING' ||
                  tiktokStatus.status === 'RECONNECTING'
                }
                className={`bar-btn px-2 py-0.5 text-[10px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors disabled:opacity-60 ${
                  tiktokStatus.status === 'CONNECTED'
                    ? 'bg-[#FAD7DC] hover:bg-[#F5C0C8] text-[#8E2536]'
                    : 'bg-[#A6D3A0] hover:bg-[#93C78C] text-[#1D4B28]'
                }`}
              >
                <Zap className="w-3 h-3 shrink-0" />
                <span>
                  {tiktokStatus.status === 'CONNECTED'
                    ? msg.btnDisconnectLive
                    : msg.btnConnectLive}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
              <div
                title={msg.regionLanguageTitle}
                className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded-lg bg-[#F9EFE2] border-2 border-[#3B2820] shrink-0"
              >
                <Globe className="w-3 h-3 text-[#7A5F52] ml-0.5 mr-0.5 shrink-0" />
                {SUPPORTED_LANGUAGES.map((lang) => {
                  const isSelected = config.language === lang;
                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => handleChangeLanguage(lang)}
                      aria-pressed={isSelected}
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-black cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#D89B63] text-[#3B2820]'
                          : 'text-[#7A5F52] hover:text-[#3B2820]'
                      }`}
                    >
                      {msg.regionOptionLabels[lang]}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleToggleChatbot}
                aria-pressed={isChatbotEnabled}
                title={msg.chatbotHeaderTitle}
                className={`bar-btn px-2 py-0.5 text-[10px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                  isChatbotEnabled
                    ? 'bg-[#D9F0F6] hover:bg-[#C3E7F0] text-[#235463]'
                    : 'bg-[#FFFDF9] hover:bg-[#F5E8D8] text-[#7A5F52]'
                }`}
              >
                <Bot className="w-3 h-3 shrink-0" />
                <span>{isChatbotEnabled ? msg.chatbotHeaderOn : msg.chatbotHeaderOff}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleJoinGreeting}
                aria-pressed={isJoinGreetingEnabled}
                title={msg.btnJoinGreetingTitle}
                className={`bar-btn px-2 py-0.5 text-[10px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                  isJoinGreetingEnabled
                    ? 'bg-[#FFE7B3] hover:bg-[#FDD889] text-[#7A4400]'
                    : 'bg-[#FFFDF9] hover:bg-[#F5E8D8] text-[#7A5F52]'
                }`}
              >
                <Hand className="w-3 h-3 shrink-0" />
                <span>
                  {isJoinGreetingEnabled ? msg.btnJoinGreetingOn : msg.btnJoinGreetingOff}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleIdleAutoOrder}
                aria-pressed={Boolean(config.idleAutoOrderEnabled)}
                title={msg.btnIdleAutoOrderTitle}
                className={`bar-btn px-2 py-0.5 text-[10px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                  config.idleAutoOrderEnabled
                    ? 'bg-[#CBEAD2] hover:bg-[#B6E0BF] text-[#245B3A]'
                    : 'bg-[#FFFDF9] hover:bg-[#F5E8D8] text-[#7A5F52]'
                }`}
              >
                {config.idleAutoOrderEnabled ? (
                  <UserCheck className="w-3 h-3 shrink-0" />
                ) : (
                  <UserX className="w-3 h-3 shrink-0" />
                )}
                <span>
                  {config.idleAutoOrderEnabled
                    ? msg.btnIdleAutoOrderOn
                    : msg.btnIdleAutoOrderOff}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleOrdersPaused}
                aria-pressed={Boolean(config.ordersPaused)}
                className={`bar-btn px-2 py-0.5 text-[10px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                  config.ordersPaused
                    ? 'bg-[#CBEAD2] hover:bg-[#B6E0BF] text-[#245B3A]'
                    : 'bg-[#FAD7DC] hover:bg-[#F5C0C8] text-[#8E2536]'
                }`}
              >
                {config.ordersPaused ? (
                  <PlayCircle className="w-3 h-3 shrink-0" />
                ) : (
                  <PauseCircle className="w-3 h-3 shrink-0" />
                )}
                <span>{config.ordersPaused ? msg.btnResumeOrders : msg.btnPauseOrders}</span>
              </button>

              <button
                type="button"
                onClick={handleTogglePreview}
                aria-pressed={isPreviewVisible}
                className={`bar-btn px-2 py-0.5 text-[10px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                  isPreviewVisible
                    ? 'bg-[#D9F0F6] hover:bg-[#C3E7F0] text-[#235463]'
                    : 'bg-[#FFF1C2] hover:bg-[#FCE397] text-[#3B2820]'
                }`}
              >
                {isPreviewVisible ? (
                  <EyeOff className="w-3 h-3 shrink-0" />
                ) : (
                  <Eye className="w-3 h-3 shrink-0" />
                )}
                <span>{isPreviewVisible ? msg.btnHidePreview : msg.btnShowPreview}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-0.5 rounded-lg bg-[#FFFDF9] border-2 border-[#3B2820] text-[11px] font-black inline-flex items-center gap-1 max-w-full">
                <Sparkles className="w-3 h-3 text-[#C5834B] shrink-0" />
                <span className="text-[#7A5F52] shrink-0">{msg.telemetryNow}:</span>
                <span className="truncate">{activeSummary}</span>
              </span>

              <span className="px-2.5 py-0.5 rounded-lg bg-[#CBEAD2] border-2 border-[#3B2820] text-[11px] font-black inline-flex items-center gap-1">
                <Users className="w-3 h-3 text-[#245B3A]" />
                <span>
                  {msg.telemetryQueue}: {totalQueue}
                </span>
                {vipCount > 0 && (
                  <span className="text-[#8A5200] font-black">(VIP {vipCount})</span>
                )}
              </span>

              <span className="px-2.5 py-0.5 rounded-lg bg-[#FFF1C2] border-2 border-[#3B2820] text-[11px] font-black inline-flex items-center gap-1">
                <Crown className="w-3 h-3 text-[#B57400]" />
                <span>
                  {msg.telemetryDone}: {liveSnapshot?.todayDoneCount ?? 0}
                </span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => drinkBarAdminBridge.emitAdminAction('COMPLETE_NOW')}
                className="bar-btn bg-[#CBEAD2] hover:bg-[#B6E0BF] px-2 py-0.5 text-[10px] font-black text-[#3B2820] inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3 h-3 shrink-0 text-[#245B3A]" />
                <span>{msg.btnCompleteNow}</span>
              </button>

              <button
                type="button"
                onClick={() => drinkBarAdminBridge.emitAdminAction('ADD_TOPPING')}
                className="bar-btn bg-[#FFF1C2] hover:bg-[#FCE397] px-2 py-0.5 text-[10px] font-black text-[#3B2820] inline-flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3 shrink-0 text-[#B57400]" />
                <span>{msg.btnAddTopping}</span>
              </button>

              <button
                type="button"
                onClick={() => drinkBarAdminBridge.emitAdminAction('NEXT_CUSTOMER')}
                className="bar-btn bg-[#FDE0C6] hover:bg-[#FBD1AA] px-2 py-0.5 text-[10px] font-black text-[#3B2820] inline-flex items-center gap-1 cursor-pointer"
              >
                <SkipForward className="w-3 h-3 shrink-0 text-[#9A4E1A]" />
                <span>{msg.btnNextCustomer}</span>
              </button>

              <button
                type="button"
                onClick={() => drinkBarAdminBridge.emitAdminAction('CLEAR_SHELF')}
                className="bar-btn bg-[#F5E7D6] hover:bg-[#EAD6BE] px-2 py-0.5 text-[10px] font-black text-[#3B2820] inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3 shrink-0 text-[#7A5F52]" />
                <span>{msg.btnClearShelf}</span>
              </button>

              <button
                type="button"
                onClick={() => drinkBarAdminBridge.emitAdminAction('RESET_DEFAULT')}
                className="bar-btn bg-[#FAD7DC] hover:bg-[#F5C0C8] px-2 py-0.5 text-[10px] font-black text-[#8E2536] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3 shrink-0 text-[#8E2536]" />
                <span>{msg.btnResetDefault}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Control Panel Tab Switcher (kept strictly outside Live Preview 720x1280) */}
        <div
          role="tablist"
          aria-label="Tab Bảng Điều Khiển"
          className="shrink-0 mx-2 flex items-center gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeControlTab === 'main'}
            onClick={() => setActiveControlTab('main')}
            className={`bar-btn px-3 py-1.5 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer ${
              activeControlTab === 'main' ? CONTROL_PANEL_TAB_ACTIVE_CLASS : CONTROL_PANEL_TAB_IDLE_CLASS
            }`}
          >
            <Coffee className="w-3.5 h-3.5 shrink-0" />
            <span>Điều Khiển Chính</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeControlTab === 'chatbot'}
            onClick={() => setActiveControlTab('chatbot')}
            className={`bar-btn px-3 py-1.5 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer ${
              activeControlTab === 'chatbot' ? CONTROL_PANEL_TAB_ACTIVE_CLASS : CONTROL_PANEL_TAB_IDLE_CLASS
            }`}
          >
            <Bot className="w-3.5 h-3.5 shrink-0" />
            <span>{msg.chatbotTabLabel}</span>
            <span
              className={`w-2 h-2 rounded-full ${
                isChatbotEnabled ? 'bg-[#3FA34D]' : 'bg-[#B8A398]'
              }`}
            />
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeControlTab === 'poseTuner'}
            onClick={() => setActiveControlTab('poseTuner')}
            className={`bar-btn px-3 py-1.5 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer ${
              activeControlTab === 'poseTuner' ? CONTROL_PANEL_TAB_ACTIVE_CLASS : CONTROL_PANEL_TAB_IDLE_CLASS
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>Chỉnh Dáng Tay</span>
          </button>
        </div>

        {/* Scrollable Controls Stack */}
        <div className="flex-1 min-h-0 overflow-y-auto bar-scroll px-2 space-y-2.5 pb-2">
          {activeControlTab === 'poseTuner' && (
            <ManualPoseTuner language={config.language} />
          )}

          {activeControlTab === 'chatbot' && (
            <ChatbotPanel
              language={config.language}
              chatbotConfig={activeChatbotConfig}
              recentReplies={liveSnapshot?.recentChatbotReplies ?? []}
              onChangeChatbotConfig={(nextChatbot) =>
                setConfig((prev) => ({ ...prev, chatbot: nextChatbot }))
              }
            />
          )}

          {activeControlTab === 'main' && (
            <>
              <ThemeSwitcherCard
                activeThemeId={config.themeId ?? DEFAULT_DRINK_BAR_THEME_ID}
                language={config.language}
                onSelectTheme={handleChangeTheme}
              />

              <CharacterSkinControls language={config.language} />

              <AutoBotBarPanel
                language={config.language}
                inventory={liveSnapshot?.inventory ?? null}
                unlimitedInventory={config.unlimitedInventory}
                ordersPaused={Boolean(config.ordersPaused)}
                isBotEnabled={isBotEnabled}
                pace={botPace}
                onToggleBot={handleToggleBot}
                onChangePace={handleChangePace}
              />

              <ManualVoicePanel
                language={config.language}
                ttsEnabled={config.ttsEnabled}
              />

              <TtsVoicePanel language={config.language} ttsEnabled={config.ttsEnabled} />

              <LiveControlsPanel
                config={config}
                inventory={liveSnapshot?.inventory ?? null}
                tiktokStatus={tiktokStatus}
                onChangeLanguage={handleChangeLanguage}
                onChangeBrewDuration={handleChangeBrewDuration}
                onChangeMaxOrdersPerUser={handleChangeMaxOrdersPerUser}
                onChangeDefaultCapacity={handleChangeDefaultCapacity}
                onToggleAutoRestock={handleToggleAutoRestock}
                onToggleUnlimitedInventory={handleToggleUnlimitedInventory}
                onToggleSfx={handleToggleSfx}
                onToggleMusic={handleToggleMusic}
                onToggleBgm={handleToggleBgm}
                onToggleTts={handleToggleTts}
                onChangeMasterVolume={handleChangeMasterVolume}
                onChangeGiftOverlaySfxVolume={handleChangeGiftOverlaySfxVolume}
                onToggleMicMode={handleToggleMicMode}
                onToggleSafeZone={handleToggleSafeZone}
                onToggleVipLeaderboard={handleToggleVipLeaderboard}
                onToggleSpeechBannerDonateOnly={handleToggleSpeechBannerDonateOnly}
              />
            </>
          )}
        </div>
      </div>

      {/* CỘT PHẢI (Mở rộng tối ưu khung 9:16): Chỉ mount & render khi bật Hiện Preview */}
      {isPreviewVisible && (
        <div className="w-full lg:w-[420px] xl:w-[480px] 2xl:w-[540px] shrink-0 h-[640px] lg:h-full flex flex-col min-h-0 overflow-hidden">
          <LivePreviewPanel config={config} onTogglePreview={handleTogglePreview} />
        </div>
      )}
    </div>
  );
};

export default App;
