import type {
  GameplayConfig,
  PushMultipliers,
  SfxAssetId,
  SocialBuffConfig,
  SoundConfig,
} from '../types/clash';

export const CLASH_STAGE = {
  WIDTH: 720,
  HEIGHT: 1280,
  ASPECT_RATIO: 9 / 16,
  FPS_TARGET: 30,
  FRAME_INTERVAL_MS: 1000 / 30, // ~33.33ms
  SAFE_ZONE_BOTTOM_Y: 985,
  CENTER_STAGE_TOP_Y: 155,
  CENTER_STAGE_BOTTOM_Y: 980,
  TOP_HUD_HEIGHT: 150,
} as const;

/**
 * Arena geometry for the push (tug-of-war) visual. The clash orb, the territory border and
 * both fighters are all derived from one clash position so they can never disagree.
 */
export const CLASH_ARENA_LAYOUT = {
  /** Closest a fighter's feet center can get to the stage edge (back foot stays on screen). */
  FIGHTER_WALL_MARGIN_X: 66,
  /** Orb ↔ fighter distance while that fighter still has room behind it. */
  FIGHTER_STANDOFF_X: 190,
  /** Orb ↔ fighter distance when that fighter is pinned against its wall (knockout point). */
  FIGHTER_PINNED_GAP_X: 96,
  /** Fighter feet line, measured below the vertical middle of the center stage. */
  FIGHTER_FEET_OFFSET_Y: 120,
  /** Hand (beam origin) relative to the fighter's feet, in the fighter's local, unmirrored space. */
  HAND_LOCAL_X: 46,
  HAND_LOCAL_Y: -77,
  /** Lean (degrees) at full advantage / full disadvantage. */
  MAX_LEAN_DEG: 9,
  /** Extra lean while a fresh push impulse is active. */
  PUSH_LEAN_DEG: 5,
  /** Forward lunge of the pushing fighter and recoil of the pushed one, at impulse 1. */
  PUSH_LUNGE_PX: 16,
  PUSH_RECOIL_PX: 8,
  /** Orb displacement toward the pushed side, at impulse 1. */
  ORB_KICK_PX: 14,
  IMPULSE_DECAY_PER_SECOND: 3.2,
  /** Pinned fighters tremble when the clash is closer than this to their wall (in %). */
  STRAIN_THRESHOLD_PERCENT: 18,
  STRAIN_JITTER_PX: 1.8,
  /** Retreat speed (px/frame) above which dust kicks up under the fighter's feet. */
  DUST_MIN_SPEED_PX: 0.6,
} as const;

/** Impulse added to a team's push animation per push tier (clamped to 1). */
export const PUSH_TIER_IMPULSE = {
  SMALL: 0.45,
  MEDIUM: 0.75,
  LARGE: 1,
} as const;

/** Sparks spawned at the clash orb per push tier. */
/** A chat push is rare (once per viewer per cooldown), so it gets the beam-tier visuals and SFX. */
export const CHAT_PUSH_TIER = 'MEDIUM' as const;
/** Screen shake (0–1) when a chat push lands. */
export const CHAT_PUSH_SHAKE = 0.35;

export const PUSH_TIER_SPARKS = {
  SMALL: 5,
  MEDIUM: 18,
  LARGE: 35,
} as const;

/** Coin thresholds that decide the gift push tier. */
export const GIFT_TIER_COINS = {
  MEDIUM: 5,
  LARGE: 30,
} as const;

/** Floating "who pushed" chips that pop out above the clash orb. */
export const PUSH_FEED_CONFIG = {
  MAX_VISIBLE_PER_TEAM: 3,
  /** Visible chips + one sliding-out slot. */
  MAX_KEPT_PER_TEAM: 4,
  CHIP_LIFETIME_MS: 2600,
  GIFT_CHIP_LIFETIME_MS: 4200,
  CHIP_EXIT_MS: 320,
  PRUNE_INTERVAL_MS: 150,
  /** Bottom edge of the newest chip (stage px). */
  BASE_BOTTOM_Y: 528,
  SLOT_GAP_PX: 58,
  /** Gap between the orb and the inner edge of a team's chip column. */
  ORB_GAP_X: 14,
  /** Max chip width, also used to keep the column inside the stage. */
  MAX_CHIP_WIDTH_PX: 230,
  STAGE_EDGE_PADDING_PX: 8,
} as const;

/** Bottom-left & bottom-right separate 2-side equal-value Power-Ups panels (stage px). */
export const GIFT_PANEL_CONFIG = {
  BOTTOM_Y: 1264,
  RIGHT_X: 14,
  WIDTH: 268,
  /** Extra non-menu boosts shown only as [Icon] +X% (max 2). */
  MAX_EXTRA_ROWS: 2,
} as const;

/**
 * Gift "strike": the gift icon flies from the tally panel into the clash orb, curving in from
 * the giver's side; the push is applied on impact together with a floating damage number.
 */
export const GIFT_STRIKE_CONFIG = {
  /** Launch point inside the gift panel: from the panel's left edge / up from its bottom edge. */
  ORIGIN_INSET_X: 30,
  ORIGIN_INSET_Y: 70,
  /** How far the curve swings out to the giver's side / above the orb before hitting it. */
  ARC_SIDE_PX: 240,
  ARC_LIFT_PX: 240,
  FLIGHT_SECONDS: { SMALL: 0.5, MEDIUM: 0.6, LARGE: 0.72 },
  ICON_SIZE_PX: { SMALL: 34, MEDIUM: 44, LARGE: 58 },
  /** Accelerating flight: progress = t^EASE_POWER. */
  EASE_POWER: 1.6,
  TRAIL_GHOSTS: 3,
  TRAIL_STEP: 0.07,
  MAX_IN_FLIGHT: 10,
  DAMAGE_POP_SECONDS: 0.9,
  DAMAGE_POP_RISE_PX: 52,
  /** Damage numbers start just under the orb, shifted toward the side that got hit, so they
   *  clear the push-feed chips above and left/right hits never stack on each other. */
  DAMAGE_POP_OFFSET_X: 72,
  DAMAGE_POP_OFFSET_Y: 62,
  DAMAGE_FONT_PX: { SMALL: 26, MEDIUM: 34, LARGE: 44 },
  MAX_DAMAGE_POPS: 10,
} as const;

/** Name plate (avatar + name of the latest pusher) drawn under each fighter. */
export const FIGHTER_NAMEPLATE_CONFIG = {
  TOP_OFFSET_BELOW_FEET_Y: 18,
  /** Keeps the plate on screen: min distance from either stage edge to the plate center. */
  EDGE_MARGIN_X: 104,
} as const;

/** Layout writes to DOM are skipped when movement is below this (px). */
export const LAYOUT_WRITE_EPSILON_PX = 0.25;

/** Clash position snaps to its target once closer than this (%), so knockouts land on time. */
export const CLASH_POSITION_SNAP_EPSILON = 0.05;

/** Clash position at dead center (0 = RIGHT knocked out… 100 = LEFT pushed through). */
export const CLASH_CENTER_POSITION = 50;

export const CLASH_POSITION_LERP_FACTOR = 0.12;

export const DEFAULT_AVATAR_URL_PREFIX = 'https://api.dicebear.com/7.x/bottts/svg?seed=';

export const DEFAULT_PUSH_MULTIPLIERS: PushMultipliers = {
  chatPush: 3.0, // +3% per accepted "G"/"B" comment (each viewer: once per CHAT_RATE_LIMIT window)
  likePush: 0.02, // +0.02% per like (50 likes = +1%)
  likePushMaxPerUserPerRound: 5.0, // one fast tapper can't carry the round alone
  giftPushPerCoin: 1.0, // Rose 1 coin = +1%, Finger Heart 5 = +5%, Doughnut 30 = +30%; no cap
};

export const DEFAULT_ROUND_DURATION_SECONDS = 300; // 5 minutes default
export const ROUND_DURATION_OPTIONS = [45, 60, 90, 120, 300] as const;

/** Victory screen length before the next round's countdown (short keeps viewers in the live). */
export const ROUND_END_DISPLAY_SECONDS = 7;

/** Pre-round countdown lengths the host can pick in Admin (seconds). */
export const ROUND_COUNTDOWN_OPTIONS = [3, 5] as const;
export const DEFAULT_ROUND_COUNTDOWN_SECONDS = 5;
export const MIN_ROUND_COUNTDOWN_SECONDS = 1;
export const MAX_ROUND_COUNTDOWN_SECONDS = 9;

/** LOBBY intro screen (canvas 2D, stage px; 720×1280 stage). */
export const LOBBY_SCREEN = {
  /** Preset title & blinking "waiting" badge, just under the score bar. */
  TITLE_Y: 222,
  BADGE_Y: 272,
  /** How-to-Play card sits between the fighters' nameplates and the power-ups panel. */
  CARD_TOP_Y: 840,
  CARD_HEIGHT: 248,
  CARD_SIDE_MARGIN_X: 36,
  CARD_RADIUS: 16,
  CARD_BG: 'rgba(12, 16, 28, 0.86)',
  CARD_BORDER_LEFT: '#FF2E93',
  CARD_BORDER_RIGHT: '#00D2FF',
  CARD_BORDER_WIDTH: 2,
  /** Demo bar: G and B take turns over this period (seconds). */
  DEMO_CYCLE_SEC: 2,
  /** Early joiners: avatars queued under each fighter's nameplate. */
  JOINER_ROW_OFFSET_BELOW_FEET_Y: 164,
  MAX_JOINERS_PER_SIDE: 4,
  JOINER_AVATAR_RADIUS: 15,
  JOINER_SPACING_X: 34,
} as const;

/** Pre-round countdown overlay & "FIGHT!" burst tuning (canvas 2D, stage px). */
export const ROUND_COUNTDOWN_FX = {
  /** Each new digit pops from this scale back to 1.0. */
  POP_START_SCALE: 1.6,
  POP_DURATION_SEC: 0.28,
  /** Digit baseline sits this far above the clash orb (clear of the fighters' heads). */
  NUMBER_OFFSET_ABOVE_ORB_PX: 215,
  /** Title line sits this far above the digit center. */
  TITLE_OFFSET_ABOVE_NUMBER_PX: 150,
  /** Shake amplitude (px) of the final digit "1". */
  FINAL_DIGIT_SHAKE_PX: 4,
  /** Radius of the soft dark vignette behind the digits, as a fraction of stage width. */
  VIGNETTE_RADIUS_RATIO: 0.62,
  VIGNETTE_PEAK_ALPHA: 0.5,
  /** "FIGHT!" banner lifetime after the countdown hits 0. */
  START_BANNER_SEC: 0.8,
  START_FLASH_ALPHA: 0.7,
  START_FLASH_SEC: 0.32,
} as const;

/** Each viewer's chat pushes at most once per cooldown window (2 seconds). */
export const CHAT_RATE_LIMIT_PER_USER_MS = 2_000;

export const LIKE_BATCH_INTERVAL_MS = 200;

export const STROBE_WARNING_THRESHOLDS = {
  RIGHT_CRITICAL: 80, // Left is pushing Right to near death
  LEFT_CRITICAL: 20, // Right is pushing Left to near death
} as const;

/** Last-Stand Energy Shield + Ultimate Shield Break tuning. */
export const SHIELD_CONFIG = {
  DURATION_SECONDS: 3.5,
  LEFT_TRIGGER_POS: 15,
  RIGHT_TRIGGER_POS: 85,
  /** Minimum push % (e.g. +10% Rosa / +30% ULT) or LARGE tier that shatters an active shield. */
  BREAK_MIN_PUSH_PERCENT: 10,
  BREAK_LIGHT_PUSH_PERCENT: 4.5,
  BREAK_SCREEN_SHAKE: 0.55,
  POPUP_DURATION_SECONDS: 1.35,
  ARC_LINE_WIDTH_PX: 4.5,
  SHATTER_PARTICLE_COUNT: 24,
} as const;

/**
 * Tuning parameters for the 30 FPS Anime Arcade PK VFX system.
 * Adjust pool budgets, camera punch, RGB split, cut-in duration and shake rates here.
 */
export const VFX_CONFIG = {
  /** Pre-allocated Zero-GC particle budget (sparks + skid dust + energy smoke). */
  PARTICLE_POOL_SIZE: 180,
  /** Pre-allocated Homing Energy Orbs with 4-point fading trail + arrival flash. */
  ORB_POOL_SIZE: 36,
  ORB_TRAIL_POINTS: 4,
  ORB_FLIGHT_SECONDS: 0.34,
  /** Pre-allocated procedural jagged lightning bolts around Clash Core & border. */
  LIGHTNING_POOL_SIZE: 18,
  LIGHTNING_SEGMENTS: 7,
  /** Pre-allocated expanding shockwave rings (Super Beam & Ultimate full-screen double rings). */
  SHOCKWAVE_POOL_SIZE: 16,
  /** Pre-allocated floating ambient embers across both arena halves. */
  AMBIENT_EMBER_COUNT: 28,
  /** Rolling push power window (seconds) driving Clash Core size & Clash Hum cutoff. */
  PUSH_POWER_WINDOW_SECONDS: 1.0,
  PUSH_POWER_MAX_ORB_BONUS_PX: 28,
  /** Exponential screen shake decay: nextShake = shake * exp(-rate * dt). */
  SHAKE_EXPONENTIAL_DECAY_RATE: 6.2,
  SHAKE_MIN_CUTOFF: 0.005,
  SHAKE_MAX_OFFSET_PX: 16,
  /** Super Beam (5–29 coins) screen flash overlay. */
  SUPER_BEAM_FLASH_OPACITY: 0.28,
  SUPER_BEAM_FLASH_DURATION_SEC: 0.16,
  /** Ultimate Clash (30+ coins) heavy impact juice. */
  ULTIMATE_FLASH_OPACITY: 0.48,
  ULTIMATE_FLASH_DURATION_SEC: 0.24,
  /** Hit-Stop freeze duration (~2.5 frames at 30 FPS = 80ms). */
  ULTIMATE_HIT_STOP_SECONDS: 0.08,
  /** Camera Punch zoom (1.06 -> 1.0) on Ultimate detonation. */
  ULTIMATE_CAMERA_PUNCH_SCALE: 1.06,
  ULTIMATE_CAMERA_PUNCH_SECONDS: 0.36,
  /** RGB Split / Chromatic Aberration burst duration (150ms) & horizontal spread. */
  ULTIMATE_RGB_SPLIT_SECONDS: 0.15,
  ULTIMATE_RGB_SPLIT_OFFSET_PX: 10,
  /** Ultimate winning team beam width multiplier & duration. */
  ULTIMATE_BEAM_SCALE: 1.85,
  ULTIMATE_BEAM_BOOST_SECONDS: 1.25,
  /** Anime speed lines around all 4 edges during Ultimate Clash. */
  ULTIMATE_SPEED_LINES_SECONDS: 1.25,
  SPEED_LINE_COUNT: 28,
  /** Anime Cut-in Banner display duration for Super Beam & Ultimate Clash (1.4s). */
  CUT_IN_DURATION_MS: 1400,
  /** Fever Time sweep banner display duration (1.2s). */
  FEVER_BANNER_DURATION_MS: 1200,
  /** Follow / Share buff toast display duration (2.2s). */
  SOCIAL_TOAST_DURATION_MS: 2200,
  /** Live Captain crown takeover pop & floating "NEW CAPTAIN!" tag duration (1.5s). */
  CAPTAIN_TAKEOVER_DURATION_SEC: 1.5,
  /** Beam lightning frequency multiplier during Fever Time. */
  FEVER_LIGHTNING_FREQUENCY_SCALE: 1.5,
  /** Gift foot aura burst duration under the buffed fighter. */
  GIFT_AURA_DURATION_SECONDS: 0.9,
  /** Fighter recoil shake/brace duration when pushed back. */
  RECOIL_DURATION_SECONDS: 0.42,
  /** Last N seconds of a round that trigger Danger Zone visuals. */
  DANGER_ZONE_TIME_SECONDS: 15,
  /** Last N seconds of a round that accelerate Synth BGM (128 -> 140 BPM). */
  BGM_HYPE_TIME_SECONDS: 30,
  /** Last N seconds of a round that trigger tension countdown tick-tock & announcer. */
  COUNTDOWN_TICK_SECONDS: 10,
} as const;

/**
 * Tuning parameters for Web Audio API Master Saturation Chain, Layered SFX, Clash Hum,
 * Dynamic Electro BGM & Hype Announcer.
 */
export const AUDIO_FX_CONFIG = {
  /** Minimum ms between small (CHAT/LIKE) SFX triggers per team. */
  SMALL_COOLDOWN_MS: 40,
  /** Max simultaneous small voices before stealing the oldest active voice. */
  MAX_CONCURRENT_SMALL_VOICES: 6,
  /** Combo window (ms) within which rapid CHAT/LIKE climbs the pentatonic scale. */
  COMBO_WINDOW_MS: 1500,
  /** Musical Pentatonic Scale ratios (C-D-E-G-A-C2-D2-E2) for exhilarating non-harsh combo pitch. */
  PENTATONIC_RATIOS: [1.0, 1.125, 1.25, 1.5, 1.667, 2.0, 2.25, 2.5] as const,
  /** Soft saturation drive for WaveShaperNode (adds analog warmth & weight to thin oscillators). */
  SATURATION_DRIVE: 14,
  /** Super Beam (5–29 coins) 3-layer impact timings & Sub-Bass sweep. */
  SUPER_BEAM_RISER_SECONDS: 0.15,
  SUB_BASS_START_HZ: 55,
  SUB_BASS_END_HZ: 28,
  /** Continuous Clash Hum filter cutoff range (Hz) modulated by live push intensity. */
  CLASH_HUM_MIN_CUTOFF_HZ: 240,
  CLASH_HUM_MAX_CUTOFF_HZ: 2600,
  /** Dynamic Fallback Synth BGM tempos (normal vs final 30s / Danger Zone). */
  BGM_BASE_BPM: 128,
  BGM_HYPE_BPM: 140,
  /** Ultimate Clash (30+ coins) & Announcer BGM ducking envelope (20%). */
  ULTIMATE_DUCK_FACTOR: 0.2,
  ULTIMATE_DUCK_HOLD_MS: 1500,
  ULTIMATE_DUCK_FADE_IN_MS: 320,
  ANNOUNCER_DUCK_FACTOR: 0.2,
  ANNOUNCER_DUCK_HOLD_MS: 1100,
  ANNOUNCER_DUCK_FADE_IN_MS: 280,
  /** Short feedback-delay pseudo-reverb tail for Ultimate Clash. */
  REVERB_DELAY_SECONDS: 0.055,
  REVERB_FEEDBACK_GAIN: 0.36,
  REVERB_DAMPING_HZ: 2400,
  /** Hard safety ceiling after DynamicsCompressorNode. */
  MASTER_LIMITER_GAIN: 0.92,
} as const;

/**
 * Hybrid SFX: real audio files served from `client/public/sfx/<id>.mp3`. Each one is fetched &
 * decoded at startup; any file that is missing (404) or fails to decode silently falls back to
 * the built-in Web Audio synth for that effect.
 */
export const SFX_ASSET_IDS = [
  'push',
  'powerup',
  'ultimate',
  'shield-up',
  'shield-break',
  'countdown',
  'start',
  'victory',
] as const satisfies readonly SfxAssetId[];
export const SFX_ASSET_BASE_PATH = '/sfx/';
export const SFX_ASSET_FILE_EXTENSION = '.mp3';
/** Where the host drops the files in this repo (shown in the Admin audio panel). */
export const SFX_ASSET_SOURCE_FOLDER = 'client/public/sfx/';

export const SFX_SAMPLE_CONFIG = {
  /** push.mp3 playbackRate range: climbs with the chat combo, plus a little random jitter. */
  PUSH_RATE_MIN: 0.95,
  PUSH_RATE_MAX: 1.15,
  /** Share of the push rate range driven by the combo (the rest is random jitter). */
  PUSH_RATE_COMBO_WEIGHT: 0.6,
  /** countdown.mp3: 3-2-1 climb this many semitones above 5/4, one more per second. */
  COUNTDOWN_FINAL_BASE_SEMITONES: 2,
  /** Ducking while shield-break plays (BGM down to this factor). */
  SHIELD_BREAK_DUCK_FACTOR: 0.35,
  SHIELD_BREAK_DUCK_HOLD_MS: 700,
  SHIELD_BREAK_DUCK_FADE_IN_MS: 260,
  /** Ducking under victory.mp3 (held for the clip's length). */
  VICTORY_DUCK_FACTOR: 0.2,
  VICTORY_DUCK_FADE_IN_MS: 600,
} as const;

/** Local BGM served from client/public (downloaded once, played offline instead of streaming YouTube). */
export const LOCAL_BGM_FILE_PATH = '/audio/bgm.mp3';
export const DEFAULT_BGM_SOURCE = LOCAL_BGM_FILE_PATH;

/** A BGM source ending in an audio extension is played as a local/direct file, not via YouTube. */
export const AUDIO_FILE_URL_REGEX = /\.(mp3|ogg|m4a|aac|wav|webm|opus)(\?.*)?$/i;

export const DEFAULT_GAMEPLAY_CONFIG: GameplayConfig = {
  feverEnabled: true,
  feverThresholdSeconds: 30,
  feverMultiplier: 2,
  captainEnabled: true,
  winStreakEnabled: true,
  showBoostPanel: true,
  countdownSeconds: DEFAULT_ROUND_COUNTDOWN_SECONDS,
  lobbyAutoStart: false,
  lastStandShieldEnabled: true,
  likeBarrageEnabled: true,
  likeBarrageTarget: 100,
  flashKeywordEnabled: true,
};

/** Tap-Tap Like Barrage: a team's likes charge a meter; full meter = volley of homing orbs. */
export const LIKE_BARRAGE_CONFIG = {
  TARGET_OPTIONS: [50, 100, 200, 500] as const,
  MIN_TARGET: 10,
  MAX_TARGET: 5000,
  SHOT_COUNT: 6,
  SHOT_INTERVAL_SEC: 0.13,
  /** Each orb pushes a random amount in this range (% of the bar). */
  SHOT_PUSH_MIN_PERCENT: 0.5,
  SHOT_PUSH_MAX_PERCENT: 1,
  SHOT_SCREEN_SHAKE: 0.2,
  ORB_FLIGHT_SEC: 0.32,
  ORB_SIZE: 7.5,
  POPUP_SEC: 1.6,
  /** Meter under the fighter: just below the nameplate's "Type G to push!" hint. */
  BAR_OFFSET_BELOW_FEET_Y: 168,
  BAR_TRACK_WIDTH: 104,
  BAR_HEIGHT: 6,
  /** Meter glows once it is this full. */
  BAR_HOT_RATIO: 0.8,
} as const;

/** Flash Keyword Drop: a glowing mystery box with a short word appears mid-round. */
export const FLASH_KEYWORD_CONFIG = {
  /** Candidate words; any that match a team keyword of the active preset are skipped. */
  WORDS: ['WIN', '99', 'VIP', 'GO', 'MAX', 'TOP', 'WOW', 'ACE'] as const,
  INTERVAL_SEC: 45,
  LIFETIME_SEC: 15,
  PUSH_PERCENT: 12,
  CLAIM_POINTS: 30,
  CLAIM_SCREEN_SHAKE: 0.5,
  POP_IN_SEC: 0.4,
  FADE_OUT_SEC: 0.7,
  /** Last seconds of the box: its lifetime bar turns red. */
  URGENT_SEC: 4,
  CLAIM_BANNER_SEC: 2.6,
  /**
   * Horizontal "ticket" (gift box + keyword plate, hint below) in the free strip between the top
   * HUD and the TOP GIRL / TOP BOY cards (cards start at y 196), so no DOM panel covers it.
   */
  BOX_CENTER_Y: 144,
  BOX_SIZE: 52,
  PLATE_WIDTH: 164,
  PLATE_HEIGHT: 44,
  /** Gap between the gift box and the keyword plate. */
  PLATE_GAP_X: 14,
  HINT_OFFSET_BELOW_CENTER_Y: 37,
  BOB_PX: 3,
  FIREWORK_SPARKS: 34,
} as const;

export const DEFAULT_SOCIAL_CONFIG: SocialBuffConfig = {
  followEnabled: true,
  followPushPercent: 5,
  shareEnabled: true,
  sharePushPercent: 8,
  shareCooldownSeconds: 300, // 5 minutes per user
  /** Next-Round Vote on the Victory screen; off = keep the current preset. */
  liveVoteEnabled: false,
};

export const SOCIAL_BUFF_POINTS = {
  FOLLOW: 15,
  SHARE: 25,
} as const;

export const DEFAULT_SOUND_CONFIG: SoundConfig = {
  masterVolume: 0.85,
  bgmVolume: 0.7,
  sfxVolume: 0.9,
  clashHumVolume: 0.45,
  announcerVolume: 0.85,
  announcerEnabled: true,
  micModeEnabled: false,
  isMuted: false,
  youtubeUrl: DEFAULT_BGM_SOURCE,
};

export const YOUTUBE_VIDEO_ID_REGEX =
  /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/;

export const SYNC_CHANNEL_NAME = 'team_clash_sync';

export const CLASH_PORTS = {
  CLIENT: 8030,
  ADMIN: 8031,
  CORE_GATEWAY: 5000,
  GAME_SERVER: 4000,
} as const;

/**
 * ngrok integration (see apps/team-clash/ngrok.clash.yml + start_ngrok_clash.bat).
 * The admin dev server reads the local ngrok agent API and serves the tunnels' public URLs at
 * PUBLIC_URLS_PATH, so a remotely opened admin can point its preview/popup at the client tunnel.
 */
export const CLASH_NGROK = {
  AGENT_API_URL: 'http://127.0.0.1:4040/api/tunnels',
  CLIENT_TUNNEL: 'clash-client',
  ADMIN_TUNNEL: 'clash-admin',
  PUBLIC_URLS_PATH: '/__clash/public-urls',
  AGENT_TIMEOUT_MS: 1500,
} as const;
