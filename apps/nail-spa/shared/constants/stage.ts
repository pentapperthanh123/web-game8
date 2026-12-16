/** Broadcast frame: portrait 9:16 for OBS / TikTok LIVE Studio window capture. */
export const STAGE_SIZE = {
  WIDTH: 720,
  HEIGHT: 1280,
} as const;

export const RENDER_LIMITS = {
  TARGET_FPS: 30,
  /** [min, max] device pixel ratio for the WebGL canvas, keeps GPU light next to OBS. */
  DPR: [1, 1.5] as [number, number],
} as const;

/** Pixel ratio per graphics level ("Hệ Thống" tab); both keep the 30 FPS lock. */
export const GRAPHICS_DPR = {
  eco: [1, 1] as [number, number],
  high: RENDER_LIMITS.DPR,
} as const;

export const FRAME_INTERVAL_MS = 1000 / RENDER_LIMITS.TARGET_FPS;

export const MIRROR_WINDOW = {
  NAME: 'nailSpaMirrorLive',
  FEATURES: `popup=yes,width=${STAGE_SIZE.WIDTH},height=${STAGE_SIZE.HEIGHT},menubar=no,toolbar=no,location=no,status=no`,
} as const;

export const SYNC_CHANNEL_NAME = 'NAIL_SPA_LIVE_SYNC_V1';

export const SYNC_TIMING = {
  /** Mirror becomes its own host when no snapshot arrives for this long. */
  HOST_SILENCE_MS: 2500,
  HEARTBEAT_MS: 1000,
} as const;

export const ENGINE_TIMING = {
  TICK_MS: 200,
  IDLE_VIRTUAL_GUEST_MS: 9000,
  SPEECH_VISIBLE_MS: 4800,
  NEXT_CUSTOMER_GAP_MS: 900,
  /**
   * A new session's clock waits for the guest to walk to the station and sit (the scene reports it with
   * markGuestSeated); after this long it starts anyway, e.g. when no window renders the walk.
   */
  WALK_IN_MAX_MS: 25000,
} as const;

export const QUEUE_LIMITS = {
  MAX_QUEUE: 40,
  MAX_TICKETS_PER_VIEWER: 2,
  MAX_COMPLETED_SHELF: 6,
  /** "Kệ Mẫu Nail Hôm Nay": today's finished nail designs (resets each day). */
  MAX_NAIL_SHELF: 6,
  MAX_COMMENT_LOG: 30,
  MAX_CHATBOT_LOG: 20,
  STAGE_QUEUE_PREVIEW: 6,
  MAX_COMMENT_LENGTH: 120,
} as const;

/** Bottom dock of the 9:16 HUD. */
export const STAGE_DOCK = {
  QUEUE_CARDS: 4,
  SHOWCASE_CARDS: 4,
  /** A booked guest reads "Đang vào" while she walks in from the door, then "Đang chờ". */
  ENTERING_MS: 9000,
} as const;

export const STORAGE_KEYS = {
  SETTINGS: 'nail_spa_settings_v3',
  SERVED_COUNT: 'nail_spa_served_count_v1',
  SHOW_PREVIEW: 'nail_spa_show_preview_v1',
  PREVIEW_HUD: 'nail_spa_preview_hud_v1',
  LAST_TIKTOK_ID: 'nail_spa_last_tiktok_id',
  TEST_VIEWER_NAME: 'nail_spa_test_viewer_name',
  NAIL_SHELF: 'nail_spa_nail_shelf_v1',
} as const;

export const CORE_SERVER_ENDPOINTS = {
  CONNECT: '/api/connectors/connect',
  DISCONNECT: '/api/connectors/disconnect',
} as const;

export const CORE_SOCKET_EVENTS = {
  LIVE_EVENT: 'live:event',
  TIKTOK_STATUS: 'tiktok:status',
  CONNECTOR_STATUS: 'live:connector-status',
} as const;

export const LIVE_EVENT_TYPES = {
  CHAT: 'CHAT',
  MEMBER: 'MEMBER',
  JOIN: 'JOIN',
} as const;

export const TIKTOK_PLATFORM_ID = 'tiktok';
export const TIKTOK_CONNECTOR_ID = 'tiktok';
export const MAX_SEEN_EVENT_IDS = 500;
