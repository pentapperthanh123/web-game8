import type { Socket } from 'socket.io';
import type { TeamSlotKey } from '../constants/apps/web-game1/teams.js';
import { DuelService } from '../services/duelService.js';
import { saveOverlayVisibilityToDisk } from '../storage/jsonFileStore.js';
import { MEME_AUDIO_EVENT, MemeTriggerPayload } from '../constants/apps/web-game1/memeAudio.js';
import {
  AutoProBattleConfig,
  BossSkillConfig,
  GameThemeType,
  OverlayVisibility,
  ParticipationRuleConfig,
  ServerContext,
  ROUND_DURATION_LIMITS,
  SUMMON_QUEUE_LIMITS,
  VALID_GAME_THEMES,
} from '../types/serverState.js';
import {
  extractSenderId,
  parseCommentCommand,
  pickOverlayVisibilityPatch,
} from '../utils/payloadSanitizers.js';

const clampRounded = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, Math.round(value)));

const clampNumber = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

interface AdminGiftPayload {
  team?: 'BLG' | 'GENG';
  coins?: number;
  donorName?: string;
  giftName?: string;
}

interface AdminLikePayload {
  team?: 'BLG' | 'GENG';
  userName?: string;
}

interface AdminChatPayload {
  team?: TeamSlotKey;
  userName?: string;
  championName?: string;
  text?: string;
}

function resolveGiftDuelImpact(coins: number): {
  delta: number;
  eventType: 'SKILL' | 'ULTIMATE' | 'MYTHIC';
} {
  if (coins >= 1000) {
    return { delta: 25.0, eventType: 'MYTHIC' };
  }
  if (coins >= 50) {
    return { delta: 10.0, eventType: 'ULTIMATE' };
  }
  return { delta: 3.0, eventType: 'SKILL' };
}

const VALID_CLASH_LANG_MAP: Record<string, 'en' | 'vi'> = {
  en: 'en',
  EN: 'en',
  vi: 'vi',
  VI: 'vi',
};

let activeClashLanguage: 'en' | 'vi' = 'en';

/**
 * Registers admin socket handlers for gameplay actions, overlay visibility, and boss controls.
 */
export function registerAdminHandlers(
  socket: Socket,
  ctx: ServerContext,
  duelService: DuelService
): void {
  socket.on('admin:summon', (payload: unknown) => {
    ctx.io.emit('game:summon', payload);
  });

  socket.on('admin:summon-batch', (payload: unknown) => {
    ctx.io.emit('game:summon-batch', payload);
  });

  socket.on(MEME_AUDIO_EVENT.ADMIN_TRIGGER, (payload: unknown) => {
    if (
      payload &&
      typeof payload === 'object' &&
      'soundId' in payload &&
      typeof (payload as MemeTriggerPayload).soundId === 'string'
    ) {
      const soundId = (payload as MemeTriggerPayload).soundId.trim();
      if (soundId.length > 0) {
        ctx.io.emit(MEME_AUDIO_EVENT.CLIENT_PLAY, { soundId });
      }
    }
  });

  socket.on('admin:gift', (payload: AdminGiftPayload) => {
    if (ctx.state.silverScrapesDuelState.isActive && payload?.team) {
      const coins = payload.coins || 10;
      const { delta, eventType } = resolveGiftDuelImpact(coins);
      duelService.applyDuelContribution(payload.team, delta, {
        type: eventType,
        donorName: payload.donorName || 'Admin VIP',
        team: payload.team,
        deltaPercent: delta,
        description: `${payload.donorName || 'Admin'} nạp ${payload.giftName || 'Quà'} (+${delta}%)`,
      });
    }
    ctx.io.emit('game:gift', payload);
  });

  socket.on('admin:like', (payload: AdminLikePayload) => {
    if (ctx.state.silverScrapesDuelState.isActive && payload?.team) {
      duelService.applyDuelContribution(payload.team, 0.2, {
        type: 'TAP',
        donorName: payload.userName || 'Admin',
        team: payload.team,
        deltaPercent: 0.2,
        description: `${payload.userName || 'Admin'} thả tim tiếp sức! (+0.2%)`,
      });
    }
    ctx.io.emit('game:like', payload);
  });

  socket.on('admin:chat', (payload: AdminChatPayload) => {
    if (ctx.state.silverScrapesDuelState.isActive && payload?.team) {
      duelService.applyDuelContribution(payload.team, 0.8, {
        type: 'SKILL',
        donorName: payload.userName || 'Admin',
        team: payload.team,
        deltaPercent: 0.8,
        description: `${payload.userName || 'Admin'} tung chiêu! (+0.8%)`,
      });
    }
    if (!payload.championName && payload.text) {
      const parsed = parseCommentCommand(
        payload.text,
        ctx.state.teamConfig.activeTeams,
        payload.team
      );
      if (parsed.champion && parsed.team) {
        payload.championName = parsed.champion;
        payload.team = parsed.team;
        ctx.io.emit('game:summon', {
          summonerName: payload.userName || 'Viewer',
          championName: parsed.champion,
          team: parsed.team,
        });
      }
    }
    ctx.io.emit('game:chat', payload);
  });

  socket.on(
    'admin:overlay-visibility',
    (payload: Partial<OverlayVisibility> & { senderId?: string }) => {
      const cleanPatch = pickOverlayVisibilityPatch(payload);
      if (Object.keys(cleanPatch).length > 0) {
        ctx.state.overlayVisibility = { ...ctx.state.overlayVisibility, ...cleanPatch };
        saveOverlayVisibilityToDisk(ctx.state.overlayVisibility);
        ctx.io.emit('game:overlay-visibility', {
          ...ctx.state.overlayVisibility,
          senderId: extractSenderId(payload),
        });
      }
    }
  );

  socket.on('admin:boss-control', (payload: unknown) => {
    ctx.io.emit('game:boss-control', payload);
  });

  socket.on('admin:set-theme', (payload: { theme: GameThemeType }) => {
    if (payload?.theme && VALID_GAME_THEMES.has(payload.theme)) {
      ctx.state.gameTheme = payload.theme;
      ctx.io.emit('game:theme', { theme: ctx.state.gameTheme });
    }
  });

  socket.on('admin:boss-skill-config', (payload: Partial<BossSkillConfig>) => {
    ctx.state.bossSkillConfig = { ...ctx.state.bossSkillConfig, ...payload };
    ctx.io.emit('game:boss-skill-config', ctx.state.bossSkillConfig);
  });

  socket.on('admin:boss-cast-skill', (payload: { skillIndex?: number; skillId?: string }) => {
    ctx.io.emit('game:boss-cast-skill', payload);
  });

  socket.on(
    'admin:heal-team',
    (payload: { team: 'BLG' | 'GEN' | 'GENG' | 'ALL'; amount: number }) => {
      ctx.io.emit('game:heal-team', payload);
    }
  );

  socket.on('admin:auto-pro-battle', (payload: Partial<AutoProBattleConfig>) => {
    ctx.state.autoProBattleConfig = { ...ctx.state.autoProBattleConfig, ...payload };
    ctx.io.emit('game:auto-pro-battle', ctx.state.autoProBattleConfig);
  });

  socket.on(
    'admin:champion-damage-config',
    (payload: { multiplier?: number; senderId?: string }) => {
      const raw = Number(payload?.multiplier);
      if (!Number.isFinite(raw) || raw <= 0) return;
      const clamped = Math.max(0.05, Math.min(100, Math.round(raw * 100) / 100));
      ctx.state.championDamageMultiplier = clamped;
      ctx.io.emit('game:champion-damage-config', {
        multiplier: clamped,
        senderId: extractSenderId(payload),
      });
    }
  );

  socket.on(
    'admin:user-avatar-config',
    (payload: { enabled?: boolean; senderId?: string }) => {
      if (typeof payload?.enabled !== 'boolean') return;
      ctx.state.useUserAvatar = payload.enabled;
      ctx.io.emit('game:user-avatar-config', {
        enabled: payload.enabled,
        senderId: extractSenderId(payload),
      });
    }
  );

  socket.on(
    'admin:participation-rules',
    (payload: Partial<ParticipationRuleConfig> & { senderId?: string }) => {
      const next: ParticipationRuleConfig = { ...ctx.state.participationRuleConfig };
      if (typeof payload?.allowTeamOnlySummon === 'boolean') {
        next.allowTeamOnlySummon = payload.allowTeamOnlySummon;
      }
      if (typeof payload?.autoMatchSignatureTeam === 'boolean') {
        next.autoMatchSignatureTeam = payload.autoMatchSignatureTeam;
      }
      if (typeof payload?.lockTeamAfterJoin === 'boolean') {
        next.lockTeamAfterJoin = payload.lockTeamAfterJoin;
      }
      if (typeof payload?.allowChampionEvolution === 'boolean') {
        next.allowChampionEvolution = payload.allowChampionEvolution;
      }
      if (typeof payload?.maxDeployPerTurn === 'number' && Number.isFinite(payload.maxDeployPerTurn)) {
        next.maxDeployPerTurn = clampRounded(
          payload.maxDeployPerTurn,
          SUMMON_QUEUE_LIMITS.MIN_DEPLOY_PER_TURN,
          SUMMON_QUEUE_LIMITS.MAX_DEPLOY_PER_TURN
        );
      }
      if (typeof payload?.summonTurnDelayMs === 'number' && Number.isFinite(payload.summonTurnDelayMs)) {
        next.summonTurnDelayMs = clampRounded(
          payload.summonTurnDelayMs,
          SUMMON_QUEUE_LIMITS.MIN_TURN_DELAY_MS,
          SUMMON_QUEUE_LIMITS.MAX_TURN_DELAY_MS
        );
      }
      if (
        typeof payload?.championAttackSpeedMultiplier === 'number' &&
        Number.isFinite(payload.championAttackSpeedMultiplier)
      ) {
        next.championAttackSpeedMultiplier = clampNumber(
          payload.championAttackSpeedMultiplier,
          SUMMON_QUEUE_LIMITS.MIN_CHAMPION_ATTACK_SPEED_MULTIPLIER,
          SUMMON_QUEUE_LIMITS.MAX_CHAMPION_ATTACK_SPEED_MULTIPLIER
        );
      }
      if (typeof payload?.roundDurationMs === 'number' && Number.isFinite(payload.roundDurationMs)) {
        next.roundDurationMs = clampRounded(
          payload.roundDurationMs,
          ROUND_DURATION_LIMITS.NO_LIMIT_MS,
          ROUND_DURATION_LIMITS.MAX_MS
        );
      }
      if (typeof payload?.seriesAutoStartMs === 'number' && Number.isFinite(payload.seriesAutoStartMs)) {
        next.seriesAutoStartMs = Math.max(0, payload.seriesAutoStartMs);
      }
      if (payload?.matchRotationMode === 'random' || payload?.matchRotationMode === 'repeat') {
        next.matchRotationMode = payload.matchRotationMode;
      }
      if (typeof payload?.enableComebackBuff === 'boolean') {
        next.enableComebackBuff = payload.enableComebackBuff;
      }
      ctx.state.participationRuleConfig = next;
      ctx.io.emit('game:participation-rules', {
        ...next,
        senderId: extractSenderId(payload),
      });
    }
  );

  socket.on(
    'admin:toggle-auto-live',
    (payload: { active: boolean; mode?: 'natural' | 'highlight'; resetMatch?: boolean; senderId?: string }) => {
      ctx.io.emit('game:toggle-auto-live', payload);
    }
  );

  socket.on('game:auto-live-status', (payload: unknown) => {
    ctx.io.emit('game:auto-live-status', payload);
  });

  // Team Clash Cross-Window & OBS Synchronization Relay
  socket.emit('clash:action', {
    type: 'ADMIN_ACTION',
    action: 'SET_LANGUAGE',
    payload: { language: activeClashLanguage },
    timestamp: Date.now(),
  });

  socket.on('clash:action', (payload: unknown) => {
    if (payload && typeof payload === 'object') {
      const msg = payload as {
        type?: string;
        action?: string;
        payload?: { language?: string };
      };
      if (msg.type === 'ADMIN_ACTION' && msg.action === 'SET_LANGUAGE' && msg.payload?.language) {
        activeClashLanguage = VALID_CLASH_LANG_MAP[msg.payload.language] ?? activeClashLanguage;
        msg.payload.language = activeClashLanguage;
      }
    }
    ctx.io.emit('clash:action', payload);
  });

  socket.on('clash:state', (payload: unknown) => {
    if (payload && typeof payload === 'object') {
      const msg = payload as { type?: string; state?: { language?: string } };
      if (msg.type === 'STATE_SYNC' && msg.state?.language) {
        activeClashLanguage = VALID_CLASH_LANG_MAP[msg.state.language] ?? activeClashLanguage;
      }
    }
    ctx.io.emit('clash:state', payload);
  });

  // Drink Bar Cross-Window & OBS Synchronization Relay
  socket.on('drinkbar:sync', (payload: unknown) => {
    ctx.io.emit('drinkbar:sync', payload);
  });

  socket.on('drinkbar:state', (payload: unknown) => {
    ctx.io.emit('drinkbar:state', payload);
  });

  // Nail & Spa admin -> game commands and host game -> admin state relay
  socket.on('nailspa:command', (payload: unknown) => {
    ctx.io.emit('nailspa:command', payload);
  });

  socket.on('nailspa:state', (payload: unknown) => {
    ctx.io.emit('nailspa:state', payload);
  });
}
