import { VFX_CONFIG } from '../../../shared/constants/clashConfig';
import type { CharacterType, TeamPresetConfig } from '../../../shared/types/clash';

export interface RenderBeamsParams {
  ctx: CanvasRenderingContext2D;
  leftX: number;
  leftY: number;
  rightX: number;
  rightY: number;
  clashX: number;
  clashY: number;
  time: number;
  preset: TeamPresetConfig;
  /** Width multiplier per beam (1.0 normal, up to 1.85 during Ultimate Clash). */
  leftBeamScale: number;
  rightBeamScale: number;
  /** Push intensity (0..1.5) driving plasma undulation, ribbon speed & lightning density. */
  leftPushIntensity: number;
  rightPushIntensity: number;
  /** Multiplier for procedural beam lightning flicker rate (1.0 normal, 1.5 during Fever Time). */
  lightningFrequencyScale: number;
}

const BASE_BEAM_HALF_WIDTH = 15;
const BEAM_WAVE_SEGMENTS = 10;
const RIBBON_SEGMENTS = 16;
const LIGHTNING_SEGMENTS = 9;
const CORE_STAR_POINTS = 16;

export class BeamFxRenderer {
  // Pre-allocated scratch buffers for undulating plasma beam polygon (Zero GC)
  private readonly segX = new Float32Array(BEAM_WAVE_SEGMENTS + 1);
  private readonly segHalfW = new Float32Array(BEAM_WAVE_SEGMENTS + 1);

  public renderBeams(params: RenderBeamsParams): void {
    const {
      ctx,
      leftX,
      leftY,
      rightX,
      rightY,
      clashX,
      clashY,
      time,
      preset,
      leftBeamScale,
      rightBeamScale,
      leftPushIntensity,
      rightPushIntensity,
      lightningFrequencyScale,
    } = params;

    const leftCharType = preset.leftTeam.characterType || 'girl';
    const rightCharType = preset.rightTeam.characterType || 'boy';

    // 1. Left Team Pulsing Plasma Beam
    this.drawCharacterBeam(
      ctx,
      leftX,
      leftY,
      clashX,
      clashY,
      time,
      leftCharType,
      preset.leftTeam.primaryColor,
      preset.leftTeam.secondaryColor,
      1,
      leftBeamScale,
      leftPushIntensity,
      lightningFrequencyScale
    );

    // 2. Right Team Pulsing Plasma Beam
    this.drawCharacterBeam(
      ctx,
      rightX,
      rightY,
      clashX,
      clashY,
      time,
      rightCharType,
      preset.rightTeam.primaryColor,
      preset.rightTeam.secondaryColor,
      -1,
      rightBeamScale,
      rightPushIntensity,
      lightningFrequencyScale
    );
  }

  private drawCharacterBeam(
    ctx: CanvasRenderingContext2D,
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    time: number,
    charType: CharacterType,
    primaryColor: string,
    secondaryColor: string,
    direction: number, // 1 = Left -> Right, -1 = Right -> Left
    beamScale: number,
    pushIntensity: number,
    lightningFrequencyScale: number
  ): void {
    const dx = endX - startX;
    const dy = endY - startY;
    const length = Math.hypot(dx, dy);
    if (length < 10) return;

    // Precompute undulating plasma profile along beam axis (origin = hand, +/-X = toward orb)
    const waveSpeed = 18 + pushIntensity * 14;
    const baseHalf = BASE_BEAM_HALF_WIDTH * beamScale;
    const pulseAmp = (3.4 + pushIntensity * 3.8) * beamScale;

    for (let i = 0; i <= BEAM_WAVE_SEGMENTS; i++) {
      const t = i / BEAM_WAVE_SEGMENTS;
      this.segX[i] = direction * t * length;
      // Flared slightly near the Clash Core impact + travelling sine-wave plasma bulge
      const flare = 0.82 + t * 0.34;
      const surge = Math.sin(t * Math.PI * 3.2 - time * waveSpeed) * pulseAmp;
      const harmonic = Math.cos(t * Math.PI * 6.0 - time * (waveSpeed * 1.4)) * (pulseAmp * 0.35);
      this.segHalfW[i] = Math.max(5, baseHalf * flare + surge + harmonic);
    }

    ctx.save();
    ctx.translate(startX, startY);
    ctx.rotate(Math.atan2(dy, dx) - (direction === 1 ? 0 : Math.PI));

    // Layer 1: Wide additive outer plasma glow ('lighter', zero shadowBlur)
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.28 + Math.min(0.22, pushIntensity * 0.16);
    ctx.fillStyle = primaryColor;
    this.fillPlasmaRibbonPolygon(ctx, 1.9);

    ctx.globalAlpha = 0.42;
    ctx.fillStyle = secondaryColor;
    this.fillPlasmaRibbonPolygon(ctx, 1.38);

    // Layer 2: Solid primary team-color pulsing plasma stream
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.96;
    ctx.fillStyle = primaryColor;
    this.fillPlasmaRibbonPolygon(ctx, 1.0);

    // Layer 3: Blazing white pulsating inner core
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.96;
    ctx.fillStyle = '#ffffff';
    this.fillPlasmaRibbonPolygon(ctx, 0.44);

    // Layer 4: Twin Spiraling Energy Ribbons rushing from hands -> Clash Core
    this.drawSpiralingEnergyRibbons(
      ctx,
      length,
      time,
      direction,
      secondaryColor,
      beamScale,
      pushIntensity
    );

    // Layer 5: Crackling procedural electric arcs wrapping the beam
    this.drawBeamLightning(
      ctx,
      length,
      time,
      direction,
      secondaryColor,
      beamScale,
      pushIntensity,
      lightningFrequencyScale
    );

    // Layer 6: Character visual signature FX
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    this.drawSignatureFx(ctx, charType, length, time, direction, primaryColor, secondaryColor);

    ctx.restore();
  }

  /** Draws the precomputed undulating beam polygon scaled by widthFactor (Zero GC). */
  private fillPlasmaRibbonPolygon(ctx: CanvasRenderingContext2D, widthFactor: number): void {
    ctx.beginPath();
    ctx.moveTo(this.segX[0], -this.segHalfW[0] * widthFactor);
    for (let i = 1; i <= BEAM_WAVE_SEGMENTS; i++) {
      ctx.lineTo(this.segX[i], -this.segHalfW[i] * widthFactor);
    }
    for (let i = BEAM_WAVE_SEGMENTS; i >= 0; i--) {
      ctx.lineTo(this.segX[i], this.segHalfW[i] * widthFactor);
    }
    ctx.closePath();
    ctx.fill();
  }

  /**
   * Counter-phased Dragon Ball / Cyberpunk energy ribbons spiraling down the beam shaft.
   */
  private drawSpiralingEnergyRibbons(
    ctx: CanvasRenderingContext2D,
    length: number,
    time: number,
    dir: number,
    accentColor: string,
    beamScale: number,
    pushIntensity: number
  ): void {
    const ribbonSpeed = 16 + pushIntensity * 12;
    const maxRadius = (16 + pushIntensity * 7) * Math.min(1.55, beamScale);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Ribbon A (Team Secondary Color)
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 4.5 * Math.min(1.5, beamScale);
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    for (let i = 0; i <= RIBBON_SEGMENTS; i++) {
      const t = i / RIBBON_SEGMENTS;
      const px = dir * t * length;
      const envelope = 0.4 + Math.sin(t * Math.PI) * 0.75;
      const py = Math.sin(t * Math.PI * 4.5 - time * ribbonSpeed) * maxRadius * envelope;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Ribbon B (Opposite-phase bright white plasma thread)
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4 * Math.min(1.4, beamScale);
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    for (let i = 0; i <= RIBBON_SEGMENTS; i++) {
      const t = i / RIBBON_SEGMENTS;
      const px = dir * t * length;
      const envelope = 0.35 + Math.sin(t * Math.PI) * 0.7;
      const py = Math.sin(t * Math.PI * 4.5 - time * ribbonSpeed + Math.PI) * (maxRadius * 0.85) * envelope;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Procedural electric arcs wrapping around the beam shaft (Zero GC).
   */
  private drawBeamLightning(
    ctx: CanvasRenderingContext2D,
    length: number,
    time: number,
    dir: number,
    accentColor: string,
    beamScale: number,
    pushIntensity: number,
    lightningFrequencyScale: number
  ): void {
    const energy = Math.min(1.8, 0.3 + pushIntensity + (beamScale - 1) * 0.9);
    const flickerStep = Math.floor(time * (14 + energy * 18) * lightningFrequencyScale);
    const arcCount = energy > 0.65 ? 2 : 1;
    const baseAmplitude = (14 + energy * 15) * Math.min(1.5, beamScale);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';

    for (let arc = 0; arc < arcCount; arc++) {
      const seedOffset = flickerStep * 17 + arc * 31 + (dir === 1 ? 3 : 11);

      ctx.strokeStyle = arc === 0 ? accentColor : '#ffffff';
      ctx.lineWidth = arc === 0 ? 3.5 * Math.min(1.4, beamScale) : 2.0;
      ctx.globalAlpha = arc === 0 ? 0.82 : 0.95;
      ctx.beginPath();

      for (let i = 0; i <= LIGHTNING_SEGMENTS; i++) {
        const progress = i / LIGHTNING_SEGMENTS;
        const px = dir * progress * length;
        let py = 0;

        if (i > 0 && i < LIGHTNING_SEGMENTS) {
          const envelope = Math.sin(progress * Math.PI);
          const hash = Math.sin(seedOffset + i * 12.9898) * 43758.5453;
          const signedNoise = (hash - Math.floor(hash)) * 2 - 1;
          const alternate = i % 2 === 0 ? 1 : -1;
          py = (signedNoise * 0.65 + alternate * 0.55) * baseAmplitude * envelope;
        }

        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      if (arc === 0) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.92;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawSignatureFx(
    ctx: CanvasRenderingContext2D,
    charType: CharacterType,
    length: number,
    time: number,
    direction: number,
    primaryColor: string,
    secondaryColor: string
  ): void {
    switch (charType) {
      case 'girl':
        this.drawGirlBeamFx(ctx, 0, 0, length, time, direction, secondaryColor);
        break;
      case 'boy':
        this.drawBoyBeamFx(ctx, 0, 0, length, time, direction, primaryColor);
        break;
      case 'cat':
        this.drawCatBeamFx(ctx, 0, 0, length, time, direction);
        break;
      case 'dog':
        this.drawDogBeamFx(ctx, 0, 0, length, time, direction);
        break;
      case 'red_fighter':
        this.drawRedFighterBeamFx(ctx, 0, 0, length, time, direction);
        break;
      case 'blue_fighter':
        this.drawBlueFighterBeamFx(ctx, 0, 0, length, time, direction);
        break;
      default:
        break;
    }
  }

  private drawGirlBeamFx(
    ctx: CanvasRenderingContext2D,
    startX: number,
    startY: number,
    length: number,
    time: number,
    dir: number,
    accentColor: string
  ): void {
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const count = 4;
    for (let i = 0; i < count; i++) {
      const progress = (time * 0.9 + i / count) % 1.0;
      const px = startX + dir * progress * length;
      const py = startY + Math.sin(time * 10 + i * 2) * 14;

      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : accentColor;
      if (i % 2 === 0) {
        ctx.beginPath();
        ctx.arc(px, py, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillText('♥', px, py);
      }
    }
  }

  private drawBoyBeamFx(
    ctx: CanvasRenderingContext2D,
    startX: number,
    startY: number,
    length: number,
    time: number,
    dir: number,
    primaryColor: string
  ): void {
    ctx.fillStyle = primaryColor;
    for (let i = 0; i < 4; i++) {
      const prog = (time * 1.5 + i * 0.25) % 1.0;
      const sx = startX + dir * prog * length;
      const sy = startY + Math.cos(time * 14 + i * 2) * 14;
      ctx.fillRect(sx - 3, sy - 3, 6, 6);
    }
  }

  private drawCatBeamFx(
    ctx: CanvasRenderingContext2D,
    startX: number,
    startY: number,
    length: number,
    time: number,
    dir: number
  ): void {
    ctx.font = '17px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const count = 3;
    for (let i = 0; i < count; i++) {
      const progress = (time * 0.8 + i / count) % 1.0;
      const px = startX + dir * progress * length;
      const py = startY + Math.sin(time * 8 + i * 3) * 12;

      ctx.fillStyle = '#ffedd5';
      ctx.fillText('🐾', px, py);
    }
  }

  private drawDogBeamFx(
    ctx: CanvasRenderingContext2D,
    startX: number,
    startY: number,
    length: number,
    time: number,
    dir: number
  ): void {
    const ringCount = 3;
    for (let i = 0; i < ringCount; i++) {
      const prog = (time * 1.1 + i / ringCount) % 1.0;
      const rx = startX + dir * prog * length;
      const ringRadius = 10 + prog * 18;
      const alpha = (1 - prog) * 0.7;

      ctx.strokeStyle = `rgba(147, 197, 253, ${alpha})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(rx, startY, ringRadius * 0.55, ringRadius, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawRedFighterBeamFx(
    ctx: CanvasRenderingContext2D,
    startX: number,
    startY: number,
    length: number,
    time: number,
    dir: number
  ): void {
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#f97316';
    ctx.beginPath();
    const points = 14;
    for (let i = 0; i <= points; i++) {
      const prog = i / points;
      const px = startX + dir * prog * length;
      const wave = Math.sin(prog * Math.PI * 4 - time * 20) * 16 * (1 - prog * 0.25);
      const py = startY + wave;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  private drawBlueFighterBeamFx(
    ctx: CanvasRenderingContext2D,
    startX: number,
    startY: number,
    length: number,
    time: number,
    dir: number
  ): void {
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#38bdf8';
    ctx.beginPath();
    const steps = 8;
    for (let i = 0; i <= steps; i++) {
      const prog = i / steps;
      const px = startX + dir * prog * length;
      const noise = i > 0 && i < steps ? Math.sin(time * 32 + i * 7) * 14 : 0;
      const py = startY + noise;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  /**
   * Explosive Multi-Layer Clash Core:
   * 1. Additive plasma corona scaling with 1-second rolling push power
   * 2. Dual counter-rotating plasma containment rings (Left color CW vs Right color CCW)
   * 3. Trembling jagged white plasma star core (non-static!)
   * 4. 5 jagged radial zigzag lightning bolts lashing outward every frame
   */
  public renderClashOrb(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    time: number,
    isDangerZone: boolean,
    preset: TeamPresetConfig,
    shake: number,
    clashPosition: number,
    recentPushPower: number
  ): void {
    const isLeftAhead = clashPosition >= 50;
    const innerColor = isLeftAhead ? preset.leftTeam.primaryColor : preset.rightTeam.primaryColor;
    const outerColor = isLeftAhead ? preset.rightTeam.primaryColor : preset.leftTeam.primaryColor;

    const powerRatio = Math.min(1, recentPushPower / 26);
    const powerBonus = powerRatio * VFX_CONFIG.PUSH_POWER_MAX_ORB_BONUS_PX;
    const pulseSpeed = 18 + powerRatio * 12;
    const basePulse = Math.sin(time * pulseSpeed) * (6 + powerRatio * 5);
    const orbRadius = 35 + basePulse + shake * 14 + powerBonus;

    // Micro-tremor of core center so it visibly struggles under pressure
    const coreJitterX = Math.sin(time * 64) * (2.2 + powerRatio * 3.5);
    const coreJitterY = Math.cos(time * 58) * (2.2 + powerRatio * 3.5);
    const cx = x + coreJitterX;
    const cy = y + coreJitterY;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Wide Additive Plasma Corona
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, orbRadius * 2.55);
    grad.addColorStop(0, '#ffffff');
    if (isDangerZone) {
      grad.addColorStop(0.26, '#fde047');
      grad.addColorStop(0.54, '#ff0033');
      grad.addColorStop(0.78, innerColor);
    } else {
      grad.addColorStop(0.24, innerColor);
      grad.addColorStop(0.62, outerColor);
    }
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, orbRadius * 2.55, 0, Math.PI * 2);
    ctx.fill();

    // 2. Dual Counter-Rotating Plasma Rings (Left Team CW vs Right Team CCW)
    const ringSpin = 4.2 + powerRatio * 4.5;
    ctx.lineCap = 'round';

    // Ring A (Left Team color, clockwise)
    ctx.strokeStyle = preset.leftTeam.primaryColor;
    ctx.lineWidth = 4.5 + powerRatio * 3;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(cx, cy, orbRadius * 1.28, orbRadius * 0.72, time * ringSpin, 0, Math.PI * 1.45);
    ctx.stroke();

    // Ring B (Right Team color, counter-clockwise)
    ctx.strokeStyle = preset.rightTeam.primaryColor;
    ctx.lineWidth = 4.5 + powerRatio * 3;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(cx, cy, orbRadius * 1.24, orbRadius * 0.76, -time * ringSpin * 1.15, 0.4, Math.PI * 1.85);
    ctx.stroke();

    // Ring C (Hot white high-speed gyro ring)
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.ellipse(cx, cy, orbRadius * 0.95, orbRadius * 0.56, time * ringSpin * 1.6, 0, Math.PI * 2);
    ctx.stroke();

    // 3. Trembling Jagged Blazing-White Plasma Star Core (not a static circle)
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < CORE_STAR_POINTS; i++) {
      const angle = (i / CORE_STAR_POINTS) * Math.PI * 2 + time * 9;
      const isSpike = i % 2 === 0;
      const wobble = Math.sin(time * 36 + i * 5) * (isSpike ? 6 : 2.5);
      const r = orbRadius * (isSpike ? 0.78 : 0.48) + wobble;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // 4. 5 Jagged Zigzag Lightning Arcs lashing outward from the core
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    const boltCount = powerRatio > 0.45 || isDangerZone ? 6 : 5;
    const flickerSeed = Math.floor(time * 24);

    for (let b = 0; b < boltCount; b++) {
      const baseAngle = (b * Math.PI * 2) / boltCount + time * 5.2 + Math.sin(flickerSeed + b * 7) * 0.35;
      const boltLen = orbRadius * (1.55 + powerRatio * 0.5) + (b % 2 === 0 ? 18 : 6);
      const cos = Math.cos(baseAngle);
      const sin = Math.sin(baseAngle);
      const perpX = -sin;
      const perpY = cos;

      const p1x = cx + cos * (boltLen * 0.35) + perpX * (Math.sin(flickerSeed * 11 + b * 3) * 14);
      const p1y = cy + sin * (boltLen * 0.35) + perpY * (Math.sin(flickerSeed * 11 + b * 3) * 14);
      const p2x = cx + cos * (boltLen * 0.7) + perpX * (Math.cos(flickerSeed * 17 + b * 5) * 18);
      const p2y = cy + sin * (boltLen * 0.7) + perpY * (Math.cos(flickerSeed * 17 + b * 5) * 18);
      const ex = cx + cos * boltLen;
      const ey = cy + sin * boltLen;

      // Colored outer bolt
      ctx.strokeStyle = b % 2 === 0 ? preset.leftTeam.secondaryColor : preset.rightTeam.secondaryColor;
      ctx.lineWidth = 4.2;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(p1x, p1y);
      ctx.lineTo(p2x, p2y);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // White inner crackle
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = 0.98;
      ctx.stroke();
    }

    ctx.restore();
  }
}
