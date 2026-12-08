import { VFX_CONFIG } from '../../../shared/constants/clashConfig';
import type { CharacterType } from '../../../shared/types/clash';

export interface RenderFighterParams {
  ctx: CanvasRenderingContext2D;
  x: number;
  y: number;
  time: number;
  type: CharacterType;
  side: 'LEFT' | 'RIGHT';
  primaryColor: string;
  secondaryColor: string;
  isWinning: boolean;
  isLosing: boolean;
  /** Lean toward the opponent in degrees (negative = pushed back), pivoting on the feet. */
  leanDeg: number;
  screenShake: number;
  /** Remaining seconds (0..0.9) of gift power-up aura beneath the fighter's feet. */
  auraRemaining: number;
  /** Always-on battle aura intensity (0.25 idle -> 1.0 surging on combos/gifts). */
  auraIntensity: number;
  /** Forward push kinetic intensity (0..1): triggers hand surge tremor + anime eye gleam. */
  pushIntensity: number;
  /** Recoil intensity (0..1) when pushed back: triggers defensive tremor & extra brace lean. */
  recoilIntensity: number;
}

type BattleMood = 'WINNING' | 'LOSING' | 'CLASHING';

interface AnimeFaceOptions {
  eyeColor: string;
  glowColor: string;
  mouthColor: string;
  shiftX: number;
  bob: number;
  mood: BattleMood;
  pushIntensity: number;
  auraIntensity: number;
  time: number;
}

/**
 * The girl's joggers use the team color one shade deeper (so they stand out on the same-colored
 * background); the back leg is a touch darker again to read as further away.
 */
const GIRL_FRONT_LEG_SHADE = 'rgba(30, 27, 75, 0.25)';
const GIRL_BACK_LEG_SHADE = 'rgba(30, 27, 75, 0.42)';
const JOGGER_TRIM_COLOR = '#ffffff';

const LEAN_BY_MOOD: Record<BattleMood, number> = {
  WINNING: 4.5,
  CLASHING: 1.2,
  LOSING: -5.5,
};

const SHIFT_BY_MOOD: Record<BattleMood, number> = {
  WINNING: 3.5,
  CLASHING: 1.0,
  LOSING: -3.5,
};

const AURA_SCALE_BY_MOOD: Record<BattleMood, number> = {
  WINNING: 1.28,
  CLASHING: 1.0,
  LOSING: 0.88,
};

const SWEAT_FILL_COLOR = '#38bdf8';
const SWEAT_STROKE_COLOR = '#0284c7';
const GLOVE_CENTER_X = 46;
const EYE_CENTER_X = 9.0;
const EYE_CENTER_Y = -105.5;
const MOUTH_CENTER_Y = -92.5;
const EYE_SCLERA_COLOR = '#FFFFFF';
const EYE_PUPIL_COLOR = '#1e1b4b';
const IRIS_SHADE_COLOR = 'rgba(15, 23, 42, 0.35)';
const MOUTH_FILL_COLOR = '#F43F5E';
const MOUTH_TONGUE_COLOR = '#FDA4AF';

/**
 * Minimalist "bean eye" face (GIRL / BOY) in 3/4 view toward the beam (+X): the near eye sits
 * inside the face, the far eye sits near the forward edge at 75% size for depth.
 */
const BEAN_EYE_COLOR = '#1A1A2E';
const BEAN_HIGHLIGHT_COLOR = '#FFFFFF';
const BEAN_BLUSH_COLOR = 'rgba(255, 105, 155, 0.5)';
const BEAN_MOUTH_COLOR = '#DB2777';
const BEAN_EYE_Y = -105;
const BEAN_NEAR_EYE_X = 5;
const BEAN_FAR_EYE_X = 16.5;
const BEAN_NEAR_EYE_RX = 3.0;
const BEAN_NEAR_EYE_RY = 4.4;
const BEAN_FAR_EYE_SCALE = 0.75;
const BEAN_HIGHLIGHT_RADIUS = 1.1;
const BEAN_BLUSH_Y = -98.8;
const BEAN_BLUSH_RX = 3.2;
const BEAN_BLUSH_RY = 1.7;
const BEAN_MOUTH_X = 11.8;
const BEAN_MOUTH_Y = -97.5;

function resolveBattleMood(params: RenderFighterParams): BattleMood {
  if (params.recoilIntensity > 0.4 || params.isLosing) return 'LOSING';
  if (params.isWinning) return 'WINNING';
  return 'CLASHING';
}

function computeUpperBodyShiftX(
  mood: BattleMood,
  pushIntensity: number,
  recoilIntensity: number
): number {
  const base = SHIFT_BY_MOOD[mood];
  const dynamicOffset = pushIntensity * 2.5 - recoilIntensity * 3.0;
  return Math.max(-6, Math.min(6, base + dynamicOffset));
}

function computeWindStrength(
  mood: BattleMood,
  pushIntensity: number,
  recoilIntensity: number
): number {
  const moodBoost = mood === 'WINNING' ? 0.35 : 0;
  return 0.65 + moodBoost + pushIntensity * 0.75 + recoilIntensity * 0.6;
}

function computeShakeAmplitude(
  mood: BattleMood,
  pushIntensity: number,
  recoilIntensity: number
): number {
  if (mood === 'LOSING') {
    return Math.max(2.6, recoilIntensity * 6.4);
  }
  if (pushIntensity > 0) {
    return pushIntensity * 2.2;
  }
  return mood === 'CLASHING' ? 0.45 : 0;
}

export class CharacterRenderer {
  /** Reused every frame to keep facial expression rendering strictly Zero-GC. */
  private readonly faceOptions: AnimeFaceOptions = {
    eyeColor: '',
    glowColor: '',
    mouthColor: '',
    shiftX: 0,
    bob: 0,
    mood: 'CLASHING',
    pushIntensity: 0,
    auraIntensity: 0,
    time: 0,
  };

  private renderThemedFace(
    params: RenderFighterParams,
    eyeColor: string,
    mouthColor: string,
    shiftX: number,
    bob: number,
    mood: BattleMood
  ): void {
    this.faceOptions.eyeColor = eyeColor;
    this.faceOptions.glowColor = params.secondaryColor;
    this.faceOptions.mouthColor = mouthColor;
    this.faceOptions.shiftX = shiftX;
    this.faceOptions.bob = bob;
    this.faceOptions.mood = mood;
    this.faceOptions.pushIntensity = params.pushIntensity;
    this.faceOptions.auraIntensity = params.auraIntensity;
    this.faceOptions.time = params.time;
    this.drawAnimeFace(params.ctx, this.faceOptions);
  }

  private renderThemedEyebrow(
    ctx: CanvasRenderingContext2D,
    browColor: string,
    browWidth: number,
    shiftX: number,
    bob: number,
    mood: BattleMood
  ): void {
    this.drawAnimeEyebrow(ctx, browColor, browWidth, shiftX, bob, mood);
  }

  /** White side stripe (x1,y1 → x2,y2) and ankle cuff (cx1,cy1 → cx2,cy2) on a jogger leg. */
  private drawJoggerDetails(
    ctx: CanvasRenderingContext2D,
    stripeX1: number,
    stripeY1: number,
    stripeX2: number,
    stripeY2: number,
    cuffX1: number,
    cuffY1: number,
    cuffX2: number,
    cuffY2: number
  ): void {
    ctx.save();
    ctx.strokeStyle = JOGGER_TRIM_COLOR;
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(stripeX1, stripeY1);
    ctx.lineTo(stripeX2, stripeY2);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cuffX1, cuffY1);
    ctx.lineTo(cuffX2, cuffY2);
    ctx.stroke();
    ctx.restore();
  }

  /** One solid bean eye with a single white catchlight in its upper corner. */
  private drawBeanEye(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rx: number,
    ry: number,
    highlightRadius: number
  ): void {
    ctx.fillStyle = BEAN_EYE_COLOR;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = BEAN_HIGHLIGHT_COLOR;
    ctx.beginPath();
    ctx.arc(x - rx * 0.3, y - ry * 0.4, highlightRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * Minimalist cute face for GIRL / BOY: two black bean eyes in 3/4 view (far eye 75% size),
   * blush ovals under each eye and a tiny dark-pink mouth between them. No eyebrows.
   */
  private drawBeanFace(
    ctx: CanvasRenderingContext2D,
    shiftX: number,
    bob: number,
    mood: BattleMood,
    pushIntensity: number,
    time: number
  ): void {
    ctx.save();
    const jitter = mood === 'LOSING' ? Math.sin(time * 42) * 0.5 : 0;
    const eyeY = BEAN_EYE_Y + bob;
    const eyeStretch = mood === 'LOSING' ? 1.1 : 1;
    const nearRx = BEAN_NEAR_EYE_RX;
    const nearRy = BEAN_NEAR_EYE_RY * eyeStretch;

    // Blush first so the eyes never get tinted by it.
    const blushY = BEAN_BLUSH_Y + bob;
    ctx.fillStyle = BEAN_BLUSH_COLOR;
    ctx.beginPath();
    ctx.ellipse(BEAN_NEAR_EYE_X - 1 + shiftX, blushY, BEAN_BLUSH_RX, BEAN_BLUSH_RY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(
      BEAN_FAR_EYE_X + 1.2 + shiftX,
      blushY,
      BEAN_BLUSH_RX * BEAN_FAR_EYE_SCALE,
      BEAN_BLUSH_RY * BEAN_FAR_EYE_SCALE,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    this.drawBeanEye(
      ctx,
      BEAN_NEAR_EYE_X + shiftX + jitter,
      eyeY,
      nearRx,
      nearRy,
      BEAN_HIGHLIGHT_RADIUS
    );
    this.drawBeanEye(
      ctx,
      BEAN_FAR_EYE_X + shiftX + jitter,
      eyeY,
      nearRx * BEAN_FAR_EYE_SCALE,
      nearRy * BEAN_FAR_EYE_SCALE,
      BEAN_HIGHLIGHT_RADIUS * BEAN_FAR_EYE_SCALE
    );

    // Mouth: wobbly line when pushed back, small open half-moon when cheering, ◡ otherwise.
    const mouthX = BEAN_MOUTH_X + shiftX;
    const mouthY = BEAN_MOUTH_Y + bob;
    ctx.strokeStyle = BEAN_MOUTH_COLOR;
    ctx.fillStyle = BEAN_MOUTH_COLOR;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (mood === 'LOSING') {
      ctx.moveTo(mouthX - 3, mouthY + jitter * 0.4);
      ctx.quadraticCurveTo(mouthX - 1.5, mouthY - 1.4, mouthX, mouthY);
      ctx.quadraticCurveTo(mouthX + 1.5, mouthY + 1.4, mouthX + 3, mouthY);
      ctx.stroke();
    } else if (mood === 'WINNING' || pushIntensity > 0.36) {
      ctx.arc(mouthX, mouthY - 1, mood === 'WINNING' ? 3.4 : 3, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.arc(mouthX, mouthY - 2.4, 2.8, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Chibi anime facial renderer for the martial fighters: large vertical-oval sparkling eye and
   * playful open/smile mouths. Eyebrows layer separately on top of bangs.
   */
  private drawAnimeFace(ctx: CanvasRenderingContext2D, opts: AnimeFaceOptions): void {
    ctx.save();
    const {
      eyeColor,
      glowColor,
      mouthColor,
      shiftX,
      bob,
      mood,
      pushIntensity,
      auraIntensity,
      time,
    } = opts;

    const eyeX = EYE_CENTER_X + shiftX;
    const eyeY = EYE_CENTER_Y + bob;
    const panicJitter = mood === 'LOSING' ? Math.sin(time * 42) * 0.7 : 0;

    // 1. Big Cute Vertical-Oval Chibi Eye
    const eyeRx = 7.2;
    const eyeRy = mood === 'LOSING' ? 8.6 : 8.2;

    const shouldGlow =
      (mood === 'CLASHING' && (pushIntensity > 0.25 || auraIntensity > 0.45)) ||
      mood === 'WINNING';
    if (shouldGlow) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = mood === 'WINNING' ? 0.28 : 0.22 + pushIntensity * 0.18;
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.ellipse(eyeX, eyeY, eyeRx + 2.2, eyeRy + 2.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Layer 1: Soft Sclera (#FFFFFF) with thin gentle outline
    ctx.fillStyle = EYE_SCLERA_COLOR;
    ctx.strokeStyle = EYE_PUPIL_COLOR;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(eyeX, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Clip iris, upper shading, pupil, and catchlights cleanly inside the eye oval
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(eyeX, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
    ctx.clip();

    // Layer 2: Large vibrant Iris filling most of the eye (shrinks slightly when startled/losing)
    const irisScale = mood === 'LOSING' ? 0.65 : 0.82;
    const irisRx = eyeRx * irisScale;
    const irisRy = eyeRy * irisScale;
    const irisX = eyeX + (mood === 'LOSING' ? panicJitter : 0.9);
    const irisY = eyeY + 0.3;

    ctx.fillStyle = eyeColor;
    ctx.beginPath();
    ctx.ellipse(irisX, irisY, irisRx, irisRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Clip inside iris for top-half shading + cute inner details
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(irisX, irisY, irisRx, irisRy, 0, 0, Math.PI * 2);
    ctx.clip();

    // Soft darker gradient-like band on upper half of iris
    ctx.fillStyle = IRIS_SHADE_COLOR;
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    ctx.ellipse(irisX, irisY - irisRy * 0.42, irisRx * 1.15, irisRy * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Layer 3: Soft dark pupil dot at center
    const pupilRx = mood === 'LOSING' ? 1.5 : 2.1;
    const pupilRy = mood === 'LOSING' ? 2.0 : 2.6;
    ctx.fillStyle = EYE_PUPIL_COLOR;
    ctx.beginPath();
    ctx.ellipse(irisX, irisY + 0.3, pupilRx, pupilRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Layer 4: Two crisp white catchlights (large upper-left + small lower-right)
    ctx.fillStyle = EYE_SCLERA_COLOR;
    ctx.beginPath();
    ctx.arc(irisX - 1.9, irisY - 2.7, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(irisX + 2.0, irisY + 2.6, 1.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore(); // end iris clip
    ctx.restore(); // end eye clip

    // 2. Cute Kawaii Mouth (no harsh gritted teeth: soft "o" or happy D-smile with pink tongue)
    const mouthX = 10.2 + shiftX;
    const mouthY = MOUTH_CENTER_Y + bob;
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = EYE_PUPIL_COLOR;
    ctx.lineCap = 'round';

    if (mood === 'LOSING') {
      // Cute flustered little "o" mouth
      ctx.fillStyle = mouthColor;
      ctx.beginPath();
      ctx.ellipse(mouthX, mouthY + 0.5 + panicJitter * 0.4, 3.2, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (mood === 'WINNING' || pushIntensity > 0.36) {
      // Cheerful open semicircle ("D" rotated / happy battle cheer) with light-pink tongue
      const halfSpan = mood === 'WINNING' ? 5.6 : 5.2;
      const dropDepth = mood === 'WINNING' ? 6.2 : 5.6;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(mouthX - halfSpan, mouthY - 1.5);
      ctx.lineTo(mouthX + halfSpan, mouthY - 1.5);
      ctx.quadraticCurveTo(mouthX + halfSpan, mouthY + dropDepth, mouthX, mouthY + dropDepth);
      ctx.quadraticCurveTo(
        mouthX - halfSpan,
        mouthY + dropDepth,
        mouthX - halfSpan,
        mouthY - 1.5
      );
      ctx.closePath();
      ctx.fillStyle = MOUTH_FILL_COLOR;
      ctx.fill();
      ctx.clip();

      // Cute pink tongue highlight at bottom of open mouth
      ctx.fillStyle = MOUTH_TONGUE_COLOR;
      ctx.beginPath();
      ctx.ellipse(mouthX + 0.5, mouthY + dropDepth - 0.5, halfSpan * 0.65, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.moveTo(mouthX - halfSpan, mouthY - 1.5);
      ctx.lineTo(mouthX + halfSpan, mouthY - 1.5);
      ctx.quadraticCurveTo(mouthX + halfSpan, mouthY + dropDepth, mouthX, mouthY + dropDepth);
      ctx.quadraticCurveTo(
        mouthX - halfSpan,
        mouthY + dropDepth,
        mouthX - halfSpan,
        mouthY - 1.5
      );
      ctx.closePath();
      ctx.stroke();
    } else {
      // Friendly cute small "o" mouth while channeling energy
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(mouthX, mouthY + 0.5, 3.5, 3.8, 0, 0, Math.PI * 2);
      ctx.fillStyle = MOUTH_FILL_COLOR;
      ctx.fill();
      ctx.clip();

      ctx.fillStyle = MOUTH_TONGUE_COLOR;
      ctx.beginPath();
      ctx.ellipse(mouthX, mouthY + 3.0, 2.5, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.ellipse(mouthX, mouthY + 0.5, 3.5, 3.8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Draws short, thin, gently rounded chibi eyebrows AFTER front hair/bangs so they stay visible.
   */
  private drawAnimeEyebrow(
    ctx: CanvasRenderingContext2D,
    browColor: string,
    browWidth: number,
    shiftX: number,
    bob: number,
    mood: BattleMood
  ): void {
    const eyeX = EYE_CENTER_X + shiftX;
    ctx.save();
    ctx.strokeStyle = browColor;
    ctx.lineWidth = browWidth;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (mood === 'LOSING') {
      ctx.moveTo(eyeX - 5.2, -116.5 + bob);
      ctx.quadraticCurveTo(eyeX - 0.5, -118.8 + bob, eyeX + 4.5, -119.8 + bob);
    } else if (mood === 'WINNING') {
      ctx.moveTo(eyeX - 5.2, -117.5 + bob);
      ctx.quadraticCurveTo(eyeX, -120.4 + bob, eyeX + 4.8, -117.5 + bob);
    } else {
      ctx.moveTo(eyeX - 5.2, -118.2 + bob);
      ctx.quadraticCurveTo(eyeX, -119.4 + bob, eyeX + 4.8, -117.0 + bob);
    }
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Draws one flowing anime pigtail anchored at the hair bow so wind rotates and ripples the tail
   * strictly away from the incoming beam (-X).
   */
  private drawFlutteringPigtail(
    ctx: CanvasRenderingContext2D,
    anchorX: number,
    anchorY: number,
    baseAngle: number,
    waveAngle: number,
    rx: number,
    ry: number,
    shadeColor?: string
  ): void {
    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.rotate(baseAngle + waveAngle);
    ctx.fillStyle = shadeColor ?? '#fbbf24';
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.quadraticCurveTo(-rx * 1.1, -ry * 0.45, -rx * 0.95, ry * 0.65);
    ctx.quadraticCurveTo(-rx * 0.5, ry * 1.15, -rx * 1.3, ry * 1.35);
    ctx.quadraticCurveTo(rx * 0.25, ry * 1.05, rx * 0.55, ry * 0.35);
    ctx.quadraticCurveTo(rx * 0.55, -ry * 0.2, 0, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  public renderFighter(params: RenderFighterParams): void {
    const {
      ctx,
      x,
      y,
      side,
      auraRemaining,
      auraIntensity,
      pushIntensity,
      recoilIntensity,
      time,
    } = params;
    const mood = resolveBattleMood(params);

    ctx.save();

    // Intense trembling when pushed back, lighter vibration when pushing hard
    const shakeAmp = computeShakeAmplitude(mood, pushIntensity, recoilIntensity);
    const jitterX = shakeAmp > 0 ? Math.sin(time * 62) * shakeAmp : 0;
    const jitterY = shakeAmp > 0 ? Math.cos(time * 50) * (shakeAmp * 0.42) : 0;
    ctx.translate(x + jitterX, y + jitterY);

    // If right side, flip horizontally so character faces left towards center
    if (side === 'RIGHT') {
      ctx.scale(-1, 1);
    }

    // 1. Always-on flickering Anime Flame / Electric Battle Aura behind fighter (expands when winning)
    if (auraIntensity > 0.05) {
      this.drawContinuousBattleAura(
        ctx,
        params.primaryColor,
        params.secondaryColor,
        time,
        auraIntensity,
        mood
      );
    }

    // 2. Gift power-up foot aura burst (0.9s under feet)
    if (auraRemaining > 0) {
      this.drawGiftFootAura(
        ctx,
        params.primaryColor,
        params.secondaryColor,
        time,
        auraRemaining / VFX_CONFIG.GIFT_AURA_DURATION_SECONDS
      );
    }

    // Dynamic battle lean pivoting on the ground: chồm tới khi thắng/đẩy mạnh, ngả sau khi bị đẩy
    const dynamicLeanDeg =
      params.leanDeg + LEAN_BY_MOOD[mood] + pushIntensity * 5.5 - recoilIntensity * 7.5;
    ctx.rotate((dynamicLeanDeg * Math.PI) / 180);

    // Render shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 48, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    const shiftX = computeUpperBodyShiftX(mood, pushIntensity, recoilIntensity);

    // Render character according to type
    switch (params.type) {
      case 'girl':
        this.drawGirl(params, mood, shiftX);
        break;
      case 'boy':
        this.drawBoy(params, mood, shiftX);
        break;
      case 'cat':
        this.drawCat(params, mood, shiftX);
        break;
      case 'dog':
        this.drawDog(params, mood, shiftX);
        break;
      case 'red_fighter':
        this.drawRedFighter(params, mood, shiftX);
        break;
      case 'blue_fighter':
        this.drawBlueFighter(params, mood, shiftX);
        break;
      default:
        if (params.side === 'LEFT') {
          this.drawGirl(params, mood, shiftX);
        } else {
          this.drawBoy(params, mood, shiftX);
        }
        break;
    }

    // Comic forehead sweat droplets when losing / pushed back
    if (mood === 'LOSING') {
      this.drawSweatDroplets(ctx, time, shiftX);
    }

    // Soft eye sparkle only on big power surges or winning (keeps cute round eyes unobstructed)
    if (mood !== 'LOSING' && (mood === 'WINNING' || pushIntensity > 0.45 || auraRemaining > 0)) {
      this.drawEyeGlint(
        ctx,
        params.secondaryColor,
        time,
        shiftX,
        Math.min(0.65, 0.3 + pushIntensity * 0.4)
      );
    }

    // Hand muzzle charge flare (vibrates strongly with pushIntensity)
    if (mood === 'WINNING' || pushIntensity > 0.15 || params.screenShake > 0.25) {
      this.drawMuzzleAura(
        ctx,
        params.primaryColor,
        params.secondaryColor,
        time,
        Math.min(1.4, 0.4 + pushIntensity + params.screenShake * 0.4)
      );
    }

    ctx.restore();
  }

  // 1. ANIME CHIBI GIRL (GIRL - Twin Pigtails, Sporty Crop Hoodie, Sneaker Boots)
  private drawGirl(
    params: RenderFighterParams,
    mood: BattleMood,
    shiftX: number
  ): void {
    const { ctx, time, primaryColor, secondaryColor, pushIntensity, recoilIntensity } = params;
    const bob = Math.sin(time * 8) * 3;
    const wind = computeWindStrength(mood, pushIntensity, recoilIntensity);
    const waveBack = Math.cos(time * 16 + 0.6) * (0.1 + wind * 0.09);
    const waveFront = Math.sin(time * 14) * (0.12 + wind * 0.11);

    // A. Martial Stance Legs (Front bent, back rooted; hips track shiftX so waist never splits)
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1e1b4b';

    const hipY = -48 + bob;
    const kneeY = -18 + bob * 0.45;
    const innerKneeY = -20 + bob * 0.45;

    ctx.beginPath();
    ctx.moveTo(-10 + shiftX, hipY);
    ctx.lineTo(-38, -5);
    ctx.lineTo(-24, 0);
    ctx.lineTo(-2 + shiftX, hipY + 5);
    ctx.closePath();
    ctx.fillStyle = primaryColor;
    ctx.fill();
    ctx.fillStyle = GIRL_BACK_LEG_SHADE;
    ctx.fill();
    this.drawJoggerDetails(ctx, -9 + shiftX, hipY + 2, -34, -7, -37, -7, -25, -2);
    ctx.beginPath();
    ctx.moveTo(-10 + shiftX, hipY);
    ctx.lineTo(-38, -5);
    ctx.lineTo(-24, 0);
    ctx.lineTo(-2 + shiftX, hipY + 5);
    ctx.closePath();
    ctx.stroke();

    // Back sneaker (pinned to ground)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(-46, -3, 26, 11, 4);
    ctx.fill();
    ctx.stroke();

    // Front leg (bent forward left; knee flexes slightly while foot stays pinned)
    ctx.beginPath();
    ctx.moveTo(2 + shiftX, hipY);
    ctx.lineTo(24 + shiftX * 0.35, kneeY);
    ctx.lineTo(24, 0);
    ctx.lineTo(10, 0);
    ctx.lineTo(8 + shiftX * 0.35, innerKneeY);
    ctx.lineTo(-4 + shiftX, hipY + 4);
    ctx.closePath();
    ctx.fillStyle = primaryColor;
    ctx.fill();
    ctx.fillStyle = GIRL_FRONT_LEG_SHADE;
    ctx.fill();
    this.drawJoggerDetails(
      ctx,
      3 + shiftX,
      hipY + 4,
      20 + shiftX * 0.35,
      kneeY - 1,
      10,
      -4,
      24,
      -4
    );
    ctx.beginPath();
    ctx.moveTo(2 + shiftX, hipY);
    ctx.lineTo(24 + shiftX * 0.35, kneeY);
    ctx.lineTo(24, 0);
    ctx.lineTo(10, 0);
    ctx.lineTo(8 + shiftX * 0.35, innerKneeY);
    ctx.lineTo(-4 + shiftX, hipY + 4);
    ctx.closePath();
    ctx.stroke();

    // Front sneaker
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(8, -3, 26, 11, 4);
    ctx.fill();
    ctx.stroke();

    // B. Torso (Leaning forward/back dynamically with shiftX)
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.roundRect(-16 + shiftX, -92 + bob, 34, 48, 8);
    ctx.fill();
    ctx.stroke();

    // Crop top trim with team color
    ctx.fillStyle = primaryColor;
    ctx.fillRect(-16 + shiftX, -58 + bob, 34, 12);
    ctx.strokeRect(-16 + shiftX, -58 + bob, 34, 12);

    // Belt / Waistline
    ctx.fillStyle = '#fce7f3';
    ctx.fillRect(-12 + shiftX, -46 + bob, 26, 6);

    // C. Back Pigtail (Whipped backward away from beam)
    this.drawFlutteringPigtail(
      ctx,
      -15 + shiftX,
      -123 + bob,
      0.58 + wind * 0.24,
      waveBack,
      15,
      34,
      '#f59e0b'
    );

    // D. Head
    ctx.fillStyle = '#ffedd5'; // Anime skin tone
    ctx.beginPath();
    ctx.arc(2 + shiftX, -108 + bob, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    this.drawBeanFace(ctx, shiftX, bob, mood, pushIntensity, time);

    // E. Front Hair: soft scalloped bangs dipping over the forehead (tips stay ~3px above the eyes)
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1e1b4b';
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(2 + shiftX, -110 + bob, 22.5, Math.PI * 1.08, Math.PI * 1.94);
    ctx.quadraticCurveTo(22 + shiftX, -112.5 + bob, 19 + shiftX, -112 + bob);
    ctx.quadraticCurveTo(16 + shiftX, -114.5 + bob, 13.5 + shiftX, -117 + bob);
    ctx.quadraticCurveTo(11 + shiftX, -113.5 + bob, 7.5 + shiftX, -112.8 + bob);
    ctx.quadraticCurveTo(4 + shiftX, -115.5 + bob, 1.5 + shiftX, -118 + bob);
    ctx.quadraticCurveTo(-2.5 + shiftX, -114.5 + bob, -6 + shiftX, -113.8 + bob);
    ctx.quadraticCurveTo(-9 + shiftX, -116 + bob, -12 + shiftX, -117.5 + bob);
    ctx.quadraticCurveTo(-16 + shiftX, -117.5 + bob, -19.8 + shiftX, -115.6 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pink Hair Bow/Clip
    ctx.fillStyle = secondaryColor;
    ctx.beginPath();
    ctx.arc(-16 + shiftX, -125 + bob, 8, 0, Math.PI * 2);
    ctx.arc(16 + shiftX, -125 + bob, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // F. Front Pigtail (Fluttering backward against blast)
    this.drawFlutteringPigtail(
      ctx,
      -16 + shiftX,
      -121 + bob,
      0.42 + wind * 0.28,
      waveFront,
      16,
      36,
      '#fbbf24'
    );

    // G. Arms Extended Forward (Shoulder tracks shiftX; glove stays locked at x = GLOVE_CENTER_X)
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1e1b4b';
    ctx.fillStyle = '#1e1b4b';
    const armStartX = -2 + shiftX;
    ctx.beginPath();
    ctx.roundRect(armStartX, -84 + bob, GLOVE_CENTER_X - armStartX, 14, 7);
    ctx.fill();
    ctx.stroke();

    // Gloves / Hands
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.arc(GLOVE_CENTER_X, -77 + bob, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 2. ANIME CHIBI BOY (BOY - Spiky Green/Cyan Hair, Streetwear Bomber Jacket, Joggers)
  private drawBoy(
    params: RenderFighterParams,
    mood: BattleMood,
    shiftX: number
  ): void {
    const { ctx, time, primaryColor, secondaryColor, pushIntensity, recoilIntensity } = params;
    const bob = Math.sin(time * 8 + 1) * 3;
    const wind = computeWindStrength(mood, pushIntensity, recoilIntensity);
    const windBack = -3.5 - wind * 5.5;
    const spikeWave1 = windBack + Math.sin(time * 17) * (2.5 + wind * 2.8);
    const spikeWave2 = windBack + Math.sin(time * 20 + 1.2) * (3 + wind * 3.2);
    const spikeWave3 = windBack * 0.75 + Math.cos(time * 18 + 2.1) * (2.2 + wind * 2.6);

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0f172a';

    // A. Martial Stance Legs (hips track shiftX; feet pinned on ground)
    const hipY = -51 + bob;
    const kneeY = -18 + bob * 0.45;
    const innerKneeY = -20 + bob * 0.45;

    // Back leg
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(-10 + shiftX, hipY);
    ctx.lineTo(-38, -5);
    ctx.lineTo(-24, 0);
    ctx.lineTo(-2 + shiftX, hipY + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Back high-top sneaker
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.roundRect(-46, -4, 26, 12, 4);
    ctx.fill();
    ctx.stroke();

    // Front leg
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(2 + shiftX, hipY);
    ctx.lineTo(24 + shiftX * 0.35, kneeY);
    ctx.lineTo(24, 0);
    ctx.lineTo(10, 0);
    ctx.lineTo(8 + shiftX * 0.35, innerKneeY);
    ctx.lineTo(-4 + shiftX, hipY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Front high-top sneaker
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.roundRect(8, -4, 26, 12, 4);
    ctx.fill();
    ctx.stroke();

    // B. Torso (Bomber Jacket with cyan accents)
    ctx.fillStyle = '#065f46'; // Dark Emerald / Jacket body
    ctx.beginPath();
    ctx.roundRect(-16 + shiftX, -92 + bob, 34, 48, 8);
    ctx.fill();
    ctx.stroke();

    // Jacket Zipper & Collar trim
    ctx.fillStyle = secondaryColor;
    ctx.fillRect(shiftX, -92 + bob, 4, 48);

    // C. Head
    ctx.fillStyle = '#fed7aa'; // Skin tone
    ctx.beginPath();
    ctx.arc(2 + shiftX, -108 + bob, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    this.drawBeanFace(ctx, shiftX, bob, mood, pushIntensity, time);

    // D. Spiky Streetwear Hair (swept backward; short fringe spikes dip over the forehead)
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0f172a';
    ctx.fillStyle = '#10b981'; // Vivid green hair
    ctx.beginPath();
    ctx.moveTo(-18 + shiftX, -116 + bob);
    ctx.lineTo(-30 + shiftX + spikeWave1, -127 + bob - wind * 1.5);
    ctx.lineTo(-14 + shiftX + spikeWave1 * 0.25, -126 + bob);
    ctx.lineTo(-19 + shiftX + spikeWave2, -142 + bob - wind * 1.2);
    ctx.lineTo(shiftX + spikeWave2 * 0.2, -132 + bob);
    ctx.lineTo(8 + shiftX + spikeWave3, -145 + bob);
    ctx.lineTo(16 + shiftX, -130 + bob);
    ctx.lineTo(26 + shiftX, -120 + bob);
    ctx.lineTo(22 + shiftX, -115 + bob);
    ctx.lineTo(18 + shiftX, -111.8 + bob);
    ctx.lineTo(14 + shiftX, -116.5 + bob);
    ctx.lineTo(9 + shiftX, -112 + bob);
    ctx.lineTo(4 + shiftX, -117 + bob);
    ctx.lineTo(-3 + shiftX, -113.5 + bob);
    ctx.lineTo(-9 + shiftX, -117.5 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // E. Arms Extended Forward (Shoulder tracks shiftX; glove stays locked at GLOVE_CENTER_X)
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0f172a';
    ctx.fillStyle = '#065f46';
    const armStartX = -2 + shiftX;
    ctx.beginPath();
    ctx.roundRect(armStartX, -84 + bob, GLOVE_CENTER_X - armStartX, 15, 7);
    ctx.fill();
    ctx.stroke();

    // Gloves
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(GLOVE_CENTER_X, -76 + bob, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 3. CHONKY ORANGE CAT (CAT - Expressive, Ears, Whiskers, Tail, Cat Claws)
  private drawCat(
    params: RenderFighterParams,
    mood: BattleMood,
    shiftX: number
  ): void {
    const { ctx, time, primaryColor, pushIntensity, recoilIntensity } = params;
    const bob = Math.sin(time * 7) * 4;
    const wind = computeWindStrength(mood, pushIntensity, recoilIntensity);
    const tailWag = -wind * 6 + Math.sin(time * 12) * (14 + wind * 4);

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#431407';

    // A. Wavy Animated Cat Tail (attached to bobbing body, blown backward)
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.moveTo(-18 + shiftX, -45 + bob);
    ctx.quadraticCurveTo(-45 + shiftX + tailWag, -75 + bob, -30 + shiftX + tailWag, -110 + bob);
    ctx.quadraticCurveTo(-22 + shiftX + tailWag, -114 + bob, -18 + shiftX + tailWag, -105 + bob);
    ctx.quadraticCurveTo(-35 + shiftX + tailWag, -75 + bob, -12 + shiftX, -40 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // B. Chunky Martial Legs & Paws (thighs tucked behind body; paws pinned to ground)
    const catHipY = -36 + bob;
    ctx.fillStyle = primaryColor;
    // Back thigh
    ctx.beginPath();
    ctx.moveTo(-16 + shiftX, catHipY);
    ctx.lineTo(-32, -6);
    ctx.lineTo(-16, -6);
    ctx.lineTo(-4 + shiftX, catHipY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Front thigh
    ctx.beginPath();
    ctx.moveTo(4 + shiftX, catHipY);
    ctx.lineTo(22, -6);
    ctx.lineTo(6, -6);
    ctx.lineTo(-4 + shiftX, catHipY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Back paw
    ctx.beginPath();
    ctx.ellipse(-26, -6, 16, 9, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Front paw
    ctx.beginPath();
    ctx.ellipse(14, -6, 18, 10, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // C. Round Chonky Body (Ginger Cat)
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.ellipse(shiftX, -60 + bob, 32, 38, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cream Belly Patch
    ctx.fillStyle = '#ffedd5';
    ctx.beginPath();
    ctx.ellipse(6 + shiftX, -58 + bob, 18, 24, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Red Hero Belt
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(-22 + shiftX, -42 + bob, 44, 8, 3);
    ctx.fill();
    ctx.stroke();

    // D. Big Round Cat Head
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.arc(6 + shiftX, -105 + bob, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pointy Cat Ears
    ctx.beginPath();
    ctx.moveTo(-16 + shiftX, -122 + bob);
    ctx.lineTo(-24 + shiftX, -145 + bob);
    ctx.lineTo(-4 + shiftX, -128 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fda4af';
    ctx.beginPath();
    ctx.moveTo(-14 + shiftX, -123 + bob);
    ctx.lineTo(-20 + shiftX, -138 + bob);
    ctx.lineTo(-6 + shiftX, -127 + bob);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.moveTo(14 + shiftX, -126 + bob);
    ctx.lineTo(26 + shiftX, -146 + bob);
    ctx.lineTo(28 + shiftX, -120 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fda4af';
    ctx.beginPath();
    ctx.moveTo(16 + shiftX, -125 + bob);
    ctx.lineTo(23 + shiftX, -138 + bob);
    ctx.lineTo(24 + shiftX, -122 + bob);
    ctx.closePath();
    ctx.fill();

    // Cat Eyes (Wider & startled pupil when losing)
    ctx.fillStyle = mood === 'LOSING' ? '#ffffff' : '#fef08a';
    ctx.beginPath();
    ctx.ellipse(
      14 + shiftX,
      -107 + bob,
      mood === 'LOSING' ? 7 : 6,
      mood === 'LOSING' ? 9 : 8,
      0.1,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.stroke();
    // Slit pupil
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(
      15 + shiftX,
      -107 + bob,
      mood === 'LOSING' ? 2 : 2.5,
      mood === 'LOSING' ? 4.5 : 7,
      0.1,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Pink Triangle Nose
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.moveTo(22 + shiftX, -101 + bob);
    ctx.lineTo(26 + shiftX, -97 + bob);
    ctx.lineTo(18 + shiftX, -97 + bob);
    ctx.closePath();
    ctx.fill();

    // Cat Whiskers
    ctx.strokeStyle = '#431407';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24 + shiftX, -98 + bob);
    ctx.lineTo(44 + shiftX, -102 + bob);
    ctx.moveTo(24 + shiftX, -95 + bob);
    ctx.lineTo(42 + shiftX, -92 + bob);
    ctx.stroke();

    // E. Front Cat Paws Extended (Claws out; anchored near x = 48)
    ctx.lineWidth = 3;
    ctx.fillStyle = primaryColor;
    const armStartX = 8 + shiftX;
    ctx.beginPath();
    ctx.roundRect(armStartX, -82 + bob, 48 - armStartX, 16, 8);
    ctx.fill();
    ctx.stroke();

    // Paw Pads / Claws
    ctx.fillStyle = '#ffedd5';
    ctx.beginPath();
    ctx.arc(48, -74 + bob, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing Cat Claws (Energy Claws)
    ctx.fillStyle = '#fef08a';
    for (let c = 0; c < 3; c++) {
      ctx.beginPath();
      ctx.moveTo(56, -80 + c * 6 + bob);
      ctx.lineTo(66, -78 + c * 6 + bob);
      ctx.lineTo(56, -74 + c * 6 + bob);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 4. SHIBA INU / HUSKY DOG (DOG - Expressive Shiba Brows, Bandana, Tail, Woof Pose)
  private drawDog(
    params: RenderFighterParams,
    mood: BattleMood,
    shiftX: number
  ): void {
    const { ctx, time, primaryColor, pushIntensity, recoilIntensity } = params;
    const bob = Math.sin(time * 7 + 0.5) * 4;
    const wind = computeWindStrength(mood, pushIntensity, recoilIntensity);
    const tailWag = -wind * 4 + Math.cos(time * 13) * (12 + wind * 3);

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0f172a';

    // A. Curled Shiba Tail
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(-24 + shiftX + tailWag * 0.4, -65 + bob, 16, 0, Math.PI * 1.5);
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#f59e0b';
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0f172a';

    // B. Sturdy Legs (thighs tucked behind Shiba body; paws pinned to ground)
    const dogHipY = -36 + bob;
    ctx.fillStyle = '#f59e0b';
    // Back thigh
    ctx.beginPath();
    ctx.moveTo(-16 + shiftX, dogHipY);
    ctx.lineTo(-30, -6);
    ctx.lineTo(-14, -6);
    ctx.lineTo(-4 + shiftX, dogHipY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Front thigh
    ctx.beginPath();
    ctx.moveTo(4 + shiftX, dogHipY);
    ctx.lineTo(22, -6);
    ctx.lineTo(6, -6);
    ctx.lineTo(-4 + shiftX, dogHipY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Back leg
    ctx.beginPath();
    ctx.ellipse(-24, -6, 17, 10, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Front leg
    ctx.beginPath();
    ctx.ellipse(14, -6, 18, 10, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // C. Shiba Body
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.ellipse(shiftX, -60 + bob, 32, 36, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // White Chest Fur (Urajiro)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(8 + shiftX, -58 + bob, 18, 22, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Blue Ninja Bandana / Scarf
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.moveTo(-18 + shiftX, -80 + bob);
    ctx.lineTo(22 + shiftX, -80 + bob);
    ctx.lineTo(14 + shiftX, -65 + bob);
    ctx.lineTo(-24 + shiftX - wind * 3, -68 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // D. Shiba Head
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(6 + shiftX, -105 + bob, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // White Muzzle (Cheeks)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(14 + shiftX, -100 + bob, 14, 0, Math.PI * 2);
    ctx.fill();

    // Shiba Ears
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(-14 + shiftX, -122 + bob);
    ctx.lineTo(-22 + shiftX, -145 + bob);
    ctx.lineTo(-2 + shiftX, -128 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12 + shiftX, -126 + bob);
    ctx.lineTo(24 + shiftX, -146 + bob);
    ctx.lineTo(26 + shiftX, -120 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Shiba Eyebrows (Two White Dots)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(4 + shiftX, -118 + bob, 4, 0, Math.PI * 2);
    ctx.arc(18 + shiftX, -117 + bob, 4, 0, Math.PI * 2);
    ctx.fill();

    // Dog Eyes (wide sclera if losing)
    if (mood === 'LOSING') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(12 + shiftX, -108 + bob, 6.5, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(12 + shiftX, -108 + bob, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(12 + shiftX, -108 + bob, 5, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(10 + shiftX, -110 + bob, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dog Nose & Tongue sticking out
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(26 + shiftX, -102 + bob, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.ellipse(28 + shiftX, -94 + bob, 4, 6, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // E. Front Paws Reaching Forward
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0f172a';
    ctx.fillStyle = '#f59e0b';
    const armStartX = 8 + shiftX;
    ctx.beginPath();
    ctx.roundRect(armStartX, -82 + bob, 50 - armStartX, 16, 8);
    ctx.fill();
    ctx.stroke();

    // White Paw Tip
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(50, -74 + bob, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 5. RED MARTIAL FIGHTER (RED - Headband fluttering, Muscular wrap, Fiery Dragon punch)
  private drawRedFighter(
    params: RenderFighterParams,
    mood: BattleMood,
    shiftX: number
  ): void {
    const { ctx, time, primaryColor, pushIntensity, recoilIntensity } = params;
    const bob = Math.sin(time * 8) * 3;
    const wind = computeWindStrength(mood, pushIntensity, recoilIntensity);
    const bandFlutter = -wind * 7 + Math.sin(time * 16) * (9 + wind * 4);
    const spikeFlutter = -wind * 4 + Math.cos(time * 18) * (3 + wind * 2.5);

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#450a0a';

    // Long Red Headband tails flying backwards
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.moveTo(-12 + shiftX, -114 + bob);
    ctx.quadraticCurveTo(
      -38 + shiftX + bandFlutter,
      -118 + bob,
      -55 + shiftX + bandFlutter,
      -100 + bob
    );
    ctx.lineTo(-58 + shiftX + bandFlutter, -108 + bob);
    ctx.quadraticCurveTo(-35 + shiftX + bandFlutter, -126 + bob, -10 + shiftX, -120 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Deep Horse / Dragon Battle Stance (hips track shiftX; feet pinned on ground)
    const hipY = -50 + bob;
    const kneeY = -18 + bob * 0.45;
    const innerKneeY = -20 + bob * 0.45;

    ctx.fillStyle = '#1c1917'; // Dark gi pants
    ctx.beginPath();
    ctx.moveTo(-8 + shiftX, hipY);
    ctx.lineTo(-42, -6);
    ctx.lineTo(-26, 0);
    ctx.lineTo(shiftX, hipY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(4 + shiftX, hipY);
    ctx.lineTo(26 + shiftX * 0.35, kneeY);
    ctx.lineTo(26, 0);
    ctx.lineTo(10, 0);
    ctx.lineTo(10 + shiftX * 0.35, innerKneeY);
    ctx.lineTo(-2 + shiftX, hipY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Torso (Muscular red martial gi)
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.roundRect(-16 + shiftX, -94 + bob, 36, 52, 8);
    ctx.fill();
    ctx.stroke();

    // Black Martial Arts Belt
    ctx.fillStyle = '#09090b';
    ctx.fillRect(-18 + shiftX, -50 + bob, 40, 8);
    ctx.strokeRect(-18 + shiftX, -50 + bob, 40, 8);

    // Head
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(2 + shiftX, -108 + bob, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    this.renderThemedFace(
      params,
      '#dc2626',
      '#7f1d1d',
      shiftX,
      bob,
      mood
    );

    // Red Headband wrapped around forehead
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#450a0a';
    ctx.fillStyle = primaryColor;
    ctx.fillRect(-18 + shiftX, -122 + bob, 40, 8);
    ctx.strokeRect(-18 + shiftX, -122 + bob, 40, 8);

    // Spiky Red Flame Hair blowing backward
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-16 + shiftX, -122 + bob);
    ctx.lineTo(-26 + shiftX + spikeFlutter, -138 + bob);
    ctx.lineTo(-10 + shiftX, -132 + bob);
    ctx.lineTo(-14 + shiftX + spikeFlutter, -148 + bob);
    ctx.lineTo(4 + shiftX, -135 + bob);
    ctx.lineTo(16 + shiftX + spikeFlutter * 0.6, -145 + bob);
    ctx.lineTo(22 + shiftX, -124 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    this.renderThemedEyebrow(ctx, '#450a0a', 3.2, shiftX, bob, mood);

    // Arms in Tiger Strike / Kamehameha thrust
    ctx.fillStyle = '#fed7aa';
    const armStartX = -2 + shiftX;
    ctx.beginPath();
    ctx.roundRect(armStartX, -84 + bob, GLOVE_CENTER_X - armStartX, 16, 8);
    ctx.fill();
    ctx.stroke();

    // Boxing Handwraps (Red)
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.arc(GLOVE_CENTER_X, -76 + bob, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 6. BLUE LIGHTNING / FROST WARRIOR (BLUE - Electric Spikes, Cape, Lightning Orb)
  private drawBlueFighter(
    params: RenderFighterParams,
    mood: BattleMood,
    shiftX: number
  ): void {
    const { ctx, time, primaryColor, pushIntensity, recoilIntensity } = params;
    const bob = Math.sin(time * 8 + 0.8) * 3;
    const wind = computeWindStrength(mood, pushIntensity, recoilIntensity);
    const capeFlutter = -wind * 6 + Math.cos(time * 15) * (10 + wind * 4);
    const spikeFlutter = -wind * 4 + Math.sin(time * 18) * (3 + wind * 2.5);

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#082f49';

    // Flowing Blue Cape
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.moveTo(-10 + shiftX, -84 + bob);
    ctx.quadraticCurveTo(-45 + shiftX + capeFlutter, -80, -60 + shiftX + capeFlutter, -20);
    ctx.lineTo(-46 + shiftX + capeFlutter, -16);
    ctx.quadraticCurveTo(-30 + shiftX + capeFlutter, -65, -8 + shiftX, -60 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Stance Legs (hips track shiftX; feet pinned on ground)
    const hipY = -50 + bob;
    const kneeY = -18 + bob * 0.45;
    const innerKneeY = -20 + bob * 0.45;

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(-8 + shiftX, hipY);
    ctx.lineTo(-38, -6);
    ctx.lineTo(-24, 0);
    ctx.lineTo(shiftX, hipY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(4 + shiftX, hipY);
    ctx.lineTo(24 + shiftX * 0.35, kneeY);
    ctx.lineTo(24, 0);
    ctx.lineTo(10, 0);
    ctx.lineTo(10 + shiftX * 0.35, innerKneeY);
    ctx.lineTo(-2 + shiftX, hipY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Torso (Cyan / Blue Frost Armor)
    ctx.fillStyle = '#0369a1';
    ctx.beginPath();
    ctx.roundRect(-16 + shiftX, -94 + bob, 36, 52, 8);
    ctx.fill();
    ctx.stroke();

    // Chest Crystal Emblem
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(2 + shiftX, -85 + bob);
    ctx.lineTo(9 + shiftX, -75 + bob);
    ctx.lineTo(2 + shiftX, -65 + bob);
    ctx.lineTo(-5 + shiftX, -75 + bob);
    ctx.closePath();
    ctx.fill();

    // Head
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(2 + shiftX, -108 + bob, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    this.renderThemedFace(
      params,
      '#00f2fe',
      '#991b1b',
      shiftX,
      bob,
      mood
    );

    // Electric Spiky Hair (Crystalline Blue blowing backward)
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#082f49';
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(-16 + shiftX, -116 + bob);
    ctx.lineTo(-30 + shiftX + spikeFlutter, -135 + bob);
    ctx.lineTo(-12 + shiftX, -128 + bob);
    ctx.lineTo(-18 + shiftX + spikeFlutter, -148 + bob);
    ctx.lineTo(2 + shiftX, -134 + bob);
    ctx.lineTo(14 + shiftX + spikeFlutter * 0.6, -148 + bob);
    ctx.lineTo(22 + shiftX, -120 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    this.renderThemedEyebrow(ctx, '#082f49', 3.2, shiftX, bob, mood);

    // Arms
    ctx.fillStyle = '#0369a1';
    const armStartX = -2 + shiftX;
    ctx.beginPath();
    ctx.roundRect(armStartX, -84 + bob, GLOVE_CENTER_X - armStartX, 16, 8);
    ctx.fill();
    ctx.stroke();

    // Glowing Hands
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(GLOVE_CENTER_X, -76 + bob, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  /** Draws comic forehead sweat droplets sliding down when pushed back / losing. */
  private drawSweatDroplets(ctx: CanvasRenderingContext2D, time: number, shiftX: number): void {
    const dropCycle = (time * 1.6) % 1;
    const primaryY = -124 + dropCycle * 8;
    const secondaryY = -114 + ((time * 1.6 + 0.5) % 1) * 7;

    ctx.save();
    ctx.fillStyle = SWEAT_FILL_COLOR;
    ctx.strokeStyle = SWEAT_STROKE_COLOR;
    ctx.lineWidth = 1.6;

    // Main prominent forehead droplet
    const mx = -9 + shiftX;
    ctx.beginPath();
    ctx.moveTo(mx, primaryY - 6);
    ctx.quadraticCurveTo(mx - 5, primaryY + 2, mx - 4, primaryY + 5);
    ctx.arc(mx, primaryY + 4, 4, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp highlight inside sweat drop
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mx - 1.2, primaryY + 3, 1.2, 0, Math.PI * 2);
    ctx.fill();

    // Smaller secondary temple droplet
    const sx = -16 + shiftX;
    ctx.fillStyle = SWEAT_FILL_COLOR;
    ctx.beginPath();
    ctx.moveTo(sx, secondaryY - 4);
    ctx.quadraticCurveTo(sx - 3.5, secondaryY + 1, sx - 2.8, secondaryY + 3.2);
    ctx.arc(sx, secondaryY + 2.8, 2.8, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Always-on Dragon Ball / Cyberpunk rising ki flame & electric aura enveloping the fighter.
   * Expands significantly when WINNING and scales smoothly with auraIntensity. Zero shadowBlur.
   */
  private drawContinuousBattleAura(
    ctx: CanvasRenderingContext2D,
    primaryColor: string,
    secondaryColor: string,
    time: number,
    intensity: number,
    mood: BattleMood
  ): void {
    const clamped = Math.max(0.2, Math.min(1.25, intensity));
    const moodScale = AURA_SCALE_BY_MOOD[mood];
    const flicker = Math.sin(time * 22) * 0.15 + 0.85;
    const baseHeight = (128 + clamped * 46) * moodScale;
    const baseWidth = (42 + clamped * 24) * moodScale;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Outer flickering flame envelope
    const winAlphaBoost = mood === 'WINNING' ? 0.12 : 0;
    ctx.globalAlpha = (0.2 + clamped * 0.28 + winAlphaBoost) * flicker;
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.moveTo(-baseWidth, 6);
    ctx.quadraticCurveTo(
      -baseWidth * 1.15,
      -baseHeight * 0.48,
      -baseWidth * 0.35 + Math.sin(time * 18) * 10,
      -baseHeight * 0.92
    );
    ctx.quadraticCurveTo(
      Math.cos(time * 24) * 12,
      -baseHeight * 1.12,
      baseWidth * 0.45 + Math.sin(time * 20 + 2) * 10,
      -baseHeight * 0.88
    );
    ctx.quadraticCurveTo(baseWidth * 1.15, -baseHeight * 0.45, baseWidth, 6);
    ctx.closePath();
    ctx.fill();

    // Inner bright secondary energy flames licking upward
    ctx.globalAlpha = (0.24 + clamped * 0.32 + winAlphaBoost) * flicker;
    ctx.fillStyle = secondaryColor;
    ctx.beginPath();
    ctx.moveTo(-baseWidth * 0.68, 4);
    ctx.quadraticCurveTo(
      -baseWidth * 0.72,
      -baseHeight * 0.44,
      Math.sin(time * 26 + 1) * 10,
      -baseHeight * 0.98
    );
    ctx.quadraticCurveTo(baseWidth * 0.72, -baseHeight * 0.42, baseWidth * 0.68, 4);
    ctx.closePath();
    ctx.fill();

    // Crisp electric aura sparks snapping around the silhouette when energized or winning
    if (clamped > 0.45 || mood === 'WINNING') {
      const sparkStep = Math.floor(time * 20);
      const sparkCount = mood === 'WINNING' ? 5 : 3;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = Math.min(0.95, (clamped - 0.25) * 1.1);
      for (let i = 0; i < sparkCount; i++) {
        const sx = Math.sin(sparkStep * 7 + i * 19) * (baseWidth * 0.85);
        const sy = -22 - ((sparkStep * 13 + i * 41) % Math.round(baseHeight * 0.75));
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + (i % 2 === 0 ? 10 : -10), sy - 14);
        ctx.lineTo(sx + (i % 2 === 0 ? -4 : 6), sy - 26);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  /**
   * Sharp anime eye light streak / lens glint when pushing strongly or winning.
   */
  private drawEyeGlint(
    ctx: CanvasRenderingContext2D,
    accentColor: string,
    time: number,
    shiftX: number,
    strength: number
  ): void {
    const eyeX = EYE_CENTER_X + 1.5 + shiftX;
    const eyeY = EYE_CENTER_Y + Math.sin(time * 8) * 3;
    const gleamLen = 18 + Math.sin(time * 24) * 6 + strength * 12;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    // Subtle horizontal anime power streak from eye (keeps 5-layer eye detail crisp)
    ctx.globalAlpha = 0.42 * strength;
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(eyeX - gleamLen * 0.5, eyeY);
    ctx.lineTo(eyeX + gleamLen, eyeY - 2);
    ctx.stroke();

    // Crisp white 4-point star glint
    ctx.globalAlpha = 0.85 * strength;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(eyeX - gleamLen * 0.4, eyeY);
    ctx.lineTo(eyeX + gleamLen * 0.8, eyeY - 2);
    ctx.moveTo(eyeX, eyeY - 9 * strength);
    ctx.lineTo(eyeX, eyeY + 9 * strength);
    ctx.stroke();

    ctx.restore();
  }

  // Hand Muzzle Charge Flare (vibrates & blooms with pushIntensity — zero shadowBlur)
  private drawMuzzleAura(
    ctx: CanvasRenderingContext2D,
    primaryColor: string,
    secondaryColor: string,
    time: number,
    power: number
  ): void {
    const jitterX = Math.sin(time * 72) * (power * 2.5);
    const jitterY = Math.cos(time * 66) * (power * 2.5);
    const pulse = Math.sin(time * 22) * 5;
    const radius = (15 + pulse) * (0.85 + power * 0.35);
    const hx = 47 + jitterX;
    const hy = -76 + jitterY;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = primaryColor;
    ctx.globalAlpha = 0.48;
    ctx.beginPath();
    ctx.arc(hx, hy, radius * 1.65, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = secondaryColor;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.arc(hx, hy, radius * 1.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.arc(hx, hy, radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Expanding Anime / Cyberpunk power-up aura beneath the fighter's feet when receiving a Gift (0.8s).
   * Uses 'lighter' additive layers with zero shadowBlur and zero per-frame allocations.
   */
  private drawGiftFootAura(
    ctx: CanvasRenderingContext2D,
    primaryColor: string,
    secondaryColor: string,
    time: number,
    lifeRatio: number
  ): void {
    const clamped = Math.max(0, Math.min(1, lifeRatio));
    const expand = 1 + (1 - clamped) * 0.45;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Ground outer aura disc
    ctx.globalAlpha = clamped * 0.48;
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.ellipse(0, 6, 68 * expand, 22 * expand, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Crisp glowing shock ring around feet
    ctx.globalAlpha = clamped * 0.85;
    ctx.strokeStyle = secondaryColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 6, 62 * expand, 19 * expand, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = clamped * 0.9;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 6, 46 * expand, 13 * expand, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 3. Rising anime ki energy streaks around the fighter
    const pillarCount = 5;
    for (let i = 0; i < pillarCount; i++) {
      const offsetX = (i - 2) * 22 + Math.sin(time * 20 + i * 3) * 4;
      const riseHeight = (65 + (i % 2) * 35) * clamped;
      const baseY = 4 - (1 - clamped) * 25;

      ctx.globalAlpha = clamped * 0.55;
      ctx.strokeStyle = i % 2 === 0 ? '#ffffff' : secondaryColor;
      ctx.lineWidth = i === 2 ? 5 : 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(offsetX, baseY);
      ctx.lineTo(offsetX, baseY - riseHeight);
      ctx.stroke();
    }

    ctx.restore();
  }
}

export const characterRenderer = new CharacterRenderer();
