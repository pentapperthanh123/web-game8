import type { CharacterSettings } from './characterCatalog';
import type { PoseTunerState } from './poseTuner';
import type { DrinkBarThemeId } from './themes';
import type { TtsEmotion, TtsEngineSettings } from './tts/types';
import type { WindowTimeMode } from './windowTimePhase';
export type Language = 'EN' | 'VI';

export type DrinkCategoryId =
  | 'coffee'
  | 'milktea'
  | 'fruit_tea'
  | 'soda'
  | 'smoothie'
  | 'juice';

export type RecipePipelineType =
  | 'coffee'
  | 'cacao'
  | 'matcha'
  | 'milktea_boba'
  | 'fruit_tea'
  | 'soda'
  | 'juice_smoothie';

export type FruitGarnishType =
  | 'leaf'
  | 'peach'
  | 'bean'
  | 'berry'
  | 'blueberry'
  | 'passion'
  | 'lime'
  | 'orange'
  | 'watermelon'
  | 'avocado'
  | 'mango'
  | 'lychee'
  | 'guava'
  | 'custard_apple'
  | 'mint'
  | 'mulberry'
  | 'kiwi'
  | 'coconut'
  | 'sapodilla'
  | 'pineapple'
  | 'apple'
  | 'carrot';

export type RecipeId =
  | 'coffee_black'
  | 'coffee_milk'
  | 'bac_xiu'
  | 'coffee_salt'
  | 'cacao'
  | 'coconut_coffee'
  | 'thai_tea'
  | 'thai_red_tea'
  | 'matcha'
  | 'thai_green_tea'
  | 'taro_milk_tea'
  | 'brown_sugar_milk'
  | 'strawberry_milk_tea'
  | 'peach_tea'
  | 'lime_tea'
  | 'strawberry_tea'
  | 'lychee_tea'
  | 'berry_soda'
  | 'passion_soda'
  | 'blue_citrus'
  | 'watermelon_juice'
  | 'avocado_smoothie'
  | 'strawberry_smoothie'
  | 'mango_smoothie'
  | 'guava_juice'
  | 'guava_tea'
  | 'custard_apple_tea'
  | 'mint_soda'
  | 'mulberry_soda'
  | 'peach_soda'
  | 'kiwi_soda'
  | 'custard_apple_smoothie'
  | 'blueberry_smoothie'
  | 'sapodilla_smoothie'
  | 'pineapple_juice'
  | 'apple_juice'
  | 'carrot_juice';

export type BrewToolType =
  | 'chasen'
  | 'shaker'
  | 'coffee_machine'
  | 'soda_pour'
  | 'juicer';

export type BrewStageNumber = 1 | 2 | 3 | 4 | 5;

export type ToppingId =
  | 'boba_pearls'
  | 'white_pearls'
  | 'golden_pearls'
  | 'pudding_jelly'
  | 'coffee_jelly'
  | 'egg_pudding';

/** Fruit flavour shot mixed into a milky base (see shared/flavors.ts). */
export type FlavorShotId = 'strawberry' | 'blueberry' | 'peach';

export type SugarLevel = 'LESS' | 'NORMAL' | 'SWEET';

export type IceLevel = 'NONE' | 'LESS' | 'NORMAL' | 'EXTRA';

export type BartenderMood =
  | 'IDLE'
  | 'BREWING'
  | 'HAPPY'
  | 'CHEERING'
  | 'TIKTOK_DANCE'
  | 'TIRED';

export type RushBanterKind = 'RECRUIT' | 'RAISE_PAY' | 'SELF_CHEER';

export type DrinkPhase = 'IDLE' | 'BREWING' | 'SHOWCASE';

export type AutoBotPace = 'SLOW' | 'NORMAL' | 'FAST';

export type GiftTier = 'SMALL' | 'MEDIUM' | 'LARGE' | 'SUPER';

export type DanceStyle =
  | 'heart_sway'
  | 'groove_wave'
  | 'party_hype'
  | 'super_spin'
  | 'hay_hay'
  | 'lang_la'
  | 'meo_meo'
  | 'rua_tay'
  | 'chat_thit'
  | 'tinh_tang'
  | 'cuoi_ngua'
  | 'apt';

/** Who started the current dance: a gift (donor name + spotlight, top priority) or a like milestone. */
export type DanceSource = 'gift' | 'like';

/** Barista face (eyes + mouth + blush) — resolved every frame from the brew step, dances and the order storm. */
export type BaristaExpression =
  | 'normal'
  | 'focused'
  | 'shaking'
  | 'happy'
  | 'panicked'
  | 'dizzy'
  | 'exhausted';

/** Barista idle animation phases (each one has its own arm / face / motion drawing). */
export type IdleBaristaPhase =
  | 'OPENING_PREP'
  | 'WIPE'
  | 'WAVE_CALL'
  | 'STAND_READY'
  | 'SIP_DRINK'
  | 'PET_NEKO'
  | 'IDLE_GROOVE'
  | 'CHECK_PHONE'
  | 'CHIN_REST'
  | 'POLISH_CUP'
  | 'CHECK_MACHINE'
  | 'LOOK_OUTSIDE'
  | 'ADJUST_APRON'
  | 'STRETCH_YAWN'
  | 'DOZE'
  | 'WAKE_LOOK'
  | 'CROUCH_SEARCH'
  | 'JUGGLE_SHAKER'
  | 'FRIDGE_PEEK'
  | 'HIGHFIVE_FROG'
  | 'TASTE_TEST'
  | 'CHASE_BUBBLE';

/** Randomly picked idle actions while the shop has no customers. */
export type IdleActionId =
  | 'opening_sequence'
  | 'wipe_counter'
  | 'wave_invite'
  | 'sip_drink'
  | 'pet_cat'
  | 'light_dance'
  | 'scroll_phone'
  | 'daydream'
  | 'polish_cup'
  | 'check_machine'
  | 'look_outside'
  | 'adjust_apron'
  | 'sleep_sequence'
  | 'crouch_search'
  | 'juggle_shaker'
  | 'fridge_peek'
  | 'highfive_frog'
  | 'taste_test'
  | 'chase_bubble';

/** Funny brewing mishaps ("pha lỗi hài hước"); every one is fixed on the spot and the cup is still served. */
export type MishapKind =
  | 'forgot_topping'
  | 'wrong_ice'
  | 'too_much_sugar'
  | 'shaker_overflow'
  | 'dropped_ice'
  | 'bonus_topping'
  | 'power_flicker'
  | 'foam_volcano'
  | 'spoon_drop';

/** Mishap attached to a brewing drink: progress freezes at `atProgress` for `durationMs` while it plays out. */
export interface DrinkMishap {
  kind: MishapKind;
  atProgress: number;
  durationMs: number;
  /** Epoch ms when the hold started; undefined until progress reaches `atProgress`. */
  startedAt?: number;
}

/** Like-cycle milestones, in firing order within one cycle. */
export type LikeMilestoneKind = 'SPEED_BOOST' | 'LIKE_DANCE_1' | 'LIKE_DANCE_2';

export type DanceSfxKind =
  | 'dance_sparkle'
  | 'dance_heart_pop'
  | 'dance_heart_crack'
  | 'dance_bow_draw'
  | 'dance_bow_shoot'
  | 'dance_frog_hit'
  | 'dance_punch_whoosh'
  | 'dance_boing_hop'
  | 'dance_swish'
  | 'dance_clap'
  | 'dance_shutter'
  | 'dance_spin_magic'
  | 'dance_confetti_pop'
  | 'dance_chakra_charge'
  | 'dance_shuriken'
  | 'dance_hoof_clop'
  | 'dance_whip_crack'
  | 'dance_glint_shine'
  | 'dance_stack_slap'
  | 'dance_wobble_shake'
  | 'dance_meow'
  | 'dance_bubble_rub'
  | 'dance_chop_thud'
  | 'dance_crowd_cheer'
  | 'dance_crowd_applause'
  | 'dance_party_horn';

export type SfxKind =
  | 'cup_place'
  | 'sugar_click'
  | 'ice_clink'
  | 'matcha_scoop'
  | 'chasen'
  | 'whip_froth'
  | 'shaker'
  | 'cafe_drip'
  | 'soda_fizz'
  | 'juicer'
  | 'pour'
  | 'topping'
  | 'lid_snap'
  | 'straw_insert'
  | 'chime'
  | 'signature'
  | 'gift_chime'
  | 'chat_pop'
  | 'like_pop'
  | 'wake_pop'
  | 'yawn'
  | 'startled'
  | 'smoke_poof'
  | 'dance_jingle'
  | DanceSfxKind;

export type CoreEventType =
  | 'CHAT'
  | 'GIFT'
  | 'LIKE'
  | 'JOIN'
  | 'FOLLOW'
  | 'SHARE'
  | 'ROOM_STATS'
  | 'SESSION_STATUS';

export interface ViewerProfile {
  id: string;
  nickname: string;
  avatarUrl?: string;
}

export interface NormalizedLiveEvent {
  type: CoreEventType;
  /** Same value on every instance that receives this event (dedupes gifts across synced stages). */
  eventId?: string;
  platform?: string;
  source?: 'REAL' | 'SIMULATOR' | 'AUTOBOT';
  timestamp: number;
  user?: ViewerProfile;
  text?: string;
  cleanText?: string;
  giftId?: string | number;
  giftName?: string;
  coinValue?: number;
  repeatCount?: number;
  isStreakEnd?: boolean;
  count?: number;
  viewerCount?: number;
  activeUserIds?: string[];
  /** TikTok member join metadata: followRole >= 1 or subscriber/super-fan means returning follower. */
  followRole?: number;
  isFollower?: boolean;
}

export type TikTokConnectionState =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'ERROR';

export type LivePlatformId = 'tiktok' | 'youtube' | 'twitch' | 'nimotv' | 'gateway';

export interface ConnectorStatusItem {
  connectorId: string;
  platform: string;
  label: string;
  status: TikTokConnectionState;
  targetId: string;
  roomId?: string;
  lastError: string;
  reconnectAttempt?: number;
  nextRetryAt?: number | null;
}

export interface TikTokStatusPayload {
  status: TikTokConnectionState;
  username: string;
  platform?: string;
  connectorId?: string;
  roomId?: string;
  error?: string;
  attempt?: number;
  nextRetryAt?: number | null;
}

export type TikTokCheckStatusCode =
  | 'LIVE'
  | 'OFFLINE'
  | 'USER_NOT_FOUND'
  | 'BLOCKED'
  | 'ERROR';

export interface TikTokCheckResult {
  success: boolean;
  status: TikTokCheckStatusCode;
  username: string;
  roomId?: string;
  title?: string;
  streamerNickname?: string;
  viewerCount?: number;
  isLive: boolean;
  latencyMs: number;
  connectorVersion: string;
  message: string;
  checkedAt: number;
  details?: {
    rawStatus?: number;
    activeSessionStatus: string;
    hasActiveConnection: boolean;
    activeRoomId?: string;
  };
}

export interface DrinkOrder {
  orderId: string;
  /** Quick random order ("me" / "em" / "tui" / "random"): the bar picked the drink. */
  isHousePick?: boolean;
  user: ViewerProfile;
  recipeId: RecipeId;
  toppings: ToppingId[];
  sugarLevel: SugarLevel;
  iceLevel: IceLevel;
  isHot?: boolean;
  isSeparateIce?: boolean;
  isExtraBold?: boolean;
  isExtraCreamy?: boolean;
  hasChatSizeRequest?: boolean;
  hasChatToppingRequest?: boolean;
  flavorSwitchCount?: number;
  modifierUpdateCount?: number;
  isVip: boolean;
  /** True if user has gifted during this session or this order is VIP. */
  hasVipBadge?: boolean;
  /** True if user has followed during this session. */
  hasFollowerBadge?: boolean;
  isSignature: boolean;
  isGlowUpgraded: boolean;
  secretComboName?: string;
  /** Fruit flavour mixed in ("matcha dâu"): purée layer at the cup bottom + special name. */
  flavorShot?: FlavorShotId;
  /** Viewer asked for a drink that normally has pearls "không trân châu". */
  noBuiltInPearls?: boolean;
  /** Toppings asked for before a Follow/Share: added to this cup if the viewer follows or shares while it is made. */
  lockedToppings?: ToppingId[];
  createdAt: number;
  lastActiveAt?: number;
  /** Admin mishap test: this order always gets this mishap (bypasses rate & cooldown). */
  forcedMishap?: MishapKind;
}

export interface ActiveDrink extends DrinkOrder {
  progress: number; // 0 to 100
  mishap?: DrinkMishap;
  /** Flan fetched from the fridge: brew holds at FLAN_FETCH.AT_PROGRESS for `durationMs`. */
  flanFetch?: { startedAt: number; durationMs: number };
  phase: DrinkPhase;
  showcaseRemainingMs: number;
  lastUpdatedAt: number;
}

export interface FinishedDrink {
  orderId: string;
  isHousePick?: boolean;
  user: ViewerProfile;
  recipeId: RecipeId;
  toppings: ToppingId[];
  isVip: boolean;
  /** True if user has gifted during this session or this order is VIP. */
  hasVipBadge?: boolean;
  /** True if user has followed during this session. */
  hasFollowerBadge?: boolean;
  isSignature: boolean;
  secretComboName?: string;
  flavorShot?: FlavorShotId;
  noBuiltInPearls?: boolean;
  completedAt: number;
  mishapKind?: MishapKind;
  /** Gift glow upgrade (medium+ gift): golden aura behind the cup. */
  isGlowUpgraded?: boolean;
}

export interface GuestBubble {
  id: string;
  userId: string;
  nickname: string;
  text: string;
  slotIndex: number;
  expiresAt: number;
}

export interface BartenderSpeech {
  text: string;
  expiresAt: number;
  /** Donor identity when thanking a gift (renders the circular avatar inside the top banner). */
  donorNickname?: string;
  donorAvatarUrl?: string;
  /** True when the banner is a gift/donate thank-you (kept visible when donate-only mode is on). */
  isDonate?: boolean;
}

export interface InventorySlot {
  recipeId: RecipeId;
  currentMl: number;
  maxMl: number;
  restockAt: number | null;
}

export type DrinkInventoryMap = Record<RecipeId, InventorySlot>;

export type ChatbotProvider =
  | 'gemini'
  | 'ollama'
  | 'openrouter'
  | 'zenmux'
  | 'qwen'
  | 'openai'
  | 'custom';

export type ChatbotTriggerMode = 'all_non_order' | 'questions_only' | 'mention_only';

export interface ChatbotProviderSlot {
  id: string;
  provider: ChatbotProvider;
  enabled: boolean;
  model: string;
  baseUrl?: string;
  apiKey?: string;
  /** Server-reported flag indicating a key is safely stored on disk. */
  hasStoredKey?: boolean;
  /** Admin action flag to wipe a previously persisted key on save. */
  clearApiKey?: boolean;
}

export interface ChatbotConfig {
  enabled: boolean;
  provider: ChatbotProvider;
  model: string;
  baseUrl?: string;
  /** Optional API key override from Admin; stripped from client snapshots. */
  apiKey?: string;
  /** Ordered pluggable provider chain (primary -> fallbacks). */
  providers?: ChatbotProviderSlot[];
  personaPrompt: string;
  globalCooldownSec: number;
  perUserCooldownSec: number;
  maxReplyChars: number;
  replyToGreetings: boolean;
  triggerMode?: ChatbotTriggerMode;
  mentionKeywords?: string;
  ignoreEmojiOnly?: boolean;
  updatedAt?: number;
}

export interface ChatbotReplyLogEntry {
  id: string;
  timestamp: number;
  username: string;
  comment: string;
  reply: string;
  provider: ChatbotProvider;
  model?: string;
  isTest?: boolean;
}

export interface DrinkBarConfig {
  language: Language;
  brewDurationSec: number;
  sfxEnabled: boolean;
  sfxMusicEnabled: boolean;
  bgmEnabled: boolean;
  ttsEnabled: boolean;
  masterVolume: number;
  micMode: boolean;
  showSafeZone: boolean;
  /** Host switch for the "KHÁCH HÀNG VIP" board; even when on, it only appears once someone is on it. */
  showVipLeaderboard: boolean;
  speechBannerDonateOnly?: boolean;
  /** Volume (0-1) of the gift overlay sounds (combo ting/pop, x10 confetti), on top of the master volume. */
  giftOverlaySfxVolume?: number;
  defaultCapacityMl: number;
  autoRestockEnabled: boolean;
  unlimitedInventory: boolean;
  maxOrdersPerUser: number; // 0 = unlimited orders per viewer
  ordersPaused?: boolean;
  ordersPausedUpdatedAt?: number;
  /** Auto-spawn a virtual guest order when the bar stays completely empty. */
  idleAutoOrderEnabled?: boolean;
  idleAutoOrderUpdatedAt?: number;
  /** Auto-greet newly joined viewers when the live room is quiet and the barista is free. */
  joinGreetingEnabled?: boolean;
  joinGreetingUpdatedAt?: number;
  /** Active visual concept theme (`default` | `noel`, extensible). */
  themeId?: DrinkBarThemeId;
  themeUpdatedAt?: number;
  /** Mishap chance per order in percent (0 = off); doubled during an order storm. */
  mishapRatePercent?: number;
  /** AI comment chatbot configuration. */
  chatbot?: ChatbotConfig;
}

export interface PendingDanceItem {
  id: string;
  nickname: string;
  tier: GiftTier;
  style: DanceStyle;
  durationMs: number;
  thanksText: string;
  isManual?: boolean;
  /** Gift dances: the donor (normalized user id); the Cupid arrow aims at them when they stand on the floor. */
  donorUserId?: string;
  donorAvatarUrl?: string;
  createdAt: number;
}

/**
 * One gift combo ("Rose x30"): every tick of the same gift from the same viewer within the combo window is
 * merged into this entry, so a combo gets one dance and one thank-you instead of one per tick.
 */
export interface GiftBurst {
  userId: string;
  nickname: string;
  /** Donor photo, shown on the gift alert card. */
  avatarUrl?: string;
  giftName: string;
  /** Gifts in the combo so far (TikTok streak count when known). */
  count: number;
  /** Coins of the whole combo so far. */
  coins: number;
  startedAt: number;
  lastTickAt: number;
  /** TikTok reported the combo's last tick, or it timed out. */
  isFinal: boolean;
  /** Highest big-gift show (1-based rank in GIFT_SPECTACLE_LADDER) this combo already started; 0 = none. */
  spectacleRank?: number;
  /** Highest GIFT_REWARD_LADDER rank this combo already reached (its sting played); 0 = none. */
  rewardRank?: number;
}

/** Big-gift shows, by rising price: golden hour, then a party for the whole shop, then an honorary owner. */
export type GiftSpectacleKind = 'GOLDEN_HOUR' | 'SHOP_PARTY' | 'HONORARY_OWNER' | 'STAR_NIGHT' | 'LEGEND';

/** Audio sting of a gift reward rung (files in shared/audio/stinger-<id>.mp3). */
export type GiftStingerId = 'sparkle' | 'golden' | 'party' | 'crown' | 'galaxy' | 'legend';

/** Room-wide free topping treat unlocked by a gift (active while now < until). */
export interface FreeToppingTreat {
  userId: string;
  nickname: string;
  avatarUrl?: string;
  startedAt: number;
  until: number;
}

/** Timed café theme override unlocked by a gift (active while now < until). */
export interface ThemeTreat {
  themeId: DrinkBarThemeId;
  userId: string;
  nickname: string;
  avatarUrl?: string;
  startedAt: number;
  until: number;
}

/** The big-gift show running on stage (active while now < until). */
export interface GiftSpectacle {
  kind: GiftSpectacleKind;
  userId?: string;
  nickname: string;
  avatarUrl?: string;
  coins?: number;
  startedAt: number;
  until: number;
  /** Remaining show ms frozen while the barista is dancing / preparing to dance. */
  pausedRemainingMs?: number;
}

/** Recent gift arrival for stage micro-flash, donor spotlight toast and chibi crowd cheer (synced across stages). */
export interface GiftFlashEvent {
  id: string;
  userId: string;
  nickname: string;
  avatarUrl?: string;
  giftName: string;
  coins: number;
  rewardRank: number;
  spectacleKind?: GiftSpectacleKind;
  /** Timestamp of the last arrival/rank-up FX (flash + shake); intermediate combo ticks keep this steady. */
  fxAt: number;
  at: number;
}

export type SocialActionKind = 'FOLLOW' | 'SHARE';

/** Follows / shares arriving close together, thanked as one ("Cảm ơn Lan +3 bạn đã follow!"). */
export interface SocialThanksBatch {
  kind: SocialActionKind;
  /** First few names, shown and spoken. */
  names: string[];
  total: number;
  openedAt: number;
  lastAt: number;
}

/** Who was already thanked (follow once per live, share once per SOCIAL_THANKS_RULES.SHARE_REPEAT_MS). */
export interface SocialThanksLogEntry {
  userId: string;
  kind: SocialActionKind;
  at: number;
}

/** Donor whose name is on the shop sign ("QUÁN CỦA Lan") until `until`, granting shop-wide owner perks. */
export type HonoraryOwnerTier = 'HONORARY' | 'OWNER';

export interface HonoraryOwner {
  userId?: string;
  nickname: string;
  avatarUrl?: string;
  coins?: number;
  tier?: HonoraryOwnerTier;
  startedAt?: number;
  until: number;
}

export interface VipLeaderEntry {
  userId: string;
  nickname: string;
  avatarUrl?: string;
  totalCoins: number;
  lastGiftAt?: number;
}

export type LiveTickerKind = 'join' | 'chat' | 'gift' | 'like';

export interface LiveTickerItem {
  text: string;
  kind: LiveTickerKind;
  ts: number;
}

export type WeatherKind = 'clear' | 'sunset' | 'rain' | 'cozy_night';

export const WEATHER_MODES = ['auto', 'clear', 'sunset', 'rain', 'cozy_night'] as const;
export type WeatherMode = (typeof WEATHER_MODES)[number];

export function isWeatherMode(value: unknown): value is WeatherMode {
  return typeof value === 'string' && (WEATHER_MODES as readonly string[]).includes(value);
}

export const WINDOW_NATURE_TRIGGERS = ['birds', 'wind', 'shower'] as const;
export type WindowNatureTriggerKind = (typeof WINDOW_NATURE_TRIGGERS)[number];

export function isWindowNatureTriggerKind(value: unknown): value is WindowNatureTriggerKind {
  return (
    typeof value === 'string' && (WINDOW_NATURE_TRIGGERS as readonly string[]).includes(value)
  );
}

export interface CustomerHistoryEntry {
  orderCount: number;
  lastRecipeId?: RecipeId;
}

export interface DrinkBarLiveState {
  config: DrinkBarConfig;
  resetEpoch: number;
  activeDrink: ActiveDrink | null;
  secondaryDrink: ActiveDrink | null;
  activeSlots: [ActiveDrink | null, ActiveDrink | null];
  vipQueue: DrinkOrder[];
  normalQueue: DrinkOrder[];
  finishedShelf: FinishedDrink[];
  inventory: DrinkInventoryMap;
  todayDoneCount: number;
  sessionVipCount?: number;
  bartenderMood: BartenderMood;
  bartenderSpeech: BartenderSpeech | null;
  speedBoostUntil: number;
  waveUntil: number;
  tiredUntil?: number;
  rushAction?: RushBanterKind;
  /** Hearts collected in the current like cycle (0 .. LIKE_CYCLE_MAX - 1). */
  heartGoalProgress?: number;
  turboUntil?: number;
  /** Remaining turbo ms frozen while the barista is dancing / preparing to dance. */
  turboPausedRemainingMs?: number;
  danceUntil: number;
  danceSource?: DanceSource;
  /** Donor of the gift dance playing now (normalized user id); null for like / Admin dances. */
  danceDonorUserId?: string | null;
  /** Epoch until which a gift/manual dance is pre-activating while TTS speaks its thank-you line. */
  pendingDanceSpeechUntil?: number;
  /** Orders served without a mishap since the last one (mishap cooldown). */
  ordersSinceMishap?: number;
  danceStartedAt: number;
  danceTier: GiftTier;
  danceStyle: DanceStyle;
  pendingDances?: PendingDanceItem[];
  vipLeaderboard?: VipLeaderEntry[];
  /**
   * Gift events already applied (newest last). Travels with snapshots: an instance that adopted a peer's
   * snapshot skips the same gift when its own copy of the event arrives later.
   */
  recentGiftEventIds?: string[];
  /** Recent gift combos (newest last); see GiftBurst. */
  giftBursts?: GiftBurst[];
  giftSpectacle?: GiftSpectacle | null;
  honoraryOwner?: HonoraryOwner | null;
  freeToppingTreat?: FreeToppingTreat | null;
  themeTreat?: ThemeTreat | null;
  lastGiftEvent?: GiftFlashEvent | null;
  socialThanks?: SocialThanksBatch | null;
  socialThanksLog?: SocialThanksLogEntry[];
  /** Last gift (time + tier): the sunflower frog mascot cheers for a few seconds after it (synced to every stage). */
  giftCheerAt?: number;
  giftCheerTier?: GiftTier;
  /** Gift cheer length: the reward rung's beats at the tempo of the music playing when the gift arrived. */
  giftCheerDurationMs?: number;
  guestBubbles: GuestBubble[];
  unlockedToppingUserIds: string[];
  vipUsers?: Record<string, GiftTier>;
  followedUserIds?: string[];
  customerHistory?: Record<string, CustomerHistoryEntry>;
  lastLiveTicker?: LiveTickerItem | null;
  recentChatbotReplies?: ChatbotReplyLogEntry[];
  lastEventAt: number;
}

export type DrinkBarAdminActionName =
  | 'SET_LANGUAGE'
  | 'SET_MENU_CATEGORY'
  | 'SET_BREW_DURATION'
  | 'SET_SFX_ENABLED'
  | 'SET_MUSIC_ENABLED'
  | 'SET_BGM_ENABLED'
  | 'SET_TTS_ENABLED'
  | 'SET_MASTER_VOLUME'
  | 'SET_MIC_MODE'
  | 'SET_SAFE_ZONE'
  | 'SET_VIP_LEADERBOARD'
  | 'SET_SPEECH_BANNER_DONATE_ONLY'
  | 'SET_GIFT_OVERLAY_SFX_VOLUME'
  | 'COMPLETE_NOW'
  | 'ADD_TOPPING'
  | 'NEXT_CUSTOMER'
  | 'CLEAR_SHELF'
  | 'RESET_DEFAULT'
  | 'FORCE_IDLE_SLEEP'
  | 'TRIGGER_RUSH_FATIGUE'
  | 'TRIGGER_TURBO_BOOST'
  | 'CLEAR_HONORARY_OWNER'
  | 'TRIGGER_TIKTOK_DANCE'
  | 'SET_BREW_PROGRESS'
  | 'RESTOCK_RECIPE'
  | 'RESTOCK_ALL'
  | 'SET_DEFAULT_CAPACITY'
  | 'SET_AUTO_RESTOCK'
  | 'SET_UNLIMITED_INVENTORY'
  | 'SET_MAX_ORDERS_PER_USER'
  | 'SET_ORDERS_PAUSED'
  | 'SET_IDLE_AUTO_ORDER'
  | 'SET_JOIN_GREETING'
  | 'SET_THEME'
  | 'SPEAK_CUSTOM_TEXT'
  | 'UNLOCK_USER_TOPPINGS'
  | 'TEST_BARISTA_EXPRESSION'
  | 'SET_MISHAP_RATE'
  | 'TEST_MISHAP'
  | 'SET_TTS_SETTINGS'
  | 'SET_FROG_MASCOT'
  | 'TEST_FROG_MASCOT'
  | 'SET_WINDOW_TIME_MODE'
  | 'SET_WEATHER_MODE'
  | 'TRIGGER_WINDOW_NATURE'
  | 'SET_CHARACTER_SETTINGS'
  | 'SET_POSE_TUNER'
  | 'SET_CHATBOT_CONFIG'
  | 'TEST_CHATBOT_REPLY';

export interface DrinkBarAdminActionPayload {
  language?: Language;
  category?: DrinkCategoryId;
  brewDurationSec?: number;
  sfxEnabled?: boolean;
  sfxMusicEnabled?: boolean;
  bgmEnabled?: boolean;
  ttsEnabled?: boolean;
  masterVolume?: number;
  micMode?: boolean;
  showSafeZone?: boolean;
  showVipLeaderboard?: boolean;
  speechBannerDonateOnly?: boolean;
  giftOverlaySfxVolume?: number;
  toppingId?: ToppingId;
  danceTier?: GiftTier;
  danceStyle?: DanceStyle;
  /** Test preview speed of a TRIGGER_TIKTOK_DANCE (1 = normal, 1.3 = 30% faster music and moves). */
  danceTempoScale?: number;
  baristaExpression?: BaristaExpression;
  mishapRatePercent?: number;
  mishapKind?: MishapKind | 'random';
  progress?: number;
  recipeId?: RecipeId;
  addMl?: number;
  defaultCapacityMl?: number;
  autoRestockEnabled?: boolean;
  unlimitedInventory?: boolean;
  maxOrdersPerUser?: number;
  ordersPaused?: boolean;
  ordersPausedUpdatedAt?: number;
  idleAutoOrderEnabled?: boolean;
  idleAutoOrderUpdatedAt?: number;
  joinGreetingEnabled?: boolean;
  joinGreetingUpdatedAt?: number;
  themeId?: DrinkBarThemeId;
  themeUpdatedAt?: number;
  speechText?: string;
  showSpeechBubble?: boolean;
  /** Voice engine chain chosen in the Admin (SET_TTS_SETTINGS). */
  ttsSettings?: TtsEngineSettings;
  /** Sunflower frog mascot on/off (SET_FROG_MASCOT). */
  frogMascotEnabled?: boolean;
  /** Frog animation to preview for a few seconds (TEST_FROG_MASCOT). */
  frogMascotTestMode?: 'SHAKING' | 'FRANTIC' | 'CHEER';
  /** Window sky: follow the clock (`auto`) or force a phase to test it (SET_WINDOW_TIME_MODE). */
  windowTimeMode?: WindowTimeMode;
  /** Ambient weather: cycle automatically (`auto`) or lock a weather mood (SET_WEATHER_MODE). */
  weatherMode?: WeatherMode;
  /** Instant outdoor window effect trigger (TRIGGER_WINDOW_NATURE). */
  windowNatureTrigger?: WindowNatureTriggerKind;
  /** Barista character model, outfit skin and debug skeleton (SET_CHARACTER_SETTINGS). */
  characterSettings?: CharacterSettings;
  /** Admin-only manual pose tuner override and scrub state (SET_POSE_TUNER). */
  poseTuner?: PoseTunerState;
  userId?: string;
  nickname?: string;
  unlocked?: boolean;
  chatbotConfig?: ChatbotConfig;
  chatbotTestComment?: {
    nickname: string;
    text: string;
  };
}

export type DrinkBarSyncMessage =
  | {
      type: 'LIVE_EVENT';
      eventId: string;
      event: NormalizedLiveEvent;
      timestamp: number;
    }
  | {
      type: 'ADMIN_ACTION';
      eventId: string;
      action: DrinkBarAdminActionName;
      payload?: DrinkBarAdminActionPayload;
      timestamp: number;
    }
  | {
      type: 'STATE_SNAPSHOT';
      senderId?: string;
      snapshot: DrinkBarLiveState;
      timestamp: number;
    }
  | {
      type: 'REQUEST_SNAPSHOT';
      timestamp: number;
    }
  | {
      type: 'RELAY_SFX';
      kind: SfxKind;
      tier?: GiftTier;
      danceStyle?: DanceStyle;
      pitchScale?: number;
      /** dance_jingle: planned dance length (whole routines). */
      danceDurationMs?: number;
      /** dance_jingle: the dance's start time (picks its music variant). */
      danceStartedAt?: number;
      timestamp: number;
    }
  | {
      type: 'RELAY_GIFT_STINGER';
      id: GiftStingerId;
      timestamp: number;
    }
  | {
      type: 'RELAY_TTS';
      action: 'SPEAK' | 'CANCEL' | 'DONE';
      utteranceId?: number;
      text?: string;
      fallbackTexts?: readonly string[];
      language?: Language;
      emotion?: TtsEmotion;
      volume?: number;
      rate?: number;
      pitch?: number;
      timestamp: number;
    };
