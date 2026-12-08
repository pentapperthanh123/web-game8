import React, { useEffect, useRef } from 'react';
import { SHIELD_CONFIG, VFX_CONFIG } from '../../../shared/constants/clashConfig';
import type { TeamPresetConfig } from '../../../shared/types/clash';
import { ClashCanvasEngine, type ClashFrameState } from '../engine/ClashCanvasEngine';
import { createLobbyFrameData, type LobbyFrameData } from '../engine/LobbyRenderer';
import { resolvePresetName, resolveTeamName, t } from '../i18n';
import { audioService } from '../services/audioService';
import { coreReceiver } from '../services/coreReceiver';
import { useClashStore } from '../store/clashStore';
import { GiftTallyPanel } from './GiftTallyPanel';
import { PushOverlay, type PushOverlayHandle } from './PushOverlay';

const FALLBACK_LEFT_KEY = '1';
const FALLBACK_RIGHT_KEY = '2';

/** Lobby intro strings; only called when the language or preset changes (never per frame). */
function fillLobbyText(lobby: LobbyFrameData, preset: TeamPresetConfig): void {
  const leftKey = preset.leftTeam.keywords[0]?.toUpperCase() ?? FALLBACK_LEFT_KEY;
  const rightKey = preset.rightTeam.keywords[0]?.toUpperCase() ?? FALLBACK_RIGHT_KEY;
  lobby.title = resolvePresetName(preset);
  lobby.badge = t('lobby.waitingBadge');
  lobby.howToPlayTitle = t('lobby.howToPlayTitle');
  lobby.stepTitles[0] = t('lobby.step1Title');
  lobby.stepDescs[0] = t('lobby.step1Desc', { leftKey, rightKey });
  lobby.stepTitles[1] = t('lobby.step2Title');
  lobby.stepDescs[1] = t('lobby.step2Desc');
  lobby.stepTitles[2] = t('lobby.step3Title');
  lobby.stepDescs[2] = t('lobby.step3Desc');
  lobby.readyTag = t('lobby.readyTag');
  lobby.leftKey = leftKey;
  lobby.rightKey = rightKey;
}

/** Long nicknames are cut so the claim banner keeps the team name readable. */
const CLAIM_NAME_MAX_CHARS = 14;

function shortenName(name: string): string {
  return name.length > CLAIM_NAME_MAX_CHARS ? `${name.slice(0, CLAIM_NAME_MAX_CHARS - 1)}…` : name;
}

function formatLikeCharge(charge: number, target: number): string {
  return `${Math.floor(charge)}/${target}`;
}

function formatDamage(amount: number): string {
  return `+${amount < 10 ? amount.toFixed(1) : amount.toFixed(0)}%`;
}

export const CanvasClashView: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<PushOverlayHandle | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;

    const engine = new ClashCanvasEngine();
    const initialState = useClashStore.getState();
    const initialPreset = initialState.getActivePreset();
    const lobby = createLobbyFrameData();
    fillLobbyText(lobby, initialPreset);
    // Reused every frame instead of allocating a fresh snapshot object (Zero GC).
    const frameState: ClashFrameState = {
      clashPosition: 50,
      preset: initialPreset,
      roundStatus: initialState.roundStatus,
      roundCountdownRemaining: initialState.roundCountdownRemaining,
      roundCountdownTotal: initialState.gameplayConfig.countdownSeconds,
      countdownTitle: t('countdown.getReady', { round: initialState.roundNumber }),
      roundStartLabel: t('countdown.start'),
      newCaptainLabel: t('hud.newCaptain'),
      lobby,
      isStrobeWarning: false,
      isDangerZone: false,
      isFeverActive: false,
      captainEnabled: true,
      leftCaptain: null,
      rightCaptain: null,
      leftCaptainTakeoverSeq: 0,
      rightCaptainTakeoverSeq: 0,
      leftShieldActive: false,
      leftShieldRatio: 0,
      rightShieldActive: false,
      rightShieldRatio: 0,
      leftShieldEventSeq: 0,
      leftShieldEventKind: null,
      rightShieldEventSeq: 0,
      rightShieldEventKind: null,
      shieldActivatedLabel: t('shield.activated'),
      shieldBrokenLabel: t('shield.broken'),
      screenShake: 0,
      likeBarrageEnabled: initialState.gameplayConfig.likeBarrageEnabled,
      leftLikeRatio: 0,
      rightLikeRatio: 0,
      leftLikeLabel: formatLikeCharge(0, initialState.gameplayConfig.likeBarrageTarget),
      rightLikeLabel: formatLikeCharge(0, initialState.gameplayConfig.likeBarrageTarget),
      leftLikeBarrageSeq: initialState.leftLikeBarrageSeq,
      rightLikeBarrageSeq: initialState.rightLikeBarrageSeq,
      leftBarrageShotSeq: initialState.leftBarrageShotSeq,
      rightBarrageShotSeq: initialState.rightBarrageShotSeq,
      likeBarrageLabel: t('mechanic.likeBarrage'),
      flashKeywordWord: initialState.flashKeywordWord,
      flashKeywordRemaining: initialState.flashKeywordRemaining,
      flashKeywordHint: '',
      flashKeywordSpawnSeq: initialState.flashKeywordSpawnSeq,
      flashKeywordClaimSeq: initialState.flashKeywordClaimSeq,
      flashKeywordClaimTeam: initialState.flashKeywordClaimTeam,
      flashKeywordClaimLabel: '',
    };

    // Countdown strings are rebuilt only when the round number or language changes.
    let textRoundNumber = initialState.roundNumber;
    let textLanguage = initialState.language;
    let lobbyLanguage = initialState.language;
    let lobbyPreset = initialPreset;
    // Like meter labels / keyword hint / claim banner: rebuilt only when their inputs change.
    let shownLeftCharge = -1;
    let shownRightCharge = -1;
    let shownLikeTarget = -1;
    let shownKeywordWord: string | null = null;
    let shownKeywordLanguage = initialState.language;
    let shownClaimSeq = initialState.flashKeywordClaimSeq;

    let lastTickTime = performance.now();
    const handleTick = (customDelta?: number) => {
      const now = performance.now();
      const deltaSeconds =
        typeof customDelta === 'number' && customDelta > 0
          ? customDelta
          : Math.max(0, Math.min(1.0, (now - lastTickTime) / 1000));
      lastTickTime = now;
      if (deltaSeconds > 0) {
        useClashStore.getState().tickGameLoop(deltaSeconds);
      }
    };

    engine.init(
      canvasRef.current,
      (deltaSeconds) => {
        handleTick(deltaSeconds);
      },
      () => {
        const state = useClashStore.getState();
        frameState.clashPosition = state.clashPosition;
        frameState.preset = state.getActivePreset();
        frameState.roundStatus = state.roundStatus;
        frameState.roundCountdownRemaining = state.roundCountdownRemaining;
        frameState.roundCountdownTotal = state.gameplayConfig.countdownSeconds;
        if (state.roundNumber !== textRoundNumber || state.language !== textLanguage) {
          textRoundNumber = state.roundNumber;
          textLanguage = state.language;
          frameState.countdownTitle = t('countdown.getReady', { round: textRoundNumber });
          frameState.roundStartLabel = t('countdown.start');
          frameState.newCaptainLabel = t('hud.newCaptain');
          frameState.shieldActivatedLabel = t('shield.activated');
          frameState.shieldBrokenLabel = t('shield.broken');
          frameState.likeBarrageLabel = t('mechanic.likeBarrage');
        }
        if (state.language !== lobbyLanguage || frameState.preset !== lobbyPreset) {
          lobbyLanguage = state.language;
          lobbyPreset = frameState.preset;
          fillLobbyText(lobby, lobbyPreset);
        }
        lobby.leftJoiners = state.lobbyJoinersLeft;
        lobby.rightJoiners = state.lobbyJoinersRight;
        frameState.isStrobeWarning = state.isStrobeWarning;
        frameState.isDangerZone =
          state.roundStatus === 'PLAYING' &&
          (state.isStrobeWarning ||
            state.roundTimeRemaining <= VFX_CONFIG.DANGER_ZONE_TIME_SECONDS);
        frameState.isFeverActive = state.roundStatus === 'PLAYING' && state.isFeverActive;
        frameState.captainEnabled = state.gameplayConfig.captainEnabled;
        frameState.leftCaptain = state.topLeftContributors[0] ?? null;
        frameState.rightCaptain = state.topRightContributors[0] ?? null;
        frameState.leftCaptainTakeoverSeq = state.leftCaptainTakeoverSeq;
        frameState.rightCaptainTakeoverSeq = state.rightCaptainTakeoverSeq;
        frameState.leftShieldActive = state.shields.left.shieldActive;
        frameState.leftShieldRatio = state.shields.left.shieldTimer / SHIELD_CONFIG.DURATION_SECONDS;
        frameState.rightShieldActive = state.shields.right.shieldActive;
        frameState.rightShieldRatio =
          state.shields.right.shieldTimer / SHIELD_CONFIG.DURATION_SECONDS;
        frameState.leftShieldEventSeq = state.leftShieldEventSeq;
        frameState.leftShieldEventKind = state.leftShieldEventKind;
        frameState.rightShieldEventSeq = state.rightShieldEventSeq;
        frameState.rightShieldEventKind = state.rightShieldEventKind;
        frameState.screenShake = state.screenShake;

        // Like Barrage meters
        const likeTarget = state.gameplayConfig.likeBarrageTarget;
        frameState.likeBarrageEnabled = state.gameplayConfig.likeBarrageEnabled;
        frameState.leftLikeRatio = state.leftLikeCharge / likeTarget;
        frameState.rightLikeRatio = state.rightLikeCharge / likeTarget;
        if (state.leftLikeCharge !== shownLeftCharge || likeTarget !== shownLikeTarget) {
          shownLeftCharge = state.leftLikeCharge;
          frameState.leftLikeLabel = formatLikeCharge(shownLeftCharge, likeTarget);
        }
        if (state.rightLikeCharge !== shownRightCharge || likeTarget !== shownLikeTarget) {
          shownRightCharge = state.rightLikeCharge;
          frameState.rightLikeLabel = formatLikeCharge(shownRightCharge, likeTarget);
        }
        shownLikeTarget = likeTarget;
        frameState.leftLikeBarrageSeq = state.leftLikeBarrageSeq;
        frameState.rightLikeBarrageSeq = state.rightLikeBarrageSeq;
        frameState.leftBarrageShotSeq = state.leftBarrageShotSeq;
        frameState.rightBarrageShotSeq = state.rightBarrageShotSeq;

        // Flash Keyword box & claim banner
        frameState.flashKeywordWord = state.flashKeywordWord;
        frameState.flashKeywordRemaining = state.flashKeywordRemaining;
        if (
          state.flashKeywordWord !== null &&
          (state.flashKeywordWord !== shownKeywordWord || state.language !== shownKeywordLanguage)
        ) {
          shownKeywordWord = state.flashKeywordWord;
          shownKeywordLanguage = state.language;
          frameState.flashKeywordHint = t('mechanic.keywordHint', { word: shownKeywordWord });
        }
        frameState.flashKeywordSpawnSeq = state.flashKeywordSpawnSeq;
        frameState.flashKeywordClaimTeam = state.flashKeywordClaimTeam;
        if (state.flashKeywordClaimSeq !== shownClaimSeq) {
          shownClaimSeq = state.flashKeywordClaimSeq;
          const claimTeam =
            state.flashKeywordClaimTeam === 'LEFT' ? frameState.preset.leftTeam : frameState.preset.rightTeam;
          frameState.flashKeywordClaimLabel = t('mechanic.keywordClaimed', {
            user: shortenName(state.flashKeywordClaimUser),
            team: resolveTeamName(claimTeam),
          });
        }
        frameState.flashKeywordClaimSeq = state.flashKeywordClaimSeq;
        return frameState;
      }
    );

    // Heartbeat ticker: ensures game loop & canvas rendering NEVER freeze even if tab is unfocused / backgrounded
    const heartbeatTimer = window.setInterval(() => {
      const now = performance.now();
      const elapsed = (now - lastTickTime) / 1000;
      if (elapsed >= 0.08) {
        lastTickTime = now;
        const deltaSeconds = Math.min(0.5, elapsed);
        engine.step(deltaSeconds);
      }
    }, 100);

    engine.setLayoutListener((layout) => overlayRef.current?.applyLayout(layout));
    engine.setIntensityListener((intensity) => audioService.setClashIntensity(intensity));

    // Arena reaction for every push that was actually applied
    coreReceiver.setPushFxHandler((push) => {
      engine.applyPush(push.team, push.tier, push.source, push.amount);
      // Gifts, chats, follows and shares pop a floating damage number out of the orb.
      if (
        push.source === 'GIFT' ||
        push.source === 'CHAT' ||
        push.source === 'FOLLOW' ||
        push.source === 'SHARE' ||
        push.source === 'KEYWORD'
      ) {
        const mult = push.multiplierApplied ?? 1;
        const dmgLabel =
          mult > 1 ? `${formatDamage(push.amount)} (x${mult})` : formatDamage(push.amount);
        engine.showGiftDamage(
          push.team,
          push.tier,
          dmgLabel,
          push.tier === 'LARGE' ? t('hud.critical') : null
        );
      }
    });

    // Gifts fly from the gift panel into the orb before their push lands
    coreReceiver.setGiftStrikeHandler((team, tier, icon, onImpact, imageUrl) =>
      engine.launchGiftStrike(team, tier, icon, onImpact, imageUrl)
    );

    return () => {
      clearInterval(heartbeatTimer);
      coreReceiver.setPushFxHandler(null);
      coreReceiver.setGiftStrikeHandler(null);
      engine.setIntensityListener(null);
      engine.destroy();
    };
  }, []);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block w-full h-full"
      />
      <PushOverlay ref={overlayRef} />
      <GiftTallyPanel />
    </>
  );
};
