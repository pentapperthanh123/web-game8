import type { CharacterId, SkinChoice } from './characterCatalog';
import type {
  AutoBotPace,
  BaristaExpression,
  MishapKind,
  DanceStyle,
  IceLevel,
  Language,
  RecipeId,
  RushBanterKind,
  SugarLevel,
  TikTokConnectionState,
  ToppingId,
} from './types';
import { composeDialogue, DIALOGUE_INTENT } from '@dialogue/dialogueComposer';
import { sanitizeDisplayName } from '@tts-safety/ttsSafetyFilter';
import { getBaristaPhrases } from './baristaVoice';
import { buildSisterGreetingVariants } from './chatGreeting';
import { getRecipeLabel, isColdOnlyRecipe, RECIPE_MAP } from './recipes';
import { getToppingLabel, PEARL_TOPPINGS } from './toppings';
import type { WindowTimeMode } from './windowTimePhase';

export interface DrinkBarMessages {
  brandTitle: string;
  doneBadge: string;
  queueBadge: string;
  vipBadge: string;
  topOneBadge: string;
  signatureTag: string;
  shelfTitle: string;
  shelfEmpty: string;
  menuCardTitle: string;
  menuTypePrefix: string;
  giftCardTitle: string;
  ctaOrderTitle: string;
  ctaOrderChatHint: string;
  ctaOrderCustomizeHint: string;
  ctaDonateTitle: string;
  ctaDanceRowLabel: string;
  ctaDanceSmall?: string;
  ctaDanceMedium?: string;
  ctaDanceLarge?: string;
  ctaToppingTitle: string;
  ctaToppingUnlockHint: string;
  ctaToppingUnlockSubHint: string;
  ctaOwnerTitle: string;
  ctaOwnerActivePerks: string;
  toppingFollowHintSpeech: string;
  /** Locked viewer asked for toppings: {name} = nickname, {toppings} = topping names. */
  toppingFollowAddHint: string;
  toppingFollowWelcomeSpeech: string;
  bulletinUnlockToast: string;
  regularGuestBadge: string;
  /** Label under a VIP (gift donor) guest in the queue, like the regular guest badge. */
  vipGuestBadge: string;
  btnTestJoin: string;
  btnTestFollowerJoin: string;
  btnTestFollow: string;
  btnTestShare: string;
  btnUnlockToppings: string;
  queueCardTitle: string;
  nowLabel: string;
  waitingIdle: string;
  queueEmptyHint: string;
  /** Empty-lobby card: small tag + one guide line (open / orders paused). */
  lobbyIdleBadge: string;
  lobbyIdleHint: string;
  lobbySyntaxOrderLead: string;
  lobbySyntaxOrderExample: string;
  lobbySyntaxOrderEn: string;
  lobbySyntaxToppingLead: string;
  lobbySyntaxToppingExample: string;
  lobbySyntaxToppingEn: string;
  lobbyCompactReminder: string;
  ordersPausedLobbyBadge: string;
  ordersPausedLobbyHint: string;
  counterOrderBadge: string;
  counterOrderText: string;
  nextUpLabel: string;
  safeZoneLabel: string;
  thanksPrefix: string;
  flavorUpdatedPrefix: string;
  maxSwitchesReachedSpeech: string;
  maxModifiersReachedSpeech: string;
  readyLabel: string;
  sugarLess: string;
  sugarSweet: string;
  iceExtra: string;
  iceLess: string;
  iceNone: string;
  iceNormal: string;
  orderMenuLabel: string;
  categoryAllLabel: string;
  icePickerLabel: string;
  testChatTitle: string;
  testChatNamePlaceholder: string;
  testChatTextPlaceholder: string;
  btnSendTestChat: string;
  btnRandomViewer: string;
  donateDanceTitle: string;
  soldOutBadge: string;
  soldOutSpeech: string;
  station1Label: string;
  station2Label: string;
  stationIdleLabel: string;
  // 5-phase brew labels + step test buttons
  stepJumpTitle: string;
  btnStep1: string;
  btnStep2: string;
  btnStep3: string;
  btnStep4: string;
  btnStep5: string;
  // Inventory & Restock Admin strings
  inventoryTitle: string;
  btnRestockAll: string;
  btnPlusMl: string;
  autoRestockLabel: string;
  unlimitedInventoryLabel: string;
  unlimitedBadge: string;
  defaultCapacityLabel: string;
  // Admin UI strings
  adminTitle: string;
  adminSubtitle: string;
  autoBotTitle: string;
  autoBotSubtitle: string;
  autoBotOn: string;
  autoBotOff: string;
  paceLabel: string;
  paceSlow: string;
  paceNormal: string;
  paceFast: string;
  quickTestTitle: string;
  btnAddOrder: string;
  btnGift1: string;
  btnGift2: string;
  btnGift3: string;
  btnGift4: string;
  btnTestDance: string;
  liveControlsTitle: string;
  languageLabel: string;
  themeSwitcherTitle: string;
  themeSwitcherHint: string;
  brewDurationLabel: string;
  maxOrdersPerUserLabel: string;
  maxOrdersPerUserHint: string;
  cupsPerUserUnit: string;
  unlimitedCupsPerUserLabel: string;
  quickActionsLabel: string;
  btnCompleteNow: string;
  btnAddTopping: string;
  btnNextCustomer: string;
  btnClearShelf: string;
  btnResetDefault: string;
  btnTestSleep: string;
  btnTestFatigue: string;
  btnTestTurbo: string;
  btnTestLikes100: string;
  btnTestLikes500: string;
  btnTestOrderStorm: string;
  btnTestExpression: string;
  expressionNames: Readonly<Record<BaristaExpression, string>>;
  mishapSectionTitle: string;
  mishapRateLabel: string;
  mishapStormLabel: string;
  mishapRandomOption: string;
  btnTestMishap: string;
  mishapTestGuestName: string;
  frogMascotSectionTitle: string;
  frogMascotToggle: string;
  frogMascotOn: string;
  frogMascotOff: string;
  btnTestFrogShake: string;
  btnTestFrogFrantic: string;
  btnTestFrogCheer: string;
  /** Admin "Character & Skin" card (never shown on the live view). */
  characterPanelTitle: string;
  characterPanelHint: string;
  characterModelLabel: string;
  characterSkinLabel: string;
  characterDebugSkeleton: string;
  characterDebugOn: string;
  characterDebugOff: string;
  characterDisplayNames: Readonly<Record<CharacterId, string>>;
  skinDisplayNames: Readonly<Record<SkinChoice, string>>;
  /** Admin: window sky time-of-day test (theme card). */
  windowTimeLabel: string;
  windowTimeModes: Readonly<Record<WindowTimeMode, string>>;
  weatherControlLabel: string;
  weatherModes: Readonly<Record<'auto' | 'clear' | 'sunset' | 'rain' | 'cozy_night', string>>;
  windowNatureLabel: string;
  windowNatureTriggers: Readonly<Record<'birds' | 'wind' | 'shower', string>>;
  mishapNames: Readonly<Record<MishapKind, string>>;
  /** Fun tag shown under the finished cup. */
  mishapTags: Readonly<Record<MishapKind, string>>;
  btnPauseOrders: string;
  btnResumeOrders: string;
  btnIdleAutoOrderOn: string;
  btnIdleAutoOrderOff: string;
  btnIdleAutoOrderTitle: string;
  btnJoinGreetingOn: string;
  btnJoinGreetingOff: string;
  btnJoinGreetingTitle: string;
  ordersPausedBadge: string;
  ordersPausedIdleShort: string;
  ordersPausedQueueEmptyHint: string;
  counterOrderPausedBadge: string;
  counterOrderPausedText: string;
  ordersPausedSpeech: string;
  ordersResumedSpeech: string;
  audioLabel: string;
  sfxLabel: string;
  sfxMusicLabel: string;
  bgmLabel: string;
  voiceTtsLabel: string;
  voiceToggleOnLabel: string;
  voiceToggleOffLabel: string;
  voiceToggleTitle: string;
  danceNameHeart: string;
  danceNameWave: string;
  danceNameHype: string;
  danceNameSuper: string;
  danceNameHayHay: string;
  danceNameLangLa: string;
  /** Guide board row of a dance started by a free chat keyword (screen readers / tooltip). */
  danceChatRowHint: string;
  /** Speech bubble when a viewer's chat keyword starts a free dance ({name}, {dance}). */
  chatKeywordDanceSpeech: string;
  /** Admin preview buttons for "Ảo thuật Ninja" at a test tempo. */
  btnNinjaTempoPreview: string;
  danceNameMeoMeo: string;
  danceNameRuaTay: string;
  danceNameChatThit: string;
  danceNameTinhTang: string;
  danceNameCuoiNgua: string;
  danceNameApt: string;
  /** How the voice reads the APT dance name: the letters one by one, not the word "apt". */
  danceNameAptSpoken: string;
  /** Big-gift show banners (see GIFT_SPECTACLE_LADDER). */
  spectacleGoldenHour: string;
  spectacleShopParty: string;
  spectacleHonoraryOwner: string;
  spectacleStarNight: string;
  spectacleLegend: string;
  /** Shop sign while an honorary owner is named; `{name}` is the donor. */
  honoraryBrandTitle: string;
  /** Shop sign while a full Owner (100+ coins) holds the throne; `{name}` is the donor. */
  ownerBrandTitle: string;
  /** Right board slide 2 tier copy for Honorary Owner / Owner progression. */
  ownerRoleHonorary: string;
  /** Guide board tier chip: how long the perk / role lasts, `{mins}` minutes (short: "15p"). */
  ownerTierDurationLabel: string;
  ownerRoleFull: string;
  treatFreeToppingTitle: string;
  treatThemeSwitchTitle: string;
  treatGiftPeach: string;
  treatGiftRosa: string;
  treatActiveFreeToppingLabel: string;
  treatActiveThemeSwitchLabel: string;
  ownerGiftDoughnut: string;
  ownerGiftLittleCrown: string;
  ownerGiftHandHearts: string;
  ownerPerksSummary: string;
  ownerActiveCrownLabel: string;
  ownerOutbidHint: string;
  /** Admin test buttons for the gift reward ladder (R1..R9, see GIFT_REWARD_LADDER). */
  giftLadderTitle: string;
  /** `{rank}` rung number, `{gift}` anchor gift, `{coins}` coin price. */
  btnGiftRung: string;
  /** Combo test: `{count}` Roses in one combo. */
  btnGiftRoseCombo: string;
  /** Sting preview buttons. */
  stingerPreviewTitle: string;
  btnClearHonoraryOwner: string;
  /** Shout bubble of the APT. hand-stack dance. */
  danceAptShout: string;
  /** Chant word popping out of the fist in the Hây Hây dance. */
  danceHayShout: string;
  ttsIdlePhrases: readonly string[];
  masterVolumeLabel: string;
  btnTestAudio: string;
  btnEnableAudioStage: string;
  /** Gift alert card: "<name> đã tặng <gift>". */
  giftAlertSentLabel: string;
  giftAlertFallbackGiftName: string;
  giftAlertComboLabel: string;
  /** Ribbon when a gift starts a dance; {dance} = dance name. */
  giftDanceRibbon: string;
  /** Bubble next to the barista; {name} = donor. */
  giftThanksBubble: string;
  giftOverlaySfxVolumeLabel: string;
  giftOverlayTestTitle: string;
  giftOverlayTestCombo: string;
  giftOverlayTestCrowd: string;
  giftOverlayTestHint: string;
  audioStatusActive: string;
  audioStatusLocked: string;
  micModeLabel: string;
  micModeHint: string;
  vipBoardLabel: string;
  vipBoardHint: string;
  speechDonateOnlyLabel: string;
  speechDonateOnlyHint: string;
  vipBoardTitle: string;
  vipBoardWaiting: string;
  vipBoardFallbackName: string;
  likeMilestoneDance1Speech: string;
  likeMilestoneDance2Speech: string;
  safeZoneToggleLabel: string;
  tiktokConnectTitle: string;
  tiktokPlaceholder: string;
  btnCheckConfig: string;
  btnCheckingConfig: string;
  btnConnect: string;
  btnConnectingLive: string;
  btnDisconnect: string;
  roomIdLabel: string;
  roomIdPending: string;
  roomIdOffline: string;
  streamerOwnerLabel: string;
  viewerCountLabel: string;
  viewerOfflineText: string;
  liveTitleLabel: string;
  liveTitleFallback: string;
  liveTitleOffline: string;
  checkStatusLive: string;
  checkStatusOffline: string;
  checkStatusNotFound: string;
  checkStatusBlocked: string;
  checkStatusError: string;
  stageUrlLabel: string;
  btnCopyUrl: string;
  btnCopied: string;
  btnOpenStage: string;
  previewHeaderTitle: string;
  btnShowPreview: string;
  btnHidePreview: string;
  mirrorLiveBadge: string;
  telemetryNow: string;
  telemetryIdle: string;
  telemetryQueue: string;
  telemetryDone: string;
  statusConnected: string;
  statusConnecting: string;
  statusReconnecting: string;
  statusError: string;
  statusDisconnected: string;
  connectErrorMissingId: string;
  connectErrorServer: string;
  manualTtsTitle: string;
  manualTtsSubtitle: string;
  manualTtsPlaceholder: string;
  btnSpeakNow: string;
  manualTtsShowBubbleLabel: string;
  manualTtsPresetsLabel: string;
  manualTtsRecentLabel: string;
  manualTtsMutedWarning: string;
}

const EN_MESSAGES: DrinkBarMessages = {
  brandTitle: 'DRINK BAR',
  doneBadge: 'DONE',
  queueBadge: 'Queue',
  vipBadge: 'VIP',
  topOneBadge: 'TOP 1',
  signatureTag: 'Signature',
  shelfTitle: 'RECENT DRINKS',
  shelfEmpty: 'Fresh drinks appear here',
  menuCardTitle: 'DRINK MENU',
  menuTypePrefix: 'type',
  giftCardTitle: 'BAR SPECIALS',
  ctaOrderTitle: 'MENU',
  ctaOrderChatHint: 'Comment a drink:',
  ctaOrderCustomizeHint: 'less ice · less sugar · no ice',
  ctaDonateTitle: 'SHOWTIME',
  ctaDanceRowLabel: 'Dance {dance}',
  ctaDanceSmall: 'VIP + Cupid',
  ctaDanceMedium: 'VIP + Groove Wave',
  ctaDanceLarge: 'Top 1 + Party Hype',
  ctaToppingTitle: '+ TOPPING',
  ctaToppingUnlockHint: '🧋 Type: drink + topping',
  ctaToppingUnlockSubHint: 'Gõ: tên món + tên topping',
  ctaOwnerTitle: 'OWNER',
  ctaOwnerActivePerks: '🎁 Free Topping · +25% Speed',
  toppingFollowHintSpeech: '💡 Regular Guests enjoy full extra toppings! (Khách Quen thêm full topping)',
  toppingFollowAddHint: '💡 {name}, Regular Guests get {toppings} free! (Khách Quen có thêm {toppings})',
  toppingFollowWelcomeSpeech: '🎉 Welcome Regular Guest! Full Topping unlocked!',
  bulletinUnlockToast: '🎉 Chào mừng Khách Quen {name}! Full Topping unlocked!',
  regularGuestBadge: 'Regular Guest',
  vipGuestBadge: 'VIP',
  btnTestJoin: '+ Join',
  btnTestFollowerJoin: '+ Regular Join',
  btnTestFollow: 'Sim Follow',
  btnTestShare: 'Sim Share',
  btnUnlockToppings: 'Unlock Toppings',
  queueCardTitle: 'ORDER QUEUE',
  nowLabel: 'NOW',
  waitingIdle: 'Type a drink keyword!',
  queueEmptyHint: 'Type matcha / tradao / cafe...',
  lobbyIdleBadge: 'LOBBY IS OPEN',
  lobbyIdleHint: 'Type a drink name in chat to join the queue!',
  lobbySyntaxOrderLead: 'Type a drink in chat to order',
  lobbySyntaxOrderExample: '(e.g. peach tea, avocado)',
  lobbySyntaxOrderEn: 'Gõ tên món vào chat để đặt (vd: trà đào, sinh tố bơ)',
  lobbySyntaxToppingLead: 'Toppings: type drink + topping',
  lobbySyntaxToppingExample: '(e.g. milk tea boba)',
  lobbySyntaxToppingEn: 'Thêm topping: gõ tên món + topping (vd: trà sữa trân châu)',
  lobbyCompactReminder: '💬 Type drink name in chat / Gõ tên món để đặt',
  ordersPausedLobbyBadge: 'ORDERS PAUSED',
  ordersPausedLobbyHint: 'Finishing the last cups before we wrap up the live!',
  counterOrderBadge: 'ORDER',
  counterOrderText: 'Type drink name (matcha, peach tea, cafe...) to queue',
  nextUpLabel: 'NEXT UP',
  safeZoneLabel: 'TikTok LIVE Chat Safe Zone (960–1080)',
  thanksPrefix: 'Thanks',
  flavorUpdatedPrefix: 'Switched:',
  maxSwitchesReachedSpeech: 'Drink locked! No more switches 🙏',
  maxModifiersReachedSpeech: 'Recipe locked! No more changes 🙏',
  readyLabel: 'READY!',
  sugarLess: 'Less sugar',
  sugarSweet: 'Extra sweet',
  iceExtra: 'Extra ice',
  iceLess: 'Less ice',
  iceNone: 'No ice',
  iceNormal: 'Normal ice',
  orderMenuLabel: 'Click to Order Specific Drink',
  categoryAllLabel: 'All',
  icePickerLabel: 'Ice',
  testChatTitle: 'Test Viewer Comment & Order Commands',
  testChatNamePlaceholder: 'Viewer name...',
  testChatTextPlaceholder: 'Type comment (e.g. tradao it da, matcha it duong)...',
  btnSendTestChat: 'Send Comment',
  btnRandomViewer: 'Random Name',
  donateDanceTitle: 'Barista Dance Showcase (Admin Control)',
  soldOutBadge: 'Sold Out',
  soldOutSpeech: 'Sold out! Pick another!',
  station1Label: 'NV1',
  station2Label: '',
  stationIdleLabel: 'Ready',
  stepJumpTitle: 'TEST 5 BREW PHASES (0% → 100%)',
  btnStep1: 'P1 (12%)',
  btnStep2: 'P2 (34%)',
  btnStep3: 'P3 (58%)',
  btnStep4: 'P4 (82%)',
  btnStep5: 'P5 (95%)',
  inventoryTitle: 'Drink Inventory (ml)',
  btnRestockAll: 'Refill All Menu',
  btnPlusMl: '+500ml',
  autoRestockLabel: 'Auto Restock (45s)',
  unlimitedInventoryLabel: '∞ Unlimited',
  unlimitedBadge: '∞ Unlimited',
  defaultCapacityLabel: 'Default Tank (ml)',
  adminTitle: 'Drink Bar — Host Console',
  adminSubtitle: 'TikTok LIVE Interactive · 720×1080 @ 30 FPS',
  autoBotTitle: 'Auto-Bot Bar',
  autoBotSubtitle: 'Auto menu keywords & TikTok Dance gifts',
  autoBotOn: 'Running',
  autoBotOff: 'Paused',
  paceLabel: 'Pace',
  paceSlow: 'Slow',
  paceNormal: 'Normal',
  paceFast: 'Fast',
  quickTestTitle: 'Quick Test Triggers',
  btnAddOrder: '+1 Order (Menu)',
  btnGift1: 'Gift 1★ (VIP + Topping)',
  btnGift2: 'Gift 2★ (VIP + Glow)',
  btnGift3: 'Gift 3★ (Signature)',
  btnGift4: 'Gift 4★ (Super Idol)',
  btnTestDance: 'Test TikTok Dance',
  liveControlsTitle: 'Live Bar Controls',
  languageLabel: 'Stage Language',
  themeSwitcherTitle: 'Choose Concept (Theme)',
  themeSwitcherHint: 'Updates stage & preview live without interrupting orders or dance',
  brewDurationLabel: 'Standard Brew Time',
  maxOrdersPerUserLabel: 'Max Cups / Viewer in Queue',
  maxOrdersPerUserHint: 'How many cups 1 viewer can queue at the same time',
  cupsPerUserUnit: 'cup',
  unlimitedCupsPerUserLabel: '∞ Unlimited',
  quickActionsLabel: 'Quick Actions',
  btnCompleteNow: 'Complete Now',
  btnAddTopping: 'Add Topping',
  btnNextCustomer: 'Next Customer',
  btnClearShelf: 'Clear Shelf',
  btnResetDefault: 'Reset Empty Lobby',
  btnTestSleep: 'Test Sleep',
  btnTestFatigue: 'Test Fatigue',
  btnTestTurbo: 'Test Turbo',
  btnTestLikes100: '+100 Hearts',
  btnTestLikes500: '+500 Hearts',
  btnTestOrderStorm: 'Test Order Storm (+6 orders)',
  btnTestExpression: 'Test Expression',
  expressionNames: {
    normal: 'Normal',
    focused: 'Focused',
    shaking: 'Shaking',
    happy: 'Happy',
    panicked: 'Panicked',
    dizzy: 'Dizzy',
    exhausted: 'Exhausted',
  },
  mishapSectionTitle: 'Funny Mishaps',
  mishapRateLabel: 'Mishap rate',
  mishapStormLabel: 'Order storm',
  mishapRandomOption: 'Random',
  btnTestMishap: 'Test Mishap',
  mishapTestGuestName: 'Test Guest',
  frogMascotSectionTitle: 'Sunflower Frog Mascot',
  frogMascotToggle: '🐸 Show the Shaking Frog mascot (right corner)',
  frogMascotOn: 'On',
  frogMascotOff: 'Off',
  btnTestFrogShake: '📳 Test Frog Shake',
  btnTestFrogFrantic: '🌀 Test Frog Frenzy',
  btnTestFrogCheer: '🎉 Test Frog Gift Cheer',
  characterPanelTitle: 'Character & Outfit',
  characterPanelHint: 'Changes the barista on the stage. These tools stay in the Admin and never show on the live view.',
  characterModelLabel: 'Character',
  characterSkinLabel: 'Outfit skin',
  characterDebugSkeleton: '🦴 Debug skeleton',
  characterDebugOn: 'On',
  characterDebugOff: 'Off',
  characterDisplayNames: {
    classicBarista: 'Classic Barista',
    chibiGirlBarista: 'Chibi Girl Barista',
  },
  skinDisplayNames: {
    auto: 'Follow theme',
    defaultBarista: 'Default',
    noel: 'Christmas',
    tet: 'Lunar New Year',
    ninja: 'Ninja',
  },
  windowTimeLabel: '🌤️ Window sky',
  windowTimeModes: {
    auto: 'Auto (clock)',
    dawn: '🌅 Dawn',
    day: '☀️ Day',
    sunset: '🌇 Sunset',
    night: '🌙 Night',
  },
  weatherControlLabel: '🌦️ Weather',
  weatherModes: {
    auto: 'Auto cycle',
    clear: '☀️ Clear',
    sunset: '🌇 Sunset',
    rain: '🌧️ Rain ASMR',
    cozy_night: '🌌 Cozy Night',
  },
  windowNatureLabel: '🕊️ Window FX',
  windowNatureTriggers: {
    birds: '🕊️ Birds',
    wind: '🍃 Wind Gust',
    shower: '🌦️ Passing Shower',
  },
  mishapNames: {
    forgot_topping: 'Forgot topping',
    wrong_ice: 'Ice by mistake',
    too_much_sugar: 'Too much sugar',
    shaker_overflow: 'Shaker overflow',
    dropped_ice: 'Dropped ice',
    bonus_topping: 'Bonus topping',
    power_flicker: 'Power flicker',
    foam_volcano: 'Foam volcano',
    spoon_drop: 'Dropped spoon',
  },
  mishapTags: {
    forgot_topping: 'Forgot topping -> Double scoop',
    wrong_ice: 'Almost iced (Scooped out)',
    too_much_sugar: 'Extra sweet (Oops)',
    shaker_overflow: 'Foam overload',
    dropped_ice: 'Dropped 1 ice cube',
    bonus_topping: 'On the house',
    power_flicker: 'Quick blackout (Phone torch!)',
    foam_volcano: 'Bubble foam eruption',
    spoon_drop: 'Clinking spoon drop',
  },
  btnPauseOrders: 'Stop New Orders (End Live)',
  btnResumeOrders: 'Orders Paused · Resume',
  btnIdleAutoOrderOn: 'Idle Guest: ON',
  btnIdleAutoOrderOff: 'Idle Guest: OFF',
  btnIdleAutoOrderTitle: 'Auto-spawn 1 virtual guest order after 10–15s when the bar is empty',
  btnJoinGreetingOn: 'Join Greet: ON',
  btnJoinGreetingOff: 'Join Greet: OFF',
  btnJoinGreetingTitle: 'Greet newly joined viewers (<= 15 viewers, <= 1 waiting) & returning Regular Guests (<= 30 viewers, <= 2 waiting) when TTS is idle',
  ordersPausedBadge: 'Last Orders Closed',
  ordersPausedIdleShort: 'Orders closed · Finishing up before ending live!',
  ordersPausedQueueEmptyHint: 'New orders paused',
  counterOrderPausedBadge: 'PAUSED',
  counterOrderPausedText: 'Orders closed! Finishing remaining cups before ending live',
  ordersPausedSpeech: 'Orders paused! Finishing remaining cups 🙏',
  ordersResumedSpeech: 'Ready to take orders again! 🎉',
  audioLabel: 'Chill SFX & Voice',
  sfxLabel: 'Bar ASMR',
  sfxMusicLabel: 'Dance Music',
  bgmLabel: 'Cafe BGM',
  voiceTtsLabel: 'AI Voice',
  voiceToggleOnLabel: 'Voice',
  voiceToggleOffLabel: 'Muted',
  voiceToggleTitle: 'Toggle AI Voice Announcements',
  danceNameHeart: 'Cupid',
  danceNameWave: 'Groove Wave',
  danceNameHype: 'Party Hype',
  danceNameSuper: 'Idol',
  danceNameHayHay: 'Hey Hey Hey',
  danceNameLangLa: 'Lang La',
  danceChatRowHint: 'Comment "{keyword}" to start {dance}',
  chatKeywordDanceSpeech: '💨 {name} summoned {dance}!',
  btnNinjaTempoPreview: 'Test Ninja {speed}x',
  danceNameMeoMeo: 'Kitty Meow',
  danceNameRuaTay: 'Hand Wash',
  danceNameChatThit: 'Chopping',
  danceNameTinhTang: 'Tinh Tang',
  danceNameCuoiNgua: 'Gangnam Style',
  danceNameApt: 'APT',
  danceNameAptSpoken: 'A P T',
  spectacleGoldenHour: 'GOLDEN HOUR',
  spectacleShopParty: 'SHOP PARTY',
  spectacleHonoraryOwner: 'HONORARY OWNER',
  spectacleStarNight: 'STAR NIGHT',
  spectacleLegend: 'LEGEND',
  honoraryBrandTitle: "{name}'S CAFÉ",
  ownerBrandTitle: 'OWNER: {name}',
  ownerRoleHonorary: 'Honorary Owner',
  ownerTierDurationLabel: '{mins}m',
  ownerRoleFull: 'Shop Owner',
  treatFreeToppingTitle: 'Treat Free Topping',
  treatThemeSwitchTitle: 'Switch Shop Theme',
  treatGiftPeach: 'Peach',
  treatGiftRosa: 'Rosa',
  treatActiveFreeToppingLabel: 'Free Topping: {name}',
  treatActiveThemeSwitchLabel: 'Theme by {name}',
  ownerGiftDoughnut: 'Doughnut',
  ownerGiftLittleCrown: 'Little Crown',
  ownerGiftHandHearts: 'Hand Hearts',
  ownerPerksSummary: 'Shop Sign · +25% Speed · Star Dance',
  ownerActiveCrownLabel: 'Now: {name}',
  ownerOutbidHint: 'Send a bigger gift to take over!',
  giftLadderTitle: 'Gift ladder test (combo coins)',
  btnGiftRung: 'R{rank} {gift} ({coins})',
  btnGiftRoseCombo: 'Rose x{count} combo',
  stingerPreviewTitle: 'Gift sting preview',
  btnClearHonoraryOwner: 'Clear honorary owner',
  danceAptShout: 'FUNK!',
  danceHayShout: 'YEAH!',
  ttsIdlePhrases: getBaristaPhrases('EN', 'idle'),
  masterVolumeLabel: 'Master Volume',
  btnTestAudio: 'Test Audio',
  btnEnableAudioStage: 'Click to Enable Sound',
  giftAlertSentLabel: 'sent',
  giftAlertFallbackGiftName: 'a gift',
  giftAlertComboLabel: 'COMBO',
  giftDanceRibbon: '{dance}',
  giftThanksBubble: 'Thank you {name} for the gift!',
  giftOverlaySfxVolumeLabel: 'Gift FX volume',
  giftOverlayTestTitle: 'Gift FX test',
  giftOverlayTestCombo: 'Combo x12',
  giftOverlayTestCrowd: '3 donors',
  giftOverlayTestHint: 'Shift+1…6 gift · Shift+7 combo · Shift+8 donors',
  audioStatusActive: 'Audio Ready',
  audioStatusLocked: 'Click anywhere for Audio',
  micModeLabel: 'micMode',
  micModeHint: 'Ducks SFX while Host speaks',
  vipBoardLabel: 'VIP Board',
  vipBoardHint: 'Show the VIP board (it only appears once someone sends a gift)',
  speechDonateOnlyLabel: 'Donate Banner',
  speechDonateOnlyHint: 'Hide status/banter banners and show donate thank-you banners only',
  vipBoardTitle: 'VIP GUESTS',
  vipBoardWaiting: 'Waiting…',
  vipBoardFallbackName: 'VIP Guest',
  likeMilestoneDance1Speech: '✨ Party energy up! Thank you all!',
  likeMilestoneDance2Speech: '🎉 Full party vibe! Dance time with Bắp Daily!',
  safeZoneToggleLabel: 'Stage Safe-Zone Guide',
  tiktokConnectTitle: 'TikTok LIVE Connect (server/)',
  tiktokPlaceholder: '@username or TikTok Live link...',
  btnCheckConfig: 'Check Room ID',
  btnCheckingConfig: 'Checking...',
  btnConnect: 'Connect LIVE',
  btnConnectingLive: 'Finding LIVE...',
  btnDisconnect: 'Disconnect',
  roomIdLabel: 'Room ID',
  roomIdPending: 'Resolving...',
  roomIdOffline: 'None (Offline)',
  streamerOwnerLabel: 'Channel',
  viewerCountLabel: 'Viewers',
  viewerOfflineText: '0 (Offline)',
  liveTitleLabel: 'Live Title',
  liveTitleFallback: 'Untitled stream',
  liveTitleOffline: 'Not streaming',
  checkStatusLive: 'LIVE STREAMING',
  checkStatusOffline: 'OFFLINE (NOT LIVE)',
  checkStatusNotFound: 'USER NOT FOUND',
  checkStatusBlocked: 'TIKTOK WAF / IP BLOCKED',
  checkStatusError: 'API CONNECT ERROR',
  stageUrlLabel: 'OBS / Studio URL',
  btnCopyUrl: 'Copy',
  btnCopied: 'Copied',
  btnOpenStage: 'Open',
  previewHeaderTitle: 'Live Preview (9:16)',
  btnShowPreview: 'Show Preview',
  btnHidePreview: 'Hide Preview',
  mirrorLiveBadge: 'Mirror Live',
  telemetryNow: 'Brewing',
  telemetryIdle: 'Bar Ready',
  telemetryQueue: 'Queue',
  telemetryDone: 'Done',
  statusConnected: 'Connected',
  statusConnecting: 'Connecting...',
  statusReconnecting: 'Waiting for LIVE...',
  statusError: 'Error',
  statusDisconnected: 'Offline',
  connectErrorMissingId: 'Please enter a TikTok @username or Room ID.',
  connectErrorServer: 'Cannot reach Core server (port 4000). Run pnpm dev:server first.',
  manualTtsTitle: 'Manual Host Voice (Quick Reply)',
  manualTtsSubtitle: 'Type or tap a preset to greet or reply via AI voice on Live',
  manualTtsPlaceholder: 'Type a greeting or reply... (Enter to speak)',
  btnSpeakNow: 'Speak',
  manualTtsShowBubbleLabel: 'Show speech bubble',
  manualTtsPresetsLabel: 'Quick replies',
  manualTtsRecentLabel: 'Recent',
  manualTtsMutedWarning: 'AI Voice is muted in Live Controls',
};

const VI_MESSAGES: DrinkBarMessages = {
  brandTitle: 'QUẦY PHA CHẾ',
  doneBadge: 'ĐÃ LÀM',
  queueBadge: 'Hàng chờ',
  vipBadge: 'VIP',
  topOneBadge: 'TOP 1',
  signatureTag: 'Ly Signature',
  shelfTitle: 'KỆ LY VỪA XONG',
  shelfEmpty: 'Ly hoàn thiện sẽ lên kệ tại đây',
  menuCardTitle: 'MENU THỨC UỐNG',
  menuTypePrefix: 'gõ',
  giftCardTitle: 'ĐẶC QUYỀN QUÁN',
  ctaOrderTitle: 'MENU',
  ctaOrderChatHint: 'Gõ tên món vào chat:',
  ctaOrderCustomizeHint: 'ít đá · ít đường · không đá',
  ctaDonateTitle: 'TIẾT MỤC',
  ctaDanceRowLabel: 'Nhảy {dance}',
  ctaDanceSmall: 'VIP + Nhảy Cupid',
  ctaDanceMedium: 'VIP + Nhảy Sóng Tay',
  ctaDanceLarge: 'Top 1 + Quẩy Nhiệt',
  ctaToppingTitle: '+ TOPPING',
  ctaToppingUnlockHint: '🧋 Gõ: tên món + tên topping',
  ctaToppingUnlockSubHint: 'Type: drink + topping',
  ctaOwnerTitle: 'CHỦ QUÁN',
  ctaOwnerActivePerks: '🎁 Free Topping · +25% Tốc',
  toppingFollowHintSpeech: '💡 Khách Quen được thêm full topping miễn phí nha!',
  toppingFollowAddHint: '💡 {name} ơi, Khách Quen được thêm {toppings} miễn phí nha!',
  toppingFollowWelcomeSpeech: '🎉 Chào mừng Khách Quen! Full Topping unlocked!',
  bulletinUnlockToast: '🎉 Chào mừng Khách Quen {name}! Full Topping unlocked!',
  regularGuestBadge: 'Khách Quen',
  vipGuestBadge: 'VIP',
  btnTestJoin: '+ Khách vào',
  btnTestFollowerJoin: '+ Khách Quen vào',
  btnTestFollow: 'Sim Follow',
  btnTestShare: 'Sim Share',
  btnUnlockToppings: 'Mở Khóa Topping',
  queueCardTitle: 'HÀNG CHỜ PHA',
  nowLabel: 'NOW',
  waitingIdle: 'Gõ tên món trên Menu!',
  queueEmptyHint: 'Gõ matcha / trà đào / cà phê...',
  lobbyIdleBadge: 'SẢNH CHỜ ĐANG MỞ',
  lobbyIdleHint: 'Gõ tên món vào chat để xếp hàng nha!',
  lobbySyntaxOrderLead: 'Gõ tên món vào chat để đặt',
  lobbySyntaxOrderExample: '(vd: trà đào, sinh tố bơ)',
  lobbySyntaxOrderEn: 'Type a drink in chat to order (e.g. peach tea, avocado)',
  lobbySyntaxToppingLead: 'Thêm topping: gõ tên món + topping',
  lobbySyntaxToppingExample: '(vd: trà sữa trân châu)',
  lobbySyntaxToppingEn: 'Toppings: type drink + topping (e.g. milk tea boba)',
  lobbyCompactReminder: '💬 Gõ tên món để đặt / Type drink name in chat',
  ordersPausedLobbyBadge: 'QUÁN NGƯNG ORDER',
  ordersPausedLobbyHint: 'Làm nốt ly đang chờ rồi nghỉ live nha cả nhà!',
  counterOrderBadge: 'GỌI MÓN',
  counterOrderText: 'Gõ tên món (matcha, trà đào, cafe...) để xếp hàng',
  nextUpLabel: 'TIẾP THEO',
  safeZoneLabel: 'Vùng an toàn Chat TikTok LIVE (960–1080)',
  thanksPrefix: 'Cảm ơn',
  flavorUpdatedPrefix: 'Đổi món:',
  maxSwitchesReachedSpeech: 'Đã khóa món! Không đổi nữa nha 🙏',
  maxModifiersReachedSpeech: 'Đã khóa vị! Không chỉnh nữa nha 🙏',
  readyLabel: 'XONG RỒI!',
  sugarLess: 'Ít đường',
  sugarSweet: 'Thêm ngọt',
  iceExtra: 'Nhiều đá',
  iceLess: 'Ít đá',
  iceNone: 'Không đá',
  iceNormal: 'Đá vừa',
  orderMenuLabel: 'Chọn nước cần Order (1 click)',
  categoryAllLabel: 'Tất cả',
  icePickerLabel: 'Mức đá',
  testChatTitle: 'Test Bình Luận Khán Giả (Thử Cú Pháp Chat)',
  testChatNamePlaceholder: 'Tên người xem...',
  testChatTextPlaceholder: 'Nhập comment (VD: cho e order 1 matcha, 1 cà phê, 1 cf cà phê)...',
  btnSendTestChat: 'Gửi Comment',
  btnRandomViewer: 'Đổi tên',
  donateDanceTitle: 'Biểu Diễn Nhảy Quầy Bar',
  soldOutBadge: 'Hết hàng',
  soldOutSpeech: 'Tạm hết món này nha!',
  station1Label: 'NV1',
  station2Label: '',
  stationIdleLabel: 'Sẵn sàng',
  stepJumpTitle: 'THỬ NHANH 5 PHA PHA CHẾ (0% → 100%)',
  btnStep1: 'P1 (12%)',
  btnStep2: 'P2 (34%)',
  btnStep3: 'P3 (58%)',
  btnStep4: 'P4 (82%)',
  btnStep5: 'P5 (95%)',
  inventoryTitle: 'Tồn Kho Nguyên Liệu (ml)',
  btnRestockAll: 'Nạp đầy toàn bộ Menu',
  btnPlusMl: '+500ml',
  autoRestockLabel: 'Tự nấu mẻ mới (45s)',
  unlimitedInventoryLabel: '∞ Không giới hạn',
  unlimitedBadge: '∞ Không giới hạn',
  defaultCapacityLabel: 'Dung tích chuẩn',
  adminTitle: 'Drink Bar — Bảng Điều Khiển',
  adminSubtitle: 'Tương tác TikTok LIVE · 720×1080 @ 30 FPS',
  autoBotTitle: 'Auto-Bot Bar',
  autoBotSubtitle: 'Tự gõ từ khóa Menu & gọi điệu nhảy TikTok',
  autoBotOn: 'Đang chạy',
  autoBotOff: 'Đang tắt',
  paceLabel: 'Nhịp độ',
  paceSlow: 'Slow',
  paceNormal: 'Normal',
  paceFast: 'Fast',
  quickTestTitle: 'Nút Test Nhanh',
  btnAddOrder: '+1 Order (Menu)',
  btnGift1: 'Gift 1★ (VIP + Topping)',
  btnGift2: 'Gift 2★ (VIP + Glow)',
  btnGift3: 'Gift 3★ (Signature)',
  btnGift4: 'Gift 4★ (Super Idol)',
  btnTestDance: 'Test NV Nhảy TikTok',
  liveControlsTitle: 'Điều Khiển Trực Tiếp',
  languageLabel: 'Ngôn ngữ sân khấu',
  themeSwitcherTitle: 'Chọn Concept (Theme)',
  themeSwitcherHint: 'Đổi giao diện tức thì, không gián đoạn đơn pha chế & tiết mục nhảy',
  brewDurationLabel: 'Thời lượng chuẩn mỗi ly',
  maxOrdersPerUserLabel: 'Số ly tối đa / 1 người cùng lúc',
  maxOrdersPerUserHint: 'Cho phép 1 khán giả đặt liên tiếp nhiều ly vào hàng chờ',
  cupsPerUserUnit: 'ly',
  unlimitedCupsPerUserLabel: '∞ Không giới hạn',
  quickActionsLabel: 'Thao tác nhanh',
  btnCompleteNow: 'Complete Now',
  btnAddTopping: 'Add Topping',
  btnNextCustomer: 'Next Customer',
  btnClearShelf: 'Clear Shelf',
  btnResetDefault: 'Reset Trống Khách',
  btnTestSleep: 'Test Ngủ gật',
  btnTestFatigue: 'Test Mệt xỉu',
  btnTestTurbo: 'Test Turbo',
  btnTestLikes100: '+100 Tim',
  btnTestLikes500: '+500 Tim',
  btnTestOrderStorm: 'Test Bão Đơn (+6 đơn)',
  btnTestExpression: 'Test Biểu Cảm',
  expressionNames: {
    normal: 'Bình thường',
    focused: 'Tập trung',
    shaking: 'Lắc bình',
    happy: 'Vui vẻ',
    panicked: 'Hoảng hốt',
    dizzy: 'Chóng mặt',
    exhausted: 'Mệt xỉu',
  },
  mishapSectionTitle: 'Cơ chế Pha Lỗi',
  mishapRateLabel: 'Tỷ lệ pha lỗi',
  mishapStormLabel: 'Bão đơn',
  mishapRandomOption: 'Ngẫu nhiên',
  btnTestMishap: 'Test Pha Lỗi',
  mishapTestGuestName: 'Khách Test',
  frogMascotSectionTitle: 'Linh vật Ếch Hoa Hướng Dương',
  frogMascotToggle: '🐸 Hiện linh vật Ếch Lắc Nước (Góc phải)',
  frogMascotOn: 'Bật',
  frogMascotOff: 'Tắt',
  btnTestFrogShake: '📳 Test Ếch Lắc',
  btnTestFrogFrantic: '🌀 Test Ếch Hoảng Loạn',
  btnTestFrogCheer: '🎉 Test Ếch Cổ Vũ Quà',
  characterPanelTitle: 'Nhân vật & Trang phục',
  characterPanelHint: 'Đổi barista trên sân khấu. Các công cụ này chỉ nằm ở Bảng Điều Khiển, không hiện trên khung live.',
  characterModelLabel: 'Mẫu nhân vật',
  characterSkinLabel: 'Skin trang phục',
  characterDebugSkeleton: '🦴 Debug Skeleton',
  characterDebugOn: 'Bật',
  characterDebugOff: 'Tắt',
  characterDisplayNames: {
    classicBarista: 'Classic Barista',
    chibiGirlBarista: 'Chibi Girl Barista',
  },
  skinDisplayNames: {
    auto: 'Theo Concept',
    defaultBarista: 'Mặc định',
    noel: 'Noel',
    tet: 'Tết',
    ninja: 'Ninja',
  },
  windowTimeLabel: '🌤️ Bầu trời cửa sổ',
  windowTimeModes: {
    auto: 'Tự động (theo giờ)',
    dawn: '🌅 Bình minh',
    day: '☀️ Ban ngày',
    sunset: '🌇 Hoàng hôn',
    night: '🌙 Đêm',
  },
  weatherControlLabel: '🌦️ Thời tiết',
  weatherModes: {
    auto: 'Tự động xoay',
    clear: '☀️ Nắng trong',
    sunset: '🌇 Hoàng hôn',
    rain: '🌧️ Mưa ASMR',
    cozy_night: '🌌 Đêm sao',
  },
  windowNatureLabel: '🕊️ Ngoài cửa sổ',
  windowNatureTriggers: {
    birds: '🕊️ Chim bay',
    wind: '🍃 Gió thổi',
    shower: '🌦️ Mưa rào',
  },
  mishapNames: {
    forgot_topping: 'Quên bỏ topping',
    wrong_ice: 'Bỏ nhầm đá',
    too_much_sugar: 'Rót quá đường',
    shaker_overflow: 'Lắc trào bọt',
    dropped_ice: 'Rơi viên đá',
    bonus_topping: 'Múc nhầm thêm topping',
    power_flicker: 'Cúp điện 3 giây',
    foam_volcano: 'Núi bọt phun trào',
    spoon_drop: 'Rớt muỗng leng keng',
  },
  mishapTags: {
    forgot_topping: 'Quên topping -> Bù x2',
    wrong_ice: 'Suýt nhầm đá (Đã vớt)',
    too_much_sugar: 'Ngọt sâu răng (Lỡ tay)',
    shaker_overflow: 'Bọt tràn bờ đê',
    dropped_ice: 'Rớt 1 cục đá',
    bonus_topping: 'Quán lỡ tay tặng thêm',
    power_flicker: 'Cúp điện -> Bật đèn pin pha tiếp',
    foam_volcano: 'Núi bọt bông khổng lồ',
    spoon_drop: 'Rớt muỗng -> Đổi muỗng mới',
  },
  btnPauseOrders: 'Ngưng nhận đơn (Nghỉ Live)',
  btnResumeOrders: 'Đang ngưng đơn · Mở lại',
  btnIdleAutoOrderOn: 'Khách ảo: BẬT',
  btnIdleAutoOrderOff: 'Khách ảo: TẮT',
  btnIdleAutoOrderTitle: 'Tự gọi 1 món khi quầy trống hẳn 10–15 giây (tôn trọng nút Ngưng đơn)',
  btnJoinGreetingOn: 'Chào khách: BẬT',
  btnJoinGreetingOff: 'Chào khách: TẮT',
  btnJoinGreetingTitle: 'Tự chào khách mới (<= 15 mắt, <= 1 đơn chờ) & Khách Quen quay lại (<= 30 mắt, <= 2 đơn chờ) khi giọng rảnh',
  ordersPausedBadge: 'Ngưng nhận đơn',
  ordersPausedIdleShort: 'Đang ngưng nhận đơn · Chờ nghỉ live!',
  ordersPausedQueueEmptyHint: 'Đã khóa order mới',
  counterOrderPausedBadge: 'NGƯNG ĐƠN',
  counterOrderPausedText: 'Quán ngưng nhận đơn mới — làm nốt ly đang chờ rồi nghỉ live!',
  ordersPausedSpeech: 'Ngưng order nha cả nhà! 🙏',
  ordersResumedSpeech: 'Đã sẵn sàng nhận đơn! 🎉',
  audioLabel: 'Âm thanh & Giọng Host',
  sfxLabel: 'Âm ASMR',
  sfxMusicLabel: 'Nhạc nhảy',
  bgmLabel: 'Nhạc quán',
  voiceTtsLabel: 'Giọng đọc',
  voiceToggleOnLabel: 'Giọng',
  voiceToggleOffLabel: 'Tắt giọng',
  voiceToggleTitle: 'Bật / Tắt giọng đọc Chị Google',
  danceNameHeart: 'Cupid',
  danceNameWave: 'Sóng Tay',
  danceNameHype: 'Quẩy Nhiệt',
  danceNameSuper: 'Idol',
  danceNameHayHay: 'Hey Hey Hey',
  danceNameLangLa: 'Làng Lá',
  danceChatRowHint: 'Bình luận "{keyword}" để xem {dance}',
  chatKeywordDanceSpeech: '💨 {name} gọi {dance}!',
  btnNinjaTempoPreview: 'Thử Ninja {speed}x',
  danceNameMeoMeo: 'Mèo Meo',
  danceNameRuaTay: 'Rửa Tay',
  danceNameChatThit: 'Chặt Thịt',
  danceNameTinhTang: 'Tình Tang',
  danceNameCuoiNgua: 'Gangnam Style',
  danceNameApt: 'APT',
  danceNameAptSpoken: 'Ây Pi Ti',
  spectacleGoldenHour: 'GIỜ VÀNG',
  spectacleShopParty: 'TIỆC CẢ QUÁN',
  spectacleHonoraryOwner: 'CHỦ QUÁN DANH DỰ',
  spectacleStarNight: 'ĐÊM NGÀN SAO',
  spectacleLegend: 'HUYỀN THOẠI',
  honoraryBrandTitle: 'QUÁN CỦA {name}',
  ownerBrandTitle: 'CHỦ QUÁN · {name}',
  ownerRoleHonorary: 'Chủ Quán Danh Dự',
  ownerTierDurationLabel: '{mins}p',
  ownerRoleFull: 'Chủ Quán',
  treatFreeToppingTitle: 'Khao Topping Quán',
  treatThemeSwitchTitle: 'Đổi Theme Quán',
  treatGiftPeach: 'Quả Đào',
  treatGiftRosa: 'Hoa Rosa',
  treatActiveFreeToppingLabel: 'Khao Topping: {name}',
  treatActiveThemeSwitchLabel: 'Đổi Theme: {name}',
  ownerGiftDoughnut: 'Bánh Donut',
  ownerGiftLittleCrown: 'Vương Miện Nhỏ',
  ownerGiftHandHearts: 'Tim Bằng Tay',
  ownerPerksSummary: 'Đổi Biển Quán · Pha +25% · Ngôi Sao',
  ownerActiveCrownLabel: 'Đang giữ: {name}',
  ownerOutbidHint: 'Tặng quà lớn hơn để soán ngôi!',
  giftLadderTitle: 'Test thang quà (tổng xu combo)',
  btnGiftRung: 'R{rank} {gift} ({coins} xu)',
  btnGiftRoseCombo: 'Combo {count} Hoa hồng',
  stingerPreviewTitle: 'Nghe thử nhạc nấc quà',
  btnClearHonoraryOwner: 'Tắt chủ quán danh dự',
  danceAptShout: 'FUNK!',
  danceHayShout: 'YEAH!',
  ttsIdlePhrases: getBaristaPhrases('VI', 'idle'),
  masterVolumeLabel: 'Âm lượng tổng',
  btnTestAudio: 'Thử âm thanh',
  btnEnableAudioStage: 'Chạm để bật âm thanh',
  giftAlertSentLabel: 'đã tặng',
  giftAlertFallbackGiftName: 'quà',
  giftAlertComboLabel: 'COMBO',
  giftDanceRibbon: '{dance}',
  giftThanksBubble: 'Cảm ơn {name} đã tặng quà!',
  giftOverlaySfxVolumeLabel: 'Âm lượng hiệu ứng quà',
  giftOverlayTestTitle: 'Thử hiệu ứng quà',
  giftOverlayTestCombo: 'Combo x12',
  giftOverlayTestCrowd: '3 người tặng',
  giftOverlayTestHint: 'Shift+1…6 từng quà · Shift+7 combo · Shift+8 nhiều người',
  audioStatusActive: 'Âm thanh Sẵn sàng',
  audioStatusLocked: 'Chạm để kích hoạt loa',
  micModeLabel: 'micMode',
  micModeHint: 'Giảm âm lượng SFX khi Host nói',
  vipBoardLabel: 'Bảng VIP',
  vipBoardHint: 'Hiện bảng Khách hàng VIP (chỉ hiện khi đã có Khách VIP)',
  speechDonateOnlyLabel: 'Chỉ hiện Donate',
  speechDonateOnlyHint: 'Ẩn các bảng thông báo phụ, chỉ hiện bảng cảm ơn donate',
  vipBoardTitle: 'KHÁCH HÀNG VIP',
  vipBoardWaiting: 'Đang chờ…',
  vipBoardFallbackName: 'Khách VIP',
  likeMilestoneDance1Speech: '✨ Không khí quá cháy! Cảm ơn cả nhà!',
  likeMilestoneDance2Speech: '🎉 Quẩy hết mình cùng Bắp Daily nha cả nhà!',
  safeZoneToggleLabel: 'Vạch vùng chat trên Stage',
  tiktokConnectTitle: 'Kết nối TikTok LIVE (server/)',
  tiktokPlaceholder: '@username hoặc link LIVE TikTok...',
  btnCheckConfig: 'Kiểm Tra & Lấy Room ID',
  btnCheckingConfig: 'Đang kiểm tra...',
  btnConnect: 'Kết nối LIVE',
  btnConnectingLive: 'Đang dò LIVE...',
  btnDisconnect: 'Ngắt',
  roomIdLabel: 'Room ID',
  roomIdPending: 'Đang tìm...',
  roomIdOffline: 'Chưa có (Chưa Live)',
  streamerOwnerLabel: 'Chủ Kênh',
  viewerCountLabel: 'Người Xem',
  viewerOfflineText: '0 (Ngoại Tuyến)',
  liveTitleLabel: 'Tiêu Đề',
  liveTitleFallback: 'Không có tiêu đề',
  liveTitleOffline: 'Chưa phát trực tiếp',
  checkStatusLive: 'ĐANG PHÁT TRỰC TIẾP',
  checkStatusOffline: 'NGOẠI TUYẾN (CHƯA LIVE)',
  checkStatusNotFound: 'KHÔNG TÌM THẤY USER',
  checkStatusBlocked: 'TIKTOK CHẶN WAF / IP',
  checkStatusError: 'LỖI KẾT NỐI API',
  stageUrlLabel: 'URL TikTok Studio',
  btnCopyUrl: 'Copy',
  btnCopied: 'Đã copy',
  btnOpenStage: 'Mở',
  previewHeaderTitle: 'Live Preview (9:16)',
  btnShowPreview: 'Hiện Preview',
  btnHidePreview: 'Ẩn Preview',
  mirrorLiveBadge: 'Mirror Live',
  telemetryNow: 'Đang pha',
  telemetryIdle: 'Quầy sẵn sàng',
  telemetryQueue: 'Hàng chờ',
  telemetryDone: 'Đã làm',
  statusConnected: 'Đã kết nối',
  statusConnecting: 'Đang kết nối...',
  statusReconnecting: 'Đang dò LIVE...',
  statusError: 'Lỗi kết nối',
  statusDisconnected: 'Chưa kết nối',
  connectErrorMissingId: 'Vui lòng nhập TikTok @username hoặc Room ID.',
  connectErrorServer: 'Không gọi được Core server (port 4000). Hãy chạy pnpm dev:server trước.',
  manualTtsTitle: 'Giọng đọc thủ công (Trả lời nhanh)',
  manualTtsSubtitle: 'Gõ câu cần nói hoặc bấm câu mẫu để Chị Google đọc trên Live',
  manualTtsPlaceholder: 'Nhập lời chào hoặc câu trả lời... (Enter để đọc)',
  btnSpeakNow: 'Đọc ngay',
  manualTtsShowBubbleLabel: 'Hiện bóng thoại Bartender',
  manualTtsPresetsLabel: 'Câu trả lời nhanh',
  manualTtsRecentLabel: 'Vừa đọc gần đây',
  manualTtsMutedWarning: 'Giọng đọc đang tắt ở mục điều khiển âm thanh',
};

const DICTIONARY: Record<Language, DrinkBarMessages> = {
  EN: EN_MESSAGES,
  VI: VI_MESSAGES,
};

export function getMessages(language: Language): DrinkBarMessages {
  return DICTIONARY[language];
}

export function getPaceLabel(pace: AutoBotPace, language: Language): string {
  const msg = getMessages(language);
  const paceMap: Record<AutoBotPace, string> = {
    SLOW: msg.paceSlow,
    NORMAL: msg.paceNormal,
    FAST: msg.paceFast,
  };
  return paceMap[pace];
}

export function getConnectionStatusLabel(
  status: TikTokConnectionState,
  language: Language
): string {
  const msg = getMessages(language);
  const statusMap: Record<TikTokConnectionState, string> = {
    CONNECTED: msg.statusConnected,
    CONNECTING: msg.statusConnecting,
    RECONNECTING: msg.statusReconnecting,
    ERROR: msg.statusError,
    DISCONNECTED: msg.statusDisconnected,
  };
  return statusMap[status];
}

export function formatShortThanks(
  nickname: string,
  language: Language,
  maxChars: number
): string {
  const prefix = getMessages(language).thanksPrefix;
  const trimmedName = nickname.trim() || 'VIP';
  const raw = `${prefix} ${trimmedName}! ✨`;
  if (raw.length <= maxChars) {
    return raw;
  }
  const availableForName = Math.max(3, maxChars - prefix.length - 5);
  const shortName = trimmedName.slice(0, availableForName).trim();
  return `${prefix} ${shortName}! ✨`;
}

export function getDanceDisplayName(style: DanceStyle, language: Language): string {
  const msg = getMessages(language);
  const nameMap: Record<DanceStyle, string> = {
    heart_sway: msg.danceNameHeart,
    groove_wave: msg.danceNameWave,
    party_hype: msg.danceNameHype,
    super_spin: msg.danceNameSuper,
    hay_hay: msg.danceNameHayHay,
    lang_la: msg.danceNameLangLa,
    meo_meo: msg.danceNameMeoMeo,
    rua_tay: msg.danceNameRuaTay,
    chat_thit: msg.danceNameChatThit,
    tinh_tang: msg.danceNameTinhTang,
    cuoi_ngua: msg.danceNameCuoiNgua,
    apt: msg.danceNameApt,
  };
  return nameMap[style];
}

/** Dance name as the voice reads it: same as the display name unless the name needs spelling out. */
export function getDanceSpokenName(style: DanceStyle, language: Language): string {
  if (style === 'apt') return getMessages(language).danceNameAptSpoken;
  return getDanceDisplayName(style, language);
}

/** Speech banner shown when a 500 / 1,000 heart milestone triggers any random dance style. */
export function formatLikeMilestoneDanceSpeech(
  threshold: number,
  style: DanceStyle,
  language: Language
): string {
  const danceName = getDanceDisplayName(style, language);
  const heartsLabel = threshold.toLocaleString(language === 'EN' ? 'en-US' : 'vi-VN');
  if (language === 'EN') {
    return `🎉 ${heartsLabel} hearts! ${danceName} dance for everyone!`;
  }
  return `🎉 Đạt ${heartsLabel} Tim! Tặng cả nhà ${danceName}!`;
}

/** Bubble for a dance a viewer started with a free chat keyword; a long nickname is shortened to fit. */
export function formatChatKeywordDanceSpeech(
  nickname: string,
  style: DanceStyle,
  language: Language,
  maxChars: number
): string {
  const template = getMessages(language).chatKeywordDanceSpeech.replace('{dance}', getDanceDisplayName(style, language));
  const name = nickname.trim() || 'Ninja';
  const room = Math.max(4, maxChars - (template.length - '{name}'.length));
  const shortName = name.length > room ? `${name.slice(0, room - 1)}…` : name;
  return template.replace('{name}', shortName);
}

const lastVariantIndexBySlot = new Map<string, number>();

function pickRandomVariant(variants: readonly string[]): string {
  return variants[Math.floor(Math.random() * variants.length)];
}

function pickNonRepeatingVariant(variants: readonly string[], slotKey: string): string {
  if (variants.length <= 1) {
    return variants[0] ?? '';
  }
  const prevIdx = lastVariantIndexBySlot.get(slotKey) ?? -1;
  let nextIdx = Math.floor(Math.random() * variants.length);
  if (nextIdx === prevIdx) {
    nextIdx = (nextIdx + 1 + Math.floor(Math.random() * (variants.length - 1))) % variants.length;
  }
  lastVariantIndexBySlot.set(slotKey, nextIdx);
  return variants[nextIdx];
}

/** Choices made per seed (order id), so the prewarmed line and the spoken line stay the same sentence. */
const stableVariantBySeed = new Map<string, number>();
const STABLE_VARIANT_MEMORY = 128;

/**
 * Same sentence every time for one seed (prewarm and speak agree), but a new seed never repeats the sentence
 * picked just before it in the same slot.
 */
function pickStableNonRepeatingVariant(variants: readonly string[], slotKey: string, seedKey?: string): string {
  if (!seedKey) return pickNonRepeatingVariant(variants, slotKey);
  const key = `${slotKey}|${seedKey}`;
  const known = stableVariantBySeed.get(key);
  if (known !== undefined && known < variants.length) return variants[known];
  const picked = pickNonRepeatingVariant(variants, slotKey);
  stableVariantBySeed.set(key, variants.indexOf(picked));
  if (stableVariantBySeed.size > STABLE_VARIANT_MEMORY) {
    const oldestKey = stableVariantBySeed.keys().next().value;
    if (oldestKey !== undefined) stableVariantBySeed.delete(oldestKey);
  }
  return picked;
}

/**
 * Digit runs up to this length are spelled one digit at a time ("user12345" → "user 1 2 3 4 5");
 * longer runs (e.g. "user1312321321312") are dropped because they take seconds to read aloud.
 */
const TTS_MAX_SPELLED_DIGIT_RUN = 5;
const TTS_LONG_DIGIT_RUN_PATTERN = new RegExp(`\\p{N}{${TTS_MAX_SPELLED_DIGIT_RUN + 1},}`, 'gu');
// Separators glued to the digits ("User_9") are swallowed so they are not left dangling
const TTS_DIGIT_RUN_PATTERN = /[._-]*(\p{N}+)[._-]*/gu;

function spellDigitRuns(text: string): string {
  return text.replace(TTS_DIGIT_RUN_PATTERN, (_match, run: string) => ` ${Array.from(run).join(' ')} `);
}

export function sanitizeTtsNickname(nickname: string, language: Language): string {
  const fallback = language === 'EN' ? 'friend' : 'bạn yêu';
  if (!nickname || typeof nickname !== 'string') return fallback;

  // Handle coalesced comma-separated names e.g. "User1, User2"
  if (nickname.includes(',')) {
    const parts = nickname.split(',').map((p) => sanitizeTtsNickname(p.trim(), language));
    const unique: string[] = [];
    for (const part of parts) {
      if (!unique.includes(part)) {
        unique.push(part);
      }
    }
    return unique.join(', ') || fallback;
  }

  // Offensive, off-platform, phone-number or unreadable names are never read aloud (shared
  // TikTok LIVE policy filter); clean ones come back without emoji, at most a few words.
  const safeName = sanitizeDisplayName(nickname, fallback);
  if (safeName === fallback) return fallback;

  const clean = safeName.replace(TTS_LONG_DIGIT_RUN_PATTERN, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return fallback;
  // Spell after truncation so the added spaces never push letters past the length cap
  return spellDigitRuns(clean).replace(/\s+/g, ' ').trim();
}

export function getTtsDonateVariants(
  nickname: string,
  danceStyle: DanceStyle,
  language: Language,
  isManual = false
): string[] {
  const danceName = getDanceSpokenName(danceStyle, language);
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (language === 'EN') {
    if (isManual) {
      return [
        `Cue the music! Starting the cute ${danceName} dance right now!`,
        `Yay! Time to groove with ${danceName} for everyone!`,
      ];
    }
    return [
      `Thank you so much ${cleanName}!`,
      `Aww, thank you ${cleanName}, that made the whole bar smile!`,
      `${cleanName}, thank you for hanging out with us tonight!`,
      `Big thanks ${cleanName}, enjoy your time at the bar!`,
      `Thank you ${cleanName}, you made the counter extra cheerful!`,
      `Hi ${cleanName}, thanks a lot and have a lovely evening!`,
      `Thanks ${cleanName}! So happy you are here with us!`,
      `Thank you ${cleanName}, the whole bar says hello to you!`,
    ];
  }
  if (isManual) {
    return [
      `Lên nhạc nè cả nhà ơi! Bắt đầu điệu nhảy ${danceName} siêu cưng nha!`,
      `Quẩy lên nào! Nhân viên quầy nhảy điệu ${danceName} tặng mấy bạn yêu nè!`,
    ];
  }
  return [
    `Cảm ơn ${cleanName} nhiều lắm nha!`,
    `Ôi cảm ơn ${cleanName} nha, quán vui hẳn lên luôn!`,
    `${cleanName} ơi, cảm ơn bạn đã ghé quán chơi nha!`,
    `Cảm ơn ${cleanName} nè, chúc bạn một buổi tối thật vui!`,
    `Cảm ơn ${cleanName} đã làm quán rộn ràng hẳn lên nha!`,
    `Hello ${cleanName}, quán cảm ơn bạn nhiều lắm luôn!`,
    `Cảm ơn ${cleanName} nha, ngồi chill cùng quán tiếp nhé!`,
    `Cảm ơn ${cleanName} rất nhiều, cả quán gửi lời chào bạn nè!`,
    `${cleanName} ơi, có bạn ghé chơi là quán vui lắm luôn, cảm ơn nha!`,
    `Cảm ơn ${cleanName} nha, uống nước vui vẻ cùng quán nhé!`,
  ];
}

export function formatTtsDonateMessage(
  nickname: string,
  danceStyle: DanceStyle,
  language: Language,
  isManual = false,
  isShortFollowUp = false
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (isShortFollowUp) {
    return language === 'EN'
      ? `Thank you so much ${cleanName} for the gifts!`
      : `Cảm ơn ${cleanName} nhiều lắm luôn nha!`;
  }
  return pickNonRepeatingVariant(
    getTtsDonateVariants(nickname, danceStyle, language, isManual),
    `donate_${isManual ? 'manual' : 'gift'}_${language}`
  );
}

export interface OrderDialogueContext {
  recipeId?: RecipeId;
  sugarLevel?: SugarLevel;
  iceLevel?: IceLevel;
  batchCupsCount?: number;
  isHot?: boolean;
  isSeparateIce?: boolean;
  isExtraBold?: boolean;
  isExtraCreamy?: boolean;
  hasChatSizeRequest?: boolean;
  hasChatToppingRequest?: boolean;
}

const RECIPE_ORDER_BANTER_VI: Partial<Record<RecipeId, readonly string[]>> = {
  coffee_black: [
    'Úi chà, {name} quất ly cà phê đen đậm đặc luôn, tính thức cày deadline xuyên đêm hả ta?',
    'Gu cà phê đen đậm đà phong trần ghê nha {name}, uống là tỉnh táo tức thì luôn!',
  ],
  coffee_milk: [
    'Cà phê sữa thơm nồng ngọt béo cho {name} nè, nạp năng lượng phấn khởi liền nha!',
    'Một ly cà phê sữa chuẩn vị truyền thống cho {name} lên đơn liền tay!',
  ],
  bac_xiu: [
    'Bạc xỉu ba tầng béo ngậy cho {name}, ngọt ngào dễ thương y như bạn vậy á!',
    'Một ly bạc xỉu thơm béo chuẩn vị Sài Gòn cho {name} nè!',
  ],
  coffee_salt: [
    'Cà phê muối béo mặn cuốn lưỡi cho {name} nè, món hot trend uống là dính!',
    'Lớp kem muối béo ngậy kết hợp cà phê thơm lừng cho {name} lên đơn liền nè!',
  ],
  cacao: [
    'Cacao thơm lừng béo ngậy cho {name}, uống một ngụm là thấy hạnh phúc liền!',
    'Một ly cacao ấm lòng ngọt ngào cho {name} đang chuẩn bị đây nha!',
  ],
  coconut_coffee: [
    'Cà phê dừa cốt dừa béo mịn hòa cùng espresso đậm đà cho {name} nè!',
    'Một ly cà phê dừa hai tầng mát lạnh thơm nức mũi cho {name} lên đơn liền nha!',
  ],
  thai_tea: [
    'Trà sữa trân châu dẻo dai cho {name} nè, hôm nay xả calo thả ga cùng quán nha!',
    'Món quốc dân trà sữa lên đơn cho {name}, ngập tràn topping ngọt ngào luôn!',
  ],
  matcha: [
    'Matcha thơm mát chuẩn vị Nhật cho {name} nè, màu xanh tươi mát dịu mắt luôn!',
    'Ly matcha latte xanh mướt nhiều năng lượng cho {name} pha liền đây!',
  ],
  thai_green_tea: [
    'Trà thái xanh thơm lừng béo ngậy cho {name}, giải nhiệt bao phê luôn nha!',
    'Thái xanh đậm vị trà thơm vị sữa cho {name} có ngay có ngay!',
  ],
  thai_red_tea: [
    'Trà sữa thái đỏ cam rực thơm lừng vị trà cho {name} rót ngay từ bình riêng nè!',
    'Ly thái đỏ đậm đà béo ngậy cho {name} lên đơn liền tay nha!',
  ],
  taro_milk_tea: [
    'Trà sữa khoai môn tím lịm tìm sim cho {name}, béo bùi thơm nức mũi nè!',
    'Tín đồ khoai môn {name} chọn chuẩn bài luôn, ly này ngon xỉu lên xỉu xuống!',
  ],
  brown_sugar_milk: [
    'Sữa tươi trân châu đường đen cho {name}, vân đường hổ siêu quyến rũ nè!',
    'Lắc đều trước khi uống nha {name}, trân châu đường đen dẻo quánh luôn á!',
  ],
  strawberry_milk_tea: [
    'Trà sữa dâu tây hồng pastel ngọt dịu cho {name} nè, xinh xỉu luôn!',
    'Một ly trà sữa dâu tây trân châu béo thơm cho {name} lên đơn ngay đây!',
  ],
  peach_tea: [
    'Trà đào cam sả thanh mát cho {name}, giòn ngọt từng miếng đào luôn nha!',
    'Giải nhiệt cấp tốc với ly trà đào thơm phức cho {name} nè!',
  ],
  lime_tea: [
    'Trà chanh hoa đậu biếc chuyển màu ảo diệu cho {name}, vừa đẹp vừa thanh mát!',
    'Chua chua ngọt ngọt mát lạnh cho {name}, tỉnh cả người luôn nha!',
  ],
  strawberry_tea: [
    'Trà dâu tằm chua ngọt dễ thương cho {name}, uống là thấy yêu đời liền!',
    'Sắc đỏ ngọt ngào của trà dâu tằm cho {name} đang pha chế đây nha!',
  ],
  lychee_tea: [
    'Trà vải thơm ngọt thanh mát với trái vải mọng nước cho {name} nè!',
    'Một ly trà vải vàng hồng trong trẻo giải nhiệt cực đã cho {name} nha!',
  ],
  berry_soda: [
    'Soda việt quất sủi bọt mát lạnh bung nóc cho {name}, sảng khoái cực độ!',
    'Ly soda xanh tím long lanh cho {name} nè, đập tan mọi cơn khát luôn!',
  ],
  passion_soda: [
    'Soda chanh dây chua thanh bùng nổ vị giác cho {name}, sướng rơn người luôn!',
    'Hương chanh dây thơm lừng hòa cùng bọt soda mát rượi cho {name} nè!',
  ],
  watermelon_juice: [
    'Nước ép dưa hấu đỏ au ngọt mát cho {name}, giải nhiệt tức thì luôn nha!',
    'Dưa hấu tươi mọng ngọt thanh cho {name}, uống ngụm nào mát lòng ngụm đó!',
  ],
  avocado_smoothie: [
    'Sinh tố bơ Đắk Lắk béo ngậy đặc sánh cho {name}, đẹp da giữ dáng chuẩn chỉnh!',
    'Một ly bơ béo thơm lừng nức mũi cho {name} đang trên cối xay đây nha!',
  ],
  strawberry_smoothie: [
    'Sinh tố dâu đỏ hồng xinh xắn cho {name}, thơm ngọt chua dịu cưng xỉu!',
    'Vitamin hạnh phúc từ dâu tây tươi cho {name} chuẩn bị lên ly nè!',
  ],
  mango_smoothie: [
    'Sinh tố xoài cát thơm lừng ngọt lịm cho {name}, hương vị nhiệt đới bùng nổ!',
    'Vàng óng ánh ngọt mát lành cho {name}, ly sinh tố xoài tới liền đây!',
  ],
  guava_juice: [
    'Nước ép ổi hồng thơm lừng giàu vitamin C cho {name} nè!',
    'Một ly ép ổi hồng tươi mát ngọt thanh cho {name} đang ép ngay đây!',
  ],
};

const RECIPE_ORDER_BANTER_EN: Partial<Record<RecipeId, readonly string[]>> = {
  coffee_black: [
    'Bold black coffee for {name}, ready to conquer the whole day!',
    'Ooh, rich black coffee for {name}! Maximum energy unlocked!',
  ],
  coffee_milk: [
    'Vietnamese iced milk coffee for {name}, classic, creamy and energizing!',
    'Fresh iced milk coffee for {name}, brewing with love!',
  ],
  bac_xiu: [
    'Sweet white coffee for {name}, creamy, layered and delicious!',
    'Layered white coffee for {name}, smooth and sweet!',
  ],
  coffee_salt: [
    'Salted cream coffee for {name}, trendy, savory and addictive!',
    'Rich salted foam coffee for {name}, unforgettable taste!',
  ],
  cacao: [
    'Rich chocolate cacao for {name}, warm and comforting!',
    'Decadent cacao drink for {name}, pure chocolate bliss!',
  ],
  coconut_coffee: [
    'Creamy coconut coffee for {name}, whipped coconut cream and bold espresso!',
    'Layered coconut coffee for {name}, tropical richness in every sip!',
  ],
  thai_tea: [
    'Boba milk tea for {name}, chewy pearls and sweet sips all day!',
    'Classic pearl milk tea for {name}, happiness in a cup!',
  ],
  matcha: [
    'Earthy matcha latte for {name}, calm focus and antioxidant power!',
    'Vibrant green matcha for {name}, zen vibes coming right up!',
  ],
  thai_green_tea: [
    'Thai green tea for {name}, fragrant and refreshing!',
    'Chilled Thai green milk tea for {name}, super aromatic!',
  ],
  thai_red_tea: [
    'Rich orange Thai red milk tea for {name}, freshly poured from the Thai Red urn!',
    'Creamy Thai red tea for {name}, vibrant and fragrant!',
  ],
  taro_milk_tea: [
    'Taro milk tea for {name}, pretty purple and creamy sweet!',
    'Nutty and sweet taro tea for {name}, cozy and delicious!',
  ],
  brown_sugar_milk: [
    'Brown sugar boba milk for {name}, rich caramelized goodness!',
    'Tiger sugar boba milk for {name}, sweet caramel luxury!',
  ],
  strawberry_milk_tea: [
    'Pastel strawberry milk tea for {name}, sweet, creamy and adorable!',
    'Boba strawberry milk tea for {name}, berry bliss in a cup!',
  ],
  peach_tea: [
    'Peach lemongrass tea for {name}, juicy and super refreshing!',
    'Crisp peach tea for {name}, pure summer in a cup!',
  ],
  lime_tea: [
    'Butterfly pea lemon tea for {name}, magical colors and tangy bliss!',
    'Tangy floral iced tea for {name}, eye candy and super thirst-quenching!',
  ],
  strawberry_tea: [
    'Mulberry tea for {name}, sweet, tangy and mood boosting!',
    'Berry infusion tea for {name}, bursting with fresh fruity flavor!',
  ],
  lychee_tea: [
    'Fragrant lychee iced tea for {name}, sweet, floral and super refreshing!',
    'Chilled lychee tea with juicy lychee for {name}, pure summer perfection!',
  ],
  berry_soda: [
    'Sparkling blueberry soda for {name}, fizzy, fruity and icy cold!',
    'Fizzy blueberry soda for {name}, sparkling delight in every sip!',
  ],
  passion_soda: [
    'Passion fruit soda for {name}, tangy tropical sparkle!',
    'Zesty passion fruit soda for {name}, tingling with fizzy energy!',
  ],
  watermelon_juice: [
    'Fresh watermelon juice for {name}, crisp, sweet and thirst quenching!',
    'Chilled watermelon juice for {name}, summer refreshment in a glass!',
  ],
  avocado_smoothie: [
    'Creamy avocado smoothie for {name}, rich, nutritious and velvety smooth!',
    'Fresh avocado blend for {name}, super creamy and healthy!',
  ],
  strawberry_smoothie: [
    'Fresh strawberry smoothie for {name}, pretty in pink and berry sweet!',
    'Luscious strawberry smoothie for {name}, deliciously fruity!',
  ],
  mango_smoothie: [
    'Mango smoothie for {name}, lush tropical sweetness in every sip!',
    'Ripe mango smoothie for {name}, pure tropical sunshine!',
  ],
  guava_juice: [
    'Fresh pink guava juice for {name}, fragrant, sweet and full of vitamin C!',
    'Chilled pink guava juice for {name}, crisp tropical refreshment!',
  ],
};

export function formatTtsOrderMessage(
  nickname: string,
  drinkLabel: string,
  language: Language,
  totalUserCups = 1,
  context?: OrderDialogueContext
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);

  // 1. Returning Regular: 3+ cups (Option B)
  if (totalUserCups >= 3) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Hey ${cleanName}, another ${drinkLabel} order? Drink slowly cutie!`,
        `Yay ${cleanName}, you love drinks today! One more ${drinkLabel}, but pace yourself!`,
        `Whoa ${cleanName}, cup number ${totalUserCups}! Barista loves you, but remember to sip slowly!`,
        `${cleanName} is back again for ${drinkLabel}! Brewing now, take your time enjoying it!`,
      ]);
    }
    return pickRandomVariant([
      `Ủa ${cleanName} lại order ly ${drinkLabel} nữa nè, uống ít thôi nha bạn yêu ơi!`,
      `Lại là ${cleanName} nữa ta ơi! Thêm ly ${drinkLabel} nữa, uống từ từ thôi nha!`,
      `Thương ${cleanName} ghê, mà uống nhiều nước ngọt quá coi chừng tiểu đường á nha!`,
      `Trời ơi ${cleanName} ơi, mê quán tui tới vậy luôn hả? Ly thứ ${totalUserCups} rồi đó, nhớ uống giãn ra nha!`,
      `Khách ruột ${cleanName} quất ly thứ ${totalUserCups} luôn, coi chừng no căng bụng nha bạn iu!`,
    ]);
  }

  // 2. Returning Regular: 2nd cup (Option B)
  if (totalUserCups === 2) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Welcome back ${cleanName}! Second cup of the day, barista VIP pass coming your way!`,
        `Hey ${cleanName}, loved the first cup? Whipping up your second ${drinkLabel} right now!`,
        `Yay ${cleanName}, back for round two with ${drinkLabel}!`,
      ]);
    }
    return pickRandomVariant([
      `Ủa ${cleanName} quay lại nè! Ly thứ 2 là quán sắp trao thẻ khách quen cho bạn rồi á!`,
      `Lại gặp ${cleanName} nè, ly đầu uống hợp miệng lắm đúng hông? Pha tiếp ly ${drinkLabel} liền nha!`,
      `Hello khách ruột ${cleanName}, tiếp tục nạp ly ${drinkLabel} thứ hai nè!`,
    ]);
  }

  // 3. Hot drink banter (Option A & Temperature variants)
  if (context?.isHot) {
    const isColdOnlyDrink = context.recipeId ? isColdOnlyRecipe(context.recipeId) : false;

    if (isColdOnlyDrink) {
      if (language === 'EN') {
        return pickRandomVariant([
          `Haha ${cleanName}, smoothies and sodas don't come hot! Mixing it ice-cold and yummy for you instead!`,
          `Whoa ${cleanName}, hot fruit drink? Serving it nice and chilled so it tastes delicious!`,
        ]);
      }
      return pickRandomVariant([
        `Ủa ${cleanName} ơi, món này mà đòi uống nóng là tính luộc trái cây hả ta? Quán pha mát lạnh thơm ngon cho bạn nha!`,
        `Trời ơi ${cleanName} kêu món này nóng là tui cười xỉu luôn á! Thôi tui làm ly mát lạnh giải khát chuẩn bài cho bạn nghen!`,
      ]);
    }

    if (language === 'EN') {
      return pickRandomVariant([
        `A piping hot cup of ${drinkLabel} for ${cleanName}, warm and comforting for your soul!`,
        `Hot steaming ${drinkLabel} coming right up for ${cleanName}, sip carefully cutie!`,
        `Freshly brewed hot ${drinkLabel} for ${cleanName}, perfect for a cozy moment!`,
      ]);
    }
    return pickRandomVariant([
      `Một ly ${drinkLabel} nóng hổi vừa thổi vừa uống cho ${cleanName} nè, ấm lòng luôn nha!`,
      `Có ngay ly ${drinkLabel} nóng thơm lừng cho ${cleanName}, cẩn thận kẻo phỏng môi nha bạn yêu!`,
      `Trời se se lạnh làm ly ${drinkLabel} nóng cho ${cleanName} là chuẩn bài luôn rồi á!`,
      `Dạ có liền! ${drinkLabel} nóng nghi ngút khói thơm nức mũi cho ${cleanName} đây nha!`,
    ]);
  }

  // 4. Ice-on-the-side / Takeaway banter
  if (context?.isSeparateIce) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Got your ${drinkLabel} with ice on the side for ${cleanName}, perfect for taking home!`,
        `Ice on the side for ${cleanName}! Keep that ${drinkLabel} fresh and full-flavored!`,
      ]);
    }
    return pickRandomVariant([
      `Okila ${cleanName} ơi, quán làm ly ${drinkLabel} đóng gói đá riêng mang về cho bạn nha!`,
      `Có ngay ${drinkLabel} kèm bịch đá riêng xách về tận giường cho ${cleanName} nè, chu đáo số một luôn!`,
      `Chốt đơn ${drinkLabel} đá riêng cho ${cleanName}, tha hồ mang đi xa không sợ loãng vị nha!`,
    ]);
  }

  // 5. Extra Bold / Intense coffee banter
  if (context?.isExtraBold) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Extra bold ${drinkLabel} for ${cleanName}! Double the power to power through your day!`,
        `Rich and intense ${drinkLabel} coming right up for ${cleanName}, maximum energy unlocked!`,
      ]);
    }
    return pickRandomVariant([
      `Úi chà, ${cleanName} quất ly ${drinkLabel} siêu đậm đặc luôn, uống xong là mắt sáng trưng thức tới sáng mai luôn nha!`,
      `Một ly ${drinkLabel} đậm đà x2 năng lượng cho dân chuyên nghiệp ${cleanName} lên sàn liền!`,
      `Gu đậm vị chuẩn bài của ${cleanName} nè, quầy chiết xuất đậm đà từng giọt cho bạn luôn nha!`,
    ]);
  }

  // 6. Extra Creamy / Milky banter
  if (context?.isExtraCreamy) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Extra creamy and sweet ${drinkLabel} for ${cleanName}, pure comfort in every sip!`,
        `Rich milky goodness in your ${drinkLabel} for ${cleanName}, sweet delight coming up!`,
      ]);
    }
    return pickRandomVariant([
      `Một ly ${drinkLabel} béo ngậy ngọt lịm cho ${cleanName} nè, uống một ngụm là ngập tràn hạnh phúc luôn!`,
      `Thêm sữa thêm béo cho người thích ngọt ngào như ${cleanName}, béo ngậy thơm nức mũi luôn nha!`,
    ]);
  }

  // 7. Size request banter (comments & vibes only — no heart/gift solicitation)
  if (context?.hasChatSizeRequest) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Order up for ${cleanName}! A big ${drinkLabel} coming right up in full energy mode!`,
        `Super-sized cravings ${cleanName}? Your ${drinkLabel} is on the way, extra big cup coming up!`,
      ]);
    }
    return pickRandomVariant([
      `Lên đơn ${drinkLabel} cho ${cleanName} nha! Quán dồn toàn lực pha ly thật chất cho bạn liền á!`,
      `Thích ly to hả ${cleanName}? Quán pha ${drinkLabel} liền nè, tăng tốc hết công suất phục vụ bạn luôn nha!`,
    ]);
  }

  // 8. Topping request banter (regular guest roleplay without follow/share CTAs)
  if (context?.hasChatToppingRequest) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Got your ${drinkLabel} for ${cleanName}! Regular guests at the bar always get extra toppings in every cup!`,
        `Craving extra toppings ${cleanName}? Regular guests get free toppings scooped right into their cup!`,
      ]);
    }
    return pickRandomVariant([
      `Nhận đơn ${drinkLabel} của ${cleanName} nè! Khách quen của quán luôn được ưu tiên thêm topping đầy ly nha!`,
      `${cleanName} thèm nhiều topping hả? Khách quen ghé quán là tụi mình múc topping ngập ly cho bạn liền nè!`,
    ]);
  }

  // 3. Time-of-day contextual banter (Option B) - 30% chance for special hours
  const currentHour = new Date().getHours();
  const isLateNight = currentHour >= 22 || currentHour < 5;
  const isEarlyMorning = currentHour >= 5 && currentHour < 9;
  const roll = Math.random();

  if (roll < 0.3) {
    if (isLateNight) {
      if (language === 'EN') {
        return pickRandomVariant([
          `Night owl ${cleanName} burning the midnight oil? Here is your late night ${drinkLabel} boost!`,
          `Late night vibes with ${cleanName}! Brewing your ${drinkLabel} right up!`,
        ]);
      }
      return pickRandomVariant([
        `Cú đêm ${cleanName} nạp năng lượng cày đêm hả ta? Có ngay ly ${drinkLabel} tiếp sức nè!`,
        `Nửa đêm rồi mà ${cleanName} vẫn thức ủng hộ quán, cưng xỉu luôn á! Có ngay ${drinkLabel} nha!`,
      ]);
    }
    if (isEarlyMorning) {
      if (language === 'EN') {
        return pickRandomVariant([
          `Good morning ${cleanName}! Kickstarting your day with a fresh ${drinkLabel}!`,
          `Rise and shine ${cleanName}! Freshly brewed ${drinkLabel} coming right up!`,
        ]);
      }
      return pickRandomVariant([
        `Chào buổi sáng ${cleanName} nha! Khởi động ngày mới với một ly ${drinkLabel} tràn đầy năng lượng nè!`,
        `Mở mắt ra là thấy ${cleanName} ủng hộ quán liền, ấm lòng ghê! Ly ${drinkLabel} tới ngay!`,
      ]);
    }
  }

  // 4. Sugar & Ice customization banter (Option A) - 40% chance if customized
  const sugar = context?.sugarLevel;
  const ice = context?.iceLevel;
  const hasCustomAddon = Boolean((sugar && sugar !== 'NORMAL') || (ice && ice !== 'NORMAL'));

  if (hasCustomAddon && roll < 0.65) {
    if (ice === 'NONE') {
      if (language === 'EN') {
        return `No ice for ${cleanName}! Full rich flavor in every single drop!`;
      }
      return pickRandomVariant([
        `Không đá cho đậm vị nguyên bản luôn, ${cleanName} sành uống ghê ta!`,
        `${cleanName} chọn không đá ấm bụng nha, trọn vẹn từng giọt luôn nè!`,
      ]);
    }
    if (ice === 'EXTRA') {
      if (language === 'EN') {
        return `Extra icy cold for ${cleanName}! Pure refreshment coming right up!`;
      }
      return pickRandomVariant([
        `Thêm nhiều đá mát lạnh tê tái cho ${cleanName} đập tan cái nóng liền nha!`,
        `Nhiều đá lạnh buốt sảng khoái cho ${cleanName} nè, đã khát luôn!`,
      ]);
    }
    if (ice === 'LESS') {
      if (language === 'EN') {
        return `Light ice for ${cleanName}! Smooth, chilled, and full of flavor!`;
      }
      return pickRandomVariant([
        `Ít đá vừa mát vừa đậm vị cho ${cleanName} nè, chuẩn gu luôn nha!`,
        `Quán bỏ ít đá cho ${cleanName} uống đỡ lạnh cổ mà vẫn thơm ngon nha!`,
      ]);
    }
    if (sugar === 'LESS') {
      if (language === 'EN') {
        return `Less sweet for ${cleanName}! Perfectly balanced and waistline friendly!`;
      }
      return pickRandomVariant([
        `${cleanName} uống ít đường giữ dáng nè, ngọt dịu thanh tao quán làm chuẩn luôn nha!`,
        `Ít đường chuẩn vị cho ${cleanName}, vừa ngon vừa không lo tăng cân nè!`,
      ]);
    }
    if (sugar === 'SWEET') {
      if (language === 'EN') {
        return `Extra sweet treat for ${cleanName}! Pure happiness in a cup!`;
      }
      return pickRandomVariant([
        `Thêm ngọt ngào cho người hảo ngọt như ${cleanName} nè, tràn ngập năng lượng tích cực luôn!`,
        `Đậm đà ngọt lịm cho ${cleanName} nha, uống vào là thấy yêu đời liền!`,
      ]);
    }
  }

  // 5. Specific Recipe Banter (Option A)
  if (context?.recipeId) {
    const banterMap = language === 'EN' ? RECIPE_ORDER_BANTER_EN : RECIPE_ORDER_BANTER_VI;
    const variants = banterMap[context.recipeId];
    if (variants && variants.length > 0 && roll < 0.85) {
      const template = pickRandomVariant(variants);
      return template.replace(/\{name\}/g, cleanName);
    }
  }

  // 6. General Friendly Fallback Variants
  if (language === 'EN') {
    return pickRandomVariant([
      `Yay! Got a fresh ${drinkLabel} order for ${cleanName}!`,
      `Ooh, mixing a yummy ${drinkLabel} for ${cleanName} right away!`,
      `Order up for ${cleanName}! One delicious ${drinkLabel} coming right up!`,
      `${cleanName} ordered ${drinkLabel}, barista is on it!`,
    ]);
  }
  const composedOrderLine = composeDialogue(DIALOGUE_INTENT.ORDER_CONFIRM_SINGLE, { name: cleanName, item: drinkLabel });
  if (composedOrderLine) return composedOrderLine;
  return pickRandomVariant([
    `Okila ${cleanName} ơi, có ngay một ly ${drinkLabel} mát rượi nè!`,
    `Chốt đơn cho ${cleanName} nha, đợi xíu mình pha ly ${drinkLabel} ngon xỉu luôn!`,
    `Hello ${cleanName} nè, nhận đơn ${drinkLabel} liền tay cho bạn yêu nha!`,
    `Lên đơn ly ${drinkLabel} siêu xinh cho ${cleanName} rồi á!`,
    `Dạ có liền! Một ly ${drinkLabel} thơm ngon chuẩn bị phục vụ ${cleanName} nè!`,
  ]);
}

/** "trân châu trắng và bánh plan" / "White Pearls and Flan". */
export function formatToppingNameList(toppings: readonly ToppingId[], language: Language): string {
  const names = toppings.map((id) =>
    language === 'EN' ? getToppingLabel(id, language) : getToppingLabel(id, language).toLowerCase()
  );
  return names.join(language === 'EN' ? ' and ' : ' và ');
}

/**
 * Name of a cup as the barista says it, toppings included: "Trà sữa trân châu trắng", "Trà vải thêm trân châu đen",
 * "Trà sữa trân châu thêm bánh plan". A pearl choice on a drink that already has pearls renames its pearls
 * instead of reading as an extra topping. A secret combo / flavour mix name wins as-is.
 */
export function formatDrinkOrderLabel(
  recipeId: RecipeId,
  toppings: readonly ToppingId[] | undefined,
  language: Language,
  secretComboName?: string,
  isHot = false,
  includeHotWord = false
): string {
  if (secretComboName) return secretComboName;
  const effectiveHot = isHot && !isColdOnlyRecipe(recipeId);
  let label = getRecipeLabel(recipeId, language, true, effectiveHot);
  if (effectiveHot && includeHotWord) {
    label = language === 'EN' ? `Hot ${label}` : `${label} nóng`;
  }
  if (!toppings || toppings.length === 0) return label;
  const hasBuiltInPearls = Boolean(RECIPE_MAP[recipeId]?.hasBoba);
  const swapPearl =
    hasBuiltInPearls && !toppings.includes('boba_pearls')
      ? toppings.find((id) => PEARL_TOPPINGS.includes(id))
      : undefined;
  if (swapPearl) {
    const pearlName = getToppingLabel(swapPearl, language);
    if (language === 'EN') {
      label = `${label} with ${pearlName}`;
    } else {
      const lowerPearl = pearlName.toLowerCase();
      label = /trân châu/i.test(label) ? label.replace(/trân châu/i, lowerPearl) : `${label} ${lowerPearl}`;
    }
  }
  // Black pearls the drink already has are not an extra
  const extras = toppings.filter((id) => id !== swapPearl && !(hasBuiltInPearls && id === 'boba_pearls'));
  if (extras.length === 0) return label;
  const connector = language === 'EN' ? (swapPearl ? 'and' : 'with') : 'thêm';
  return `${label} ${connector} ${formatToppingNameList(extras, language)}`;
}

/**
 * Order line that must name the cup with its toppings: some banter lines only greet the viewer, so when the
 * line does not already say the cup label, close it with "Ly Trà vải thêm trân châu đen nha!".
 */
export function ensureTtsMentionsCupLabel(text: string, cupLabel: string, language: Language): string {
  if (!cupLabel || text.toLowerCase().includes(cupLabel.toLowerCase())) return text;
  return language === 'EN' ? `${text} That's ${cupLabel}!` : `${text} Ly ${cupLabel} nha!`;
}

/** Roleplay topping-unlock nudge for a locked viewer who asked for toppings. */
export function formatToppingFollowAddHint(
  lockedToppings: readonly ToppingId[],
  language: Language,
  nickname?: string
): string {
  const cleanName = nickname?.trim() || (language === 'EN' ? 'friend' : 'bạn yêu');
  return getMessages(language)
    .toppingFollowAddHint.replace('{name}', cleanName)
    .replace('{toppings}', formatToppingNameList(lockedToppings, language));
}

export function formatBulletinUnlockToast(nickname: string, language: Language): string {
  const cleanName = nickname.trim() || (language === 'EN' ? 'Guest' : 'Bạn');
  return getMessages(language).bulletinUnlockToast.replace('{name}', cleanName);
}

export function formatOrderSpeechBubble(
  nickname: string,
  recipeId: RecipeId,
  language: Language,
  totalUserCups = 1,
  batchCupsCount = 1,
  _sugarLevel: SugarLevel = 'NORMAL',
  _iceLevel: IceLevel = 'NORMAL',
  isHot = false,
  isSeparateIce = false,
  isExtraBold = false,
  isExtraCreamy = false,
  hasChatSizeRequest = false,
  hasChatToppingRequest = false,
  toppings: readonly ToppingId[] = [],
  secretComboName?: string
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  const drinkLabel = formatDrinkOrderLabel(recipeId, toppings, language, secretComboName, isHot);

  if (totalUserCups >= 3) {
    if (language === 'EN') {
      return `${cleanName}, drink slowly! 😂`;
    }
    return `${cleanName} uống ít thôi nha! 😂🍹`;
  }
  if (totalUserCups === 2) {
    if (language === 'EN') {
      return `Back again, ${cleanName}! 💖`;
    }
    return `Ủa ${cleanName} nữa nè, ly 2 nha! 💖`;
  }
  if (batchCupsCount >= 2) {
    if (language === 'EN') {
      return `Combo for ${cleanName}! 🍹✨`;
    }
    return `Combo khủng của ${cleanName}! 🍹✨`;
  }
  if (isHot) {
    if (isColdOnlyRecipe(recipeId)) {
      if (language === 'EN') {
        return `${cleanName}: Chilled ${drinkLabel}! 🧊😂`;
      }
      return `${cleanName}: ${drinkLabel} mát lạnh nhé! 🧊😂`;
    }
    if (language === 'EN') {
      return `${cleanName}: Hot ${drinkLabel}! ☕♨️`;
    }
    return `${cleanName}: ${drinkLabel} nóng hổi! ☕♨️`;
  }
  if (isSeparateIce) {
    if (language === 'EN') {
      return `${cleanName}: ${drinkLabel} (Ice on side)! 🧊🥡`;
    }
    return `${cleanName}: ${drinkLabel} đá riêng mang về! 🧊🥡`;
  }
  if (isExtraBold) {
    if (language === 'EN') {
      return `${cleanName}: Extra bold ${drinkLabel}! 💪☕`;
    }
    return `${cleanName}: ${drinkLabel} siêu đậm đặc! 💪☕`;
  }
  if (isExtraCreamy) {
    if (language === 'EN') {
      return `${cleanName}: Extra creamy ${drinkLabel}! 🥛✨`;
    }
    return `${cleanName}: ${drinkLabel} béo ngậy ngọt ngào! 🥛✨`;
  }
  if (hasChatSizeRequest) {
    if (language === 'EN') {
      return `${cleanName}: ${drinkLabel} (VIP Large)! ⭐`;
    }
    return `${cleanName}: ${drinkLabel} (Ly Lớn VIP)! ⭐`;
  }
  if (hasChatToppingRequest) {
    if (language === 'EN') {
      return `${cleanName}: ${drinkLabel} (+ Topping)! 🧋✨`;
    }
    return `${cleanName}: ${drinkLabel} (+ Topping)! 🧋✨`;
  }
  if (language === 'EN') {
    return `${cleanName}: ${drinkLabel}! 🚀`;
  }
  return `${cleanName}: ${drinkLabel}! 🚀`;
}

export interface GroupedOrderTtsEntry {
  nickname: string;
  drinkLabel: string;
}

export function formatMultiDrinkLabel(
  drinkLabels: readonly string[],
  language: Language
): string {
  if (drinkLabels.length === 0) return '';
  if (drinkLabels.length === 1) return drinkLabels[0];

  const grouped: { label: string; count: number }[] = [];
  for (const label of drinkLabels) {
    const cleanLabel = label.trim();
    if (!cleanLabel) continue;
    const existing = grouped.find((item) => item.label === cleanLabel);
    if (existing) {
      existing.count += 1;
    } else {
      grouped.push({ label: cleanLabel, count: 1 });
    }
  }

  const parts = grouped.map((item) => {
    if (item.count <= 1) return item.label;
    return language === 'EN' ? `${item.count} ${item.label}` : `${item.count} ly ${item.label}`;
  });

  if (parts.length <= 1) return parts[0] ?? '';
  const connector = language === 'EN' ? ' and ' : ' và ';
  if (parts.length === 2) {
    return `${parts[0]}${connector}${parts[1]}`;
  }
  return `${parts.slice(0, -1).join(', ')}${connector}${parts[parts.length - 1]}`;
}

function resolveTimeOfDayTag(language: Language): string {
  const hour = new Date().getHours();
  if (language === 'EN') {
    if (hour >= 5 && hour < 12) return 'this morning';
    if (hour >= 12 && hour < 18) return 'this afternoon';
    return 'tonight';
  }
  if (hour >= 5 && hour < 12) return 'sáng nay';
  if (hour >= 12 && hour < 18) return 'chiều nay';
  return 'tối nay';
}

export function formatRegularCustomerOrderLine(
  nickname: string,
  drinkLabel: string,
  language: Language,
  isSameRecipe: boolean
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  const timeTag = resolveTimeOfDayTag(language);
  if (language === 'EN') {
    if (isSameRecipe) {
      return pickRandomVariant([
        `Back for your usual ${drinkLabel}, ${cleanName}?`,
        `${cleanName} really loves ${drinkLabel} ${timeTag}!`,
        `Another ${drinkLabel} coming right up for ${cleanName}!`,
      ]);
    }
    return pickRandomVariant([
      `Switching it up to ${drinkLabel} ${timeTag}, ${cleanName}!`,
      `Ooh ${cleanName} is trying ${drinkLabel} ${timeTag}!`,
    ]);
  }
  if (isSameRecipe) {
    return pickRandomVariant([
      `Lại ${drinkLabel} như cũ ha ${cleanName}?`,
      `${cleanName} mê ${drinkLabel} dữ luôn nè!`,
      `${timeTag.charAt(0).toUpperCase() + timeTag.slice(1)} vẫn là ${drinkLabel} cho ${cleanName} nha!`,
    ]);
  }
  return pickRandomVariant([
    `Nay ${cleanName} đổi gió sang ${drinkLabel} nha!`,
    `Ồ ${timeTag} ${cleanName} thử món ${drinkLabel} nè!`,
  ]);
}

export function formatTtsMultiDrinkOrderMessage(
  nickname: string,
  drinkLabels: readonly string[],
  language: Language,
  totalUserCups = 1,
  context?: OrderDialogueContext
): string {
  if (drinkLabels.length <= 1) {
    return formatTtsOrderMessage(nickname, drinkLabels[0] ?? '', language, totalUserCups, context);
  }
  const cleanName = sanitizeTtsNickname(nickname, language);
  const summary = formatMultiDrinkLabel(drinkLabels, language);

  if (totalUserCups >= 3 || drinkLabels.length >= 3) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Whoa ${cleanName}, that's a whole party! Mixing ${summary} for you, but drink slowly!`,
        `Yay ${cleanName}, taking over the drink bar with ${summary}! Remember to drink in moderation!`,
        `${cleanName}, got your big order of ${summary}! Don't drink too fast cutie!`,
      ]);
    }
    return pickRandomVariant([
      `Cảm ơn ${cleanName} nha, mà một mình bạn quất ${summary} luôn á, uống ít thôi coi chừng tiểu đường nha!`,
      `Trời ơi ${cleanName} ơi, uống gì dữ vậy chèn! Lên đơn ${summary} nè, nhớ uống từ từ thôi nha!`,
      `Lên đơn ${summary} cho ${cleanName} rồi nè, uống ít ít thôi nha không là no căng bụng đó!`,
      `${cleanName} bao trọn quán luôn rồi nè! ${summary} tới liền, mà uống vừa vừa thôi nha bạn yêu!`,
    ]);
  }

  if (language === 'EN') {
    return pickRandomVariant([
      `Got ${cleanName}'s order: ${summary} coming right up!`,
      `Yay ${cleanName}, mixing a whole round of ${summary} for you right away!`,
      `Big order alert for ${cleanName}: ${summary}! Mixing up a feast for you right away!`,
      `Whoa ${cleanName}, got your combo ${summary}! Barista hands are flying!`,
    ]);
  }
  return pickRandomVariant([
    `Úi chà ${cleanName} làm combo ${summary} luôn, bao trọn bạn bè hay tính uống cả ngày nè!`,
    `Đơn hoành tráng của ${cleanName} cập bến: ${summary}! Tui múa tay làm thần tốc cho bạn liền!`,
    `Chốt đơn lớn cho ${cleanName} nha: ${summary}, đợi tui chút xíu là lên mâm đủ hết nè!`,
    `Okila ${cleanName} ơi, lên đơn ${summary} liền tay nè!`,
    `Chốt đơn cho ${cleanName} nha: ${summary} ngon xỉu luôn!`,
  ]);
}

export function formatTtsGenericOrderFallback(
  drinkLabels: readonly string[],
  language: Language
): string {
  const summary = formatMultiDrinkLabel(drinkLabels, language);
  if (language === 'EN') {
    return `Got a fresh ${summary} order right away!`;
  }
  return `Chốt đơn ${summary} liền tay nè!`;
}

export function formatTtsGroupedOrderMessage(
  entries: readonly GroupedOrderTtsEntry[],
  language: Language
): string {
  if (entries.length === 0) return '';
  if (entries.length === 1) {
    return formatTtsOrderMessage(entries[0].nickname, entries[0].drinkLabel, language);
  }
  const parts = entries.map((entry) => {
    const cleanName = sanitizeTtsNickname(entry.nickname, language);
    return language === 'EN'
      ? `${entry.drinkLabel} for ${cleanName}`
      : `${entry.drinkLabel} của ${cleanName}`;
  });
  const summary = parts.join(', ');
  if (language === 'EN') {
    return pickRandomVariant([
      `Rush orders up: ${summary}! Shaking them all up!`,
      `Got fresh orders: ${summary}! On it right away!`,
    ]);
  }
  const composedBatchLine = composeDialogue(DIALOGUE_INTENT.ORDER_CONFIRM_BATCH, { orders: summary });
  if (composedBatchLine) return composedBatchLine;
  return pickRandomVariant([
    `Chốt đơn liền một mẻ: ${summary}! Quán pha liền tay nha!`,
    `Lên đơn combo nhiều bạn luôn nè: ${summary}! Đợi quán xíu xiu nha!`,
    `Gom đơn pha nhanh cho cả nhà: ${summary}! Có liền tay nè!`,
  ]);
}

export function formatTtsGroupedReadyMessage(
  entries: readonly { nickname: string; drinkLabel: string }[],
  language: Language
): string {
  if (entries.length === 0) return '';
  if (entries.length === 1) {
    return formatTtsReadyMessage(entries[0].nickname, entries[0].drinkLabel, language);
  }
  const parts = entries.map((entry) => {
    const cleanName = sanitizeTtsNickname(entry.nickname, language);
    return language === 'EN'
      ? `${entry.drinkLabel} for ${cleanName}`
      : `${entry.drinkLabel} của ${cleanName}`;
  });
  const summary = parts.join(', ');
  if (language === 'EN') {
    return pickNonRepeatingVariant([
      `Ting! Ready for pickup: ${summary}! Enjoy everyone!`,
      `Fresh batch done: ${summary}!`,
      `All set: ${summary}! Come grab them!`,
    ], 'ready_grouped_en');
  }
  return pickNonRepeatingVariant([
    `Xong mẻ nước ngon lành: ${summary}! Mời cả nhà nhận nước nha!`,
    `Đã hoàn thành các món: ${summary}! Nhận nước liền tay thôi các bạn yêu ơi!`,
    `Ting ting, xong cả loạt: ${summary}!`,
    `Lên khay một lượt luôn nè: ${summary}!`,
    `Mẻ này xong rồi nha: ${summary}, uống ngon nha cả nhà!`,
  ], 'ready_grouped_vi');
}

export function formatTtsStartBrewMessage(
  nickname: string,
  drinkLabel: string,
  language: Language
): string {
  const n = sanitizeTtsNickname(nickname, language);
  const d = drinkLabel;
  if (language === 'EN') {
    return pickNonRepeatingVariant([
      `Next up, ${d} for ${n}!`,
      `Making ${n}'s ${d} right now!`,
      `${n}, your ${d} is on the counter now!`,
      `Starting ${d} for ${n}, hang tight!`,
      `Okay ${n}, one ${d} coming up!`,
      `Your turn ${n}! Brewing ${d} now!`,
      `Grabbing a cup for ${n}'s ${d}!`,
      `Let's make that ${d} for ${n}!`,
    ], 'start_brew_en');
  }
  return pickNonRepeatingVariant([
    `Tới lượt ${n}, pha ly ${d} liền nè!`,
    `Tiếp theo là ${d} cho ${n} nha!`,
    `Bắt tay vào pha ${d} cho ${n} đây!`,
    `${n} ơi, ly ${d} của bạn lên quầy rồi nè!`,
    `Giờ tới ${d} của ${n}, mình làm liền nha!`,
    `Okela, pha ${d} cho ${n} ngay đây!`,
    `Ly ${d} cho ${n} bắt đầu pha nè, đợi xíu nha!`,
    `Đến phiên ${n} rồi, ${d} có liền!`,
    `Lấy ly ra pha ${d} cho ${n} nè!`,
    `${n} chờ mình chút nha, ${d} đang lên!`,
    `Nào nào, ${d} cho ${n} vào việc thôi!`,
    `Ly kế tiếp: ${d} của ${n}, pha liền tay nè!`,
  ], 'start_brew_vi');
}

export function formatTtsShortOrderWithNameFallback(
  nickname: string,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  return language === 'EN'
    ? `Got ${cleanName}'s order!`
    : `Chốt đơn cho ${cleanName} nha!`;
}

export function formatTtsShortReadyWithNameFallback(
  nickname: string,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  return language === 'EN'
    ? `${cleanName}, drink's ready!`
    : `${cleanName} nhận ly nè!`;
}

export function formatTtsReadyMessage(
  nickname: string,
  drinkLabel: string,
  language: Language,
  isFinalBatchCup: boolean = true,
  batchCupsCount: number = 1,
  seedKey?: string
): string {
  const n = sanitizeTtsNickname(nickname, language);
  const d = drinkLabel;
  const c = batchCupsCount;
  if (language === 'EN') {
    if (batchCupsCount > 1 && isFinalBatchCup) {
      return pickStableNonRepeatingVariant([
        `All ${c} drinks for ${n} are ready on the tray! Enjoy!`,
        `${n}'s full order of ${c} drinks is done! Pick up your tray!`,
        `That's all ${c} cups for ${n}, enjoy every sip!`,
        `${n}, your tray of ${c} drinks is ready!`,
      ], 'ready_batch_en', seedKey);
    }
    if (!isFinalBatchCup) {
      return pickStableNonRepeatingVariant([
        `${n}'s ${d} is done, brewing your next cups now!`,
        `One ${d} ready for ${n}, next ones coming right up!`,
        `First up for ${n}: ${d} is ready, more on the way!`,
        `${d} done for ${n}, working on the rest now!`,
      ], 'ready_partial_en', seedKey);
    }
    return pickStableNonRepeatingVariant([
      `${n}, your ${d} is ready!`,
      `${n}'s fresh ${d} is done!`,
      `Ding! One ${d} for ${n}!`,
      `Here you go ${n}, your ${d}!`,
      `${d} for ${n}, all done!`,
      `${n}, come grab your ${d}!`,
      `Fresh off the counter: ${d} for ${n}!`,
      `Enjoy your ${d}, ${n}!`,
    ], 'ready_single_en', seedKey);
  }

  if (batchCupsCount > 1 && isFinalBatchCup) {
    return pickStableNonRepeatingVariant([
      `Xong đủ ${c} ly cho ${n} rồi nè, mời bạn yêu nhận nguyên khay nha!`,
      `Đã xong trọn vẹn ${c} ly của ${n} rồi á, nhận cả khay nước ngon lành liền tay nha!`,
      `Xong đủ các món cho ${n} rồi nè, xách khay về uống từ từ thôi nha bạn ơi!`,
      `${n} ơi, đủ ${c} ly rồi nè, nhận khay giúp mình nha!`,
      `Xong trọn ${c} ly cho ${n}, uống ngon nha!`,
      `Khay ${c} ly của ${n} đã sẵn sàng rồi nè!`,
    ], 'ready_batch_vi', seedKey);
  }
  if (!isFinalBatchCup) {
    return pickStableNonRepeatingVariant([
      `Xong ly ${d} cho ${n} rồi nè, các ly tiếp theo đang hoàn thiện nha!`,
      `Đã xong một ly cho ${n}, quán đang làm nốt các ly còn lại nha!`,
      `Ly ${d} của ${n} xong rồi, ly kế tiếp có liền!`,
      `${n} ơi, xong một ly ${d} rồi nè, đợi mình làm tiếp nha!`,
      `Một ly ${d} cho ${n} đã xong, còn mấy ly nữa thôi!`,
      `Xong ${d} rồi nè ${n}, quán làm tiếp ly sau liền!`,
    ], 'ready_partial_vi', seedKey);
  }
  return pickStableNonRepeatingVariant([
    `Ly ${d} cho ${n} xong rồi nè!`,
    `Xong ngay ly ${d} của ${n} rồi á!`,
    `Mời ${n} nhận ly ${d} nè!`,
    `${n} ơi, ${d} của bạn đây nha!`,
    `Ting ting! ${d} của ${n} đã sẵn sàng!`,
    `${d} cho ${n} hoàn thành rồi, mời bạn nha!`,
    `Ly ${d} của ${n} ra lò rồi nè!`,
    `Xong rồi nè ${n}, ${d} thơm ngon đây!`,
    `${n} nhận nước nha, ly ${d} xong xuôi rồi!`,
    `Đây là ${d} của ${n}, uống ngon nha!`,
    `Phục vụ ${n} một ly ${d} nè!`,
    `${d} của ${n} đã lên khay, mời bạn nhé!`,
  ], 'ready_single_vi', seedKey);
}

export function formatTtsLikeCheerMessage(language: Language): string {
  return pickRandomVariant(getBaristaPhrases(language, 'likeCheer'));
}

const RUSH_TTS_GROUPS: Readonly<Record<RushBanterKind, 'rushRecruit' | 'rushRaisePay' | 'rushSelfCheer'>> = {
  RECRUIT: 'rushRecruit',
  RAISE_PAY: 'rushRaisePay',
  SELF_CHEER: 'rushSelfCheer',
};

const RUSH_BUBBLE_VARIANTS: Record<Language, Record<RushBanterKind, readonly string[]>> = {
  EN: {
    RECRUIT: [
      'Exhausted! Hire more staff pls! 😵',
      'Rush hour! Send CV in chat pls! 🥺',
      'Arms dying! Need backup ASAP! 💦',
      'Send CV! Paid in free matcha! 📋',
    ],
    RAISE_PAY: [
      'Boss raise my salary pls! 💸',
      'Overload! Need 2x pay + bonus! 🤑',
      '200% speed! Give raise now boss! 💰',
      'Solo carrying live! Raise pay 🙏',
    ],
    SELF_CHEER: [
      'Keep going! For a cozy holiday! 🧧✨',
      'Do not quit! Eyes on bonus! 💪🔥',
      'You got this! Shake for New Year! 🎉',
      'Tired? Nope! Push for big feast! 🥟',
    ],
  },
  VI: {
    RECRUIT: [
      'Mệt xỉu! Tuyển thêm NV đi! 😵',
      'Quá tải rồi! Nạp CV qua chat đi! 🥺',
      'Cần đồng đội phụ quầy gấp! 💦',
      'Tuyển gấp phụ múc trân châu! 🧋',
    ],
    RAISE_PAY: [
      'Chủ quán ơi tăng lương đi! 💸',
      'Bão đơn vầy phải x2 lương nha! 🤑',
      'Gánh cả quầy! Đòi tăng lương 💰',
      'Chủ quán ơi thưởng nóng gấp! 🙏',
    ],
    SELF_CHEER: [
      'Cố lên vì 1 cái Tết ấm no! 🧧✨',
      'Gồng mình chạy KPI nào tôi ơi! 💪',
      'Cố lên vì nồi thịt kho tàu! 🔥',
      'Không xỉu! Quyết đón Tết ấm no! 🎉',
    ],
  },
};

export function formatTtsFatigueMessage(
  language: Language,
  action: RushBanterKind = 'RECRUIT'
): string {
  const variants = getBaristaPhrases(language, RUSH_TTS_GROUPS[action] ?? RUSH_TTS_GROUPS.RECRUIT);
  return pickNonRepeatingVariant(variants, `fatigue_tts_${language}_${action}`);
}

export function formatFatigueSpeechBubble(
  language: Language,
  action: RushBanterKind = 'RECRUIT'
): string {
  const variants = RUSH_BUBBLE_VARIANTS[language][action] ?? RUSH_BUBBLE_VARIANTS[language].RECRUIT;
  return pickNonRepeatingVariant(variants, `fatigue_bubble_${language}_${action}`);
}

export function formatHeartRechargeSpeechBubble(language: Language): string {
  if (language === 'EN') {
    return pickRandomVariant([
      'Recharged and hyped up! 💪',
      'Full energy again! Thanks fam! ⚡',
    ]);
  }
  return pickRandomVariant([
    'Hồi sức 100% đầy năng lượng! 💪✨',
    'Quán sung sức trở lại! Chiến tiếp! ⚡',
    'Đủ năng lượng rồi! Cảm ơn cả nhà! 🥰',
  ]);
}

export function formatTurboActivatedSpeechBubble(language: Language): string {
  if (language === 'EN') {
    return 'MAX ENERGY! TURBO MODE ON ⚡🔥';
  }
  return 'MAX NĂNG LƯỢNG! SIÊU TỐC ⚡🔥';
}

/** TikTok gift names are short Latin labels ("Rose", "Finger Heart"); keep letters, digits and spaces only. */
function sanitizeTtsGiftName(giftName: string): string {
  return giftName
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
}

/**
 * Thank-you without a dance: a finished gift combo ("thanks for 30 Rose") when `count` is given, otherwise a
 * gift that arrived while the dance queue was full.
 */
export function formatTtsGiftThanksMessage(
  nickname: string,
  language: Language,
  giftName?: string,
  count?: number
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  const cleanGift = giftName ? sanitizeTtsGiftName(giftName) : '';
  if (count && count > 1) {
    const giftLabel = cleanGift || (language === 'EN' ? 'gifts' : 'món quà');
    if (language === 'EN') {
      return pickRandomVariant([
        `Wow, ${cleanName} sent ${count} ${giftLabel}! Thank you so much!`,
        `A ${count} ${giftLabel} combo from ${cleanName}! You're amazing!`,
      ]);
    }
    return pickRandomVariant([
      `Trời ơi ${cleanName} tặng liền ${count} ${giftLabel} luôn! Cảm ơn bạn nhiều lắm nha!`,
      `Combo ${count} ${giftLabel} từ ${cleanName} nè cả nhà ơi! Thương ghê luôn á!`,
    ]);
  }
  if (language === 'EN') {
    return pickRandomVariant([
      `Thank you ${cleanName} for the gift!`,
      `${cleanName}, thank you so much for the sweet gift!`,
    ]);
  }
  return pickRandomVariant([
    `Cảm ơn ${cleanName} nhiều lắm luôn nha!`,
    `Quà của ${cleanName} nè, cảm ơn bạn yêu nhiều lắm!`,
  ]);
}

/** Short speech-banner text for a bar-crew / invite batch without restricted CTA words. */
export function formatSocialThanksSpeech(
  kind: 'FOLLOW' | 'SHARE',
  names: readonly string[],
  total: number,
  language: Language
): string {
  const extra = total - names.length;
  let suffix = '';
  if (extra > 0) {
    suffix = language === 'EN' ? ` +${extra}` : ` +${extra} bạn`;
  }
  const who = `${names.join(', ')}${suffix}`;
  if (language === 'EN') {
    const enFollowVariants: readonly string[] = [
      `Welcome ${who} — Regular Guest! 🎉`,
      `Yay ${who}! Full toppings unlocked! ✨`,
      `Regular pass for ${who}! Full Topping! 🧋`,
      `Happy to see ${who} join our regulars! 💛`,
    ];
    const enShareVariants: readonly string[] = [
      `Thanks ${who} for cheering on the cafe! 🎉`,
      `Big thanks ${who}! Free toppings for you! ✨`,
      `So sweet ${who}! Full toppings unlocked! 💖`,
      `Cheers ${who} for supporting the bar! 🧋`,
    ];
    return pickNonRepeatingVariant(
      kind === 'FOLLOW' ? enFollowVariants : enShareVariants,
      `social_speech_en_${kind}`
    );
  }
  const viFollowVariants: readonly string[] = [
    `Chào mừng Khách Quen ${who}! Full Topping! 🎉`,
    `Yay ${who} thành Khách Quen rồi! Mở full Topping! ✨`,
    `Trao thẻ Khách Quen cho ${who} nè! Full Topping! 🧋`,
    `Mừng ${who} gia nhập hội Khách Quen nha! 💛`,
  ];
  const viShareVariants: readonly string[] = [
    `Cảm ơn ${who} đã ủng hộ quán nha! 🎉`,
    `Thương ${who} ghê! Tặng full Topping luôn! ✨`,
    `Cảm ơn ${who} nhiều nha, mở khóa Topping liền! 💖`,
    `Quán cảm ơn ${who} nha, gọi thêm Topping thoải mái! 🧋`,
  ];
  return pickNonRepeatingVariant(
    kind === 'FOLLOW' ? viFollowVariants : viShareVariants,
    `social_speech_vi_${kind}`
  );
}

/** Spoken thanks for regular guests / supportive visitors, highlighting personal unlocked toppings. */
export function formatTtsSocialThanksMessage(
  kind: 'FOLLOW' | 'SHARE',
  names: readonly string[],
  total: number,
  language: Language
): string {
  const clean = names.map((n) => sanitizeTtsNickname(n, language));
  const extra = total - clean.length;
  const andWord = language === 'EN' ? 'and' : 'và';
  let who = clean.join(` ${andWord} `);
  if (extra > 0) who = `${clean.join(', ')} ${andWord} ${extra} ${language === 'EN' ? 'more friends' : 'bạn nữa'}`;
  if (language === 'EN') {
    const enFollowVariants: readonly string[] = [
      `Welcome ${who} as a Regular Guest! All free toppings are now unlocked for you!`,
      `Yay ${who}, thank you for becoming a regular! Your cup gets full free toppings from now on!`,
      `So happy to have ${who} as our regular guest! Full toppings unlocked just for you, enjoy!`,
      `Cheers ${who}! Regular guest perks activated, feel free to add any toppings you love!`,
    ];
    const enShareVariants: readonly string[] = [
      `Thank you ${who} for cheering for the cafe! All free toppings are now unlocked for you!`,
      `Big thanks ${who} for supporting the live! Enjoy free extra toppings in your drinks today!`,
      `So sweet of you ${who}! Full toppings are unlocked for your orders now, pick your favorite!`,
      `Thank you so much ${who}! You unlocked full free toppings at the bar!`,
    ];
    return pickNonRepeatingVariant(
      kind === 'FOLLOW' ? enFollowVariants : enShareVariants,
      `social_tts_en_${kind}`
    );
  }
  const viFollowVariants: readonly string[] = [
    `Chào mừng Khách Quen ${who} nha! Mình đã mở khóa full topping miễn phí riêng cho bạn rồi đó!`,
    `Yay cảm ơn ${who} đã trở thành Khách Quen! Toàn bộ topping miễn phí đã mở cho riêng bạn rồi nè!`,
    `Mừng ${who} gia nhập hội Khách Quen nha! Từ giờ bạn được mở khóa full topping mỗi khi gọi món đó!`,
    `Okela ${who} ơi! Thẻ Khách Quen đã kích hoạt, bạn tha hồ thêm trân châu hay bánh flan miễn phí nha!`,
    `Quán cảm ơn Khách Quen ${who} nhiều nha! Đặc quyền full topping đã bật cho tài khoản của bạn rồi nè!`,
  ];
  const viShareVariants: readonly string[] = [
    `Cảm ơn ${who} đã ghé ủng hộ quán nha! Mình đã mở khóa full topping miễn phí cho bạn rồi nè!`,
    `Thương ${who} nhiều nha! Quán mở khóa toàn bộ topping miễn phí cho bạn gọi món thả ga luôn!`,
    `Cảm ơn ${who} đã tiếp sức cho quán nha! Giờ bạn được mở khóa full topping miễn phí rồi đó!`,
    `Xịn quá ${who} ơi, cảm ơn bạn đã ủng hộ live! Toàn bộ topping đã mở khóa riêng cho bạn rồi nè!`,
    `Quán cảm ơn ${who} rất nhiều! Bạn vừa được mở khóa full topping miễn phí khi đặt nước nha!`,
  ];
  return pickNonRepeatingVariant(
    kind === 'FOLLOW' ? viFollowVariants : viShareVariants,
    `social_tts_vi_${kind}`
  );
}

/** Announcement when a big-gift show starts. */
export function formatTtsGiftSpectacleMessage(
  kind: 'GOLDEN_HOUR' | 'SHOP_PARTY' | 'HONORARY_OWNER' | 'STAR_NIGHT' | 'LEGEND',
  nickname: string,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (language === 'EN') {
    // Thank the viewer only: the perks are shown, never announced as a reward for gifting
    if (kind === 'STAR_NIGHT') {
      return `Wow, thank you so much ${cleanName}! Look at the stars over the bar tonight!`;
    }
    if (kind === 'LEGEND') {
      return `${cleanName}, thank you so, so much! The whole bar says hello to you!`;
    }
    if (kind === 'GOLDEN_HOUR') {
      return `Thank you ${cleanName}! The bar is glowing tonight!`;
    }
    if (kind === 'SHOP_PARTY') {
      return `Thank you ${cleanName}! Party vibes at the counter!`;
    }
    return `Thank you so much ${cleanName}, welcome to the bar!`;
  }
  if (kind === 'STAR_NIGHT') {
    return `Ôi cảm ơn ${cleanName} nhiều lắm! Cả quán cùng ngắm trời sao nè!`;
  }
  if (kind === 'LEGEND') {
    return `Cảm ơn ${cleanName} rất rất nhiều nha! Cả quán gửi lời chào bạn!`;
  }
  if (kind === 'GOLDEN_HOUR') {
    return `Cảm ơn ${cleanName} nha! Quán lung linh hẳn lên luôn!`;
  }
  if (kind === 'SHOP_PARTY') {
    return `Cảm ơn ${cleanName} nha! Cả quán cùng vui nào!`;
  }
  return `Cảm ơn ${cleanName} nhiều lắm, chào mừng bạn ghé quán nha!`;
}

export function formatTtsTurboMessage(language: Language): string {
  return pickRandomVariant(getBaristaPhrases(language, 'turbo'));
}

export function formatTtsSwitchFlavorMessage(
  nickname: string,
  drinkLabel: string,
  language: Language,
  switchCount = 1
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);

  if (switchCount >= 3) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Hey ${cleanName}, you're changing your mind so many times! Switched to ${drinkLabel} for you!`,
        `Whoa ${cleanName}, can't decide huh? Changed over to ${drinkLabel} one more time!`,
        `Haha ${cleanName}, you're switching drinks so much! Making ${drinkLabel} for you now!`,
      ]);
    }
    return pickRandomVariant([
      `Trời ơi ${cleanName} ơi, bạn đổi món nhiều lần quá nha! Đổi sang ${drinkLabel} lần chót nè!`,
      `Gì dợ ${cleanName}, phân vân dữ vậy nè! Thôi đổi qua ${drinkLabel} cho bạn yêu luôn á nha!`,
      `Đổi hoài luôn á ${cleanName} ơi, làm chủ quán chóng mặt nha! Đã chuyển qua ${drinkLabel} rồi nè!`,
      `${cleanName} ơi đổi nữa là tính tiền gấp đôi á nha! Giỡn xíu chứ đã đổi sang ${drinkLabel} rồi nè!`,
    ]);
  }

  if (switchCount === 2) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Got it ${cleanName}, switched your cup to ${drinkLabel} again!`,
        `No worries ${cleanName}, switching over to ${drinkLabel} for you!`,
      ]);
    }
    return pickRandomVariant([
      `Ủa ${cleanName} đổi món nữa nè, okila đổi sang ${drinkLabel} cho bạn liền nha!`,
      `Lại đổi nữa ta ơi! Chốt lại ly ${drinkLabel} cho ${cleanName} rồi nè!`,
    ]);
  }

  if (language === 'EN') {
    return `Switched ${cleanName}'s cup to ${drinkLabel} right away!`;
  }
  return `Okila ${cleanName} ơi, đã đổi món sang ${drinkLabel} cho bạn yêu rồi nè!`;
}

export function formatTtsWakeUpMessage(language: Language): string {
  return pickRandomVariant(getBaristaPhrases(language, 'wakeUp'));
}

export function formatOverLimitSpeechBubble(language: Language, maxAllowed: number): string {
  if (maxAllowed <= 0) {
    return language === 'EN' ? 'Queue full! Wait a bit 🙏' : 'Đủ số ly rồi! Chờ xíu nha 🙏';
  }
  if (language === 'EN') {
    return `Max ${maxAllowed} cup${maxAllowed > 1 ? 's' : ''}! Pick again 🙏`;
  }
  return `Tối đa ${maxAllowed} ly! Chọn lại nha 🙏`;
}

export function formatTtsOverLimitMessage(
  nickname: string,
  maxAllowed: number,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (maxAllowed <= 0) {
    if (language === 'EN') {
      return `Sorry ${cleanName}, you already reached the cup limit in queue! Please wait until your current cups are done!`;
    }
    return `Úi ${cleanName} ơi, bạn đã đủ số ly tối đa rồi nè! Chờ quán pha xong rồi hãy đặt tiếp để tránh spam nha!`;
  }
  if (language === 'EN') {
    return pickRandomVariant([
      `Whoa ${cleanName}, that's too many cups! Order cancelled — please pick again up to ${maxAllowed} cup${maxAllowed > 1 ? 's' : ''} only!`,
      `Sorry ${cleanName}, max ${maxAllowed} cup${maxAllowed > 1 ? 's' : ''} per order! Please choose again cleanly!`,
    ]);
  }
  return pickRandomVariant([
    `Úi ${cleanName} ơi đặt nhiều quá số lượng rồi, quán xin hủy lượt này nha! Bạn chọn lại tối đa ${maxAllowed} ly thôi để tránh spam nhé!`,
    `Quá số lượng rồi ${cleanName} ơi! Mỗi lượt chỉ nhận tối đa ${maxAllowed} ly thôi, bạn chọn lại giúp quán nha!`,
  ]);
}

export function formatOrderWaitingReminderSpeech(
  nickname: string,
  recipeId: RecipeId,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  const drinkLabel = getRecipeLabel(recipeId, language, true);
  if (language === 'EN') {
    return pickRandomVariant([
      `Hang tight ${cleanName}, your ${drinkLabel} is in queue! 🍵`,
      `${cleanName}, your ${drinkLabel} is coming up soon! ⏳`,
      `Got your ${drinkLabel} order, ${cleanName}! Brewing shortly! ✨`,
    ]);
  }
  return pickRandomVariant([
    `${cleanName} ơi, ly ${drinkLabel} đang trong hàng chờ nè! Quán làm liền nha 🍵`,
    `Ly ${drinkLabel} của ${cleanName} đang đợi pha rồi nè, chờ xíu nha! ⏳`,
    `${cleanName} yên tâm nha, quán nhớ đơn ${drinkLabel} của bạn rồi nè! ✨`,
  ]);
}

export function formatBrewingActiveReminderSpeech(
  nickname: string,
  recipeId: RecipeId,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  const drinkLabel = getRecipeLabel(recipeId, language, true);
  if (language === 'EN') {
    return `Currently brewing ${drinkLabel} for ${cleanName}! Please wait for your turn 🙏`;
  }
  return `Đang pha ${drinkLabel} cho bạn ${cleanName} rồi nha, vui lòng đợi lượt tiếp theo giúp quán nhé! 🙏`;
}

export function formatTtsBrewingActiveReminderMessage(
  nickname: string,
  recipeId: RecipeId,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  const drinkLabel = getRecipeLabel(recipeId, language, true);
  if (language === 'EN') {
    return `Currently brewing ${drinkLabel} for ${cleanName}! Please wait for the next turn!`;
  }
  return pickRandomVariant([
    `Quán đang pha ${drinkLabel} cho bạn ${cleanName} rồi nha, vui lòng đợi lượt tiếp theo giúp quán nhé!`,
    `Ly ${drinkLabel} của ${cleanName} đang được pha trên quầy rồi nè, bạn yêu đợi nhận ly xong hẵng đặt lượt tiếp theo nha!`,
  ]);
}

export function formatOrderModifierUpdatedSpeech(
  nickname: string,
  recipeId: RecipeId,
  language: Language,
  isHot = false,
  addedToppings: readonly ToppingId[] = [],
  toppings: readonly ToppingId[] = [],
  secretComboName?: string
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (addedToppings.length > 0) {
    // Say what went in: "Đã thêm bánh plan cho X: Trà sữa trân châu thêm bánh plan nè!"
    const cupLabel = formatDrinkOrderLabel(recipeId, toppings, language, secretComboName);
    return language === 'EN'
      ? `Added ${formatToppingNameList(addedToppings, language)} for ${cleanName}: ${cupLabel}! 🧋`
      : `Đã thêm ${formatToppingNameList(addedToppings, language)} cho ${cleanName}: ${cupLabel} nè! 🧋`;
  }
  const drinkLabel = getRecipeLabel(recipeId, language, true);
  if (language === 'EN') {
    return isHot
      ? `Updated ${drinkLabel} to hot for ${cleanName}! ☕♨️`
      : `Updated preferences for ${cleanName}'s ${drinkLabel}! ✨`;
  }
  return isHot
    ? `Đã đổi ${drinkLabel} sang nóng cho ${cleanName} nè! ☕♨️`
    : `Đã chỉnh vị ly ${drinkLabel} cho ${cleanName} nè! ✨`;
}

export function formatRecruitmentSpeechBubble(language: Language): string {
  if (language === 'EN') {
    return pickNonRepeatingVariant([
      'Drop that CV! Paid in boba 🤣',
      'Quiz: Can u shake matcha fast? 😎',
      'Send CV in chat for boss review! 📋',
      'Hired! Morning shift at 6 AM! 😂',
      'Yes! Push for holiday bonus! 🧧',
      'Team up for that pay raise! 💸',
    ], `recruit_bubble_${language}`);
  }
  return pickNonRepeatingVariant([
    'Nạp CV liền! Lương = trà sữa 🤣',
    'Phỏng vấn: Biết lắc matcha k? 😎',
    'Gửi CV qua chat cho chủ quán duyệt! 📋',
    'Ủng hộ tui đòi tăng lương nha! 💸',
    'Cố lên vì 1 cái Tết ấm no! 🧧✨',
    'Cấm uống vụng của khách nha! 🧋',
    'Chốt CV nha! Mai 6h trực quầy 😂',
    'Nhận thưởng Tết cùng cả nhà! 🎉',
  ], `recruit_bubble_${language}`);
}

export function formatTtsRecruitmentTeaseMessage(
  nickname: string,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (language === 'EN') {
    return pickNonRepeatingVariant([
      `Ooh ${cleanName} wants to apply! Drop your CV right here, salary is unlimited iced matcha every day!`,
      `Hey ${cleanName}, help me convince the boss for a pay raise and bonus right now!`,
      `Thanks ${cleanName}! Cheering together for a cozy holiday feast ahead!`,
      `Welcome to the interview ${cleanName}! First test: pick your favorite drink from the menu and bring great energy!`,
    ], `recruit_tts_${language}`);
  }
  return pickNonRepeatingVariant([
    `Ủa ${cleanName} muốn nạp CV ứng tuyển hả? Gửi liền qua đây nha, lương trả bằng trà sữa full topping mỗi ngày luôn á!`,
    `Cảm ơn ${cleanName} cổ vũ nha! Hai đứa mình cố lên vì một cái Tết thật ấm no bánh chưng đầy thịt nè!`,
    `Đúng rồi ${cleanName} ơi, nói phụ tui một tiếng cho chủ quán duyệt tăng lương thưởng Tết liền đi bạn yêu!`,
    `Trời ơi ${cleanName} xin ứng tuyển thiệt hả? Comment chọn liền một món tủ để chủ quán duyệt hồ sơ cái rẹt nè!`,
    `Nghe ${cleanName} nhắc thưởng Tết ấm no là tự nhiên hết mệt ngang luôn á! Cố lên pha tiếp nè cả nhà!`,
  ], `recruit_tts_${language}`);
}

export function formatTtsOrdersPausedMessage(
  isPaused: boolean,
  language: Language
): string {
  const group = isPaused ? 'ordersPaused' : 'ordersOpened';
  return pickNonRepeatingVariant(getBaristaPhrases(language, group), `${group}_${language}`);
}

export function formatTtsSleepyMessage(language: Language): string {
  return pickNonRepeatingVariant(getBaristaPhrases(language, 'sleepy'), `sleepy_${language}`);
}

export function formatTtsFollowHintMessage(
  nickname: string,
  language: Language,
  lockedToppings: readonly ToppingId[] = []
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (lockedToppings.length > 0) {
    const names = formatToppingNameList(lockedToppings, language);
    if (language === 'EN') {
      return pickNonRepeatingVariant(
        [
          `${cleanName}, regular guests at the bar enjoy ${names} free in their cup!`,
          `Hey ${cleanName}, become a regular guest to unlock ${names} for free anytime!`,
          `${cleanName}, unlock regular guest perks so I can scoop ${names} into your drink right away!`,
          `Good news ${cleanName}! Regular guests get ${names} added free on every order!`,
        ],
        'follow_hint_locked_en'
      );
    }
    return pickNonRepeatingVariant(
      [
        `${cleanName} ơi, khách quen của quán luôn được thêm ${names} miễn phí nè!`,
        `${cleanName} muốn thêm ${names} hả? Khách quen được mở khóa miễn phí món topping này luôn đó!`,
        `Nhắc nhỏ ${cleanName} nè, trở thành khách quen là quán múc thêm ${names} đầy ly cho bạn ngay!`,
        `${cleanName} ơi, cứ là khách quen thì ${names} đều được thêm miễn phí không giới hạn nha!`,
      ],
      'follow_hint_locked_vi'
    );
  }
  if (language === 'EN') {
    return pickNonRepeatingVariant(
      [
        `Regular guests at the bar always get extra free toppings, ${cleanName}!`,
        `${cleanName}, regular guests unlock full extra toppings on every drink here!`,
        `Hey ${cleanName}, regular perks give you free pearls, pudding, and cheese foam anytime!`,
      ],
      'follow_hint_open_en'
    );
  }
  return pickNonRepeatingVariant(
    [
      `${cleanName} ơi, khách quen của quán luôn được ưu tiên thêm topping miễn phí nha!`,
      `${cleanName} nhớ nha, thành khách quen là được mở khóa full topping miễn phí mỗi ly luôn đó!`,
      `Ghé chơi với quán lâu lâu thành khách quen đi ${cleanName}, topping gì quán cũng khao hết!`,
    ],
    'follow_hint_open_vi'
  );
}

export function formatTtsFollowWelcomeMessage(
  nickname: string,
  language: Language,
  alreadyUnlocked = false
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (alreadyUnlocked) {
    if (language === 'EN') {
      return pickNonRepeatingVariant(
        [
          `${cleanName}, your full free toppings are already unlocked — order any drink with extra toppings anytime!`,
          `Good news ${cleanName}! You already have all toppings unlocked at the bar, mix away!`,
          `Checked for you ${cleanName}: full toppings are active on your account, go ahead and order!`,
          `Hey ${cleanName}, your regular topping pass is already active — enjoy free toppings on every cup!`,
        ],
        'topping_already_unlocked_en'
      );
    }
    return pickNonRepeatingVariant(
      [
        `Bạn ${cleanName} ơi, tài khoản của bạn đã được mở khóa sẵn full topping từ trước rồi nè, đặt món thả ga luôn nha!`,
        `Mình kiểm tra rồi nha ${cleanName}: quyền full topping của bạn đang bật sẵn rồi đó, gọi thêm topping thoải mái nè!`,
        `${cleanName} đã có sẵn đặc quyền mở khóa full topping rồi nha, cứ gõ tên món kèm topping mình làm liền!`,
        `Xác nhận lại cho ${cleanName} nè: full topping miễn phí cho bạn vẫn đang mở sẵn luôn rồi nha!`,
      ],
      'topping_already_unlocked_vi'
    );
  }

  if (language === 'VI') {
    const composedUnlock = composeDialogue(DIALOGUE_INTENT.TOPPING_UNLOCK, { name: cleanName });
    if (composedUnlock) return composedUnlock;
    return pickNonRepeatingVariant(
      [
        `Chúc mừng Khách Quen ${cleanName} nha! Mình vừa mở khóa full topping miễn phí riêng cho bạn rồi nè!`,
        `Xong rồi nè ${cleanName} ơi! Toàn bộ topping của quán đã được mở khóa cho riêng bạn rồi đó!`,
        `Ting ting! ${cleanName} vừa được mở khóa trọn bộ topping miễn phí để gọi món thả ga nha!`,
        `Quán đã bật mở khóa full topping miễn phí cho tài khoản ${cleanName} rồi nha, chọn món liền đi nào!`,
        `Tuyệt vời ${cleanName} ơi! Từ ly này trở đi bạn đã được mở khóa full topping miễn phí luôn rồi!`,
        `Hoan hô ${cleanName}! Toàn bộ trân châu, thạch với kem cheese đã mở khóa cho riêng bạn rồi nè!`,
      ],
      'topping_unlock_vi'
    );
  }

  return pickNonRepeatingVariant(
    [
      `Welcome Regular Guest ${cleanName}! All free toppings are now unlocked just for you!`,
      `Yay ${cleanName}! Your personal full-topping pass is unlocked — order any drink you crave!`,
      `Congratulations ${cleanName}! Every pearl, pudding, and cheese foam topping is unlocked for you now!`,
      `Unlocked! ${cleanName}, you now get full free toppings on every cup at the bar!`,
      `Boom! ${cleanName} just unlocked all free toppings! Drop your favorite drink and topping combo in chat!`,
      `Awesome news ${cleanName}! Full toppings are officially unlocked for your orders now!`,
    ],
    'topping_unlock_en'
  );
}

const GENERIC_TTS_FALLBACK_NAMES: Readonly<Record<Language, string>> = {
  VI: 'bạn yêu',
  EN: 'friend',
};

function formatCompactSpeechWithLimit(prefix: string, displayName: string, suffix: string, maxChars: number): string {
  const full = `${prefix}${displayName}${suffix}`;
  if (full.length <= maxChars) {
    return full;
  }
  const availableNameChars = Math.max(3, maxChars - prefix.length - suffix.length - 1);
  return `${prefix}${displayName.slice(0, availableNameChars).trim()}…${suffix}`;
}

export function formatToppingUnlockBubble(
  nickname: string,
  language: Language,
  maxChars: number,
  alreadyUnlocked = false
): string {
  const trimmed = nickname.trim();
  const displayName = trimmed || (language === 'EN' ? 'friend' : 'bạn yêu');
  if (alreadyUnlocked) {
    const pairs: readonly [string, string][] =
      language === 'EN'
        ? [
            ['All toppings ready for ', '! ✨'],
            ['', ' already unlocked! 🧋'],
            ['Free toppings active, ', '! 🎉'],
          ]
        : [
            ['', ' đã mở sẵn full Topping! ✨'],
            ['Full Topping sẵn sàng cho ', '! 🧋'],
            ['', ' gọi Topping thả ga nha! 🎉'],
          ];
    const picked = pairs[Math.floor(Math.random() * pairs.length)];
    return formatCompactSpeechWithLimit(picked[0], displayName, picked[1], maxChars);
  }

  const pairs: readonly [string, string][] =
    language === 'EN'
      ? [
          ['Unlocked all toppings for ', '! 🎉'],
          ['Full Topping pass for ', '! ✨'],
          ['Yay ', ', free toppings unlocked! 🧋'],
          ['Enjoy free toppings, ', '! 💖'],
        ]
      : [
          ['Đã mở full Topping cho ', '! 🎉'],
          ['Mở khóa Topping riêng cho ', '! ✨'],
          ['Chúc mừng ', ' mở full Topping! 🧋'],
          ['', ' được mở full Topping rồi! 💖'],
        ];
  const picked = pairs[Math.floor(Math.random() * pairs.length)];
  return formatCompactSpeechWithLimit(picked[0], displayName, picked[1], maxChars);
}

export function formatTtsRoomJoinGreeting(
  nickname: string,
  language: Language,
  isReturningFollower = false
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (!cleanName || cleanName === GENERIC_TTS_FALLBACK_NAMES[language]) {
    const group = isReturningFollower ? 'followerJoinWelcomeGeneric' : 'joinWelcomeGeneric';
    return pickRandomVariant(getBaristaPhrases(language, group));
  }

  if (isReturningFollower) {
    if (language === 'VI') {
      const composedFollower = composeDialogue(DIALOGUE_INTENT.GREETING_FOLLOWER, { name: cleanName });
      if (composedFollower) return composedFollower;
    }

    const followerVariants: readonly string[] =
      language === 'EN'
        ? [
            `Welcome back ${cleanName}! Ready for your usual drink or trying something new today?`,
            `Hey ${cleanName}, so good to see a regular back in the live! Drop your favorite drink in chat!`,
            `Ooh ${cleanName} is back at the bar! Thanks for hanging out again, what can I brew for you?`,
            `Welcome back ${cleanName}! Always happy to see you here, comment any drink and I will make it now!`,
            `Look who is back! Hey ${cleanName}, your regular free-topping pass is ready whenever you order!`,
            `So happy to see ${cleanName} stop by again! Feel like milk tea, matcha, or salted coffee today?`,
            `Hey hey ${cleanName}! A regular in the house makes the whole bar brighter, what are we shaking?`,
            `Welcome back ${cleanName}, missed you at the counter! Type your favorite combo and I am right on it!`,
          ]
        : [
            `Ôi chào ${cleanName} quay lại quán nha! Hôm nay uống món tủ nào để mình pha liền nè!`,
            `Ơi người quen ${cleanName} ghé lại live rồi nè! Nhắn tên món yêu thích đi mình làm cho nha!`,
            `Chào mừng khách quen ${cleanName} trở lại quầy nha! Hôm nay đổi vị hay vẫn món cũ nè?`,
            `Aaaa thấy ${cleanName} vào xem rồi nha! Cảm ơn bạn luôn ủng hộ quán, thích uống gì cứ comment nha!`,
            `Khách ruột ${cleanName} quay lại kìa! Full topping miễn phí luôn sẵn sàng chờ đơn của bạn nha!`,
            `Thấy ${cleanName} ghé lại là quầy vui hẳn luôn á! Hôm nay bạn muốn uống thanh mát hay béo thơm nè?`,
            `Chào bạn quen ${cleanName} trở lại live nha! Gõ tên món để mình ưu tiên lắc liền cho bạn nè!`,
            `Mừng ${cleanName} ghé lại quán nhỏ tụi mình nha! Chúc bạn có khoảng thời gian xem live thật chill!`,
          ];

    return pickNonRepeatingVariant(
      followerVariants,
      `follower_join_greet_${language}`
    );
  }

  if (language === 'VI') {
    const composedGreeting = composeDialogue(DIALOGUE_INTENT.GREETING_SINGLE, { name: cleanName });
    if (composedGreeting) return composedGreeting;
  }

  const variants: readonly string[] =
    language === 'EN'
      ? [
          `Welcome in ${cleanName}! Drop a drink name in chat and I will make it right away!`,
          `Hey ${cleanName}, welcome to the drink bar! What are you craving today?`,
          `Hi ${cleanName}, glad you stopped by! Type any drink on the menu and I will brew it now!`,
          `Welcome ${cleanName}! My hands are free, comment your favorite drink anytime!`,
          `Hello ${cleanName}! Grab a cozy seat at the bar and pick anything you like off the menu!`,
          `Hey ${cleanName}, nice to meet you! Less ice, less sugar, or hot drinks are all ready to brew!`,
          `Welcome to our little cafe ${cleanName}! Feel free to chat or call out your favorite drink!`,
          `Hi ${cleanName}, thanks for dropping into the live! Let me shake up a refreshing cup for you!`,
        ]
      : [
          `Chào ${cleanName} mới ghé quán nha! Thích uống gì cứ comment mình pha liền nè!`,
          `Ơi chào ${cleanName} mới vào live nha! Nhắn tên món trên menu để mình làm cho nè!`,
          `Hoan nghênh ${cleanName} ghé quầy pha chế nha! Hôm nay bạn muốn uống trà sữa hay cà phê nè?`,
          `Chào mừng ${cleanName} nha! Quán đang rảnh tay, comment tên nước mình pha liền cho bạn luôn!`,
          `Chào mừng ${cleanName} tới tiệm nước nhỏ xinh nha! Cần ít đá hay ít đường cứ dặn mình nhé!`,
          `A ${cleanName} mới vào xem nè, chào bạn thật to luôn! Ngồi chill cùng cả nhà nha!`,
        ];

  return pickNonRepeatingVariant(variants, `room_join_greet_${language}`);
}

/** Spoken reply when a viewer says hi / "chào chị" in chat (pure Vietnamese in VI mode). */
export function formatTtsChatReplyGreeting(
  nickname: string,
  language: Language,
  isSisterGreeting: boolean,
  isReturningFollower = false
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (language === 'VI' && isSisterGreeting && cleanName && cleanName !== GENERIC_TTS_FALLBACK_NAMES.VI) {
    return pickNonRepeatingVariant(buildSisterGreetingVariants(cleanName), 'chat_sister_greet_vi');
  }
  return formatTtsRoomJoinGreeting(nickname, language, isReturningFollower);
}

/** 2–3 viewers greeted together in one line. */
export function formatTtsBatchGreeting(nicknames: readonly string[], language: Language): string {
  const cleanNames = nicknames.map((nickname) => sanitizeTtsNickname(nickname, language));
  if (language === 'VI') {
    const composed = composeDialogue(DIALOGUE_INTENT.GREETING_BATCH, { names: cleanNames });
    if (composed) return composed;
  }
  const joined = language === 'EN' ? cleanNames.join(' and ') : cleanNames.join(' với ');
  if (language === 'EN') {
    return pickNonRepeatingVariant(
      [
        `Welcome in ${joined}! Drop a drink name in chat anytime!`,
        `Hi ${joined}, glad you stopped by the bar!`,
        `Ooh a whole crew arrived! Welcome ${joined}, pick any drink off the menu!`,
        `Hello ${joined}! Make yourselves comfortable and tell me what you want to drink!`,
        `Hey ${joined}, so fun seeing you all drop in together!`,
      ],
      'batch_greeting_en'
    );
  }
  return pickNonRepeatingVariant(
    [
      `Chào ${joined} cùng ghé quán nha!`,
      `Ồ đông vui quá, chào ${joined} ghé quầy pha chế nè!`,
      `Chào ${joined} nha, mỗi bạn chọn một ly yêu thích để mình pha cho nha!`,
      `Mừng ${joined} cùng vào live nhé, chúc cả nhà xem live thật vui!`,
    ],
    'batch_greeting_vi'
  );
}

/** A composed everyday question for a quiet room (Vietnamese), or null to use the fixed idle lines. */
export function formatTtsAmbientChatter(language: Language): string | null {
  return language === 'VI' ? composeDialogue(DIALOGUE_INTENT.IDLE_AMBIENT) : null;
}

const JOIN_BUBBLE_PAIRS_VI: readonly [string, string][] = [
  ['Chào ', ' nha! 👋'],
  ['Hello ', ' ghé quán! ✨'],
  ['Mừng ', ' mới vào! 🌸'],
  ['Hi ', ', uống gì nè? 🧋'],
  ['Chào ', ' nè! Chill nha ☕'],
];

const JOIN_BUBBLE_PAIRS_EN: readonly [string, string][] = [
  ['Hi ', '! 👋'],
  ['Welcome ', '! ✨'],
  ['Hello ', ', drop a drink! 🧋'],
  ['Hey ', ', glad you came! 🌸'],
];

const FOLLOWER_BUBBLE_PAIRS_VI: readonly [string, string][] = [
  ['Mừng ', ' quay lại! 💛'],
  ['Chào khách quen ', '! ✨'],
  ['Ơi ', ' ghé lại nè! 🧋'],
  ['Hello người quen ', '! 💖'],
  ['Khách ruột ', ' tới rồi! 🌟'],
];

const FOLLOWER_BUBBLE_PAIRS_EN: readonly [string, string][] = [
  ['Welcome back ', '! 💛'],
  ['Hey regular ', '! ✨'],
  ['So good to see ', '! 🧋'],
  ['Our VIP regular ', '! 💖'],
];

export function formatJoinGreetingBubble(
  nickname: string,
  language: Language,
  maxChars: number,
  isReturningFollower = false
): string {
  const trimmed = nickname.trim();
  const fallbackName = language === 'EN' ? 'friend' : 'bạn mới';
  const followerFallbackName = language === 'EN' ? 'friend' : 'khách quen';
  const displayName = trimmed || (isReturningFollower ? followerFallbackName : fallbackName);

  let pool: readonly [string, string][];
  if (language === 'EN') {
    pool = isReturningFollower ? FOLLOWER_BUBBLE_PAIRS_EN : JOIN_BUBBLE_PAIRS_EN;
  } else {
    pool = isReturningFollower ? FOLLOWER_BUBBLE_PAIRS_VI : JOIN_BUBBLE_PAIRS_VI;
  }
  const [prefix, suffix] = pool[Math.floor(Math.random() * pool.length)];
  return formatCompactSpeechWithLimit(prefix, displayName, suffix, maxChars);
}

const TTS_MISHAP_LINES: Readonly<Record<Language, Readonly<Record<MishapKind, (name: string) => string>>>> = {
  VI: {
    forgot_topping: (name) => `Ối quên bỏ topping cho ${name}, để mình múc bù gấp đôi liền nha!`,
    wrong_ice: (name) => `Á chết, ${name} dặn không đá mà mình lỡ tay, đợi mình vớt ra nha!`,
    too_much_sugar: (name) => `Ui lỡ tay rót hơi nhiều đường cho ${name} rồi, uống ngọt xíu cho yêu đời nha!`,
    shaker_overflow: (name) => `Hic lắc sung quá trào bọt luôn rồi, mời ${name} nhận ly siêu bọt nha!`,
    dropped_ice: (name) => `Rớt có một cục đá ra ngoài à, không sao đâu ${name} ha!`,
    bonus_topping: (name) => `Quán lỡ tay múc nhầm thêm topping cho ${name}, coi như quán mời nha!`,
    power_flicker: (name) => `Á cúp điện nhẹ rồi ${name} ơi, bật đèn pin điện thoại pha tiếp luôn nha!`,
    foam_volcano: (name) => `Úi chà bọt nổ bồng bềnh như núi luôn rồi, ${name} uống ly siêu bọt mây nha!`,
    spoon_drop: (name) => `Leng keng rớt cái muỗng, đợi mình đổi muỗng sạch cho ${name} liền nha!`,
  },
  EN: {
    forgot_topping: (name) => `Oops, I forgot the topping for ${name}, let me add a double scoop right now!`,
    wrong_ice: (name) => `Oh no, ${name} said no ice and I slipped, give me a sec to scoop it out!`,
    too_much_sugar: (name) => `Oops, a little too much sugar for ${name}, enjoy an extra sweet sip!`,
    shaker_overflow: (name) => `I shook it too hard and it foamed over, here is an extra foamy cup for ${name}!`,
    dropped_ice: (name) => `Just one ice cube fell out, no big deal right ${name}?`,
    bonus_topping: (name) => `I accidentally added an extra topping for ${name}, it is on the house!`,
    power_flicker: (name) => `Whoops a tiny power flicker! Brewing ${name}'s cup by phone flashlight!`,
    foam_volcano: (name) => `Whoa, a giant cloud of foam! Lucky fluffy cup coming up for ${name}!`,
    spoon_drop: (name) => `Clink, dropped the spoon! Grabbing a fresh clean spoon for ${name} right now!`,
  },
};

/** Apology / cover-up line spoken when a brewing mishap happens. */
export function formatTtsMishapMessage(kind: MishapKind, nickname: string, language: Language): string {
  return TTS_MISHAP_LINES[language][kind](sanitizeTtsNickname(nickname, language));
}
