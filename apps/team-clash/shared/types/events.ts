import type { ClashLanguage } from '../i18n';
import type {
  ClashMatchState,
  GameplayConfig,
  PushMultipliers,
  SocialBuffConfig,
  SfxAssetId,
  SoundConfig,
  TeamId,
  TeamPresetConfig,
} from './clash';

export type CoreEventType =
  | 'CHAT'
  | 'GIFT'
  | 'LIKE'
  | 'JOIN'
  | 'FOLLOW'
  | 'SHARE'
  | 'ROOM_STATS';

export interface NormalizedViewer {
  id: string;
  uniqueId?: string;
  username: string;
  nickname: string;
  avatarUrl?: string;
}

export interface NormalizedLiveEvent {
  type: CoreEventType;
  platform?: string;
  timestamp: number;
  user?: NormalizedViewer;
  text?: string;
  cleanText?: string;
  giftId?: string | number;
  giftName?: string;
  coinValue?: number;
  repeatCount?: number;
  isStreakEnd?: boolean;
  count?: number;
  team?: TeamId | string;
}

export type AdminActionType =
  | 'START_ROUND'
  | 'PAUSE_ROUND'
  | 'RESET_ROUND'
  | 'RESET_MATCH'
  | 'REBALANCE_50_50'
  | 'DRAMA_BOOST'
  | 'SET_PRESET'
  | 'SET_CUSTOM_PRESET'
  | 'SET_LANGUAGE'
  | 'SET_ROUND_DURATION'
  | 'SET_PUSH_MULTIPLIERS'
  | 'SET_SOUND_CONFIG'
  | 'TEST_SOUND'
  | 'TEST_SFX'
  | 'TEST_DANGER_ZONE'
  | 'TOGGLE_DANGER_ZONE'
  | 'TEST_ANNOUNCER'
  | 'TEST_VICTORY'
  | 'SET_GAMEPLAY_CONFIG'
  | 'TRIGGER_FEVER_NOW'
  | 'SPAWN_FLASH_KEYWORD'
  | 'TEST_SWAP_CAPTAIN'
  | 'RESET_WIN_STREAK'
  | 'ADD_TEST_STREAK'
  | 'SET_SOCIAL_CONFIG'
  | 'RESET_FOLLOW_CACHE'
  | 'TEST_FOLLOW'
  | 'TEST_SHARE'
  | 'SIMULATE_VOTES'
  | 'SIMULATE_EVENT';

export interface AdminActionPayload {
  presetId?: string;
  customPreset?: TeamPresetConfig;
  language?: ClashLanguage;
  durationSeconds?: number;
  multipliers?: Partial<PushMultipliers>;
  gameplayConfig?: Partial<GameplayConfig>;
  socialConfig?: Partial<SocialBuffConfig>;
  soundConfig?: Partial<SoundConfig>;
  soundType?: 'SMALL' | 'MEDIUM' | 'LARGE' | 'ROUND_END';
  soundTeam?: 'LEFT' | 'RIGHT';
  sfxId?: SfxAssetId;
  testDangerSide?: TeamId;
  testWinner?: TeamId;
  testCaptainSide?: TeamId;
  testDuplicateFollow?: boolean;
  voteSimulationCount?: number;
  simulatedEvent?: NormalizedLiveEvent;
}

export type ClashSyncMessage =
  | {
      type: 'LIVE_EVENT';
      event: NormalizedLiveEvent;
      timestamp: number;
    }
  | {
      type: 'ADMIN_ACTION';
      action: AdminActionType;
      payload?: AdminActionPayload;
      timestamp: number;
    }
  | {
      type: 'STATE_SYNC';
      state: Partial<ClashMatchState>;
      timestamp: number;
    };
