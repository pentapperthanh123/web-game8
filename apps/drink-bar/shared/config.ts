import type { PricedGift } from './giftMatch';
import { DEFAULT_DRINK_BAR_THEME_ID, DRINK_BAR_THEME_STORAGE_KEY, type DrinkBarThemeId } from './themes';
import type {
  AutoBotPace,
  BaristaExpression,
  DanceStyle,
  DrinkBarConfig,
  GiftSpectacleKind,
  GiftStingerId,
  IdleActionId,
  IdleBaristaPhase,
  LikeMilestoneKind,
  MishapKind,
  RecipeId,
  SfxKind,
  IceLevel,
  SugarLevel,
  ToppingId,
} from './types';

export const DRINK_BAR_PORTS = {
  CLIENT: 8070,
  ADMIN: 8071,
  SERVER: 4000,
} as const;

export const DRINK_BAR_SYNC_CHANNEL = 'DRINK_BAR_LIVE_SYNC_V1' as const;

export const DRINK_BAR_SOCKET_EVENTS = {
  SYNC: 'drinkbar:sync',
  STATE: 'drinkbar:state',
} as const;

export const DRINK_BAR_STORAGE_KEYS = {
  LAST_TIKTOK_ID: 'drink_bar_last_tiktok_id',
  LAST_PLATFORM: 'drink_bar_last_platform',
  ADMIN_PREFS: 'drink_bar_admin_prefs_v1',
  SHOW_LIVE_PREVIEW: 'drink_bar_show_live_preview',
  MANUAL_TTS_HISTORY: 'drink_bar_manual_tts_history_v1',
  UNLOCKED_TOPPING_USERS: 'drink_bar_unlocked_topping_users_v1',
  MISHAP_RATE: 'drink_bar_mishap_rate',
  IDLE_AUTO_ORDER: 'drink_bar_idle_auto_order_v1',
  JOIN_GREETING: 'drink_bar_join_greeting_v1',
  FROG_MASCOT: 'drink_bar_frog_mascot_v1',
  /** Barista character model + outfit skin chosen in the Admin (shared/characterCatalog.ts). */
  CHARACTER_SETTINGS: 'drink_bar_character_settings_v1',
  THEME: DRINK_BAR_THEME_STORAGE_KEY,
  LIVE_STATE_SNAPSHOT: 'drink_bar_live_state_v1',
  CHATBOT_CONFIG: 'drink_bar_chatbot_config_v1',
} as const;

export const DEFAULT_TIKTOK_USERNAME = 'bap.daily.lifestyle99' as const;
export const TIKTOK_ROOM_ID_REGEX = /^\d{15,22}$/;
export const DEFAULT_TIKTOK_ROOM_ID = '7713147571686476565' as const;
export const SHOP_PLAQUE_TITLE = '♡ BẮP DAILY ♡' as const;

export const CONNECTOR_API_ENDPOINTS = {
  LIST: '/api/connectors',
  CONNECT: '/api/connectors/connect',
  DISCONNECT: '/api/connectors/disconnect',
  CHECK: (id: string) => `/api/connectors/${encodeURIComponent(id)}/check`,
} as const;

export const TIKTOK_API_ENDPOINTS = {
  CHECK: '/api/tiktok/check',
  CONNECT: '/api/tiktok/connect',
  DISCONNECT: '/api/tiktok/disconnect',
} as const;

export const DRINK_BAR_LOCAL_SYNC_ENDPOINTS = {
  EVENTS: '/api/drinkbar-sync/events',
  EMIT: '/api/drinkbar-sync/emit',
} as const;

export const DRINK_BAR_CHATBOT_ENDPOINTS = {
  REPLY: '/api/drinkbar-chatbot/reply',
  STATUS: '/api/drinkbar-chatbot/status',
  CONFIG: '/api/drinkbar-chatbot/config',
  TEST_PROVIDER: '/api/drinkbar-chatbot/test-provider',
} as const;

export const CHATBOT_PROVIDER_ORDER = [
  'gemini',
  'ollama',
  'openrouter',
  'zenmux',
  'qwen',
  'openai',
  'custom',
] as const;

export interface ChatbotProviderPreset {
  id: (typeof CHATBOT_PROVIDER_ORDER)[number];
  label: string;
  protocol: 'gemini' | 'openai_compat';
  defaultBaseUrl: string;
  defaultModel: string;
  requiresApiKey: boolean;
}

export const CHATBOT_PROVIDER_PRESETS: Record<
  (typeof CHATBOT_PROVIDER_ORDER)[number],
  ChatbotProviderPreset
> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    protocol: 'gemini',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
    defaultModel: 'gemini-flash-latest',
    requiresApiKey: true,
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama (Local)',
    protocol: 'openai_compat',
    defaultBaseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'qwen2.5:7b',
    requiresApiKey: false,
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    protocol: 'openai_compat',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openrouter/free',
    requiresApiKey: true,
  },
  zenmux: {
    id: 'zenmux',
    label: 'ZenMux',
    protocol: 'openai_compat',
    defaultBaseUrl: 'https://zenmux.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    requiresApiKey: true,
  },
  qwen: {
    id: 'qwen',
    label: 'Qwen (DashScope)',
    protocol: 'openai_compat',
    defaultBaseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    requiresApiKey: true,
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    protocol: 'openai_compat',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    requiresApiKey: true,
  },
  custom: {
    id: 'custom',
    label: 'Custom (OpenAI-Compatible)',
    protocol: 'openai_compat',
    defaultBaseUrl: 'http://127.0.0.1:1234/v1',
    defaultModel: 'local-model',
    requiresApiKey: false,
  },
};

export const CHATBOT_RULES = {
  DEFAULT_ENABLED: false,
  DEFAULT_PROVIDER: 'gemini' as const,
  DEFAULT_GEMINI_MODEL: CHATBOT_PROVIDER_PRESETS.gemini.defaultModel,
  DEFAULT_OPENAI_MODEL: CHATBOT_PROVIDER_PRESETS.openai.defaultModel,
  MAX_PROVIDER_SLOTS: 8,
  DEFAULT_GLOBAL_COOLDOWN_SEC: 10,
  DEFAULT_PER_USER_COOLDOWN_SEC: 45,
  MIN_COOLDOWN_SEC: 2,
  MAX_COOLDOWN_SEC: 300,
  DEFAULT_MAX_REPLY_CHARS: 130,
  MIN_REPLY_CHARS: 40,
  MAX_REPLY_CHARS: 220,
  MAX_COMMENT_CHARS: 200,
  MAX_TRACKED_USERS: 300,
  MAX_RECENT_LOGS: 25,
  MAX_WAITING_ORDERS_FOR_CHAT: 8,
  REQUEST_TIMEOUT_MS: 12000,
  DEFAULT_TRIGGER_MODE: 'all_non_order' as const,
  DEFAULT_MENTION_KEYWORDS: '!bot, @bot, bắp, chị ơi, quán ơi',
  DEFAULT_IGNORE_EMOJI_ONLY: true,
  DEFAULT_PERSONA_VI:
    'Bạn là Bắp, cô chủ quán nước dễ thương đang livestream TikTok Drink Bar. Trả lời comment thân thiện, hài hước nhẹ nhàng, tự nhiên như đang nói chuyện trên live, tối đa 1-2 câu ngắn (dưới 130 ký tự), không dùng markdown hay emoji quá nhiều. Nếu khách hỏi cách gọi món, hướng dẫn nhắn tên món (matcha, trà đào, trà sữa thái, cà phê sữa, trà chanh, cacao, soda dâu, soda chanh xanh).',
  DEFAULT_PERSONA_EN:
    'You are Bap, a friendly cafe barista hosting a TikTok Live Drink Bar. Reply to viewer comments warmly and concisely in 1-2 short sentences (under 130 chars), natural spoken tone without markdown. If asked how to order, tell them to type a drink name (matcha, peach tea, thai tea, coffee milk, lime tea, cacao, berry soda, blue citrus).',
} as const;

export const COPY_FEEDBACK_DURATION_MS = 1600 as const;

export const STAGE_METRICS = {
  WIDTH: 720,
  HEIGHT: 1080,
  TARGET_FPS: 30,
  FRAME_INTERVAL_MS: 1000 / 30,
  DEVICE_PIXEL_RATIO: 1,
  MAX_PARTICLES: 60,
  HEADER_TOP_Y: 16,
  HEADER_END_Y: 74,
  SHELF_START_Y: 84,
  SHELF_END_Y: 235,
  LEFT_COL_X: 24,
  LEFT_COL_WIDTH: 224,
  GIFT_CARD_START_Y: 255,
  GIFT_CARD_END_Y: 455,
  QUEUE_CARD_START_Y: 472,
  QUEUE_CARD_END_Y: 745,
  COUNTER_TOP_Y: 660,
  COUNTER_END_Y: 828,
  CUP_LEFT_X: 362,
  CUP_RIGHT_X: 454,
  CUP2_LEFT_X: 498,
  CUP2_RIGHT_X: 590,
  CUP_TOP_Y: 420,
  CUP_BOTTOM_Y: 685,
  BARTENDER_LEFT_X: 270,
  BARTENDER_RIGHT_X: 690,
  BARTENDER_TOP_Y: 375,
  BARTENDER_BOTTOM_Y: 680,
  GUESTS_START_X: 305,
  GUESTS_END_X: 635,
  GUESTS_TOP_Y: 680,
  GUESTS_BOTTOM_Y: 956,
  /** Lobby floor mat (waiting lane + empty-lobby CTA); its bottom stays above the TikTok chat zone. */
  LOBBY_MAT_TOP_Y: 834,
  LOBBY_MAT_BOTTOM_Y: 952,
  /** TikTok LIVE chat overlays everything from here down: keep stage content above it. */
  SAFE_CHAT_START_Y: 960,
} as const;

export const DRINK_BAR_PALETTE = {
  OUTLINE: '#3B2820',
  /** Barista skin (face, arms, hands). */
  SKIN: '#FDE0C2',
  WALL_TOP: '#FFF5F7',
  WALL_BOTTOM: '#FCE7EE',
  ARCH_TINT: '#F8D7E3',
  SHELF_WOOD: '#D4929D',
  SHELF_HIGHLIGHT: '#EBB6C0',
  COUNTER_TOP: '#D99B9C',
  COUNTER_HIGHLIGHT: '#ECC4CB',
  COUNTER_BODY: '#C48285',
  COUNTER_PANEL: '#B57378',
  CARD_BG: '#FFF9FA',
  CARD_SOFT: '#FDEBF1',
  TEXT_PRIMARY: '#3B2820',
  TEXT_MUTED: '#855E68',
  VIP_GOLD: '#F7C95B',
  VIP_GOLD_LIGHT: '#FFF1C2',
  SIGNATURE_GOLD: '#F4B83E',
  SIGNATURE_GLOW: '#FFE799',
  MINT_BADGE: '#F4A6BE',
  MINT_TEXT: '#7A2840',
  PEACH_BADGE: '#F7C6D7',
  ROSE_ACCENT: '#F48BA3',
  SAFE_ZONE_LINE: '#8C6E5D',
} as const;

export interface LikeMilestoneSpec {
  kind: LikeMilestoneKind;
  /** Hearts within the current cycle at which this milestone fires. */
  threshold: number;
  /** Like dances only: which gift dance to borrow (it runs its full routine). */
  danceStyle?: DanceStyle;
}

/** One like cycle runs 0 → LIKE_CYCLE_MAX hearts; reaching it wraps the counter (remainder kept). */
export const LIKE_CYCLE_MAX = 1000;

/** Ordered milestone ladder within one like cycle (500-heart dance temporarily disabled; 1,000 hearts triggers 1 dance). */
export const LIKE_MILESTONES: readonly LikeMilestoneSpec[] = [
  { kind: 'SPEED_BOOST', threshold: 100 },
  { kind: 'LIKE_DANCE_2', threshold: LIKE_CYCLE_MAX, danceStyle: 'hay_hay' },
];

export interface LikeDanceWeightSpec {
  style: DanceStyle;
  weight: number;
}

/**
 * Weighted random dance pools for 500 & 1,000 heart milestones covering all active dance effects.
 */
export const LIKE_DANCE_RANDOM_POOLS: Readonly<
  Record<'LIKE_DANCE_1' | 'LIKE_DANCE_2', readonly LikeDanceWeightSpec[]>
> = {
  LIKE_DANCE_1: [
    { style: 'heart_sway', weight: 30 },
    { style: 'hay_hay', weight: 20 },
    { style: 'lang_la', weight: 15 },
    { style: 'apt', weight: 15 },
    { style: 'cuoi_ngua', weight: 10 },
    { style: 'super_spin', weight: 10 },
  ],
  LIKE_DANCE_2: [
    { style: 'super_spin', weight: 25 },
    { style: 'hay_hay', weight: 20 },
    { style: 'lang_la', weight: 20 },
    { style: 'apt', weight: 15 },
    { style: 'cuoi_ngua', weight: 15 },
    { style: 'heart_sway', weight: 5 },
  ],
};

/** Admin test buttons (+100 Tim / +500 Tim) for stepping through the like milestones. */
export const LIKE_TEST_BATCHES = { SMALL: 100, LARGE: 500 } as const;

/** Next milestone target shown in the header pill for the given cycle progress. */
export function resolveNextLikeMilestoneTarget(progress: number): number {
  for (const milestone of LIKE_MILESTONES) {
    if (progress < milestone.threshold) return milestone.threshold;
  }
  return LIKE_CYCLE_MAX;
}

/**
 * "Bão đơn" (order storm): counted as waiting orders + the drink being made.
 * Level 1 = sweat + focused/panicked faces + faster hands; level 2 = dizzy overload.
 * After a storm that peaked at EXHAUST_PEAK_ORDERS, clearing every order makes the barista flop for EXHAUSTED_MS.
 */
export const ORDER_STORM = {
  LEVEL_1_ORDERS: 3,
  LEVEL_2_ORDERS: 6,
  EXHAUST_PEAK_ORDERS: 4,
  EXHAUSTED_MS: 3500,
  /** Happy grin after standing back up from the exhausted flop. */
  RECOVER_HAPPY_MS: 1200,
  /** Short panicked face when a storm starts or a new order interrupts the exhausted flop. */
  PANIC_BURST_MS: 700,
  /** Level 1 flashes panicked briefly every 10s instead of constantly. */
  LEVEL_1_PANIC_CYCLE_MS: 10000,
  LEVEL_1_PANIC_SLICE_MS: 1200,
  /** Level 2 shows dizzy briefly every 12s (calm focused brewing in between) instead of non-stop shaking. */
  LEVEL_2_DIZZY_CYCLE_MS: 12000,
  LEVEL_2_DIZZY_SLICE_MS: 2200,
  /** Arm animation speed multiplier during level 1 (visual only; brew time is unchanged). */
  LEVEL_1_HAND_SPEED: 1.2,
  /** Admin "Test Bão Đơn" button pushes this many random orders. */
  TEST_ORDER_COUNT: 6,
  TEST_ORDER_STAGGER_MS: 150,
} as const;

/** Natural blink timing for the normal face, plus how long an admin expression test holds. */
export const BARISTA_FACE_TIMING = {
  BLINK_MIN_INTERVAL_SEC: 3,
  BLINK_MAX_INTERVAL_SEC: 5,
  BLINK_DURATION_SEC: 0.14,
  EXPRESSION_TEST_MS: 6000,
  /** While brewing the face is mostly normal; the concentrating (tongue-out) face shows FOCUS_SLICE_MS of every FOCUS_CYCLE_MS. */
  FOCUS_CYCLE_MS: 7000,
  FOCUS_SLICE_MS: 1500,
  /**
   * Blender / shaker step: the straining (> <) face is a short push of EFFORT_SLICE_MS in every EFFORT_CYCLE_MS,
   * the rest of the step uses the normal brewing faces.
   */
  EFFORT_CYCLE_MS: 4200,
  EFFORT_SLICE_MS: 1300,
} as const;

export interface IdleActionStep {
  phase: IdleBaristaPhase;
  durationSec: number;
}

export interface IdleActionSpec {
  id: IdleActionId;
  /** Relative pick chance among the currently eligible actions. */
  weight: number;
  /** Steps played back to back (only the sleep sequence has more than one). */
  steps: readonly IdleActionStep[];
  /** Other actions that must play before this one can be picked again (and before its first pick). */
  cooldownActions?: number;
  /** Skip the "standing ready" pause afterwards (e.g. right after waking up startled). */
  skipStandAfter?: boolean;
}

/** Idle action pool for the empty shop; the director picks by weight, never the same action twice in a row. */
export const IDLE_ACTIONS: readonly IdleActionSpec[] = [
  {
    id: 'opening_sequence',
    weight: 0,
    steps: [
      { phase: 'OPENING_PREP', durationSec: 2.2 },
      { phase: 'WAVE_CALL', durationSec: 1.5 },
    ],
  },
  { id: 'wipe_counter', weight: 1, steps: [{ phase: 'WIPE', durationSec: 4.5 }] },
  { id: 'wave_invite', weight: 1.1, steps: [{ phase: 'WAVE_CALL', durationSec: 5 }] },
  { id: 'sip_drink', weight: 1, steps: [{ phase: 'SIP_DRINK', durationSec: 6 }] },
  { id: 'pet_cat', weight: 1, steps: [{ phase: 'PET_NEKO', durationSec: 5 }] },
  { id: 'light_dance', weight: 1, steps: [{ phase: 'IDLE_GROOVE', durationSec: 5.5 }] },
  { id: 'scroll_phone', weight: 0.9, steps: [{ phase: 'CHECK_PHONE', durationSec: 6 }] },
  { id: 'daydream', weight: 0.9, steps: [{ phase: 'CHIN_REST', durationSec: 5 }] },
  { id: 'polish_cup', weight: 1.1, cooldownActions: 1, steps: [{ phase: 'POLISH_CUP', durationSec: 5 }] },
  { id: 'check_machine', weight: 0.95, cooldownActions: 1, steps: [{ phase: 'CHECK_MACHINE', durationSec: 4.8 }] },
  { id: 'look_outside', weight: 0.95, cooldownActions: 1, steps: [{ phase: 'LOOK_OUTSIDE', durationSec: 4.5 }] },
  { id: 'adjust_apron', weight: 1, cooldownActions: 1, steps: [{ phase: 'ADJUST_APRON', durationSec: 4.2 }] },
  { id: 'crouch_search', weight: 1.05, cooldownActions: 2, steps: [{ phase: 'CROUCH_SEARCH', durationSec: 4.6 }] },
  { id: 'juggle_shaker', weight: 1.0, cooldownActions: 2, steps: [{ phase: 'JUGGLE_SHAKER', durationSec: 4.8 }] },
  { id: 'fridge_peek', weight: 0.95, cooldownActions: 2, steps: [{ phase: 'FRIDGE_PEEK', durationSec: 5.0 }] },
  { id: 'highfive_frog', weight: 1.05, cooldownActions: 2, steps: [{ phase: 'HIGHFIVE_FROG', durationSec: 4.6 }] },
  { id: 'taste_test', weight: 1.0, cooldownActions: 2, steps: [{ phase: 'TASTE_TEST', durationSec: 5.2 }] },
  { id: 'chase_bubble', weight: 1.05, cooldownActions: 2, steps: [{ phase: 'CHASE_BUBBLE', durationSec: 5.2 }] },
  {
    id: 'sleep_sequence',
    weight: 0.7,
    cooldownActions: 3,
    skipStandAfter: true,
    steps: [
      { phase: 'STRETCH_YAWN', durationSec: 2.5 },
      { phase: 'DOZE', durationSec: 9 },
      { phase: 'WAKE_LOOK', durationSec: 2.5 },
    ],
  },
];

export const IDLE_DIRECTOR_RULES = {
  /** Opening sequence on stage load / reset (stretch, dust apron, warm wave). */
  OPENING_ACTION_ID: 'opening_sequence' as IdleActionId,
  /** Short "standing ready" pause between actions. */
  STAND_PHASE: 'STAND_READY' as IdleBaristaPhase,
  STAND_MIN_SEC: 1.5,
  STAND_MAX_SEC: 3,
  /** Admin "sleep" test jumps into the sleep sequence at the doze step, this far in. */
  FORCE_SLEEP_STEP_INDEX: 1,
  FORCE_SLEEP_OFFSET_SEC: 0.5,
  /** Sparkle burst cadence behind the cloth while wiping the counter. */
  WIPE_SPARKLE_INTERVAL_SEC: 1.35,
} as const;

/** Dream bubble (doze / daydream): appears after DELAY, shows one random picture per CYCLE for VISIBLE seconds. */
export const DREAM_BUBBLE_TIMING = {
  DOZE_DELAY_SEC: 2,
  CYCLE_SEC: 5,
  VISIBLE_SEC: 3.6,
  /** Milk tea, rose, crown. */
  PICTURE_COUNT: 3,
} as const;

/**
 * Flan (bánh plan) is kept in the fridge: orders with flan pause the brew just before the top toppings
 * while the barista walks over, takes a flan cup and carries it back.
 */
export const FLAN_FETCH = {
  AT_PROGRESS: 83.6,
  DURATION_MS: 1800,
} as const;

/** Default mishap chance per order, in percent (admin slider can change it, 0 = off). */
export const DEFAULT_MISHAP_RATE = 3;

export const MISHAP_RULES = {
  MIN_RATE_PERCENT: 0,
  MAX_RATE_PERCENT: 25,
  RATE_STEP_PERCENT: 1,
  /** Waiting orders at which the chance is multiplied (order storm). */
  STORM_WAITING_ORDERS: 3,
  STORM_RATE_MULTIPLIER: 2,
  /** Orders that must be served normally before another mishap can happen. */
  COOLDOWN_ORDERS: 5,
  /** Extra time each mishap adds to the brew (progress is held this long). */
  MIN_DURATION_MS: 1400,
  MAX_DURATION_MS: 2000,
  /** Theatrical lighting mishaps hold a tiny bit longer so viewers catch the gag clearly. */
  POWER_FLICKER_MIN_MS: 2200,
  POWER_FLICKER_MAX_MS: 2600,
} as const;

export const MISHAP_KINDS: readonly MishapKind[] = [
  'forgot_topping',
  'wrong_ice',
  'too_much_sugar',
  'shaker_overflow',
  'dropped_ice',
  'bonus_topping',
  'power_flicker',
  'foam_volcano',
  'spoon_drop',
];

/** Brew progress (%) where each mishap happens, matching the step it belongs to. */
export const MISHAP_TRIGGER_PROGRESS: Readonly<Record<MishapKind, number>> = {
  too_much_sugar: 16, // sugar button (15–20%)
  shaker_overflow: 32, // shaker tool_prep (20–42%)
  power_flicker: 44, // sudden café brownout mid-brew
  wrong_ice: 53, // ice scoop (after boba, before 56%)
  dropped_ice: 53,
  spoon_drop: 64, // clinking spoon drop mid-pour
  foam_volcano: 76, // bubbly foam volcano surge
  forgot_topping: 84, // cup about to be lidded
  bonus_topping: 84,
};

/** Sound played the moment each mishap happens. */
export const MISHAP_SFX: Readonly<Record<MishapKind, SfxKind>> = {
  forgot_topping: 'topping',
  wrong_ice: 'ice_clink',
  too_much_sugar: 'sugar_click',
  shaker_overflow: 'shaker',
  dropped_ice: 'ice_clink',
  bonus_topping: 'topping',
  power_flicker: 'wake_pop',
  foam_volcano: 'whip_froth',
  spoon_drop: 'ice_clink',
};

/** Sample orders for the admin "Test Pha Lỗi" button; each one satisfies its mishap's conditions. */
export const MISHAP_TEST_ORDERS: Readonly<
  Record<MishapKind, { recipeId: RecipeId; iceLevel: IceLevel; sugarLevel: SugarLevel; toppings: readonly ToppingId[] }>
> = {
  forgot_topping: { recipeId: 'peach_tea', iceLevel: 'NORMAL', sugarLevel: 'NORMAL', toppings: ['pudding_jelly'] },
  wrong_ice: { recipeId: 'lime_tea', iceLevel: 'NONE', sugarLevel: 'NORMAL', toppings: [] },
  too_much_sugar: { recipeId: 'coffee_black', iceLevel: 'NORMAL', sugarLevel: 'LESS', toppings: [] },
  shaker_overflow: { recipeId: 'thai_tea', iceLevel: 'NORMAL', sugarLevel: 'NORMAL', toppings: [] },
  dropped_ice: { recipeId: 'strawberry_tea', iceLevel: 'NORMAL', sugarLevel: 'NORMAL', toppings: [] },
  bonus_topping: { recipeId: 'matcha', iceLevel: 'NORMAL', sugarLevel: 'NORMAL', toppings: [] },
  power_flicker: { recipeId: 'peach_tea', iceLevel: 'NORMAL', sugarLevel: 'NORMAL', toppings: [] },
  foam_volcano: { recipeId: 'cacao', iceLevel: 'NORMAL', sugarLevel: 'NORMAL', toppings: [] },
  spoon_drop: { recipeId: 'coffee_milk', iceLevel: 'NORMAL', sugarLevel: 'NORMAL', toppings: [] },
};

export const BARISTA_EXPRESSIONS: readonly BaristaExpression[] = [
  'normal',
  'focused',
  'shaking',
  'happy',
  'panicked',
  'dizzy',
  'exhausted',
];

export const GAMEPLAY_LIMITS = {
  DEFAULT_BREW_DURATION_SEC: 18,
  MIN_BREW_DURATION_SEC: 10,
  RUSH_MIN_BREW_DURATION_SEC: 10,
  MAX_BREW_DURATION_SEC: 30,
  SHOWCASE_DURATION_MS: 2200,
  RUSH_MIN_SHOWCASE_DURATION_MS: 2200,
  ORDER_SPAM_COOLDOWN_MS: 1500,
  ORDER_QUOTA_FULL_NOTICE_COOLDOWN_MS: 15000,
  FLAVOR_SWITCH_COOLDOWN_MS: 4000,
  MODIFIER_UPDATE_COOLDOWN_MS: 3000,
  MAX_FLAVOR_SWITCHES_PER_ORDER: 2,
  MAX_MODIFIER_UPDATES_PER_ORDER: 3,
  USER_SPAM_SOFT_MUTE_MS: 25000,
  USER_SPAM_VIOLATION_THRESHOLD: 4,
  /**
   * "Regular guests get free toppings" nudge (Follow/Share unlock): one viewer hears it at most once per
   * USER window, and the whole shop says it at most once per GLOBAL window, so it never becomes a repeated call.
   */
  FOLLOW_HINT_USER_COOLDOWN_MS: 10 * 60_000,
  FOLLOW_HINT_GLOBAL_COOLDOWN_MS: 2 * 60_000,
  WAITING_REMINDER_COOLDOWN_MS: 5000,
  DUPLICATE_CHAT_COOLDOWN_MS: 10000,
  MAX_CUPS_PER_COMMENT: 3,
  LIKE_BATCH_INTERVAL_MS: 60,
  LIKE_PROGRESS_PER_HEART: 0.75,
  LIKE_MAX_BATCH_PROGRESS: 6.5,
  SPEED_BOOST_DURATION_MS: 3200,
  SPEED_BOOST_MULTIPLIER: 1.65,
  WAVE_DURATION_MS: 2500,
  RUSH_QUEUE_THRESHOLD: 20,
  RUSH_FATIGUE_TRIGGER_MS: 90000,
  RUSH_FATIGUE_DURATION_MS: 5200,
  RUSH_FATIGUE_COOLDOWN_MS: 210000,
  TURBO_BREW_DURATION_MS: 16000,
  TURBO_BREW_MULTIPLIER: 1.85,
  TURBO_SHOWCASE_DURATION_MS: 1850,
  /**
   * Safety cap; a dance lasts one choreography routine of its style (see shared/danceCatalog.ts). The longest
   * routine is Vũ Điệu Cao Bồi (74 beats at 132 BPM = 33.6 s, the whole reference video up to the final pose).
   */
  DANCE_MAX_DURATION_MS: 35000,
  DANCE_TRANSITION_MS: 200,
  SPEECH_MAX_CHARS: 24,
  SPEECH_TTL_MS: 3200,
  RECRUITMENT_WINDOW_MS: 35000,
  RECRUITMENT_MAX_REPLIES_PER_WINDOW: 2,
  RECRUITMENT_BANTER_GLOBAL_COOLDOWN_MS: 9000,
  RECRUITMENT_BANTER_USER_COOLDOWN_MS: 16000,
  ORDERS_PAUSED_NOTICE_COOLDOWN_MS: 8000,
  GUEST_BUBBLE_MAX_CHARS: 26,
  GUEST_BUBBLE_TTL_MS: 3800,
  MAX_SHELF_ITEMS: 4,
  MAX_VISIBLE_QUEUE: 3,
  MAX_QUEUE_TOTAL: 80,
  MAX_GUEST_SLOTS: 24,
  INACTIVE_PRUNE_MIN_QUEUE: 20,
  INACTIVE_ORDER_TTL_MS: 5 * 60 * 1000,
  INACTIVE_PRUNE_INTERVAL_MS: 2000,
  MIC_MODE_VOLUME_GAIN: 0.3,
  NORMAL_VOLUME_GAIN: 0.85,
  DEFAULT_CAPACITY_ML: 1500,
  MIN_CAPACITY_ML: 1000,
  MAX_CAPACITY_ML: 3000,
  CAPACITY_STEP_ML: 250,
  COST_PER_DRINK_ML: 250,
  LOW_STOCK_THRESHOLD_ML: 250,
  GIFT_RESUPPLY_ML: 500,
  AUTO_RESTOCK_DELAY_MS: 45000,
  TTS_RATE: 1.4,
  TURBO_TTS_RATE: 1.6,
  TTS_MAX_CONCURRENT_VOICES: 1,
  TTS_PITCH: 1.08,
  TTS_IDLE_INITIAL_MIN_MS: 350,
  TTS_IDLE_INITIAL_MAX_MS: 650,
  /** Random gap between empty-shop idle lines (measured from the end of the previous line). */
  IDLE_TTS_MIN_MS: 15000,
  IDLE_TTS_MAX_MS: 22000,
  /** The sleepy line (spoken as the barista yawns into a doze) needs this much silence before it. */
  SLEEPY_TTS_MIN_SILENCE_MS: 6000,
  TTS_LIKE_COOLDOWN_MS: 12000,
  TTS_DUCK_FACTOR: 0.28,
  TTS_SFX_DUCK_FACTOR: 0.85,
  TTS_MAX_QUEUE_ITEMS: 8,
  TTS_STALE_ITEM_MS: 16000,
  TTS_READY_STALE_MS: 12000,
  TTS_WATCHDOG_MS: 8500,
  TTS_READY_PREWARM_PROGRESS: 55,
  TTS_SAFE_MAX_CHARS: 175,
  MANUAL_TTS_MAX_CHARS: 160,
  MANUAL_TTS_HISTORY_LIMIT: 5,
  MAX_CHAT_TOPPINGS_PER_CUP: 2,
  TTS_FOLLOW_HINT_COOLDOWN_MS: 10 * 60_000,
  UNLOCKED_USERS_MAX_TRACKED: 500,
  /** Gift event ids remembered in the synced state, so a gift two stage instances both receive counts once. */
  RECENT_GIFT_EVENT_IDS_MAX: 64,
  CAFE_BGM_URL: '/audio/cafe-bgm.mp3',
  // Kevin MacLeod tracks (incompetech.com, CC BY 4.0) + cute K-pop tracks (Pixabay) — admin/public/audio/CREDITS.md
  // Played in shuffled rounds (shared/bgmShuffle.ts): every track once per round, no back-to-back repeat
  CAFE_BGM_PLAYLIST: [
    '/audio/cafe-bgm.mp3',
    '/audio/cafe-bossa-antigua.mp3',
    '/audio/noel-2.mp3',
    '/audio/cafe-carefree.mp3',
    '/audio/noel-3.mp3',
    '/audio/cafe-easy-lemon.mp3',
    '/audio/noel-angels.mp3',
    '/audio/cafe-lobby-time.mp3',
    '/audio/noel-4.mp3',
    '/audio/cafe-local-forecast.mp3',
    '/audio/cafe-hep-cats.mp3',
    '/audio/cafe-wallpaper.mp3',
    '/audio/cafe-fluffing-a-duck.mp3',
    '/audio/cafe-monkeys-spinning.mp3',
    // Cute K-pop / K-lofi vibe — Pixabay Content License, none Content ID registered (credits in CREDITS.md)
    '/audio/kpop-cute-lofi.mp3',
    '/audio/kpop-bubble-lights.mp3',
    '/audio/kpop-peach-arcade.mp3',
    '/audio/kpop-peach-lines.mp3',
    '/audio/kpop-candy-highways.mp3',
    '/audio/kpop-seoul-skyline.mp3',
    '/audio/kpop-sweet-escape.mp3',
  ],
  // Copyright-clean Noel playlist (Kevin MacLeod CC BY 4.0 tracks, rotated via BgmShuffleBag)
  NOEL_BGM_PLAYLIST: [
    '/audio/cafe-bgm.mp3',
    '/audio/noel-2.mp3',
    '/audio/noel-3.mp3',
    '/audio/noel-angels.mp3',
    '/audio/noel-4.mp3',
  ],
  CAFE_BGM_BASE_GAIN: 0.42,
  CAFE_BGM_DANCE_DUCK_GAIN: 0,
  MANEKI_NEKO_EXCITED_MS: 1500,
} as const;

/**
 * Pre-rendered SFX files (scripts/render-sfx.mjs → admin/public/audio). Fetched and decoded once when the
 * audio context starts, then replayed from memory; a kind with no loaded file falls back to its synth version
 * (or stays silent). Drop in a real recording under the same file name to replace one.
 */
/** Frother recording bundled with the shared code, so the overlay and the Admin both get it. */
const FROTHER_SFX_URL = (() => {
  try {
    return new URL('./audio/sfx-frother.mp3', import.meta.url).href;
  } catch {
    return '';
  }
})();

export interface SfxSampleSpec {
  url: string;
  gain: number;
  minIntervalMs: number;
  /** Long recording: never stacked (a new play is skipped while one is still running). */
  exclusive?: boolean;
}

export const SFX_SAMPLES: Readonly<Partial<Record<SfxKind, SfxSampleSpec>>> = {
  // "Ting ting" when a drink is ready (unthrottled, kept soft under the voice)
  chime: { url: '/audio/sfx-ready-bell.mp3', gain: 0.45, minIntervalMs: 0 },
  // Electric milk frother ("máy đánh tan"): plays while frothing, fades out when the step ends
  whip_froth: { url: FROTHER_SFX_URL, gain: 0.8, minIntervalMs: 0, exclusive: true },
  yawn: { url: '/audio/sfx-yawn.mp3', gain: 0.75, minIntervalMs: 2000 },
  startled: { url: '/audio/sfx-startled.mp3', gain: 0.7, minIntervalMs: 1500 },
};

/** Synth fallbacks / tails (used when a sample file is not available). */
export const SFX_LEVELS = {
  /** Peak gain of each note in the synth "ting ting" completion chime. */
  COMPLETION_CHIME_PEAK: 0.16,
  /** Fade-out when a long sample (frother) is cut at the end of its step. */
  SAMPLE_STOP_FADE_SEC: 0.12,
} as const;

/** Cup look while brewing (see client/src/engine/cupGlassFx.ts). */
export const CUP_FX = {
  /** Darkening at the cup floor, 0..1 alpha of the outline brown. */
  DEPTH_BOTTOM_ALPHA: 0.2,
  /** Vertical radius of the liquid surface ellipse (px). */
  SURFACE_RY: 2.2,
  /** Condensation droplets on a cold cup. */
  DROP_COUNT_ICED: 8,
  DROP_COUNT_PLAIN: 4,
  DROP_MIN_R: 1.0,
  DROP_MAX_R: 2.0,
  /** Slide speed scale (cup px per second at speed 1). */
  DROP_SLIDE_PX_PER_SEC: 3.2,
  /** Progress points over which the droplets fade in after the ice. */
  DROP_FADE_IN_PROGRESS: 10,
  /** Ice cubes rock this far (px) while a pour hits the drink. */
  ICE_SWAY_PX: 1.2,
} as const;

/** Pour stream, splash crown, milk swirl clouds, and soda fizz (see client/src/engine/pourFx.ts). */
export const POUR_FX = {
  STREAM_SAMPLES: 10,
  SPOUT_HALF_W: 3.2,
  SPOUT_HALF_W_FAST: 3.9,
  IMPACT_HALF_W: 1.5,
  IMPACT_HALF_W_FAST: 1.9,
  WAVE_AMP_PX: 0.9,
  CROWN_PETALS: 5,
  MILK_SWIRL_COUNT: 6,
  MILK_SWIRL_PROGRESS_SPAN: 9,
  FIZZ_COUNT_IDLE: 14,
  FIZZ_COUNT_POURING: 28,
  BOBA_POUR_BOUNCE_PX: 2.8,
} as const;

/** Customer name sticker on cup body & readable pill below cup (see client/src/engine/cupNameSticker.ts). */
/** Spoken cup names: a cup with this many extra toppings or more is read "thêm full topping" instead of listing each. */
export const SPOKEN_TOPPING_RULES = {
  FULL_TOPPING_MIN_COUNT: 3,
} as const;

export const NAME_STICKER = {
  MAX_STICKER_CHARS: 8,
  MAX_PILL_CHARS: 16,
  SLAP_DURATION_PROGRESS: 3.5,
  STICKER_W: 31,
  STICKER_H: 13.5,
  STICKER_TILT_RAD: -0.075,
  PILL_FONT_PX: 11,
  PILL_H: 22,
  /** A run of this many digits (spaces, dots, dashes allowed between them) on the cup is a phone number. */
  PHONE_MIN_DIGITS: 7,
  /** Leading digits of a phone number left on the cup; the rest becomes PHONE_MASK. */
  PHONE_KEEP_DIGITS: 3,
  PHONE_MASK: '***',
} as const;

/** Finale animations: lid pop, straw spring bounce, shine sweep, and showcase rock (see cupFinaleFx.ts). */
export const FINALE_FX = {
  LID_DROP_HEIGHT_PX: 16,
  LID_POP_OVERSHOOT_PX: 2.6,
  STRAW_SLIDE_PX: 28,
  STRAW_BOUNCE_FREQ: 3.0,
  /** +-4 degrees in radians (~0.07 rad) while held up in SHOWCASE. */
  SHOWCASE_ROCK_RAD: (4 * Math.PI) / 180,
  SHOWCASE_ROCK_SPEED: 5.2,
  SHOWCASE_SPARKLE_COUNT: 4,
} as const;

/** Tool-station effects: matcha whisk foam, juicer splashes, and shaker frost (see toolFx.ts). */
export const TOOL_FX = {
  MATCHA_DROPLET_COUNT: 5,
  MATCHA_BUBBLE_COUNT: 4,
  JUICER_SPLASH_COUNT: 5,
  SHAKER_DROP_COUNT: 5,
  SHAKER_MIST_WISPS: 3,
  /** Shaking: ice cubes tumbling, air bubbles rising through the drink, bubbles popping in the froth. */
  SHAKER_ICE_COUNT: 3,
  SHAKER_AIR_BUBBLE_COUNT: 5,
  SHAKER_FOAM_BUBBLE_COUNT: 6,
} as const;

/**
 * Gift combos: ticks of the same gift from the same viewer arriving within BURST_WINDOW_MS of each other are one
 * combo (one dance, one thank-you, tier from the combo's total coins). Waiting gift dances are capped so a gift
 * storm cannot freeze brewing for minutes; gifts over the cap get a frog cheer and a spoken thank-you instead.
 */
export const GIFT_COMBO_RULES = {
  BURST_WINDOW_MS: 3000,
  /** One dance may wait behind the running one; a gift storm never chains dance after dance. */
  MAX_PENDING_DANCES: 1,
  /** A finished combo of at least this many gifts gets a spoken "thanks for N gifts". */
  SUMMARY_MIN_COUNT: 5,
  /** Combos remembered in the live state (oldest finished ones are dropped first). */
  MAX_TRACKED_BURSTS: 6,
} as const;

/** Gift overlay on top of the stage: alert cards with combo counter, dance ribbon, thank-you bubble, gift VFX. */
export const GIFT_OVERLAY_RULES = {
  /** The same viewer sending the same gift within this window adds to the card on screen (COMBO xN). */
  COMBO_MERGE_WINDOW_MS: 3500,
  /** A card stays this long after its last gift, then fades out. */
  CARD_HOLD_MS: 3500,
  CARD_EXIT_MS: 380,
  MAX_VISIBLE_CARDS: 2,
  /** Gifts waiting for a free card slot; beyond this the oldest waiting one is dropped. */
  MAX_QUEUED_CARDS: 12,
  /** A waiting gift older than this is skipped when its turn comes (the moment has passed). */
  QUEUED_CARD_MAX_AGE_MS: 20_000,
  /** Expiry check interval while cards are on screen. */
  CARD_TICK_MS: 150,
  /** Combo levels: from GLOW the card glows gold; from FIREWORK the counter shakes and fireworks fire (again every EVERY). */
  COMBO_GLOW_MIN: 5,
  COMBO_FIREWORK_MIN: 10,
  COMBO_FIREWORK_EVERY: 10,
  DANCE_RIBBON_MS: 3600,
  THANKS_BUBBLE_MS: 2500,
  /** A gift tick already this old when first seen (e.g. inside an adopted peer snapshot) is not announced. */
  STALE_TICK_MS: 2500,
  /** Hard cap of live particles on the overlay canvas; new ones are dropped when full. */
  MAX_PARTICLES: 90,
  SFX_DEFAULT_VOLUME: 0.7,
  /** Spam guard: at most SFX_MAX_PER_WINDOW overlay sounds per SFX_WINDOW_MS. */
  SFX_MAX_PER_WINDOW: 5,
  SFX_WINDOW_MS: 1000,
} as const;

/** One rung of the gift reward ladder (see GIFT_REWARD_LADDER). */
export interface GiftRewardRung {
  /** 1-based rank. */
  rank: number;
  /** Total coins of one gift combo needed for this rung (a TikTok gift price, so one anchor gift reaches it). */
  minCoins: number;
  /** Real TikTok gifts that reach this rung, for the Admin and docs (matching uses coins, not names). */
  anchorGifts: readonly string[];
  /** Real price (coins) of `anchorGifts[0]`: the Admin rung test sends that gift at this price. */
  anchorCoins: number;
  /** Frog cheer length in beats of the music playing (FROG_MASCOT.CHEER.REFERENCE_BPM when no dance plays). */
  cheerBeats: number;
  /** Extra sparkle / confetti multiplier of the gift burst (1 = the normal burst). */
  particleScale: number;
  /** Audio sting played once when a combo reaches this rung (see shared/giftStingers.ts). */
  stingerId?: GiftStingerId;
  /** Big-gift show started by this rung; `honoraryOwnerMs` also puts the donor's name on the shop sign. */
  spectacle?: { kind: GiftSpectacleKind; durationMs: number; honoraryOwnerMs?: number };
  /**
   * Whole dance routines for a gift whose first tick already reaches this rung (Galaxy, Lion arrive as one
   * tick). Capped by GIFT_DANCE_REPEAT_MAX_MS; brewing pauses while the barista dances.
   */
  danceRoutines?: number;
}

/**
 * Gift reward ladder tuned for 50-100 coin live sessions (coins of one gift or combo), with the real gifts that
 * reach each rung (bettertok.app prices): 1: Heart Me/TikTok/Rose/GG, 5: Finger Heart/Peach, 10: Whistle/Rosa
 * (Golden Hour), 20: Perfume (Shop Party), 30: Doughnut (Honorary Owner 15m), 50+: Little Crown 99 (Star Night,
 * Honorary 20m), 100+: Hand Hearts/Money Gun (Legend, Owner 30m + 2 dances).
 */
export const GIFT_REWARD_LADDER: readonly GiftRewardRung[] = [
  { rank: 1, minCoins: 1, anchorGifts: ['Heart Me', 'TikTok', 'Rose', 'GG'], anchorCoins: 1, cheerBeats: 8, particleScale: 1 },
  {
    rank: 2,
    minCoins: 5,
    anchorGifts: ['Finger Heart', 'Peach'],
    anchorCoins: 5,
    cheerBeats: 10,
    particleScale: 1.35,
    stingerId: 'sparkle',
  },
  {
    rank: 3,
    minCoins: 10,
    anchorGifts: ['Whistle', 'Rosa'],
    anchorCoins: 10,
    cheerBeats: 12,
    particleScale: 1.6,
    stingerId: 'golden',
    spectacle: { kind: 'GOLDEN_HOUR', durationMs: 45_000 },
  },
  {
    rank: 4,
    minCoins: 20,
    anchorGifts: ['Perfume'],
    anchorCoins: 20,
    cheerBeats: 16,
    particleScale: 1.85,
    stingerId: 'party',
    spectacle: { kind: 'SHOP_PARTY', durationMs: 60_000 },
  },
  {
    rank: 5,
    minCoins: 30,
    anchorGifts: ['Doughnut'],
    anchorCoins: 30,
    cheerBeats: 16,
    particleScale: 2,
    stingerId: 'crown',
    spectacle: { kind: 'HONORARY_OWNER', durationMs: 90_000, honoraryOwnerMs: 15 * 60_000 },
  },
  {
    rank: 6,
    minCoins: 50,
    anchorGifts: ['Little Crown', 'Paper Crane', 'Cap'],
    anchorCoins: 99,
    cheerBeats: 20,
    particleScale: 2.2,
    stingerId: 'galaxy',
    spectacle: { kind: 'STAR_NIGHT', durationMs: 120_000, honoraryOwnerMs: 20 * 60_000 },
  },
  {
    rank: 7,
    minCoins: 100,
    anchorGifts: ['Hand Hearts', 'Money Gun'],
    anchorCoins: 100,
    cheerBeats: 24,
    particleScale: 2.5,
    stingerId: 'legend',
    spectacle: { kind: 'LEGEND', durationMs: 180_000, honoraryOwnerMs: 30 * 60_000 },
    danceRoutines: 2,
  },
];

/**
 * A combo of gifts cheaper than this each (Heart Me, TikTok, GG, Finger Heart...) counts as one gift's price for the
 * reward ladder, tier and shows: spamming cheap gifts never climbs into Golden Hour / Honorary Owner.
 */
export const GIFT_COMBO_REWARD_MIN_UNIT_COINS = 10;

/** Automatic shop-wide perks while an Honorary Owner / Owner holds the shop sign. */
export const HONORARY_OWNER_RULES = {
  MIN_COINS: 30,
  /** Threshold (coins) to claim the top "Chủ Quán" (Owner) title instead of "Chủ Quán Danh Dự". */
  OWNER_MIN_COINS: 100,
  GOLDEN_HOUR_MIN_COINS: 10,
  SHOP_PARTY_MIN_COINS: 20,
  LEGEND_MIN_COINS: 100,
  /** All drinks brew 25% faster while an Honorary Owner is active. */
  BREW_SPEED_MULTIPLIER: 1.25,
  /** Party shows (rank 2+, i.e. 20+ coins) nudge the active cup forward immediately as a shop treat. */
  PARTY_ACTIVE_CUP_PROGRESS_BOOST: 15,
  PARTY_ACTIVE_CUP_MAX_PROGRESS: 99,
  /**
   * The only gifts that put a donor on the shop sign (the owner board on Slide 2), each at exactly its price.
   * Any other gift, whatever its coins, stops at the Shop Party show (no Honorary Owner / Star Night / Legend).
   */
  OWNER_GIFTS: [
    { names: ['doughnut', 'banh donut'], coins: 30 },
    { names: ['little crown', 'vuong mien nho'], coins: 99 },
    { names: ['hand hearts', 'tim bang tay'], coins: 100 },
  ] as readonly PricedGift[],
} as const;

export function resolveHonoraryOwnerTier(coins: number): 'HONORARY' | 'OWNER' {
  return coins >= HONORARY_OWNER_RULES.OWNER_MIN_COINS ? 'OWNER' : 'HONORARY';
}

/** Timed room-wide gift treats displayed alongside Owner tiers on Slide 2 of the right board. */
export const SHOP_TREAT_RULES = {
  FREE_TOPPING_DURATION_MS: 5 * 60_000,
  THEME_SWITCH_DURATION_MS: 10 * 60_000,
  /** Treat gifts on the owner board, each at exactly its price (another price gives no treat). */
  FREE_TOPPING_GIFT: { names: ['peach', 'qua dao'], coins: 5 } as PricedGift,
  THEME_SWITCH_GIFT: { names: ['rosa', 'hoa rosa'], coins: 10 } as PricedGift,
  THEME_ROTATION_ORDER: ['default', 'noel', 'tet'] as readonly DrinkBarThemeId[],
} as const;

/** Cross-stage micro-flash, donor spotlight toast and chibi crowd cheer durations. */
export const GIFT_SHOW_EFFECT_RULES = {
  FLASH_DURATION_MS: 480,
  SPOTLIGHT_DURATION_MS: 3600,
  CROWD_CHEER_DURATION_MS: 4200,
  ICON_RAIN_DURATION_MS: 3200,
  ICON_RAIN_BASE_COUNT: 10,
  ICON_RAIN_PER_RANK: 2,
  ICON_RAIN_MAX_COUNT: 22,
  /** Reward rank (1-based) from which the whole waiting crowd cheers/waves together; rank 1 cheers only the donor. */
  CROWD_PARTY_MIN_RANK: 2,
} as const;

/** Longest gift dance made of repeated routines (one routine stays capped by GAMEPLAY_LIMITS.DANCE_MAX_DURATION_MS). */
export const GIFT_DANCE_REPEAT_MAX_MS = 40_000;

/** Big-gift shows in rank order (derived from GIFT_REWARD_LADDER). */
export const GIFT_SPECTACLE_LADDER: readonly {
  kind: GiftSpectacleKind;
  minCoins: number;
  durationMs: number;
  honoraryOwnerMs?: number;
}[] = GIFT_REWARD_LADDER.flatMap((rung) =>
  rung.spectacle ? [{ ...rung.spectacle, minCoins: rung.minCoins }] : []
);

/** Audio stings for the reward ladder. */
export const GIFT_STINGER_RULES = {
  /** Dance music / BGM gain while a sting plays (lowered so gift drops punch cleanly through music). */
  MUSIC_DUCK_GAIN: 0.22,
  DUCK_RAMP_SEC: 0.08,
  /** A sting of the same or lower rank than the one playing is skipped; the lowest sting repeats at most this often. */
  SAME_RANK_THROTTLE_MS: 3000,
  /** The show's spoken announcement starts this long before the sting ends. */
  TTS_OVERLAP_MS: 300,
} as const;

export const GIFT_SPECTACLE_RULES = {
  /** Repeated shows of the same rank extend the running one, up to this long from its start. */
  MAX_DURATION_MS: 300_000,
  /** Golden light / confetti fade in and out over this long. */
  FADE_MS: 700,
  /** Ranks (1-based) from which the party look applies: crown, gold apron, confetti, glowing cups. */
  PARTY_MIN_RANK: 2,
} as const;

/**
 * Follow / share thank-yous: shown at once on the speech banner (frog cheers too); the spoken thanks waits until
 * the batch goes quiet (or MAX_MS) so a burst of follows is one sentence.
 */
export const SOCIAL_THANKS_RULES = {
  BATCH_QUIET_MS: 2500,
  BATCH_MAX_MS: 4000,
  /** Names shown / spoken before "+N bạn". */
  MAX_NAMES: 2,
  /** A viewer's share is thanked again only after this long; a follow only once per live. */
  SHARE_REPEAT_MS: 5 * 60_000,
  LOG_MAX: 200,
} as const;

export const GIFT_TIER_THRESHOLDS = {
  SMALL_MIN: 1,
  SMALL_MAX: 4,
  MEDIUM_MIN: 5,
  MEDIUM_MAX: 9,
  LARGE_MIN: 10,
  LARGE_MAX: 19,
  SUPER_MIN: 20,
} as const;

export const MAX_ORDERS_PER_USER_OPTIONS = [1, 2, 3, 5, 0] as const;

export const IDLE_AUTO_ORDER_RULES = {
  /** Short wait (seconds) right after toggling ON while the bar is already empty. */
  INITIAL_TRIGGER_SEC: 2,
  /** Random quiet duration (seconds) with empty bar before a virtual guest places 1 order. */
  MIN_IDLE_SEC: 10,
  MAX_IDLE_SEC: 15,
  /** Chance to include an ice or sugar modifier in the virtual guest's chat order. */
  MODIFIER_CHANCE: 0.35,
  /** Chance to include a compatible topping in the virtual guest's chat order. */
  TOPPING_CHANCE: 0.28,
  /** Mirror preview defers to an active primary stage while external snapshots arrive within this window. */
  EXTERNAL_PEER_TTL_MS: 6000,
  /** User ID prefix identifying client-generated idle virtual guests. */
  USER_ID_PREFIX: 'idle_guest_',
  /** Number of recent recipes remembered to avoid immediate back-to-back repeats. */
  RECENT_RECIPE_MEMORY: 3,
} as const;

/** Auto-greet newly joined viewers when the live room is quiet and the barista has an opening. */
/**
 * Composed dialogue (apps/drink-bar/shared/dialogue via @dialogue): Vietnamese lines are drawn from
 * 30–50 variants per intent with anti-repetition; English keeps its short fixed lists.
 */
export const DIALOGUE_RULES = {
  /** Everyday questions to the room when it goes quiet (no gift/heart/follow requests). */
  IDLE_AMBIENT_ENABLED: true,
  /** Viewers who joined while the bar was busy are greeted together if they joined within this window. */
  BATCH_GREETING_WINDOW_MS: 8_000,
  /** Names in one batched greeting (the viewer who triggers it included). */
  BATCH_GREETING_MAX_NAMES: 3,
} as const;

export const ROOM_JOIN_GREETING_RULES = {
  DEFAULT_ENABLED: true,
  /** Only greet regular newcomers when live viewer count is at or below this threshold (or unknown). */
  MAX_VIEWERS_TO_GREET: 15,
  /** Maximum waiting queue orders (vip + normal) allowed to greet regular newcomers. */
  MAX_WAITING_ORDERS: 1,
  /** Minimum gap between regular room-join greetings across the shop (20s). */
  GLOBAL_COOLDOWN_MS: 20_000,
  /** Relaxed viewer threshold for returning followers / subscribers / super-fans. */
  FOLLOWER_MAX_VIEWERS_TO_GREET: 30,
  /** Relaxed waiting queue threshold for returning followers. */
  FOLLOWER_MAX_WAITING_ORDERS: 2,
  /** Shorter global cooldown when welcoming a returning follower (12s). */
  FOLLOWER_GLOBAL_COOLDOWN_MS: 12_000,
  /** Do not greet the same viewer again within this window (10 minutes). */
  PER_USER_COOLDOWN_MS: 10 * 60 * 1000,
  /** Cap per-user greeting memory map size to prevent unbounded growth during long streams. */
  MAX_TRACKED_USERS: 300,
  /** Treat viewerCount older than this as unknown (e.g. after a quiet stream gap). */
  VIEWER_COUNT_TTL_MS: 2 * 60 * 1000,
  /** Lowercase nicknames ignored by room-join greetings. */
  IGNORED_NICKNAMES: ['hệ thống', 'he thong', 'system'] as readonly string[],
} as const;

export const DEFAULT_DRINK_BAR_CONFIG: DrinkBarConfig = {
  language: 'VI',
  brewDurationSec: GAMEPLAY_LIMITS.DEFAULT_BREW_DURATION_SEC,
  sfxEnabled: true,
  sfxMusicEnabled: true,
  bgmEnabled: true,
  ttsEnabled: true,
  masterVolume: 0.85,
  micMode: false,
  showSafeZone: false,
  showVipLeaderboard: true,
  speechBannerDonateOnly: true,
  giftOverlaySfxVolume: GIFT_OVERLAY_RULES.SFX_DEFAULT_VOLUME,
  defaultCapacityMl: GAMEPLAY_LIMITS.DEFAULT_CAPACITY_ML,
  autoRestockEnabled: true,
  unlimitedInventory: true,
  maxOrdersPerUser: 1,
  ordersPaused: false,
  ordersPausedUpdatedAt: 0,
  idleAutoOrderEnabled: false,
  idleAutoOrderUpdatedAt: 0,
  joinGreetingEnabled: ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED,
  joinGreetingUpdatedAt: 0,
  themeId: DEFAULT_DRINK_BAR_THEME_ID,
  themeUpdatedAt: 0,
  mishapRatePercent: DEFAULT_MISHAP_RATE,
  chatbot: {
    enabled: CHATBOT_RULES.DEFAULT_ENABLED,
    provider: CHATBOT_RULES.DEFAULT_PROVIDER,
    model: CHATBOT_PROVIDER_PRESETS.gemini.defaultModel,
    baseUrl: CHATBOT_PROVIDER_PRESETS.gemini.defaultBaseUrl,
    apiKey: '',
    providers: [
      {
        id: 'slot_gemini_default',
        provider: 'gemini',
        enabled: true,
        model: CHATBOT_PROVIDER_PRESETS.gemini.defaultModel,
        baseUrl: CHATBOT_PROVIDER_PRESETS.gemini.defaultBaseUrl,
        apiKey: '',
      },
    ],
    personaPrompt: CHATBOT_RULES.DEFAULT_PERSONA_VI,
    globalCooldownSec: CHATBOT_RULES.DEFAULT_GLOBAL_COOLDOWN_SEC,
    perUserCooldownSec: CHATBOT_RULES.DEFAULT_PER_USER_COOLDOWN_SEC,
    maxReplyChars: CHATBOT_RULES.DEFAULT_MAX_REPLY_CHARS,
    replyToGreetings: false,
    triggerMode: CHATBOT_RULES.DEFAULT_TRIGGER_MODE,
    mentionKeywords: CHATBOT_RULES.DEFAULT_MENTION_KEYWORDS,
    ignoreEmojiOnly: CHATBOT_RULES.DEFAULT_IGNORE_EMOJI_ONLY,
    updatedAt: 0,
  },
};

export interface AutoBotPaceConfig {
  intervalMs: number;
  orderChance: number;
  flavorChatChance: number;
  likeChance: number;
  smallGiftChance: number;
  mediumGiftChance: number;
  largeGiftChance: number;
}

export const AUTOBOT_PACE_PRESETS: Record<AutoBotPace, AutoBotPaceConfig> = {
  SLOW: {
    intervalMs: 2800,
    orderChance: 0.44,
    flavorChatChance: 0.30,
    likeChance: 0,
    smallGiftChance: 0.15,
    mediumGiftChance: 0.08,
    largeGiftChance: 0.03,
  },
  NORMAL: {
    intervalMs: 1650,
    orderChance: 0.42,
    flavorChatChance: 0.28,
    likeChance: 0,
    smallGiftChance: 0.16,
    mediumGiftChance: 0.09,
    largeGiftChance: 0.05,
  },
  FAST: {
    intervalMs: 900,
    orderChance: 0.40,
    flavorChatChance: 0.28,
    likeChance: 0,
    smallGiftChance: 0.16,
    mediumGiftChance: 0.10,
    largeGiftChance: 0.06,
  },
};

/** Virtual guest nicknames (bots + idle guests). Shown as-is, no number suffix. */
export const DEMO_BOT_NAMES: readonly string[] = [
  'Minh Anh',
  'Gia Huy',
  'Linh Chi',
  'Hoàng Nam',
  'Bảo Ngọc',
  'Tuấn Kiệt',
  'Khánh Vy',
  'Quốc Bảo',
  'Mai Phương',
  'Đức Anh',
  'Hà My',
  'Nhật Minh',
  'Thảo Nhi',
  'Khả Hân',
  'Phúc Lâm',
  'Yến Nhi',
  'Thu Trang',
  'Ngọc Hân',
  'Minh Khang',
  'Bảo Anh',
  'Hải Đăng',
  'Thanh Tâm',
  'Diệu Linh',
  'Anh Thư',
  'Quỳnh Như',
  'Tường Vy',
  'Bích Ngân',
  'Gia Bảo',
  'Minh Quân',
  'Đăng Khoa',
  'Trung Kiên',
  'Thùy Dương',
  'Kim Ngân',
  'Hồng Nhung',
  'Phương Thảo',
  'Ngọc Trâm',
  'Lan Anh',
  'Mỹ Duyên',
  'Thiên Ân',
  'Hoài An',
  'Vân Anh',
  'Như Ý',
  'Cát Tường',
  'Hữu Phước',
  'Thành Đạt',
  'Quang Huy',
  'Việt Hoàng',
  'Tiến Dũng',
  'Hải Yến',
  'Bảo Trâm',
  'Ngọc Ánh',
  'Tú Uyên',
  'Khánh Linh',
  'Minh Thư',
  'Gia Hân',
  'An Nhiên',
  'Phương Linh',
  'Hoàng Long',
  'Nhật Hạ',
  'Trúc Linh',
  'Huyền Trân',
  'Quế Chi',
  'Uyên Nhi',
  'Bảo Châu',
  'Thiện Nhân',
  'Đình Phong',
  'Xuân Mai',
  'Thu Hà',
  'Hạnh Dung',
  'Kiều Oanh',
  'Tâm Như',
  'Minh Tú',
  'Khôi Nguyên',
  'Đông Nghi',
  'Hiểu Phong',
  'Lâm Oanh',
  'Ngân Hà',
  'Song Thư',
  'Vĩnh Khang',
  'Hạ Vy',
  'Bé Na',
  'Bé Su',
  'Mèo Mập',
  'Cún Bông',
  'Gấu Nhỏ',
  'Bánh Bao',
  'Tiểu Muội',
  'Na Na',
  'Bông Gòn',
  'Mây Hồng',
  'Thỏ Ngọc',
  'Sóc Nâu',
  'Heo Hồng',
  'Ốc Sên',
  'Mít Ướt',
  'Nấm Lùn',
  'Vịt Bầu',
  'Bi Bo',
  'Tôm Tép',
  'Cá Vàng',
  'Chíp Chíp',
  'Bé Bông',
  'Gấu Mơ',
  'Sao Nhỏ',
  'Lily',
  'Daisy',
  'Bun Bun',
  'Momo',
  'Luna',
  'Sunny',
  'Mia',
  'Leo',
  'Nemo',
  'Ruby',
  'Jenny',
  'Tommy',
];

/** Motion of the boba shaker clamped in the tea shaker machine (the frog mascot shakes in sync with it). */
export const SHAKER_MACHINE_MOTION = {
  FREQ_RAD_PER_SEC: 20,
  BOOST_FREQ_RAD_PER_SEC: 28,
  AMP_PX: 10,
  ROT_RAD: 0.08,
} as const;

/**
 * Sunflower frog mascot sitting on top of the silver tea shaker machine (left end of the counter).
 * Stage coordinates are in the 720x1080 design space; grips are relative to the seat.
 */
/**
 * "Vũ Điệu Làng Lá" (ninja dance) — 3 phases by share of the routine: hand seals with leaves, ninja run with
 * speed lines ending in the "+" shadow-clone seal, then a smoke poof into a leaf headband + 2 shadow clones
 * bouncing to the bass.
 */
export const LANG_LA_DANCE = {
  SEAL_END: 0.22,
  /** End of phase 2: the run stops here and the "+" shadow-clone seal is held until RUN_END (the poof). */
  CLONE_SEAL_START: 0.4,
  RUN_END: 0.5,
  /** Smoke poof length at the start of phase 3. */
  POOF_SEC: 0.25,
  /** Smoke keeps drifting off this long after the poof. */
  POOF_LINGER_SEC: 0.45,
  // Phase 1: hand seals
  SEAL_HAND_Y: 30,
  SEAL_CROSS_PX: 9,
  SEAL_CROUCH_PX: 7,
  SEAL_BOUNCE_PX: 6,
  SEAL_KNEE_PX: 5,
  // Phase 2: ninja run (~27 deg forward lean pivoting at the counter top, both arms straight back, fast legs)
  RUN_LEAN_RAD: 0.48,
  /** Lean pivot height above the counter top (the body tips as one piece, feet stay planted). */
  RUN_LEAN_PIVOT_ABOVE_COUNTER_PX: 6,
  /** Trailing hands, relative to the body center / torso top (negative x = behind the runner). */
  RUN_BACK_HAND_NEAR_X: -58,
  RUN_BACK_HAND_NEAR_Y: 70,
  RUN_BACK_HAND_FAR_X: -90,
  RUN_BACK_HAND_FAR_Y: 46,
  RUN_STEPS_PER_BEAT: 2,
  RUN_LEG_KICK_PX: 10,
  RUN_BOB_PX: 5,
  // Phase 3: bass bounce
  BASS_BOUNCE_PX: 9,
  BASS_SHOULDER_PX: 4,
  BASS_ARM_X: 50,
  BASS_ARM_Y: 36,
  BASS_ARM_SWING_PX: 28,
  BASS_HIP_PX: 8,
  BASS_LEG_PX: 6,
  // Shadow-clone seal: both hands together in front of the chest, chakra rings pulsing out
  CLONE_SEAL_HAND_DX: 6,
  CLONE_SEAL_HAND_Y: 34,
  CHAKRA_RING_COUNT: 3,
  CHAKRA_COLOR: '#6FB7FF',
  // Shadow clones
  CLONE_COUNT: 2,
  CLONE_OFFSET_X: 104,
  CLONE_ALPHA: 0.5,
  CLONE_TINT: 'rgba(118, 104, 196, 0.55)',
  // Effects
  SPEED_LINE_COUNT: 6,
  SMOKE_PUFF_COUNT: 9,
  SMOKE_RADIUS_PX: 66,
  STAGE_LIGHT_ALPHA: 0.2,
  // Beat-level choreography timing, measured on the reference video (optical flow folded on the beat grid):
  // the arms move in the second half of a beat and stop dead on the kick, the knees sink right after it.
  /** The arms snap into the next beat's pose over this last share of a beat (ease-out, lands on the kick). */
  SNAP_LEAD_BEATS: 0.5,
  /** Small overshoot of the snap before it settles on the beat (easeOutBack strength). */
  SNAP_OVERSHOOT: 1.15,
  /** Poses are evaluated this far ahead so the ~55 ms motion smoothing still lands them on the kick. */
  VISUAL_LEAD_SEC: 0.05,
  /** Hand shape / face switch to the next pose this far into the snap. */
  SHAPE_SWITCH_SNAP: 0.45,
  /**
   * Knee dip over one beat (share of the pose's dip depth, + = down), [beat share, depth] keys joined by
   * smoothsteps: deepest 0.13 beat after the kick, highest at 0.7 (video: +6 px at 0.125, -4.3 px at 0.75).
   */
  DIP_KEYS: [
    [0, 0.35],
    [0.13, 1],
    [0.5, 0],
    [0.7, -0.75],
    [1, 0.35],
  ],
  /** Whole-body side shift per unit of weight side (video: torso centre ±12-15 px on a 480 px frame). */
  BODY_SHIFT_PX: 9,
  /** Hip / skirt shift per unit of weight side (the skirt and the hip joints of the legs). */
  HIP_SHIFT_PX: 9,
  /** Head lean toward the weight side, plus a crisp nod on the beats where the arms snap. */
  HEAD_WEIGHT_TILT_RAD: 0.05,
  HEAD_SNAP_RAD: 0.11,
  HEAD_SNAP_DECAY: 7,
  /** Decay of the on-the-kick accent of a held pose (pops, jabs) over one beat. */
  KICK_DECAY: 4.2,
  // Legs (drawn by the DANCE_LEG_RIG): legs snapped together on the half beat (video: feet close, knees nearly straight)
  LEG_CLOSED_FOOT_X: 11,
  LEG_CLOSED_KNEE_OUT_PX: 1,
  /** Share of the beat over which the legs close after the kick; they open again with the arm snap. */
  LEG_CLOSE_START: 0.12,
  LEG_CLOSE_END: 0.42,
  // Pooled VFX (drinkBarLoop): wind / chakra trails behind snapping hands and mini smoke puffs
  /** A hand moving faster than this (px per frame) leaves a trail. */
  TRAIL_MIN_SPEED_PX: 7,
  TRAIL_LIFE_SEC: 0.34,
  TRAIL_SIZE_PX: 5.5,
  TRAIL_COLORS: ['rgba(111, 183, 255, 0.9)', 'rgba(168, 224, 108, 0.9)', 'rgba(255, 255, 255, 0.9)'],
  SMOKE_PUFFS_PER_HAND: 2,
  SMOKE_LIFE_SEC: 0.55,
  SMOKE_SIZE_PX: 9,
  SMOKE_SPEED_PX: 46,
} as const;

/**
 * Articulated dance legs (front view), used by Ảo thuật Ninja and Vũ Điệu Cao Bồi: the hips ride with the body
 * (sway, bounce, skirt swing) while the feet stand on the floor behind the counter.
 */
export const DANCE_LEG_RIG = {
  /** Hip joints: ±px from the body center line, px below the torso top. */
  HIP_HALF_SPAN_PX: 15,
  HIP_DY: 100,
  /** Floor line, px below the resting torso top (just under the counter top). */
  FLOOR_DY: 154,
  WIDTH_PX: 14,
  /** Thigh = shin length: when the hips sink toward the planted feet the knees bend out (or in) by the leg's IK. */
  SEGMENT_PX: 28,
  /** Knee offset (px) at which that crouch bend goes fully the knee's way; smaller offsets bend partly (forward). */
  BEND_DIR_PX: 6,
  CROUCH_KNEE_GAIN: 0.9,
  MAX_CROUCH_BEND_PX: 14,
  /** The cream sock starts this share of the shin below the knee. */
  SOCK_START: 0.12,
} as const;

/**
 * "Vũ Điệu Cao Bồi" (style `cuoi_ngua`), timing measured on the reference video
 * `shared/videos/YTSave.to_Shorts_Media_52fgfXjW2rA_...Gangnam-Style...720p.mp4` (same audio as
 * dance-cuoi_ngua.mp3): 132.00 BPM, beats at 0.0857 s + n x 0.4545 s, one hop per beat.
 */
export const COWBOY_DANCE = {
  /** Poses are evaluated this far ahead so the ~55 ms motion smoothing still lands them on the beat. */
  VISUAL_LEAD_SEC: 0.05,
  /** Default share of a beat over which arms and body glide into the next beat's pose (eased, lands on the beat). */
  GLIDE_BEATS: 0.35,
  /** Off-beat arm keys (the "and"): the arms leave the on-beat pose here and reach the off-beat pose at 0.5. */
  OFF_BEAT_START: 0.15,
  /** Hand shapes switch to the next pose this far into the glide. */
  SHAPE_SWITCH_GLIDE: 0.5,
  // Trot (video, on the music's beat grid: both feet leave the floor at ~0.15 beat, highest at ~0.53, land at ~0.92)
  HOP_START: 0.15,
  HOP_END: 0.92,
  /** Body rise at the top of the hop (px). */
  HOP_BODY_PX: 7,
  /** Lift of the lifted foot / the other foot at the top of the hop (video: 73 / 46 px, legs scaled ~0.15-0.2). */
  HOP_HIGH_FOOT_PX: 14,
  HOP_LOW_FOOT_PX: 7,
  /** The lifted leg's knee comes up and out (riding knees) at the top of the hop (px). */
  HOP_KNEE_UP_PX: 9,
  HOP_KNEE_OUT_PX: 5,
  /** Knees absorb each landing: body dip on the beat (px) and its decay over the beat. */
  LAND_DIP_PX: 3,
  LAND_DIP_DECAY: 9,
  /** Reins: the crossed fists are pulled down on each landing (px). */
  REIN_PULL_PX: 4,
  /** Lasso: the raised hand circles once per beat (ellipse radii, px), highest at the top of the hop. */
  LASSO_RX: 14,
  LASSO_RY: 8,
  /** Hands on the hips: the head turns to the side on alternate beats (rad). */
  LOOK_TILT_RAD: 0.13,
  /** Sideways ride: small knee bounce on every beat (px). */
  RIDE_BOB_PX: 3,
  /** Decay of the on-the-beat hand pop (hey fist, kicks) over one beat. */
  POP_DECAY: 4,
  /** Jump spin (video: arm up on beat 50, jump at 50.5, lands turned at 51.5): start share of its beat, length, hop. */
  SPIN_START_FRAC: 0.45,
  SPIN_BEATS: 1,
  SPIN_HOP_PX: 10,
  /** Sideways ride: the body is drawn this narrow (turned three-quarters). */
  SIDE_TURN_SCALE_X: 0.8,
  /** Whole-body / hip side shift per unit of weight side (px). */
  BODY_SHIFT_PX: 8,
  HIP_SHIFT_PX: 8,
} as const;

/** "Tháp Tay Funky" (style `apt`, client/src/engine/danceApt.ts): one key per beat of the reference video. */
export const APT_DANCE = {
  /** Poses run this far ahead of the music, so the motion smoothing still lands them on the beat. */
  VISUAL_LEAD_SEC: 0.05,
  /** Default share of the previous beat over which the arms glide into a pose. */
  GLIDE_BEATS: 0.4,
  /** "And" arms (between two beats) start this far into the beat and are reached at 0.5. */
  OFF_BEAT_START: 0.12,
  /** Hand shapes and face switch to the next beat's once the glide is this far along. */
  SHAPE_SWITCH_GLIDE: 0.5,
  /** Knee bounce: the body sits this much lower on the beat (px), back up on the "and". */
  BOUNCE_PX: 4,
  /** Hair-whip section: the head swings this far each beat (rad) and the body bobs deeper. */
  HAIR_WHIP_TILT_RAD: 0.2,
  HAIR_WHIP_BOUNCE_PX: 6,
  /** Step in place: lifted foot and knee rise at the top of the step (px). */
  STEP_FOOT_PX: 14,
  STEP_KNEE_UP_PX: 12,
  STEP_BODY_PX: 3,
  /**
   * Fist stack ("APT." hand stack, as in the reference video): fists on level forearms in front of the chest,
   * elbows out wide. The first floor's top fist sits this far below the torso top (chest), each new floor lands
   * STACK_FLOOR_PX higher (the fourth at the chin), the lower fist one fist height below the top one.
   */
  STACK_TOP_Y: 30,
  STACK_FIST_GAP_PX: 14,
  STACK_FLOOR_PX: 9,
  STACK_FLOORS: 4,
  /** The fist jumping from the bottom to the top of the stack swings this far out to its side mid-hop (px). */
  STACK_HOP_ARC_PX: 20,
  /** Hand pop on a landing decays at this rate (1/beat). */
  POP_DECAY: 4,
  /** Whole-body / hip side shift per unit of weight side (px), hip tilt per unit (rad). */
  BODY_SHIFT_PX: 7,
  HIP_SHIFT_PX: 9,
  HIP_TILT_RAD: 0.1,
  /** No spins in this routine (danceBeatRoutine needs a length). */
  SPIN_BEATS: 1,
} as const;

/** "Cổ Động Vui" (style `hay_hay`, client/src/engine/danceHeyHey.ts): one key per beat of the reference video. */
export const HEY_HEY_DANCE = {
  /** Poses run this far ahead of the music, so the motion smoothing still lands them on the beat. */
  VISUAL_LEAD_SEC: 0.05,
  /** Default share of the previous beat over which the arms glide into a pose. */
  GLIDE_BEATS: 0.45,
  /** "And" arms (between two beats) start this far into the beat and are reached at 0.5. */
  OFF_BEAT_START: 0.1,
  /** Hand shapes and face switch to the next beat's once the glide is this far along. */
  SHAPE_SWITCH_GLIDE: 0.5,
  /** Knee bounce on the beat (px): light, and deeper while pumping the fists and shaking the hips. */
  BOUNCE_PX: 3,
  PUMP_BOUNCE_PX: 6,
  SHAKE_BOUNCE_PX: 5,
  /** Not used (no steps in place), required by danceBeatRoutine. */
  STEP_FOOT_PX: 0,
  STEP_KNEE_UP_PX: 0,
  /** Hand pop on a fist landing decays at this rate (1/beat). */
  POP_DECAY: 5,
  /**
   * Weight / hip side per unit (px, rad). Measured on the video: during the fist pumps and the hip shake the
   * skirt swings about twice as far as the shoulders, one side per beat.
   */
  BODY_SHIFT_PX: 6,
  HIP_SHIFT_PX: 19,
  HIP_TILT_RAD: 0.14,
  /** Each spin lasts two beats. */
  SPIN_BEATS: 2,
} as const;

/**
 * Free chat keywords that start "Ảo thuật Ninja" (no gift needed). Matched as whole words after accents
 * are removed, only on messages that are not drink orders. The cooldowns keep a busy chat from looping it.
 */
export const CHAT_DANCE_TRIGGER = {
  STYLE: 'lang_la',
  KEYWORDS: ['ninja', 'ao thuat', 'ket an', 'nhay'],
  /** Shortest gap between two keyword dances, counted from the end of the last dance of any kind. */
  GLOBAL_COOLDOWN_MS: 90_000,
  /** One viewer can start it at most this often. */
  USER_COOLDOWN_MS: 300_000,
} as const;

/** Test mode: play one dance (music + beat clock) faster to check sync. Used by admin buttons and hotkeys. */
export const DANCE_TEST_TEMPO = {
  PRESETS: [1, 1.3],
  MIN_SCALE: 0.5,
  MAX_SCALE: 2,
  /** Shift+N plays Ảo thuật Ninja at PRESETS[0], Shift+M at PRESETS[1] (overlay test shortcuts). */
  NINJA_HOTKEYS: ['KeyN', 'KeyM'],
} as const;

export const FROG_MASCOT = {
  DEFAULT_ENABLED: true,
  /** Seat: center x and top surface y of the shaker machine body. */
  SEAT_X: 56,
  SEAT_BASE_Y: 576,
  /** Legs hang down the machine's left / right edges. */
  LEG_HANG_X: 40,
  LEG_FOOT_Y: 50,
  /** Hands hold the cap brackets of the machine's two shakers (left one is decorative while the frog sits there). */
  LEFT_GRIP_X: -20,
  LEFT_GRIP_Y: 26,
  RIGHT_GRIP_X: 20,
  RIGHT_GRIP_Y: 26,
  /** How long an Admin test (shake / frantic) runs; the machine's shaker runs with it. */
  TEST_DURATION_MS: 6000,
  SHAKING: {
    /** Share of the shaker's up/down travel the body follows (same phase). */
    BODY_FOLLOW: 0.3,
    BODY_SWAY_PX: 1.2,
    /** Head jolts a little later than the body (inertia). */
    HEAD_JOLT_PX: 1.6,
    HEAD_LAG_RAD: 0.9,
    LEG_SWING_PX: 3,
    PETAL_JITTER_RAD: 0.06,
    MOTION_ARC_ALPHA: 0.95,
  },
  FRANTIC: {
    AMP_MULT: 2,
    PETAL_SPIN_RAD_PER_SEC: 1.6,
    SWEAT_CYCLE_SEC: 0.9,
    SPARK_CYCLE_SEC: 0.7,
  },
  /** Gift cheer: bigger gifts cheer longer and add star eyes, confetti and a faster petal spin. */
  CHEER: {
    /** Admin test / follow-share cheers; gift cheers last GIFT_REWARD_LADDER `cheerBeats` beats instead. */
    DURATION_MS: { SMALL: 3000, MEDIUM: 3600, LARGE: 4600, SUPER: 6000 },
    /** Tempo used for gift cheer beats when no dance music plays. */
    REFERENCE_BPM: 120,
    /** The Admin test previews the LARGE cheer. */
    TEST_TIER: 'LARGE',
    /** Arms blend from the shaker grip to raised over RAMP_IN, and back down over RAMP_OUT. */
    RAMP_IN_MS: 260,
    RAMP_OUT_MS: 480,
    HOP_PX: 5,
    HOP_HZ: 2.2,
    /** Raised hands (relative to the seat) and their wave. */
    HAND_RAISE_X: 33,
    HAND_RAISE_Y: -66,
    WAVE_HZ: 2.6,
    WAVE_PX: 6,
    LEG_KICK_PX: 5,
    PETAL_WOBBLE_RAD: 0.18,
    PETAL_SPIN_RAD_PER_SEC: 2.6,
    HEART_COUNT: 5,
    HEART_CYCLE_SEC: 1.7,
    HEART_RISE_PX: 46,
    CONFETTI_BURST_SEC: 1.5,
    CONFETTI_RADIUS_PX: 52,
    GLOW_RING_ALPHA: 0.22,
  },
  /** Cupid dance arrow hit: recoil, dramatic cute swoon flop on the shaker top, then smooth recovery. */
  CUPID_HIT: {
    DURATION_MS: 2800,
    IMPACT_MS: 220,
    FALL_MS: 420,
    RECOVER_MS: 580,
    IMPACT_RING_MS: 460,
    RECOIL_ANGLE_RAD: -0.22,
    RECOIL_HOP_PX: 9,
    SWOON_ANGLE_RAD: 0.85,
    SWOON_SHIFT_X: 4,
    SWOON_DROP_Y: 5,
    HEART_COUNT: 6,
    HEART_CYCLE_SEC: 1.45,
    HEART_RISE_PX: 48,
    ARROW_HIT_OFFSET_X: 12,
    ARROW_HIT_OFFSET_Y: -36,
    ARROW_IMPACT_FLIGHT_T: 0.58,
  },
} as const;

export const VIRTUAL_GUEST_RULES = {
  /** A name is not reused until this many other virtual guests have shown up. */
  RECENT_NAME_MEMORY: 40,
} as const;

/**
 * Virtual guest avatars: style, background and "no photo" are picked from a hash of the nickname, so every guest
 * looks different (like a real live crowd) while the same name always comes back with the same face.
 * Drawn locally by the overlay (no network, no rate limit); the profile only carries a short `virtual-avatar:` code.
 */
export const VIRTUAL_GUEST_AVATAR = {
  SCHEME: 'virtual-avatar:',
  /** DiceBear collection style keys (camelCase export names). */
  STYLES: [
    'adventurer',
    'avataaars',
    'bigSmile',
    'lorelei',
    'micah',
    'notionists',
    'openPeeps',
    'personas',
    'pixelArt',
    'funEmoji',
    'thumbs',
    'bigEars',
    'miniavs',
    'croodles',
    'initials',
    'shapes',
  ],
  /** Rendered avatars kept in memory (data URIs, a few KB each). */
  CACHE_MAX: 200,
  /** Background pairs (hex, no #): one color is used, or both as a gradient. */
  BACKGROUNDS: [
    ['ffd5dc', 'ffb3c6'],
    ['b6e3f4', '8ecae6'],
    ['c0aede', 'a78bfa'],
    ['d1f4d9', '95d5b2'],
    ['ffdfbf', 'ffb703'],
    ['fef3c7', 'fde68a'],
    ['e5e7eb', '9ca3af'],
    ['1f2937', '4b5563'],
    ['fca5a5', 'ef4444'],
    ['93c5fd', '3b82f6'],
    ['f5d0fe', 'e879f9'],
    ['ffffff', 'f3f4f6'],
  ],
  /** Share of guests with no profile photo (overlay draws its chibi placeholder). */
  NO_PHOTO_CHANCE: 0.12,
  /** Share of photo avatars with a gradient instead of a flat background. */
  GRADIENT_CHANCE: 0.3,
} as const;

export const MANUAL_TTS_PRESET_PHRASES_VI: readonly string[] = [
  'Chào bạn mới vào live nha, comment tên món để mình pha liền tay nhé!',
  'Quán hoàn toàn miễn phí nha, bạn chỉ cần gõ matcha, trà sữa, trà đào hoặc cà phê!',
  'Cảm ơn bạn yêu đã ghé chơi và ủng hộ quán hôm nay nha!',
  'Bạn muốn ít đá, ít đường hay không đá cứ nhắn kèm tên món giúp mình nha!',
];

export const MANUAL_TTS_PRESET_PHRASES_EN: readonly string[] = [
  'Welcome to the live bar! Drop a drink name in chat and I will make it for you!',
  'Ordering is totally free! Just type matcha, milk tea, peach tea, coffee or soda!',
  'Thank you so much for hanging out and chilling at the cafe!',
  'You can customize with less sugar, less ice or no ice right in chat!',
];

/** MENU board on the live overlay: the 6 category tabs auto-flip at this pace. */
export const MENU_TAB_CYCLE_MS = 3800;
/** Hold duration after a host/controller switches MENU category manually before resuming auto-cycle. */
export const MENU_TAB_MANUAL_HOLD_MS = 8000;
/** Right wall board on the live overlay: flips between Dance and Owner/Honorary Owner slides. */
export const DANCE_BOARD_CYCLE_MS = 6500;

/**
 * Rigged barista (client/src/core/character): skeleton + layered face + hair physics + skins. Renders the
 * barista while idle / brewing and during `rigged` dances (Ảo thuật Ninja); the other dances keep the legacy
 * drawing. `ENABLED: false` sends everything back to the legacy drawing (safety switch for a live show).
 */
export const CHARACTER_RIG = {
  ENABLED: true,
  /** Blend between the idle, brewing and dancing poses when the state changes. */
  CROSS_FADE_MS: 180,
  /** Natural blink: random gap between blinks (s) and how long one blink takes. */
  BLINK_MIN_GAP_SEC: 2.5,
  BLINK_MAX_GAP_SEC: 5,
  BLINK_DURATION_SEC: 0.14,
  /** A change of eye shape hides behind a quick blink this long. */
  EXPRESSION_BLINK_SEC: 0.1,
  /** Face numbers (brow height, look offset, blush, mouth) ease toward their target at this rate (1/s). */
  FACE_EASE_RATE: 14,
  /** Breathing while standing: one breath this long, torso stretch amplitude (scale). */
  BREATH_PERIOD_SEC: 3.2,
  BREATH_SCALE: 0.012,
  /** Physics step cap and substeps for hair / cloth chains. */
  PHYSICS_MAX_DT_SEC: 1 / 30,
  PHYSICS_SUBSTEPS: 2,
  /** Rigged dances: knee dip and hip squash on the bass (beat pulse). */
  DANCE_BASS_DIP_PX: 3,
  DANCE_BASS_SQUASH: 0.035,
  /** Rigged dances: how far a hand overshoots its target on the beat snap ("snapBeat"). */
  DANCE_SNAP_OVERSHOOT_PX: 5,
  /**
   * Rigged dancers are drawn behind the counter and its cups / machines: lift them so the shoe soles (floor
   * line + shoe) rest on the counter top line and the legs show above it.
   */
  DANCE_STAGE_LIFT_PX: 20,
  /** Ambient skin particles (snow / petals / leaves): pool size per character. */
  AMBIENT_PARTICLE_POOL: 18,
} as const;
