import {
  CLASH_ARENA_LAYOUT,
  CLASH_STAGE,
  FIGHTER_NAMEPLATE_CONFIG,
  FLASH_KEYWORD_CONFIG,
  GIFT_PANEL_CONFIG,
  GIFT_STRIKE_CONFIG,
  LIKE_BARRAGE_CONFIG,
  PUSH_TIER_IMPULSE,
  PUSH_TIER_SPARKS,
  ROUND_COUNTDOWN_FX,
  SHIELD_CONFIG,
  VFX_CONFIG,
} from '../../../shared/constants/clashConfig';
import type {
  PushSource,
  PushTier,
  RoundStatus,
  ShieldEventKind,
  TeamId,
  TeamPresetConfig,
  ViewerSummary,
} from '../../../shared/types/clash';
import { ArenaMechanicsRenderer } from './ArenaMechanicsRenderer';
import { BeamFxRenderer, type RenderBeamsParams } from './BeamFxRenderer';
import { CharacterRenderer, type RenderFighterParams } from './CharacterRenderer';
import {
  ARENA_FIGHTER_Y,
  computeClashLayout,
  createClashLayout,
  type ClashLayout,
} from './clashLayout';
import { GiftStrikeRenderer } from './GiftStrikeRenderer';
import { LobbyRenderer, type LobbyFrameData } from './LobbyRenderer';
import { PARTICLE_KIND, ParticlePool } from './ParticlePool';
import { RoundCountdownRenderer } from './RoundCountdownRenderer';
import { AmbientEmberPool, LightningPool, OrbPool, ShockwavePool } from './VfxPools';
import { WaveRenderer } from './WaveRenderer';

export interface ClashFrameState {
  clashPosition: number;
  preset: TeamPresetConfig;
  roundStatus: RoundStatus;
  /** Seconds left in the pre-round COUNTDOWN and its full length (for the aura charge-up). */
  roundCountdownRemaining: number;
  roundCountdownTotal: number;
  /** Localized "ROUND X — GET READY!" / "FIGHT!" (rebuilt only when round/language changes). */
  countdownTitle: string;
  roundStartLabel: string;
  newCaptainLabel: string;
  /** Intro screen strings & early joiners (used while roundStatus is LOBBY). */
  lobby: LobbyFrameData;
  isStrobeWarning: boolean;
  isDangerZone: boolean;
  isFeverActive: boolean;
  captainEnabled: boolean;
  leftCaptain: ViewerSummary | null;
  rightCaptain: ViewerSummary | null;
  leftCaptainTakeoverSeq: number;
  rightCaptainTakeoverSeq: number;
  leftShieldActive: boolean;
  leftShieldRatio: number;
  rightShieldActive: boolean;
  rightShieldRatio: number;
  leftShieldEventSeq: number;
  leftShieldEventKind: ShieldEventKind | null;
  rightShieldEventSeq: number;
  rightShieldEventKind: ShieldEventKind | null;
  shieldActivatedLabel: string;
  shieldBrokenLabel: string;
  screenShake: number;
  /** Like Barrage: meter fill (0..1) + "current/target" label per team, and volley events. */
  likeBarrageEnabled: boolean;
  leftLikeRatio: number;
  rightLikeRatio: number;
  leftLikeLabel: string;
  rightLikeLabel: string;
  leftLikeBarrageSeq: number;
  rightLikeBarrageSeq: number;
  leftBarrageShotSeq: number;
  rightBarrageShotSeq: number;
  likeBarrageLabel: string;
  /** Flash Keyword: live word (null = no box), its lifetime, hint and the claim event. */
  flashKeywordWord: string | null;
  flashKeywordRemaining: number;
  flashKeywordHint: string;
  flashKeywordSpawnSeq: number;
  flashKeywordClaimSeq: number;
  flashKeywordClaimTeam: TeamId;
  flashKeywordClaimLabel: string;
}

export type LayoutListener = (layout: Readonly<ClashLayout>) => void;
export type IntensityListener = (intensity: number) => void;

const WINNING_THRESHOLD = 55;
const LOSING_THRESHOLD = 45;
const SKID_DUST_COLOR = 'rgba(241, 245, 249, 0.85)';
const IMPACT_SMOKE_COLOR = 'rgba(226, 232, 240, 0.55)';
const PUSH_HISTORY_SLOTS = 32;
const CAPTAIN_HEAD_OFFSET_Y = 188;
const CAPTAIN_AVATAR_RADIUS = 24;
const CAPTAIN_EDGE_MARGIN_X = 62;
const CAPTAIN_FONT_STACK = '"Be Vietnam Pro", "Montserrat", sans-serif';
const CAPTAIN_LABEL_FONT = `900 12px ${CAPTAIN_FONT_STACK}`;
const CAPTAIN_TAG_FONT = `italic 900 13px ${CAPTAIN_FONT_STACK}`;
const CAPTAIN_CROWN_COLOR = '#FFD700';
const SHIELD_POPUP_FONT = `italic 900 22px ${CAPTAIN_FONT_STACK}`;
const SHIELD_ARC_HALF_RAD = Math.PI * 0.42;
const SHIELD_ARC_RADIUS_PX = 66;
const SHIELD_TIMER_RADIUS_PX = 56;
const SHIELD_TIMER_COLOR = '#FDE047';
const SHIELD_BROKEN_COLOR = '#FB7185';
/** Countdown digits & FIGHT! banner sit above the fighters' heads, centered on the stage. */
const COUNTDOWN_CENTER_Y =
  ARENA_FIGHTER_Y + CLASH_ARENA_LAYOUT.HAND_LOCAL_Y - ROUND_COUNTDOWN_FX.NUMBER_OFFSET_ABOVE_ORB_PX;
/** Fighters' aura while charging during the countdown: idle → this much extra at FIGHT!. */
const COUNTDOWN_AURA_BASE = 0.2;
const COUNTDOWN_AURA_GAIN = 0.85;
/** Hand charge flare grows with the countdown (stays below the "big push" eye-glint level). */
const COUNTDOWN_MAX_HAND_CHARGE = 0.4;
const ROUND_START_FLASH_COLOR = '#ffffff';
/**
 * LOBBY idle: aura breathes softly around this level, hands stay calm. Peak (base + pulse) stays
 * under the 0.45 threshold where the aura's white electric sparks kick in, so nothing flashes.
 */
const LOBBY_AURA_BASE = 0.3;
const LOBBY_AURA_PULSE = 0.1;
const LOBBY_AURA_PULSE_SPEED = 3.2;
const ROUND_START_RING_COLOR = '#FFE9A8';
/** Like Barrage: meter row under the nameplate, popup above the captain badge. */
const LIKE_METER_Y = ARENA_FIGHTER_Y + LIKE_BARRAGE_CONFIG.BAR_OFFSET_BELOW_FEET_Y;
const BARRAGE_POPUP_OFFSET_ABOVE_FEET_Y = 262;
const BARRAGE_ORB_START_OFFSET_Y = 84;
const BARRAGE_HEART_COLOR = '#FF4F9A';
/** Flash Keyword claim fireworks. */
const KEYWORD_GOLD = '#FDE047';
const KEYWORD_FLASH_ALPHA = 0.22;
const KEYWORD_FLASH_SEC = 0.2;
const KEYWORD_CLAIM_ORBS = 3;

interface CachedAvatarEntry {
  img: HTMLImageElement;
  failed: boolean;
}
const RECOIL_STRENGTH_BY_TIER: Record<PushTier, number> = {
  SMALL: 0.35,
  MEDIUM: 0.72,
  LARGE: 1.0,
};
const SMOKE_COUNT_BY_TIER: Record<PushTier, number> = {
  SMALL: 1,
  MEDIUM: 3,
  LARGE: 6,
};
const SKID_DUST_COUNT_BY_TIER: Record<PushTier, number> = {
  SMALL: 2,
  MEDIUM: 4,
  LARGE: 7,
};

export class ClashCanvasEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private animationFrameId: number | null = null;
  private lastFrameTime = 0;
  private totalElapsedTime = 0;
  /** Visual clock frozen briefly during Ultimate Hit-Stop (~80ms / 2–3 frames). */
  private visualTime = 0;

  // Zero-GC Object Pools
  private readonly particlePool = new ParticlePool();
  private readonly orbPool = new OrbPool();
  private readonly lightningPool = new LightningPool();
  private readonly shockwavePool = new ShockwavePool();
  private readonly ambientEmberPool = new AmbientEmberPool();

  private readonly waveRenderer = new WaveRenderer();
  private readonly characterRenderer = new CharacterRenderer();
  private readonly beamFxRenderer = new BeamFxRenderer();
  private readonly giftStrikeRenderer = new GiftStrikeRenderer();
  private readonly roundCountdownRenderer = new RoundCountdownRenderer();
  private readonly lobbyRenderer = new LobbyRenderer();
  /** Bound once so the lobby renderer can load joiner avatars through the shared cache. */
  private readonly resolveJoinerAvatar = (url?: string): HTMLImageElement | null =>
    this.resolveCaptainAvatar(url);
  /** Remaining lifetime of the "FIGHT!" burst after the countdown hits 0. */
  private roundStartBannerRemaining = 0;

  // Like Barrage & Flash Keyword (event cursors + animation timers, Zero GC)
  private readonly mechanicsRenderer = new ArenaMechanicsRenderer();
  private seenLeftLikeBarrageSeq = 0;
  private seenRightLikeBarrageSeq = 0;
  private seenLeftBarrageShotSeq = 0;
  private seenRightBarrageShotSeq = 0;
  private leftBarragePopupRemaining = 0;
  private rightBarragePopupRemaining = 0;
  private seenKeywordSpawnSeq = 0;
  private seenKeywordClaimSeq = 0;
  private prevKeywordWord: string | null = null;
  private keywordAge = 0;
  /** After the box expires unclaimed it fades out showing its last word & hint. */
  private keywordFadeRemaining = 0;
  private keywordFadeWord = '';
  private keywordFadeHint = '';
  private keywordLastHint = '';
  private claimBannerRemaining = 0;
  private claimBannerLabel = '';
  private claimBannerWidth = 0;
  private claimBannerColor = '#ffffff';

  /** Cached arena layout, mutated in place every frame (Zero GC). */
  private readonly layout: ClashLayout = createClashLayout();
  private leftImpulse = 0;
  private rightImpulse = 0;
  private leftAuraCharge = 0;
  private rightAuraCharge = 0;
  private prevLeftFighterX = Number.NaN;
  private prevRightFighterX = Number.NaN;

  // Rolling 1-second push power ring buffer (Zero GC) for Clash Core size & Clash Hum filter
  private readonly pushHistoryTime = new Float32Array(PUSH_HISTORY_SLOTS);
  private readonly pushHistoryPower = new Float32Array(PUSH_HISTORY_SLOTS);
  private pushHistoryCursor = 0;

  // Pre-computed anime speed-line seeds around all 4 screen borders (Zero GC)
  private readonly speedLineAngles = new Float32Array(VFX_CONFIG.SPEED_LINE_COUNT);
  private readonly speedLineOffsets = new Float32Array(VFX_CONFIG.SPEED_LINE_COUNT);

  // Reusable renderer parameter structs (Zero GC in renderFrame)
  private beamParams: RenderBeamsParams | null = null;
  private leftFighterParams: RenderFighterParams | null = null;
  private rightFighterParams: RenderFighterParams | null = null;

  // Game Juice timers & states
  private hitStopRemaining = 0;
  private cameraPunchRemaining = 0;
  private rgbSplitRemaining = 0;
  private leftBeamBoostRemaining = 0;
  private rightBeamBoostRemaining = 0;
  private leftAuraRemaining = 0;
  private rightAuraRemaining = 0;
  private leftRecoilRemaining = 0;
  private rightRecoilRemaining = 0;
  private leftRecoilStrength = 0;
  private rightRecoilStrength = 0;
  private flashRemaining = 0;
  private flashDuration: number = VFX_CONFIG.SUPER_BEAM_FLASH_DURATION_SEC;
  private flashPeakAlpha: number = VFX_CONFIG.SUPER_BEAM_FLASH_OPACITY;
  private flashColor = '#ffffff';
  private speedLinesRemaining = 0;
  private speedLinesDirection: 1 | -1 = 1;
  private speedLinesColor = '#ffffff';
  private ambientSparkCooldown = 0;
  private ambientLightningCooldown = 0;
  private audioIntensityTimer = 0;
  private prevRoundStatus: RoundStatus = 'PLAYING';

  // Live Captain avatar cache & takeover pop animation timers (Zero GC)
  private readonly captainAvatarCache = new Map<string, CachedAvatarEntry>();
  private seenLeftTakeoverSeq = 0;
  private seenRightTakeoverSeq = 0;
  private leftTakeoverRemaining = 0;
  private rightTakeoverRemaining = 0;

  // Last-Stand Energy Shield popup timers & event cursors (Zero GC)
  private seenLeftShieldEventSeq = 0;
  private seenRightShieldEventSeq = 0;
  private leftShieldPopupRemaining = 0;
  private leftShieldPopupKind: ShieldEventKind = 'ACTIVATED';
  private rightShieldPopupRemaining = 0;
  private rightShieldPopupKind: ShieldEventKind = 'ACTIVATED';

  private onTickCallback: ((deltaSeconds: number) => void) | null = null;
  private getClashStateCallback: (() => ClashFrameState) | null = null;
  private layoutListener: LayoutListener | null = null;
  private intensityListener: IntensityListener | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private stageWidth: number = CLASH_STAGE.WIDTH;
  private stageHeight: number = CLASH_STAGE.HEIGHT;

  constructor() {
    const count = VFX_CONFIG.SPEED_LINE_COUNT;
    for (let i = 0; i < count; i++) {
      this.speedLineAngles[i] = (i / count) * Math.PI * 2;
      this.speedLineOffsets[i] = ((i * 37) % 100) / 100;
    }
  }

  public init(
    canvas: HTMLCanvasElement,
    onTick: (deltaSeconds: number) => void,
    getClashState: () => ClashFrameState
  ): void {
    this.canvas = canvas;
    this.stageWidth = canvas.clientWidth || CLASH_STAGE.WIDTH;
    this.stageHeight = canvas.clientHeight || CLASH_STAGE.HEIGHT;
    this.observeStageSize(canvas);
    this.syncCanvasSize();
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.onTickCallback = onTick;
    this.getClashStateCallback = getClashState;
    this.syncMechanicEventCursors(getClashState());
    this.initReusableRenderParams();
    this.startLoop();
  }

  private initReusableRenderParams(): void {
    if (!this.ctx || !this.getClashStateCallback) return;
    const preset = this.getClashStateCallback().preset;
    this.beamParams = {
      ctx: this.ctx,
      leftX: 0,
      leftY: 0,
      rightX: 0,
      rightY: 0,
      clashX: 0,
      clashY: 0,
      time: 0,
      preset,
      leftBeamScale: 1,
      rightBeamScale: 1,
      leftPushIntensity: 0,
      rightPushIntensity: 0,
      lightningFrequencyScale: 1,
    };
    this.leftFighterParams = {
      ctx: this.ctx,
      x: 0,
      y: 0,
      time: 0,
      type: 'girl',
      side: 'LEFT',
      primaryColor: preset.leftTeam.primaryColor,
      secondaryColor: preset.leftTeam.secondaryColor,
      isWinning: false,
      isLosing: false,
      leanDeg: 0,
      screenShake: 0,
      auraRemaining: 0,
      auraIntensity: 0.25,
      pushIntensity: 0,
      recoilIntensity: 0,
    };
    this.rightFighterParams = {
      ctx: this.ctx,
      x: 0,
      y: 0,
      time: 0,
      type: 'boy',
      side: 'RIGHT',
      primaryColor: preset.rightTeam.primaryColor,
      secondaryColor: preset.rightTeam.secondaryColor,
      isWinning: false,
      isLosing: false,
      leanDeg: 0,
      screenShake: 0,
      auraRemaining: 0,
      auraIntensity: 0.25,
      pushIntensity: 0,
      recoilIntensity: 0,
    };
  }

  /** Canvas backing store matches CSS logical stage size (1 px = 1 stage px, devicePixelRatio = 1). */
  private syncCanvasSize(): void {
    if (!this.canvas) return;
    const width = Math.max(1, Math.round(this.stageWidth));
    const height = Math.max(1, Math.round(this.stageHeight));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
  }

  private observeStageSize(canvas: HTMLCanvasElement): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (!box || box.width <= 0 || box.height <= 0) return;
      this.stageWidth = box.width;
      this.stageHeight = box.height;
    });
    this.resizeObserver.observe(canvas);
  }

  public setLayoutListener(listener: LayoutListener | null): void {
    this.layoutListener = listener;
  }

  /** Streams live clash intensity (0..1) so Continuous Clash Hum dynamically modulates cutoff & pitch. */
  public setIntensityListener(listener: IntensityListener | null): void {
    this.intensityListener = listener;
  }

  public destroy(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.particlePool.clear();
    this.orbPool.clear();
    this.lightningPool.clear();
    this.shockwavePool.clear();
    this.giftStrikeRenderer.clear();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.layoutListener = null;
    this.intensityListener = null;
    this.beamParams = null;
    this.leftFighterParams = null;
    this.rightFighterParams = null;
    this.canvas = null;
    this.ctx = null;
  }

  private getTeamColor(team: TeamId): string {
    const preset = this.getClashStateCallback?.().preset;
    if (!preset) return '#ffffff';
    return team === 'LEFT' ? preset.leftTeam.primaryColor : preset.rightTeam.primaryColor;
  }

  public launchGiftStrike(
    team: TeamId,
    tier: PushTier,
    icon: string,
    onImpact: () => void,
    imageUrl?: string
  ): boolean {
    if (!this.ctx) return false;
    return this.giftStrikeRenderer.launch(team, tier, icon, this.getTeamColor(team), onImpact, imageUrl);
  }

  public showGiftDamage(team: TeamId, tier: PushTier, text: string, critText: string | null): void {
    if (!this.ctx) return;
    const hitSide = team === 'LEFT' ? 1 : -1;
    this.giftStrikeRenderer.showDamage(
      this.layout.orbX + hitSide * GIFT_STRIKE_CONFIG.DAMAGE_POP_OFFSET_X,
      this.layout.orbY + GIFT_STRIKE_CONFIG.DAMAGE_POP_OFFSET_Y,
      tier,
      this.getTeamColor(team),
      text,
      critText
    );
  }

  /**
   * Full Anime Arcade PK reaction to an applied push:
   * - CHAT/LIKE: Homing Energy Orbs with 4-point trail + impact flash + aura charge
   * - GIFT SMALL: foot aura + shockwave + sparks & debris
   * - GIFT MEDIUM (Super Beam): flash (160ms) + shockwave + lightning burst + aura + recoil
   * - GIFT LARGE (Ultimate Clash): Hit-Stop (80ms) + Camera Punch (1.06->1.0) + RGB Split (150ms)
   *   + 1.85x Beam + Full-screen Double Shockwave + Speed Lines + massive spark/debris/lightning storm
   */
  public applyPush(team: TeamId, tier: PushTier, source: PushSource = 'GIFT', amount = 3): void {
    if (!this.canvas || !this.getClashStateCallback) return;

    // 1. Record push into rolling 1-second window for Clash Core & Clash Hum
    this.pushHistoryTime[this.pushHistoryCursor] = this.totalElapsedTime;
    this.pushHistoryPower[this.pushHistoryCursor] = Math.max(0.6, amount);
    this.pushHistoryCursor = (this.pushHistoryCursor + 1) % PUSH_HISTORY_SLOTS;

    // 2. Apply lunge impulse, aura surge & opponent recoil + skid dust
    const impulse = PUSH_TIER_IMPULSE[tier];
    const recoilStrength = RECOIL_STRENGTH_BY_TIER[tier];
    if (team === 'LEFT') {
      this.leftImpulse = Math.min(1, this.leftImpulse + impulse);
      this.leftAuraCharge = Math.min(1, this.leftAuraCharge + (source === 'GIFT' ? 0.85 : 0.28));
      this.rightRecoilRemaining = VFX_CONFIG.RECOIL_DURATION_SECONDS;
      this.rightRecoilStrength = Math.max(this.rightRecoilStrength, recoilStrength);
      this.spawnSkidDustBurst(this.layout.rightFighterX, this.layout.fighterY, 1, tier);
    } else {
      this.rightImpulse = Math.min(1, this.rightImpulse + impulse);
      this.rightAuraCharge = Math.min(1, this.rightAuraCharge + (source === 'GIFT' ? 0.85 : 0.28));
      this.leftRecoilRemaining = VFX_CONFIG.RECOIL_DURATION_SECONDS;
      this.leftRecoilStrength = Math.max(this.leftRecoilStrength, recoilStrength);
      this.spawnSkidDustBurst(this.layout.leftFighterX, this.layout.fighterY, -1, tier);
    }

    const { preset } = this.getClashStateCallback();
    const color = team === 'LEFT' ? preset.leftTeam.primaryColor : preset.rightTeam.primaryColor;
    const secondaryColor =
      team === 'LEFT' ? preset.leftTeam.secondaryColor : preset.rightTeam.secondaryColor;
    const pushDirection: 1 | -1 = team === 'LEFT' ? 1 : -1;

    // 3. Chat / Like / Follow / Share: Homing Energy Orbs flying into fighter or Clash Core
    if (source === 'CHAT' || source === 'LIKE') {
      this.spawnHomingOrbs(team, source, color);
    } else if (source === 'FOLLOW' || source === 'SHARE') {
      this.spawnSocialReinforcementOrbs(team, source, color, secondaryColor);
    }

    // 4. Gift reactions: foot aura + Super Beam / Ultimate Clash camera & RGB punch
    if (source === 'GIFT') {
      if (team === 'LEFT') {
        this.leftAuraRemaining = VFX_CONFIG.GIFT_AURA_DURATION_SECONDS;
      } else {
        this.rightAuraRemaining = VFX_CONFIG.GIFT_AURA_DURATION_SECONDS;
      }

      if (tier === 'MEDIUM') {
        this.triggerFlash(
          VFX_CONFIG.SUPER_BEAM_FLASH_OPACITY,
          VFX_CONFIG.SUPER_BEAM_FLASH_DURATION_SEC,
          secondaryColor
        );
        this.shockwavePool.spawn(this.layout.orbX, this.layout.orbY, 28, 320, 12, color, 0.4, 0);
        this.spawnCoreLightningBurst(4, secondaryColor, 180);
      } else if (tier === 'LARGE') {
        // Ultimate Clash: Hit-Stop + Camera Punch (1.06 -> 1.0) + RGB Split (150ms) + 2 Full-Screen Shockwaves
        this.hitStopRemaining = VFX_CONFIG.ULTIMATE_HIT_STOP_SECONDS;
        this.cameraPunchRemaining = VFX_CONFIG.ULTIMATE_CAMERA_PUNCH_SECONDS;
        this.rgbSplitRemaining = VFX_CONFIG.ULTIMATE_RGB_SPLIT_SECONDS;

        if (team === 'LEFT') {
          this.leftBeamBoostRemaining = VFX_CONFIG.ULTIMATE_BEAM_BOOST_SECONDS;
        } else {
          this.rightBeamBoostRemaining = VFX_CONFIG.ULTIMATE_BEAM_BOOST_SECONDS;
        }
        this.triggerFlash(
          VFX_CONFIG.ULTIMATE_FLASH_OPACITY,
          VFX_CONFIG.ULTIMATE_FLASH_DURATION_SEC,
          '#ffffff'
        );
        // Double full-screen expanding shockwaves
        const fullScreenRadius = Math.max(this.stageWidth, this.stageHeight) * 0.85;
        this.shockwavePool.spawn(
          this.layout.orbX,
          this.layout.orbY,
          32,
          fullScreenRadius * 0.72,
          16,
          color,
          0.52,
          0
        );
        this.shockwavePool.spawn(
          this.layout.orbX,
          this.layout.orbY,
          28,
          fullScreenRadius,
          12,
          secondaryColor,
          0.65,
          0.09
        );
        this.spawnCoreLightningBurst(7, secondaryColor, 260);
        this.speedLinesRemaining = VFX_CONFIG.ULTIMATE_SPEED_LINES_SECONDS;
        this.speedLinesDirection = pushDirection;
        this.speedLinesColor = secondaryColor;
      } else {
        this.shockwavePool.spawn(this.layout.orbX, this.layout.orbY, 22, 165, 7, color, 0.28, 0);
        this.spawnCoreLightningBurst(2, secondaryColor, 115);
      }
    }

    // 5. Velocity-stretched sparks, glowing energy debris & smoke puffs from Clash Core
    const sparkCount = PUSH_TIER_SPARKS[tier];
    for (let i = 0; i < sparkCount; i++) {
      const spread = (Math.random() - 0.5) * Math.PI * 1.05;
      const speed = (tier === 'LARGE' ? 5.2 : 3.2) + Math.random() * (tier === 'LARGE' ? 8.5 : 5.6);
      const vx = Math.cos(spread) * speed * pushDirection;
      const vy = Math.sin(spread) * speed;
      const isDebris = i % 4 === 0;
      const size = isDebris ? 4 + Math.random() * 4 : 2.2 + Math.random() * 2.8;
      const life = 0.25 + Math.random() * 0.4;
      const sparkColor = i % 3 === 0 ? secondaryColor : color;

      this.particlePool.spawn(
        this.layout.orbX,
        this.layout.orbY,
        vx,
        vy,
        size,
        sparkColor,
        life,
        isDebris ? PARTICLE_KIND.ENERGY_DEBRIS : PARTICLE_KIND.STRETCHED_SPARK,
        isDebris ? 0.96 : 0.94,
        isDebris ? 0.14 : 0
      );
    }

    // Energy smoke puffs billowing out of the collision core
    const smokeCount = SMOKE_COUNT_BY_TIER[tier];
    for (let s = 0; s < smokeCount; s++) {
      const angle = (Math.random() - 0.5) * Math.PI * 1.4;
      const spd = 1.2 + Math.random() * 2.4;
      this.particlePool.spawn(
        this.layout.orbX,
        this.layout.orbY,
        Math.cos(angle) * spd * pushDirection,
        Math.sin(angle) * spd - 0.6,
        9 + Math.random() * 10,
        IMPACT_SMOKE_COLOR,
        0.4 + Math.random() * 0.28,
        PARTICLE_KIND.SMOKE_DUST,
        0.93,
        -0.02
      );
    }
  }

  private spawnCoreLightningBurst(count: number, color: string, maxReach: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const reach = maxReach * (0.6 + Math.random() * 0.5);
      this.lightningPool.spawn(
        this.layout.orbX,
        this.layout.orbY,
        this.layout.orbX + Math.cos(angle) * reach,
        this.layout.orbY + Math.sin(angle) * reach,
        color,
        24,
        2.8,
        0.15
      );
    }
  }

  private spawnHomingOrbs(team: TeamId, source: 'CHAT' | 'LIKE', color: string): void {
    const isLeft = team === 'LEFT';
    const fromBadge = Math.random() > 0.4;

    let startX = isLeft ? this.layout.leftFighterX : this.layout.rightFighterX;
    let startY = this.layout.fighterY + 46;
    if (fromBadge) {
      startX = isLeft
        ? 58 + Math.random() * 52
        : this.stageWidth - 58 - Math.random() * 52;
      startY = 215 + Math.random() * 115;
    }

    const handX = isLeft ? this.layout.leftHandX : this.layout.rightHandX;
    const handY = isLeft ? this.layout.leftHandY : this.layout.rightHandY;
    const toOrb = source === 'CHAT' || Math.random() > 0.5;
    const targetX = toOrb ? this.layout.orbX : handX;
    const targetY = toOrb ? this.layout.orbY : handY;

    const orbSize = source === 'CHAT' ? 6.8 : 4.8;
    const arcLiftY = fromBadge ? -42 : -98;
    this.orbPool.spawn(startX, startY, targetX, targetY, color, orbSize, arcLiftY);

    if (source === 'CHAT') {
      this.orbPool.spawn(
        startX + (Math.random() - 0.5) * 28,
        startY + (Math.random() - 0.5) * 22,
        handX,
        handY,
        color,
        4.6,
        -64,
        0.26
      );
    }
  }

  /**
   * Follow / Share reinforcement volley: energy orbs surge from the arena edge straight into the
   * team's fighter, lighting up their aura (Share fires a heavy 6-orb reinforcement salvo).
   */
  private spawnSocialReinforcementOrbs(
    team: TeamId,
    source: 'FOLLOW' | 'SHARE',
    color: string,
    secondaryColor: string
  ): void {
    const isLeft = team === 'LEFT';
    const fighterX = isLeft ? this.layout.leftFighterX : this.layout.rightFighterX;
    const fighterBodyY = this.layout.fighterY - 68;
    const isShare = source === 'SHARE';
    const orbCount = isShare ? 6 : 3;

    if (isLeft) {
      this.leftAuraRemaining = Math.max(this.leftAuraRemaining, VFX_CONFIG.GIFT_AURA_DURATION_SECONDS);
    } else {
      this.rightAuraRemaining = Math.max(this.rightAuraRemaining, VFX_CONFIG.GIFT_AURA_DURATION_SECONDS);
    }

    for (let i = 0; i < orbCount; i++) {
      const startX = isLeft ? 12 + Math.random() * 60 : this.stageWidth - 12 - Math.random() * 60;
      const startY = 360 + Math.random() * 180;
      const orbColor = i % 2 === 0 ? color : secondaryColor;
      this.orbPool.spawn(
        startX,
        startY,
        fighterX,
        fighterBodyY,
        orbColor,
        isShare ? 7.5 : 5.8,
        -45 + Math.random() * 90,
        0.26 + i * 0.03
      );
    }

    if (isShare) {
      this.shockwavePool.spawn(fighterX, fighterBodyY, 20, 145, 7, secondaryColor, 0.36, 0);
      this.lightningPool.spawn(
        fighterX,
        fighterBodyY,
        this.layout.orbX,
        this.layout.orbY,
        secondaryColor,
        22,
        3.2,
        0.2
      );
    }
  }

  /** Heavy ground skid dust clouds + boot sparks when a fighter is shoved backwards. */
  private spawnSkidDustBurst(
    fighterX: number,
    footY: number,
    retreatDirection: number,
    tier: PushTier
  ): void {
    const count = SKID_DUST_COUNT_BY_TIER[tier];
    for (let i = 0; i < count; i++) {
      const vx = -retreatDirection * (1.2 + Math.random() * 2.8);
      const vy = -(0.6 + Math.random() * 2.0);
      this.particlePool.spawn(
        fighterX + retreatDirection * (18 + Math.random() * 20),
        footY + 2,
        vx,
        vy,
        5 + Math.random() * 6,
        SKID_DUST_COLOR,
        0.34 + Math.random() * 0.25,
        PARTICLE_KIND.SMOKE_DUST,
        0.92,
        0.04
      );
    }
  }

  private triggerFlash(peakAlpha: number, durationSec: number, color: string): void {
    if (peakAlpha >= this.flashPeakAlpha || this.flashRemaining <= 0) {
      this.flashPeakAlpha = peakAlpha;
      this.flashDuration = durationSec;
      this.flashRemaining = durationSec;
      this.flashColor = color;
    }
  }

  private computeRecentPushPower(): number {
    let total = 0;
    const windowSec = VFX_CONFIG.PUSH_POWER_WINDOW_SECONDS;
    for (let i = 0; i < PUSH_HISTORY_SLOTS; i++) {
      const age = this.totalElapsedTime - this.pushHistoryTime[i];
      if (age >= 0 && age <= windowSec) {
        total += this.pushHistoryPower[i] * (1 - age / windowSec);
      }
    }
    return total;
  }

  private computeBeamScale(boostRemaining: number): number {
    if (boostRemaining <= 0) return 1;
    const total = VFX_CONFIG.ULTIMATE_BEAM_BOOST_SECONDS;
    const progress = 1 - boostRemaining / total;
    if (progress < 0.65) {
      return VFX_CONFIG.ULTIMATE_BEAM_SCALE;
    }
    const releaseT = (progress - 0.65) / 0.35;
    const eased = 1 - releaseT * releaseT;
    return 1 + (VFX_CONFIG.ULTIMATE_BEAM_SCALE - 1) * eased;
  }

  private computeCameraPunchScale(): number {
    if (this.cameraPunchRemaining <= 0) return 1;
    const t = this.cameraPunchRemaining / VFX_CONFIG.ULTIMATE_CAMERA_PUNCH_SECONDS;
    // Cubic ease-out from 1.06 -> 1.0
    return 1 + (VFX_CONFIG.ULTIMATE_CAMERA_PUNCH_SCALE - 1) * (t * t);
  }

  private resetArenaFxForNewRound(): void {
    this.particlePool.clear();
    this.orbPool.clear();
    this.lightningPool.clear();
    this.shockwavePool.clear();
    this.giftStrikeRenderer.clear();
    this.pushHistoryTime.fill(0);
    this.pushHistoryPower.fill(0);
    this.leftImpulse = 0;
    this.rightImpulse = 0;
    this.leftAuraCharge = 0;
    this.rightAuraCharge = 0;
    this.leftBeamBoostRemaining = 0;
    this.rightBeamBoostRemaining = 0;
    this.leftAuraRemaining = 0;
    this.rightAuraRemaining = 0;
    this.leftRecoilRemaining = 0;
    this.rightRecoilRemaining = 0;
    this.leftRecoilStrength = 0;
    this.rightRecoilStrength = 0;
    this.hitStopRemaining = 0;
    this.cameraPunchRemaining = 0;
    this.rgbSplitRemaining = 0;
    this.flashRemaining = 0;
    this.speedLinesRemaining = 0;
    this.prevLeftFighterX = Number.NaN;
    this.prevRightFighterX = Number.NaN;
    this.seenLeftTakeoverSeq = 0;
    this.seenRightTakeoverSeq = 0;
    this.leftTakeoverRemaining = 0;
    this.rightTakeoverRemaining = 0;
    this.leftShieldPopupRemaining = 0;
    this.rightShieldPopupRemaining = 0;
    this.roundStartBannerRemaining = 0;
    this.leftBarragePopupRemaining = 0;
    this.rightBarragePopupRemaining = 0;
    this.prevKeywordWord = null;
    this.keywordFadeRemaining = 0;
    this.claimBannerRemaining = 0;
  }

  /** Event counters only ever grow: a (re)mounted engine starts from the store's current values. */
  private syncMechanicEventCursors(state: ClashFrameState): void {
    this.seenLeftLikeBarrageSeq = state.leftLikeBarrageSeq;
    this.seenRightLikeBarrageSeq = state.rightLikeBarrageSeq;
    this.seenLeftBarrageShotSeq = state.leftBarrageShotSeq;
    this.seenRightBarrageShotSeq = state.rightBarrageShotSeq;
    this.seenKeywordSpawnSeq = state.flashKeywordSpawnSeq;
    this.seenKeywordClaimSeq = state.flashKeywordClaimSeq;
    this.prevKeywordWord = state.flashKeywordWord;
  }

  /** Reacts to Like Barrage volleys and Flash Keyword spawn / claim / expiry (PLAYING only). */
  private processArenaMechanicEvents(state: ClashFrameState, deltaSeconds: number): void {
    const { preset } = state;

    if (state.leftLikeBarrageSeq !== this.seenLeftLikeBarrageSeq) {
      this.seenLeftLikeBarrageSeq = state.leftLikeBarrageSeq;
      this.leftBarragePopupRemaining = LIKE_BARRAGE_CONFIG.POPUP_SEC;
      this.leftAuraRemaining = Math.max(this.leftAuraRemaining, VFX_CONFIG.GIFT_AURA_DURATION_SECONDS);
      this.shockwavePool.spawn(
        this.layout.leftFighterX,
        this.layout.fighterY - BARRAGE_ORB_START_OFFSET_Y,
        20,
        150,
        7,
        BARRAGE_HEART_COLOR,
        0.4,
        0
      );
    }
    if (state.rightLikeBarrageSeq !== this.seenRightLikeBarrageSeq) {
      this.seenRightLikeBarrageSeq = state.rightLikeBarrageSeq;
      this.rightBarragePopupRemaining = LIKE_BARRAGE_CONFIG.POPUP_SEC;
      this.rightAuraRemaining = Math.max(this.rightAuraRemaining, VFX_CONFIG.GIFT_AURA_DURATION_SECONDS);
      this.shockwavePool.spawn(
        this.layout.rightFighterX,
        this.layout.fighterY - BARRAGE_ORB_START_OFFSET_Y,
        20,
        150,
        7,
        BARRAGE_HEART_COLOR,
        0.4,
        0
      );
    }

    const leftShots = Math.min(
      LIKE_BARRAGE_CONFIG.SHOT_COUNT,
      state.leftBarrageShotSeq - this.seenLeftBarrageShotSeq
    );
    this.seenLeftBarrageShotSeq = state.leftBarrageShotSeq;
    for (let i = 0; i < leftShots; i++) {
      this.spawnBarrageOrb('LEFT', preset.leftTeam.primaryColor);
    }
    const rightShots = Math.min(
      LIKE_BARRAGE_CONFIG.SHOT_COUNT,
      state.rightBarrageShotSeq - this.seenRightBarrageShotSeq
    );
    this.seenRightBarrageShotSeq = state.rightBarrageShotSeq;
    for (let i = 0; i < rightShots; i++) {
      this.spawnBarrageOrb('RIGHT', preset.rightTeam.primaryColor);
    }

    if (state.flashKeywordSpawnSeq !== this.seenKeywordSpawnSeq) {
      this.seenKeywordSpawnSeq = state.flashKeywordSpawnSeq;
      this.keywordAge = 0;
      this.keywordFadeRemaining = 0;
      this.claimBannerRemaining = 0;
      this.shockwavePool.spawn(
        this.stageWidth * 0.5,
        FLASH_KEYWORD_CONFIG.BOX_CENTER_Y,
        16,
        120,
        6,
        KEYWORD_GOLD,
        0.45,
        0
      );
    }

    let claimedNow = false;
    if (state.flashKeywordClaimSeq !== this.seenKeywordClaimSeq) {
      this.seenKeywordClaimSeq = state.flashKeywordClaimSeq;
      claimedNow = true;
      const team = state.flashKeywordClaimTeam;
      const teamCfg = team === 'LEFT' ? preset.leftTeam : preset.rightTeam;
      this.claimBannerRemaining = FLASH_KEYWORD_CONFIG.CLAIM_BANNER_SEC;
      this.claimBannerLabel = state.flashKeywordClaimLabel;
      this.claimBannerColor = teamCfg.primaryColor;
      if (this.ctx) {
        this.claimBannerWidth = this.mechanicsRenderer.measureClaimLabel(
          this.ctx,
          state.flashKeywordClaimLabel
        );
      }
      this.keywordFadeRemaining = 0;
      this.spawnKeywordFireworks(team, teamCfg.primaryColor, teamCfg.secondaryColor);
    }

    // Box expired without a claim: fade the last word out instead of popping it away.
    if (this.prevKeywordWord !== null && state.flashKeywordWord === null && !claimedNow) {
      this.keywordFadeRemaining = FLASH_KEYWORD_CONFIG.FADE_OUT_SEC;
      this.keywordFadeWord = this.prevKeywordWord;
      this.keywordFadeHint = this.keywordLastHint;
    }
    this.prevKeywordWord = state.flashKeywordWord;
    if (state.flashKeywordWord !== null) {
      this.keywordLastHint = state.flashKeywordHint;
      this.keywordAge += deltaSeconds;
    }

    if (this.leftBarragePopupRemaining > 0) {
      this.leftBarragePopupRemaining = Math.max(0, this.leftBarragePopupRemaining - deltaSeconds);
    }
    if (this.rightBarragePopupRemaining > 0) {
      this.rightBarragePopupRemaining = Math.max(0, this.rightBarragePopupRemaining - deltaSeconds);
    }
    if (this.keywordFadeRemaining > 0) {
      this.keywordFadeRemaining = Math.max(0, this.keywordFadeRemaining - deltaSeconds);
    }
    if (this.claimBannerRemaining > 0) {
      this.claimBannerRemaining = Math.max(0, this.claimBannerRemaining - deltaSeconds);
    }
  }

  /** One Like Barrage shot: a fast homing orb from the fighter into the clash core + heart sparks. */
  private spawnBarrageOrb(team: TeamId, color: string): void {
    const isLeft = team === 'LEFT';
    const fighterX = isLeft ? this.layout.leftFighterX : this.layout.rightFighterX;
    const startX = fighterX + (Math.random() - 0.5) * 40;
    const startY = this.layout.fighterY - BARRAGE_ORB_START_OFFSET_Y + (Math.random() - 0.5) * 60;
    const orbColor = Math.random() < 0.5 ? color : BARRAGE_HEART_COLOR;
    this.orbPool.spawn(
      startX,
      startY,
      this.layout.orbX,
      this.layout.orbY,
      orbColor,
      LIKE_BARRAGE_CONFIG.ORB_SIZE,
      -60 - Math.random() * 70,
      LIKE_BARRAGE_CONFIG.ORB_FLIGHT_SEC
    );
    const direction = isLeft ? 1 : -1;
    for (let i = 0; i < 3; i++) {
      this.particlePool.spawn(
        startX,
        startY,
        direction * (2 + Math.random() * 3),
        (Math.random() - 0.5) * 3,
        2 + Math.random() * 2,
        BARRAGE_HEART_COLOR,
        0.3 + Math.random() * 0.2,
        PARTICLE_KIND.STRETCHED_SPARK
      );
    }

    // Small lunge + aura charge so the volley reads as the fighter's own attack
    this.pushHistoryTime[this.pushHistoryCursor] = this.totalElapsedTime;
    this.pushHistoryPower[this.pushHistoryCursor] = 1;
    this.pushHistoryCursor = (this.pushHistoryCursor + 1) % PUSH_HISTORY_SLOTS;
    if (isLeft) {
      this.leftImpulse = Math.min(1, this.leftImpulse + PUSH_TIER_IMPULSE.SMALL);
      this.leftAuraCharge = Math.min(1, this.leftAuraCharge + 0.2);
    } else {
      this.rightImpulse = Math.min(1, this.rightImpulse + PUSH_TIER_IMPULSE.SMALL);
      this.rightAuraCharge = Math.min(1, this.rightAuraCharge + 0.2);
    }
  }

  /** Flash Keyword claimed: firework burst out of the box + orbs flying to the claimer's beam. */
  private spawnKeywordFireworks(team: TeamId, color: string, secondaryColor: string): void {
    const cx = this.stageWidth * 0.5;
    const cy = FLASH_KEYWORD_CONFIG.BOX_CENTER_Y;
    const count = FLASH_KEYWORD_CONFIG.FIREWORK_SPARKS;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.2;
      const speed = 4 + Math.random() * 5;
      const pick = i % 4;
      let sparkColor = color;
      if (pick === 1) sparkColor = secondaryColor;
      else if (pick === 2) sparkColor = KEYWORD_GOLD;
      else if (pick === 3) sparkColor = '#ffffff';
      this.particlePool.spawn(
        cx,
        cy,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        2.4 + Math.random() * 2.6,
        sparkColor,
        0.55 + Math.random() * 0.4,
        i % 5 === 0 ? PARTICLE_KIND.ENERGY_DEBRIS : PARTICLE_KIND.STRETCHED_SPARK,
        0.95,
        0.12
      );
    }
    this.shockwavePool.spawn(cx, cy, 24, 210, 10, KEYWORD_GOLD, 0.5, 0);
    this.shockwavePool.spawn(cx, cy, 16, 150, 6, color, 0.45, 0.08);
    this.triggerFlash(KEYWORD_FLASH_ALPHA, KEYWORD_FLASH_SEC, KEYWORD_GOLD);

    const handX = team === 'LEFT' ? this.layout.leftHandX : this.layout.rightHandX;
    const handY = team === 'LEFT' ? this.layout.leftHandY : this.layout.rightHandY;
    for (let i = 0; i < KEYWORD_CLAIM_ORBS; i++) {
      this.orbPool.spawn(
        cx + (Math.random() - 0.5) * 30,
        cy + (Math.random() - 0.5) * 20,
        i === 0 ? this.layout.orbX : handX,
        i === 0 ? this.layout.orbY : handY,
        i % 2 === 0 ? color : KEYWORD_GOLD,
        7,
        40 + Math.random() * 40,
        0.36 + i * 0.05
      );
    }
  }

  /** Spawns Zero-GC energy shatter particles from ParticlePool when a shield breaks. */
  private spawnShieldShatterParticles(
    side: TeamId,
    fighterX: number,
    fighterY: number,
    primaryColor: string,
    secondaryColor: string
  ): void {
    const isLeft = side === 'LEFT';
    const centerX = fighterX + (isLeft ? 14 : -14);
    const centerY = fighterY - 68;
    const baseAngle = isLeft ? 0 : Math.PI;
    const count = SHIELD_CONFIG.SHATTER_PARTICLE_COUNT;

    for (let i = 0; i < count; i++) {
      const arcAngle = baseAngle + (Math.random() - 0.5) * (SHIELD_ARC_HALF_RAD * 2);
      const startX = centerX + Math.cos(arcAngle) * SHIELD_ARC_RADIUS_PX;
      const startY = centerY + Math.sin(arcAngle) * SHIELD_ARC_RADIUS_PX;
      const speed = 3.2 + Math.random() * 6.5;
      const vx = Math.cos(arcAngle) * speed + (Math.random() - 0.5) * 2.5;
      const vy = Math.sin(arcAngle) * speed - 1.2 + (Math.random() - 0.5) * 2.2;
      const kind = i % 3 === 0 ? PARTICLE_KIND.STRETCHED_SPARK : PARTICLE_KIND.ENERGY_DEBRIS;
      const color = i % 4 === 0 ? '#ffffff' : i % 2 === 0 ? secondaryColor : primaryColor;
      this.particlePool.spawn(
        startX,
        startY,
        vx,
        vy,
        3.5 + Math.random() * 4.5,
        color,
        0.42 + Math.random() * 0.35,
        kind,
        0.93,
        0.16
      );
    }
    this.shockwavePool.spawn(centerX, centerY, 44, 155, 10, secondaryColor, 0.38, 0);
  }

  /** COUNTDOWN → PLAYING: FIGHT! banner, white flash and twin shockwaves from the clash point. */
  private triggerRoundStartFx(): void {
    this.roundStartBannerRemaining = ROUND_COUNTDOWN_FX.START_BANNER_SEC;
    this.triggerFlash(
      ROUND_COUNTDOWN_FX.START_FLASH_ALPHA,
      ROUND_COUNTDOWN_FX.START_FLASH_SEC,
      ROUND_START_FLASH_COLOR
    );
    const { orbX, orbY } = this.layout;
    this.shockwavePool.spawn(orbX, orbY, 30, 460, 14, ROUND_START_FLASH_COLOR, 0.55, 0);
    this.shockwavePool.spawn(orbX, orbY, 20, 320, 8, ROUND_START_RING_COLOR, 0.5, 0.08);
  }

  public step(deltaSeconds: number): void {
    this.totalElapsedTime += deltaSeconds;

    // 1. Tick store game logic (always runs so ROUND_END countdown & shake decay advance)
    this.onTickCallback?.(deltaSeconds);

    const frameState = this.getClashStateCallback?.();
    const roundStatus: RoundStatus = frameState?.roundStatus ?? 'PLAYING';

    // Handle round state transitions cleanly
    if (roundStatus !== this.prevRoundStatus) {
      if (roundStatus === 'ROUND_END') {
        // Freeze arena play effects immediately when win screen appears
        this.hitStopRemaining = 0;
        this.cameraPunchRemaining = 0;
        this.rgbSplitRemaining = 0;
        this.flashRemaining = 0;
        this.speedLinesRemaining = 0;
        this.giftStrikeRenderer.clear();
        this.intensityListener?.(0);
      } else if (roundStatus === 'COUNTDOWN' || roundStatus === 'LOBBY') {
        // Fresh round / new match: clear leftover pools & impulses before the countdown or intro
        this.resetArenaFxForNewRound();
        if (frameState) this.syncMechanicEventCursors(frameState);
      } else if (roundStatus === 'PLAYING' && this.prevRoundStatus === 'ROUND_END') {
        this.resetArenaFxForNewRound();
        if (frameState) this.syncMechanicEventCursors(frameState);
      }
      if (roundStatus === 'PLAYING' && this.prevRoundStatus === 'COUNTDOWN') {
        this.triggerRoundStartFx();
      }
      this.prevRoundStatus = roundStatus;
    }

    // COUNTDOWN / LOBBY: fighters keep breathing & charging their aura, but no beams or pushes
    if (roundStatus === 'COUNTDOWN' || roundStatus === 'LOBBY') {
      this.visualTime += deltaSeconds;
      this.ambientEmberPool.update(deltaSeconds, 1.0);
      this.shockwavePool.update(deltaSeconds);
      this.particlePool.update(deltaSeconds);
      this.renderFrame();
      return;
    }

    // Pause background play simulation while WIN screen (ROUND_END) or WAITING is active
    if (roundStatus !== 'PLAYING') {
      this.renderFrame();
      return;
    }

    if (this.roundStartBannerRemaining > 0) {
      this.roundStartBannerRemaining = Math.max(0, this.roundStartBannerRemaining - deltaSeconds);
    }

    // 2. Always decay flash & RGB split timers smoothly (even during Hit-Stop)
    if (this.flashRemaining > 0) {
      this.flashRemaining = Math.max(0, this.flashRemaining - deltaSeconds);
    }
    if (this.rgbSplitRemaining > 0) {
      this.rgbSplitRemaining = Math.max(0, this.rgbSplitRemaining - deltaSeconds);
    }

    // 3. Hit-Stop freeze (80ms / 2–3 frames) on Ultimate Clash detonation
    if (this.hitStopRemaining > 0) {
      this.hitStopRemaining = Math.max(0, this.hitStopRemaining - deltaSeconds);
      this.renderFrame();
      return;
    }

    this.visualTime += deltaSeconds;

    // 4. Decay impulses, aura charge, camera punch, recoil, beam boost & speed lines
    const impulseDecay = deltaSeconds * CLASH_ARENA_LAYOUT.IMPULSE_DECAY_PER_SECOND;
    this.leftImpulse = Math.max(0, this.leftImpulse - impulseDecay);
    this.rightImpulse = Math.max(0, this.rightImpulse - impulseDecay);
    this.leftAuraCharge = Math.max(0, this.leftAuraCharge - deltaSeconds * 0.45);
    this.rightAuraCharge = Math.max(0, this.rightAuraCharge - deltaSeconds * 0.45);

    if (this.cameraPunchRemaining > 0) {
      this.cameraPunchRemaining = Math.max(0, this.cameraPunchRemaining - deltaSeconds);
    }
    if (this.leftBeamBoostRemaining > 0) {
      this.leftBeamBoostRemaining = Math.max(0, this.leftBeamBoostRemaining - deltaSeconds);
    }
    if (this.rightBeamBoostRemaining > 0) {
      this.rightBeamBoostRemaining = Math.max(0, this.rightBeamBoostRemaining - deltaSeconds);
    }
    if (this.leftAuraRemaining > 0) {
      this.leftAuraRemaining = Math.max(0, this.leftAuraRemaining - deltaSeconds);
    }
    if (this.rightAuraRemaining > 0) {
      this.rightAuraRemaining = Math.max(0, this.rightAuraRemaining - deltaSeconds);
    }
    if (this.leftRecoilRemaining > 0) {
      this.leftRecoilRemaining = Math.max(0, this.leftRecoilRemaining - deltaSeconds);
      if (this.leftRecoilRemaining === 0) this.leftRecoilStrength = 0;
    }
    if (this.rightRecoilRemaining > 0) {
      this.rightRecoilRemaining = Math.max(0, this.rightRecoilRemaining - deltaSeconds);
      if (this.rightRecoilRemaining === 0) this.rightRecoilStrength = 0;
    }
    if (this.speedLinesRemaining > 0) {
      this.speedLinesRemaining = Math.max(0, this.speedLinesRemaining - deltaSeconds);
    }
    if (this.leftTakeoverRemaining > 0) {
      this.leftTakeoverRemaining = Math.max(0, this.leftTakeoverRemaining - deltaSeconds);
    }
    if (this.rightTakeoverRemaining > 0) {
      this.rightTakeoverRemaining = Math.max(0, this.rightTakeoverRemaining - deltaSeconds);
    }
    if (this.leftShieldPopupRemaining > 0) {
      this.leftShieldPopupRemaining = Math.max(0, this.leftShieldPopupRemaining - deltaSeconds);
    }
    if (this.rightShieldPopupRemaining > 0) {
      this.rightShieldPopupRemaining = Math.max(0, this.rightShieldPopupRemaining - deltaSeconds);
    }

    // Detect Shield activation & shatter events (Zero GC)
    if (frameState) {
      if (frameState.leftShieldEventSeq !== this.seenLeftShieldEventSeq) {
        this.seenLeftShieldEventSeq = frameState.leftShieldEventSeq;
        if (frameState.leftShieldEventKind) {
          this.leftShieldPopupKind = frameState.leftShieldEventKind;
          this.leftShieldPopupRemaining = SHIELD_CONFIG.POPUP_DURATION_SECONDS;
          if (frameState.leftShieldEventKind === 'BROKEN') {
            this.spawnShieldShatterParticles(
              'LEFT',
              this.layout.leftFighterX,
              this.layout.fighterY,
              frameState.preset.leftTeam.primaryColor,
              frameState.preset.leftTeam.secondaryColor
            );
          }
        }
      }
      if (frameState.rightShieldEventSeq !== this.seenRightShieldEventSeq) {
        this.seenRightShieldEventSeq = frameState.rightShieldEventSeq;
        if (frameState.rightShieldEventKind) {
          this.rightShieldPopupKind = frameState.rightShieldEventKind;
          this.rightShieldPopupRemaining = SHIELD_CONFIG.POPUP_DURATION_SECONDS;
          if (frameState.rightShieldEventKind === 'BROKEN') {
            this.spawnShieldShatterParticles(
              'RIGHT',
              this.layout.rightFighterX,
              this.layout.fighterY,
              frameState.preset.rightTeam.primaryColor,
              frameState.preset.rightTeam.secondaryColor
            );
          }
        }
      }
    }

    // Detect Live Captain takeover events & spawn celebratory gold ring
    if (frameState) {
      if (frameState.leftCaptainTakeoverSeq !== this.seenLeftTakeoverSeq) {
        this.seenLeftTakeoverSeq = frameState.leftCaptainTakeoverSeq;
        if (frameState.captainEnabled && frameState.leftCaptain) {
          this.leftTakeoverRemaining = VFX_CONFIG.CAPTAIN_TAKEOVER_DURATION_SEC;
          const capX = Math.max(
            CAPTAIN_EDGE_MARGIN_X,
            Math.min(this.stageWidth - CAPTAIN_EDGE_MARGIN_X, this.layout.leftFighterX)
          );
          this.shockwavePool.spawn(
            capX,
            this.layout.fighterY - CAPTAIN_HEAD_OFFSET_Y,
            18,
            72,
            5,
            CAPTAIN_CROWN_COLOR,
            0.45,
            0
          );
        }
      }
      if (frameState.rightCaptainTakeoverSeq !== this.seenRightTakeoverSeq) {
        this.seenRightTakeoverSeq = frameState.rightCaptainTakeoverSeq;
        if (frameState.captainEnabled && frameState.rightCaptain) {
          this.rightTakeoverRemaining = VFX_CONFIG.CAPTAIN_TAKEOVER_DURATION_SEC;
          const capX = Math.max(
            CAPTAIN_EDGE_MARGIN_X,
            Math.min(this.stageWidth - CAPTAIN_EDGE_MARGIN_X, this.layout.rightFighterX)
          );
          this.shockwavePool.spawn(
            capX,
            this.layout.fighterY - CAPTAIN_HEAD_OFFSET_Y,
            18,
            72,
            5,
            CAPTAIN_CROWN_COLOR,
            0.45,
            0
          );
        }
      }
    }

    // Like Barrage volleys & Flash Keyword box events
    if (frameState) {
      this.processArenaMechanicEvents(frameState, deltaSeconds);
    }

    // 5. Update Zero-GC VFX Pools
    const isDangerZone = this.getClashStateCallback?.().isDangerZone ?? false;
    this.ambientEmberPool.update(deltaSeconds, isDangerZone ? 2.0 : 1.0);
    this.particlePool.update(deltaSeconds);
    this.orbPool.update(deltaSeconds);
    this.lightningPool.update(deltaSeconds);
    this.shockwavePool.update(deltaSeconds);
    this.giftStrikeRenderer.update(deltaSeconds);

    // 6. Emit ambient clash sparks & Clash Core lightning arcs
    this.emitAmbientClashVfx(deltaSeconds);

    // 7. Stream live clash intensity to Continuous Clash Hum (~15 Hz)
    this.audioIntensityTimer -= deltaSeconds;
    if (this.audioIntensityTimer <= 0 && this.intensityListener) {
      this.audioIntensityTimer = 0.066;
      const recentPower = this.computeRecentPushPower();
      const normalized = Math.min(
        1,
        recentPower / 24 +
          (isDangerZone ? 0.35 : 0) +
          Math.max(this.leftImpulse, this.rightImpulse) * 0.35
      );
      this.intensityListener(normalized);
    }

    // 8. Render Frame
    this.renderFrame();
  }

  private emitAmbientClashVfx(deltaSeconds: number): void {
    if (!this.getClashStateCallback) return;
    const { clashPosition, preset, isDangerZone } = this.getClashStateCallback();
    const recentPower = this.computeRecentPushPower();
    const isHeated = isDangerZone || recentPower > 8;

    // Velocity-stretched sparks shooting away from Clash Core toward the losing side
    this.ambientSparkCooldown -= deltaSeconds;
    if (this.ambientSparkCooldown <= 0) {
      this.ambientSparkCooldown = isHeated ? 0.055 : 0.12;
      const losingDir = clashPosition >= 50 ? 1 : -1;
      const winColor =
        clashPosition >= 50 ? preset.leftTeam.secondaryColor : preset.rightTeam.secondaryColor;
      const spread = (Math.random() - 0.5) * Math.PI * 0.9;
      const speed = 3.0 + Math.random() * 4.5;

      this.particlePool.spawn(
        this.layout.orbX,
        this.layout.orbY,
        Math.cos(spread) * speed * losingDir,
        Math.sin(spread) * speed,
        2.0 + Math.random() * 2.2,
        winColor,
        0.22 + Math.random() * 0.22,
        PARTICLE_KIND.STRETCHED_SPARK
      );
    }

    // Periodic crackling lightning arcs snapping out of the Clash Core (2x frequency in Danger Zone)
    this.ambientLightningCooldown -= deltaSeconds;
    if (this.ambientLightningCooldown <= 0) {
      let nextLightningDelay = 0.24;
      if (isDangerZone) {
        nextLightningDelay = 0.09;
      } else if (isHeated) {
        nextLightningDelay = 0.14;
      }
      this.ambientLightningCooldown = nextLightningDelay;
      const color =
        Math.random() > 0.5 ? preset.leftTeam.secondaryColor : preset.rightTeam.secondaryColor;
      this.spawnCoreLightningBurst(isDangerZone ? 2 : 1, color, isDangerZone ? 165 : 115);
    }
  }

  private startLoop(): void {
    this.lastFrameTime = performance.now();

    const renderLoop = (currentTime: number) => {
      this.animationFrameId = requestAnimationFrame(renderLoop);

      const elapsed = currentTime - this.lastFrameTime;
      if (elapsed < CLASH_STAGE.FRAME_INTERVAL_MS) {
        return;
      }

      this.lastFrameTime = currentTime - (elapsed % CLASH_STAGE.FRAME_INTERVAL_MS);
      const deltaSeconds = Math.min(0.1, elapsed / 1000);
      this.step(deltaSeconds);
    };

    this.animationFrameId = requestAnimationFrame(renderLoop);
  }

  private renderSpeedLines(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.speedLinesRemaining <= 0) return;

    const lifeRatio = Math.min(1, this.speedLinesRemaining / VFX_CONFIG.ULTIMATE_SPEED_LINES_SECONDS);
    const focalX = this.speedLinesDirection === 1 ? width * 0.78 : width * 0.22;
    const focalY = this.layout.orbY;
    const maxDist = Math.hypot(width, height) * 0.85;
    const count = VFX_CONFIG.SPEED_LINE_COUNT;
    const flickerSeed = Math.floor(this.visualTime * 24);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (let i = 0; i < count; i++) {
      const jitter = Math.sin(flickerSeed * 19 + i * 7.3) * 0.05;
      const angle = this.speedLineAngles[i] + jitter;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      const innerRatio = 0.4 + ((this.speedLineOffsets[i] + this.visualTime * 1.8) % 0.28);
      const innerR = maxDist * innerRatio;
      const outerR = maxDist * 1.05;

      ctx.globalAlpha = lifeRatio * (i % 3 === 0 ? 0.72 : 0.45);
      ctx.strokeStyle = i % 3 === 0 ? '#ffffff' : this.speedLinesColor;
      ctx.lineWidth = i % 4 === 0 ? 5.5 : 2.8;
      ctx.beginPath();
      ctx.moveTo(focalX + cos * innerR, focalY + sin * innerR);
      ctx.lineTo(focalX + cos * outerR, focalY + sin * outerR);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Zero-GC 150ms RGB Split / Chromatic Aberration burst on Ultimate Clash detonation.
   * Renders horizontally displaced Cyan (-X) and Crimson (+X) additive ghost layers of the beams,
   * clash core, and horizontal glitch scan bands without expensive pixel readbacks.
   */
  private renderRgbSplitOverlay(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.rgbSplitRemaining <= 0) return;

    const ratio = this.rgbSplitRemaining / VFX_CONFIG.ULTIMATE_RGB_SPLIT_SECONDS;
    const splitPx = VFX_CONFIG.ULTIMATE_RGB_SPLIT_OFFSET_PX * ratio;
    const { orbX, orbY, leftHandX, leftHandY, rightHandX, rightHandY } = this.layout;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    // Cyan channel shifted left (-splitPx)
    ctx.globalAlpha = 0.55 * ratio;
    ctx.strokeStyle = '#00ffff';
    ctx.lineWidth = 34 * ratio + 12;
    ctx.beginPath();
    ctx.moveTo(leftHandX - splitPx, leftHandY);
    ctx.lineTo(orbX - splitPx, orbY);
    ctx.lineTo(rightHandX - splitPx, rightHandY);
    ctx.stroke();

    ctx.fillStyle = '#00ffff';
    ctx.beginPath();
    ctx.arc(orbX - splitPx * 1.5, orbY, 64 * (0.6 + ratio * 0.5), 0, Math.PI * 2);
    ctx.fill();

    // Red/Magenta channel shifted right (+splitPx)
    ctx.strokeStyle = '#ff004c';
    ctx.beginPath();
    ctx.moveTo(leftHandX + splitPx, leftHandY);
    ctx.lineTo(orbX + splitPx, orbY);
    ctx.lineTo(rightHandX + splitPx, rightHandY);
    ctx.stroke();

    ctx.fillStyle = '#ff004c';
    ctx.beginPath();
    ctx.arc(orbX + splitPx * 1.5, orbY, 64 * (0.6 + ratio * 0.5), 0, Math.PI * 2);
    ctx.fill();

    // Subtle cyberpunk chromatic glitch bars across screen
    ctx.globalAlpha = 0.24 * ratio;
    const barCount = 5;
    for (let i = 0; i < barCount; i++) {
      const y = ((i * 251 + Math.floor(this.totalElapsedTime * 900)) % Math.max(100, height - 40));
      const h = 6 + (i % 3) * 6;
      ctx.fillStyle = i % 2 === 0 ? '#00ffff' : '#ff004c';
      ctx.fillRect(0, y, width, h);
    }

    ctx.restore();
  }

  private renderFlashOverlay(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.flashRemaining <= 0 || this.flashDuration <= 0) return;
    const ratio = this.flashRemaining / this.flashDuration;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = this.flashPeakAlpha * ratio;
    ctx.fillStyle = this.flashColor;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  private resolveCaptainAvatar(url?: string): HTMLImageElement | null {
    if (!url || typeof Image === 'undefined') return null;
    const cached = this.captainAvatarCache.get(url);
    if (cached) {
      if (!cached.failed && cached.img.complete && cached.img.naturalWidth > 0) {
        return cached.img;
      }
      return null;
    }

    const entry: CachedAvatarEntry = { img: new Image(), failed: false };
    entry.img.onerror = () => {
      entry.failed = true;
    };
    entry.img.src = url;
    this.captainAvatarCache.set(url, entry);
    return null;
  }

  private renderCaptainBadge(
    ctx: CanvasRenderingContext2D,
    fighterX: number,
    fighterY: number,
    stageWidth: number,
    captain: ViewerSummary | null,
    teamColor: string,
    takeoverRemaining: number,
    newCaptainLabel: string
  ): void {
    const cx = Math.max(
      CAPTAIN_EDGE_MARGIN_X,
      Math.min(stageWidth - CAPTAIN_EDGE_MARGIN_X, fighterX)
    );
    const cy = fighterY - CAPTAIN_HEAD_OFFSET_Y;

    // Waiting placeholder when no one has scored for this team yet
    if (!captain) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.strokeStyle = teamColor;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = CAPTAIN_LABEL_FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', cx, cy + 1);
      ctx.restore();
      return;
    }

    // Takeover pop scale (1.4 -> 1.0 during first 0.45s)
    const totalDur = VFX_CONFIG.CAPTAIN_TAKEOVER_DURATION_SEC;
    const elapsedTakeover = totalDur - takeoverRemaining;
    let popScale = 1;
    if (takeoverRemaining > 0 && elapsedTakeover < 0.45) {
      const t = elapsedTakeover / 0.45;
      popScale = 1 + 0.4 * (1 - t) * (1 - t);
    }

    const radius = CAPTAIN_AVATAR_RADIUS;
    const img = this.resolveCaptainAvatar(captain.avatarUrl);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(popScale, popScale);

    // 1. Gold glow ring (brightens during takeover)
    if (takeoverRemaining > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55 * (takeoverRemaining / totalDur);
      ctx.fillStyle = CAPTAIN_CROWN_COLOR;
      ctx.beginPath();
      ctx.arc(0, 0, radius + 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Circular avatar clipped inside gold + team ring
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    if (img) {
      ctx.drawImage(img, -radius, -radius, radius * 2, radius * 2);
    } else {
      ctx.fillStyle = teamColor;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 18px "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const initial = (captain.nickname || captain.username || '?').charAt(0).toUpperCase();
      ctx.fillText(initial, 0, 1);
    }
    ctx.restore();

    // Outer team border + inner gold ring
    ctx.strokeStyle = CAPTAIN_CROWN_COLOR;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 1.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = teamColor;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 4, 0, Math.PI * 2);
    ctx.stroke();

    // 3. Floating glowing Crown icon on top of avatar
    const crownBob = Math.sin(this.visualTime * 5) * 2;
    const crownY = -radius - 9 + crownBob;
    ctx.fillStyle = CAPTAIN_CROWN_COLOR;
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-11, crownY + 5);
    ctx.lineTo(-13, crownY - 5);
    ctx.lineTo(-5, crownY);
    ctx.lineTo(0, crownY - 8);
    ctx.lineTo(5, crownY);
    ctx.lineTo(13, crownY - 5);
    ctx.lineTo(11, crownY + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4. Truncated "👑 [Username]" pill cleanly under avatar (above fighter's head)
    const rawName = captain.nickname || captain.username || 'MVP';
    const shortName = rawName.length > 10 ? `${rawName.slice(0, 9)}…` : rawName;
    const label = `👑 ${shortName}`;
    ctx.font = CAPTAIN_LABEL_FONT;
    const textW = Math.min(118, ctx.measureText(label).width);
    const pillW = textW + 14;
    const pillY = radius + 6;

    ctx.fillStyle = 'rgba(6, 8, 20, 0.88)';
    ctx.strokeStyle = CAPTAIN_CROWN_COLOR;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-pillW * 0.5, pillY, pillW, 18, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, pillY + 9.5, 118);

    // 5. Rising "👑 NEW CAPTAIN!" floating tag for 1.5s on lead change
    if (takeoverRemaining > 0) {
      const progress = 1 - takeoverRemaining / totalDur;
      const riseY = -radius - 28 - progress * 24;
      const alpha = progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = CAPTAIN_TAG_FONT;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(10, 6, 24, 0.95)';
      ctx.strokeText(newCaptainLabel, 0, riseY, 220);
      ctx.fillStyle = CAPTAIN_CROWN_COLOR;
      ctx.fillText(newCaptainLabel, 0, riseY, 220);
    }

    ctx.restore();
  }

  /**
   * Renders a glowing team-colored Energy Shield arc wrapping the front of a fighter,
   * with breathing pulse + inner remaining-time arc (Zero GC).
   */
  private renderEnergyShieldArc(
    ctx: CanvasRenderingContext2D,
    fighterX: number,
    fighterY: number,
    side: TeamId,
    primaryColor: string,
    secondaryColor: string,
    shieldRatio: number
  ): void {
    const isLeft = side === 'LEFT';
    const cx = fighterX + (isLeft ? 12 : -12);
    const cy = fighterY - 68;
    const baseAngle = isLeft ? 0 : Math.PI;
    const pulseWave = Math.sin(this.visualTime * 11);
    const radius = SHIELD_ARC_RADIUS_PX * (1 + pulseWave * 0.045);
    const startAngle = baseAngle - SHIELD_ARC_HALF_RAD;
    const endAngle = baseAngle + SHIELD_ARC_HALF_RAD;

    ctx.save();
    ctx.lineCap = 'round';

    // 1. Soft outer additive barrier glow
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = 11;
    ctx.globalAlpha = 0.36 + pulseWave * 0.12;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, endAngle);
    ctx.stroke();

    // 2. Main crisp 4.5px team-colored barrier arc
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = secondaryColor;
    ctx.lineWidth = SHIELD_CONFIG.ARC_LINE_WIDTH_PX;
    ctx.globalAlpha = 0.94;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, endAngle);
    ctx.stroke();

    // 3. Thin white energy sheen core
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle + 0.08, endAngle - 0.08);
    ctx.stroke();

    // 4. Inner remaining-time arc shrinking smoothly over 3.5s
    const clampedRatio = Math.max(0, Math.min(1, shieldRatio));
    if (clampedRatio > 0.01) {
      const spanHalf = SHIELD_ARC_HALF_RAD * clampedRatio;
      ctx.strokeStyle = SHIELD_TIMER_COLOR;
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.arc(cx, cy, SHIELD_TIMER_RADIUS_PX, baseAngle - spanHalf, baseAngle + spanHalf);
      ctx.stroke();
    }

    ctx.restore();
  }

  /** Floating localized "SHIELD UP!" / "SHIELD BREAK!" banner above the fighter. */
  private renderShieldPopup(
    ctx: CanvasRenderingContext2D,
    fighterX: number,
    fighterY: number,
    stageWidth: number,
    remaining: number,
    kind: ShieldEventKind,
    label: string,
    secondaryColor: string
  ): void {
    if (remaining <= 0) return;

    const progress = 1 - remaining / SHIELD_CONFIG.POPUP_DURATION_SECONDS;
    const alpha = progress < 0.72 ? 1 : 1 - (progress - 0.72) / 0.28;
    const cx = Math.max(96, Math.min(stageWidth - 96, fighterX));
    const cy = fighterY - 230 - progress * 22;

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = SHIELD_POPUP_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(10, 6, 24, 0.95)';
    ctx.strokeText(label, cx, cy, 210);
    ctx.fillStyle = kind === 'BROKEN' ? SHIELD_BROKEN_COLOR : secondaryColor;
    ctx.fillText(label, cx, cy, 210);
    ctx.restore();
  }

  private renderFrame(): void {
    if (!this.ctx || !this.getClashStateCallback) return;
    if (!this.beamParams || !this.leftFighterParams || !this.rightFighterParams) {
      this.initReusableRenderParams();
    }
    if (!this.beamParams || !this.leftFighterParams || !this.rightFighterParams) return;

    const {
      clashPosition,
      preset,
      roundStatus: frameStateStatus,
      roundCountdownRemaining,
      roundCountdownTotal,
      countdownTitle,
      roundStartLabel,
      isDangerZone,
      isFeverActive,
      captainEnabled,
      leftCaptain,
      rightCaptain,
      newCaptainLabel,
      leftShieldActive,
      leftShieldRatio,
      rightShieldActive,
      rightShieldRatio,
      shieldActivatedLabel,
      shieldBrokenLabel,
      lobby,
      screenShake,
      likeBarrageEnabled,
      leftLikeRatio,
      rightLikeRatio,
      leftLikeLabel,
      rightLikeLabel,
      likeBarrageLabel,
      flashKeywordWord,
      flashKeywordRemaining,
      flashKeywordHint,
    } = this.getClashStateCallback();
    const ctx = this.ctx;
    this.syncCanvasSize();
    const width = this.stageWidth;
    const height = this.stageHeight;
    const layout = computeClashLayout(
      clashPosition,
      this.leftImpulse,
      this.rightImpulse,
      width,
      this.layout
    );

    this.giftStrikeRenderer.setOrigin(
      width - GIFT_PANEL_CONFIG.RIGHT_X - GIFT_PANEL_CONFIG.WIDTH + GIFT_STRIKE_CONFIG.ORIGIN_INSET_X,
      GIFT_PANEL_CONFIG.BOTTOM_Y - GIFT_STRIKE_CONFIG.ORIGIN_INSET_Y
    );

    // Continuous retreat skid dust when pushed backwards (only while PLAYING)
    if (
      frameStateStatus === 'PLAYING' &&
      this.hitStopRemaining <= 0 &&
      !Number.isNaN(this.prevLeftFighterX)
    ) {
      if (this.prevLeftFighterX - layout.leftFighterX > CLASH_ARENA_LAYOUT.DUST_MIN_SPEED_PX) {
        this.spawnSkidDustBurst(layout.leftFighterX, layout.fighterY, -1, 'SMALL');
      }
      if (layout.rightFighterX - this.prevRightFighterX > CLASH_ARENA_LAYOUT.DUST_MIN_SPEED_PX) {
        this.spawnSkidDustBurst(layout.rightFighterX, layout.fighterY, 1, 'SMALL');
      }
    }
    this.prevLeftFighterX = layout.leftFighterX;
    this.prevRightFighterX = layout.rightFighterX;

    const strainJitter = CLASH_ARENA_LAYOUT.STRAIN_JITTER_PX;
    const leftStrain =
      clashPosition < CLASH_ARENA_LAYOUT.STRAIN_THRESHOLD_PERCENT
        ? (Math.random() - 0.5) * 2 * strainJitter
        : 0;
    const rightStrain =
      clashPosition > 100 - CLASH_ARENA_LAYOUT.STRAIN_THRESHOLD_PERCENT
        ? (Math.random() - 0.5) * 2 * strainJitter
        : 0;

    const isLeftWinning = clashPosition > WINNING_THRESHOLD;
    const isLeftLosing = clashPosition < LOSING_THRESHOLD;
    const recentPushPower = this.computeRecentPushPower();
    const powerNormalized = Math.min(1, recentPushPower / 24);
    const leftBeamScale = this.computeBeamScale(this.leftBeamBoostRemaining);
    const rightBeamScale = this.computeBeamScale(this.rightBeamBoostRemaining);

    const leftRecoilIntensity =
      this.leftRecoilRemaining > 0
        ? (this.leftRecoilRemaining / VFX_CONFIG.RECOIL_DURATION_SECONDS) * this.leftRecoilStrength
        : 0;
    const rightRecoilIntensity =
      this.rightRecoilRemaining > 0
        ? (this.rightRecoilRemaining / VFX_CONFIG.RECOIL_DURATION_SECONDS) * this.rightRecoilStrength
        : 0;

    const isCountdown = frameStateStatus === 'COUNTDOWN';
    const isLobby = frameStateStatus === 'LOBBY';
    // Before the fight (intro or countdown) the beams and the clash orb are not out yet.
    const isPreFight = isCountdown || isLobby;
    const lobbyPulse = isLobby ? Math.sin(this.visualTime * LOBBY_AURA_PULSE_SPEED) : 0;
    const lobbyAura = LOBBY_AURA_BASE + LOBBY_AURA_PULSE * lobbyPulse;
    const countdownProgress =
      isCountdown && roundCountdownTotal > 0
        ? Math.min(1, Math.max(0, 1 - roundCountdownRemaining / roundCountdownTotal))
        : 0;

    // Intro: aura breathes; countdown: aura charges up toward FIGHT!
    const preFightAura = isLobby
      ? lobbyAura
      : COUNTDOWN_AURA_BASE + countdownProgress * COUNTDOWN_AURA_GAIN;
    // Lobby: hands stay calm (no muzzle flare / sparks); countdown: hands charge toward FIGHT!
    const preFightHandCharge = isLobby ? 0 : countdownProgress * COUNTDOWN_MAX_HAND_CHARGE;

    const leftAuraIntensity = isPreFight
      ? preFightAura
      : Math.min(
          1.15,
          0.26 + this.leftAuraCharge * 0.55 + (isLeftWinning ? 0.25 : 0) + (this.leftAuraRemaining > 0 ? 0.45 : 0)
        );
    const rightAuraIntensity = isPreFight
      ? preFightAura
      : Math.min(
          1.15,
          0.26 + this.rightAuraCharge * 0.55 + (isLeftLosing ? 0.25 : 0) + (this.rightAuraRemaining > 0 ? 0.45 : 0)
        );

    ctx.save();

    // Camera Punch Zoom (1.06 -> 1.0) centered on the Clash Core
    const cameraScale = this.computeCameraPunchScale();
    if (cameraScale > 1.001) {
      ctx.translate(layout.orbX, layout.orbY);
      ctx.scale(cameraScale, cameraScale);
      ctx.translate(-layout.orbX, -layout.orbY);
    }

    // Exponential Screen Shake (extra jolt during Hit-Stop)
    const effectiveShake = this.hitStopRemaining > 0 ? Math.max(screenShake, 0.9) : screenShake;
    if (effectiveShake > VFX_CONFIG.SHAKE_MIN_CUTOFF) {
      const maxOffset = effectiveShake * VFX_CONFIG.SHAKE_MAX_OFFSET_PX;
      ctx.translate((Math.random() - 0.5) * 2 * maxOffset, (Math.random() - 0.5) * 2 * maxOffset);
    }

    // A. Dynamic Arena Background (accelerates in Fever Time & Danger Zone)
    this.waveRenderer.renderWaves(
      ctx,
      width,
      height,
      layout.orbX,
      this.visualTime,
      preset,
      isDangerZone,
      powerNormalized,
      isFeverActive
    );

    // A2. Ambient Floating Embers across both halves
    this.ambientEmberPool.render(
      ctx,
      width,
      height,
      layout.orbX,
      this.visualTime,
      preset.leftTeam.secondaryColor,
      preset.rightTeam.secondaryColor
    );

    // B. Pulsing Plasma Beams + Spiraling Ribbons + Beam Lightning
    this.beamParams.ctx = ctx;
    this.beamParams.leftX = layout.leftHandX + leftStrain;
    this.beamParams.leftY = layout.leftHandY;
    this.beamParams.rightX = layout.rightHandX + rightStrain;
    this.beamParams.rightY = layout.rightHandY;
    this.beamParams.clashX = layout.orbX;
    this.beamParams.clashY = layout.orbY;
    this.beamParams.time = this.visualTime;
    this.beamParams.preset = preset;
    this.beamParams.leftBeamScale = leftBeamScale;
    this.beamParams.rightBeamScale = rightBeamScale;
    this.beamParams.leftPushIntensity = Math.min(1.5, this.leftImpulse + powerNormalized * 0.55);
    this.beamParams.rightPushIntensity = Math.min(1.5, this.rightImpulse + powerNormalized * 0.55);
    this.beamParams.lightningFrequencyScale = isFeverActive
      ? VFX_CONFIG.FEVER_LIGHTNING_FREQUENCY_SCALE
      : 1;
    // Beams only fire once the intro & countdown are over
    if (!isPreFight) {
      this.beamFxRenderer.renderBeams(this.beamParams);
    }

    // C. Left Fighter (Always-on Aura, Eye Gleam, Gift Foot Aura & Recoil)
    this.leftFighterParams.ctx = ctx;
    this.leftFighterParams.x = layout.leftFighterX + leftStrain;
    this.leftFighterParams.y = layout.fighterY;
    this.leftFighterParams.time = this.visualTime;
    this.leftFighterParams.type = preset.leftTeam.characterType || 'girl';
    this.leftFighterParams.primaryColor = preset.leftTeam.primaryColor;
    this.leftFighterParams.secondaryColor = preset.leftTeam.secondaryColor;
    this.leftFighterParams.isWinning = isLeftWinning;
    this.leftFighterParams.isLosing = isLeftLosing;
    this.leftFighterParams.leanDeg = layout.leftLeanDeg;
    this.leftFighterParams.screenShake = effectiveShake;
    this.leftFighterParams.auraRemaining = this.leftAuraRemaining;
    this.leftFighterParams.auraIntensity = leftAuraIntensity;
    this.leftFighterParams.pushIntensity = isPreFight
      ? preFightHandCharge
      : Math.min(1, this.leftImpulse + (leftBeamScale - 1));
    this.leftFighterParams.recoilIntensity = leftRecoilIntensity;
    this.characterRenderer.renderFighter(this.leftFighterParams);

    // D. Right Fighter (Always-on Aura, Eye Gleam, Gift Foot Aura & Recoil)
    this.rightFighterParams.ctx = ctx;
    this.rightFighterParams.x = layout.rightFighterX + rightStrain;
    this.rightFighterParams.y = layout.fighterY;
    this.rightFighterParams.time = this.visualTime;
    this.rightFighterParams.type = preset.rightTeam.characterType || 'boy';
    this.rightFighterParams.primaryColor = preset.rightTeam.primaryColor;
    this.rightFighterParams.secondaryColor = preset.rightTeam.secondaryColor;
    this.rightFighterParams.isWinning = isLeftLosing;
    this.rightFighterParams.isLosing = isLeftWinning;
    this.rightFighterParams.leanDeg = layout.rightLeanDeg;
    this.rightFighterParams.screenShake = effectiveShake;
    this.rightFighterParams.auraRemaining = this.rightAuraRemaining;
    this.rightFighterParams.auraIntensity = rightAuraIntensity;
    this.rightFighterParams.pushIntensity = isPreFight
      ? preFightHandCharge
      : Math.min(1, this.rightImpulse + (rightBeamScale - 1));
    this.rightFighterParams.recoilIntensity = rightRecoilIntensity;
    this.characterRenderer.renderFighter(this.rightFighterParams);

    // D1b. Front Energy Shield Arcs (when Last-Stand Shield is active)
    if (leftShieldActive) {
      this.renderEnergyShieldArc(
        ctx,
        layout.leftFighterX + leftStrain,
        layout.fighterY,
        'LEFT',
        preset.leftTeam.primaryColor,
        preset.leftTeam.secondaryColor,
        leftShieldRatio
      );
    }
    if (rightShieldActive) {
      this.renderEnergyShieldArc(
        ctx,
        layout.rightFighterX + rightStrain,
        layout.fighterY,
        'RIGHT',
        preset.rightTeam.primaryColor,
        preset.rightTeam.secondaryColor,
        rightShieldRatio
      );
    }

    // D1c. Localized Shield Activation / Break Popups
    if (this.leftShieldPopupRemaining > 0) {
      this.renderShieldPopup(
        ctx,
        layout.leftFighterX + leftStrain,
        layout.fighterY,
        width,
        this.leftShieldPopupRemaining,
        this.leftShieldPopupKind,
        this.leftShieldPopupKind === 'BROKEN' ? shieldBrokenLabel : shieldActivatedLabel,
        preset.leftTeam.secondaryColor
      );
    }
    if (this.rightShieldPopupRemaining > 0) {
      this.renderShieldPopup(
        ctx,
        layout.rightFighterX + rightStrain,
        layout.fighterY,
        width,
        this.rightShieldPopupRemaining,
        this.rightShieldPopupKind,
        this.rightShieldPopupKind === 'BROKEN' ? shieldBrokenLabel : shieldActivatedLabel,
        preset.rightTeam.secondaryColor
      );
    }

    // D2. Live Captain Avatar + Crown floating cleanly above each fighter's head
    if (captainEnabled) {
      this.renderCaptainBadge(
        ctx,
        layout.leftFighterX + leftStrain,
        layout.fighterY,
        width,
        leftCaptain,
        preset.leftTeam.primaryColor,
        this.leftTakeoverRemaining,
        newCaptainLabel
      );
      this.renderCaptainBadge(
        ctx,
        layout.rightFighterX + rightStrain,
        layout.fighterY,
        width,
        rightCaptain,
        preset.rightTeam.primaryColor,
        this.rightTakeoverRemaining,
        newCaptainLabel
      );
    }

    // D3. Like Barrage meters under the nameplates + "LIKE BARRAGE!" popups
    if (likeBarrageEnabled && !isLobby && frameStateStatus !== 'ROUND_END') {
      const plateMargin = FIGHTER_NAMEPLATE_CONFIG.EDGE_MARGIN_X;
      this.mechanicsRenderer.renderLikeMeter(
        ctx,
        Math.max(plateMargin, Math.min(width - plateMargin, layout.leftFighterX)),
        LIKE_METER_Y,
        leftLikeRatio,
        leftLikeLabel,
        preset.leftTeam.primaryColor,
        this.visualTime
      );
      this.mechanicsRenderer.renderLikeMeter(
        ctx,
        Math.max(plateMargin, Math.min(width - plateMargin, layout.rightFighterX)),
        LIKE_METER_Y,
        rightLikeRatio,
        rightLikeLabel,
        preset.rightTeam.primaryColor,
        this.visualTime
      );
    }
    if (this.leftBarragePopupRemaining > 0) {
      this.mechanicsRenderer.renderBarragePopup(
        ctx,
        Math.max(130, Math.min(width - 130, layout.leftFighterX)),
        layout.fighterY - BARRAGE_POPUP_OFFSET_ABOVE_FEET_Y,
        this.leftBarragePopupRemaining,
        likeBarrageLabel
      );
    }
    if (this.rightBarragePopupRemaining > 0) {
      this.mechanicsRenderer.renderBarragePopup(
        ctx,
        Math.max(130, Math.min(width - 130, layout.rightFighterX)),
        layout.fighterY - BARRAGE_POPUP_OFFSET_ABOVE_FEET_Y,
        this.rightBarragePopupRemaining,
        likeBarrageLabel
      );
    }

    // E. Shockwave Rings + LightningPool arcs
    this.shockwavePool.render(ctx);
    this.lightningPool.render(ctx);

    // F. Explosive Multi-Layer Clash Core Orb (appears with the beams at FIGHT!)
    if (!isPreFight) {
      this.beamFxRenderer.renderClashOrb(
        ctx,
        layout.orbX,
        layout.orbY,
        this.visualTime,
        isDangerZone,
        preset,
        effectiveShake,
        clashPosition,
        recentPushPower
      );
    }

    // G. Homing Energy Orbs (with 4-point trail + impact flash)
    this.orbPool.render(ctx);

    // H. Velocity-stretched Sparks, Debris & Skid Dust (180-slot pool)
    this.particlePool.render(ctx);

    // I. Gift Strikes in flight + Floating Damage Numbers
    this.giftStrikeRenderer.render(ctx, layout.orbX, layout.orbY);

    ctx.restore();

    // J. Unshaken Screen-Space Overlays: RGB Split, Anime Speed Lines, Fever/Danger Vignette & Flash
    this.renderRgbSplitOverlay(ctx, width, height);
    this.renderSpeedLines(ctx, width, height);
    if (isFeverActive && !isDangerZone) {
      this.waveRenderer.renderFeverVignette(ctx, width, height, this.totalElapsedTime);
    }
    if (isDangerZone) {
      this.waveRenderer.renderDangerVignette(
        ctx,
        width,
        height,
        clashPosition,
        this.totalElapsedTime,
        preset
      );
    }
    // J2. Flash Keyword mystery box (live or fading out) + claim banner
    const isKeywordView = frameStateStatus === 'PLAYING' || frameStateStatus === 'WAITING';
    if (isKeywordView && flashKeywordWord !== null) {
      this.mechanicsRenderer.renderKeywordBox(
        ctx,
        width,
        flashKeywordWord,
        flashKeywordHint,
        this.keywordAge,
        flashKeywordRemaining,
        1,
        this.visualTime
      );
    } else if (isKeywordView && this.keywordFadeRemaining > 0) {
      this.mechanicsRenderer.renderKeywordBox(
        ctx,
        width,
        this.keywordFadeWord,
        this.keywordFadeHint,
        FLASH_KEYWORD_CONFIG.POP_IN_SEC,
        0,
        this.keywordFadeRemaining / FLASH_KEYWORD_CONFIG.FADE_OUT_SEC,
        this.visualTime
      );
    }
    if (isKeywordView && this.claimBannerRemaining > 0) {
      this.mechanicsRenderer.renderClaimBanner(
        ctx,
        width,
        this.claimBannerRemaining,
        this.claimBannerLabel,
        this.claimBannerWidth,
        this.claimBannerColor
      );
    }

    // K. Intro lobby screen, pre-round countdown overlay & FIGHT! burst
    if (isLobby) {
      this.lobbyRenderer.render(
        ctx,
        width,
        this.totalElapsedTime,
        lobby,
        preset.leftTeam.primaryColor,
        preset.rightTeam.primaryColor,
        layout.leftFighterX,
        layout.rightFighterX,
        this.resolveJoinerAvatar
      );
    } else if (isCountdown) {
      this.roundCountdownRenderer.renderCountdown(
        ctx,
        width,
        height,
        COUNTDOWN_CENTER_Y,
        roundCountdownRemaining,
        countdownTitle,
        this.totalElapsedTime
      );
    } else if (this.roundStartBannerRemaining > 0) {
      this.roundCountdownRenderer.renderStartBanner(
        ctx,
        width,
        COUNTDOWN_CENTER_Y,
        this.roundStartBannerRemaining,
        roundStartLabel
      );
    }
    this.renderFlashOverlay(ctx, width, height);

    this.layoutListener?.(layout);
  }
}
