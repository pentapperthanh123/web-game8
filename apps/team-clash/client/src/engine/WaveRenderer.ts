import type { TeamPresetConfig } from '../../../shared/types/clash';

const HEARTBEAT_CYCLE_SECONDS = 0.82;
const DANGER_VIGNETTE_EDGE_WIDTH = 185;

export class WaveRenderer {
  public renderWaves(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    /** Territory border X (same as the clash orb center). */
    clashX: number,
    time: number,
    preset: TeamPresetConfig,
    isDangerZone = false,
    _clashIntensity = 0,
    isFeverActive = false
  ): void {
    let speedMult = 1;
    if (isDangerZone) {
      speedMult = 1.65;
    } else if (isFeverActive) {
      speedMult = 1.4;
    }
    const waveTime = time * speedMult;

    ctx.save();

    // 1. Fill base backgrounds for Left and Right sides
    ctx.fillStyle = preset.leftTeam.primaryColor;
    ctx.fillRect(0, 0, clashX, height);

    ctx.fillStyle = preset.rightTeam.primaryColor;
    ctx.fillRect(clashX, 0, width - clashX, height);

    // 2. Render Left Flame Waves (Layer 1 - Darker Magenta Flame)
    ctx.fillStyle = '#6b003b';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let y = 0; y <= height; y += 40) {
      const wave =
        Math.sin(y * 0.02 + waveTime * 2.5) * 28 + Math.cos(y * 0.04 - waveTime * 1.8) * 16;
      const x = Math.min(clashX - 10, clashX * 0.6 + wave);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // 3. Render Left Flame Waves (Layer 2 - Hot Pink Flame Tongues)
    ctx.fillStyle = preset.leftTeam.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let y = 0; y <= height; y += 30) {
      const tongue =
        Math.sin(y * 0.035 - waveTime * 3.0) * 35 + Math.sin(y * 0.08 + waveTime * 2.0) * 15;
      const x = Math.min(clashX - 5, clashX * 0.85 + tongue);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // 4. Render Right Energy Waves (Layer 1 - Deep Blue Plasma)
    ctx.fillStyle = '#003366';
    ctx.beginPath();
    ctx.moveTo(width, 0);
    for (let y = 0; y <= height; y += 40) {
      const wave =
        Math.cos(y * 0.025 + waveTime * 2.2) * 25 + Math.sin(y * 0.05 - waveTime * 1.5) * 15;
      const x = Math.max(clashX + 10, width - (width - clashX) * 0.6 - wave);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // 5. Render Right Energy Waves (Layer 2 - Cyan Lightning Streaks)
    ctx.fillStyle = preset.rightTeam.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(width, 0);
    for (let y = 0; y <= height; y += 30) {
      const streak =
        Math.sin(y * 0.04 + waveTime * 3.2) * 32 + Math.cos(y * 0.07 - waveTime * 2.5) * 12;
      const x = Math.max(clashX + 5, width - (width - clashX) * 0.85 - streak);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // 6. Dividing Clash Border Line (original smooth wave; electrifies during Danger Zone)
    if (isDangerZone) {
      this.renderDangerBorderGlow(ctx, height, clashX, time);
    }

    const borderAmp = isDangerZone ? 12 : 6;
    const borderFreq = isDangerZone ? 20 : 8;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = isDangerZone ? 5 : 4;
    ctx.beginPath();
    for (let y = 0; y <= height; y += 20) {
      const jitter = Math.sin(y * 0.05 + time * borderFreq) * borderAmp;
      const x = clashX + jitter;
      if (y === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Warm orange/crimson pulsing Fever Time edge vignette (X2 Power).
   */
  public renderFeverVignette(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    time: number
  ): void {
    const pulse = (Math.sin(time * 7.5) + 1) * 0.5;
    const alpha = 0.16 + pulse * 0.18;
    const edgeW = 140;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;

    const leftGrad = ctx.createLinearGradient(0, 0, edgeW, 0);
    leftGrad.addColorStop(0, '#ff4500');
    leftGrad.addColorStop(0.55, 'rgba(255, 115, 0, 0.35)');
    leftGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, edgeW, height);

    const rightGrad = ctx.createLinearGradient(width, 0, width - edgeW, 0);
    rightGrad.addColorStop(0, '#ff4500');
    rightGrad.addColorStop(0.55, 'rgba(255, 115, 0, 0.35)');
    rightGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(width - edgeW, 0, edgeW, height);

    ctx.restore();
  }

  private renderDangerBorderGlow(
    ctx: CanvasRenderingContext2D,
    height: number,
    clashX: number,
    time: number
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255, 45, 95, 0.78)';
    ctx.lineWidth = 12;
    ctx.beginPath();
    for (let y = 0; y <= height; y += 20) {
      const jitter = Math.sin(y * 0.05 + time * 20) * 12;
      const x = clashX + jitter;
      if (y === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Warm orange/crimson pulsing Fever Time edge vignette (X2 Power).
   */
  public renderFeverVignette(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    time: number
  ): void {
    const pulse = (Math.sin(time * 7.5) + 1) * 0.5;
    const alpha = 0.16 + pulse * 0.18;
    const edgeW = 140;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;

    const leftGrad = ctx.createLinearGradient(0, 0, edgeW, 0);
    leftGrad.addColorStop(0, '#ff4500');
    leftGrad.addColorStop(0.55, 'rgba(255, 115, 0, 0.35)');
    leftGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, edgeW, height);

    const rightGrad = ctx.createLinearGradient(width, 0, width - edgeW, 0);
    rightGrad.addColorStop(0, '#ff4500');
    rightGrad.addColorStop(0.55, 'rgba(255, 115, 0, 0.35)');
    rightGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(width - edgeW, 0, edgeW, height);

    ctx.restore();
  }

  /**
   * Heartbeat-pulsing Danger Zone vignette on both sides (strongest on the losing team's edge).
   */
  public renderDangerVignette(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    clashPosition: number,
    time: number,
    preset: TeamPresetConfig
  ): void {
    const phase = (time % HEARTBEAT_CYCLE_SECONDS) / HEARTBEAT_CYCLE_SECONDS;
    let pulse = 0;
    if (phase < 0.18) {
      pulse = Math.sin((phase / 0.18) * Math.PI);
    } else if (phase >= 0.24 && phase < 0.42) {
      pulse = Math.sin(((phase - 0.24) / 0.18) * Math.PI) * 0.74;
    }

    const baseAlpha = 0.22 + pulse * 0.38;
    const isLeftLosing = clashPosition < 49;
    const isRightLosing = clashPosition > 51;

    ctx.save();

    const leftGrad = ctx.createLinearGradient(0, 0, DANGER_VIGNETTE_EDGE_WIDTH, 0);
    leftGrad.addColorStop(0, '#ff0033');
    leftGrad.addColorStop(0.45, preset.rightTeam.primaryColor);
    leftGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = isLeftLosing ? baseAlpha : baseAlpha * 0.42;
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, DANGER_VIGNETTE_EDGE_WIDTH, height);

    const rightGrad = ctx.createLinearGradient(width, 0, width - DANGER_VIGNETTE_EDGE_WIDTH, 0);
    rightGrad.addColorStop(0, '#ff0033');
    rightGrad.addColorStop(0.45, preset.leftTeam.primaryColor);
    rightGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = isRightLosing ? baseAlpha : baseAlpha * 0.42;
    ctx.fillStyle = rightGrad;
    ctx.fillRect(width - DANGER_VIGNETTE_EDGE_WIDTH, 0, DANGER_VIGNETTE_EDGE_WIDTH, height);

    ctx.globalAlpha = baseAlpha * 0.44;
    const topGrad = ctx.createLinearGradient(0, 0, 0, 96);
    topGrad.addColorStop(0, '#ff0033');
    topGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, width, 96);

    const bottomGrad = ctx.createLinearGradient(0, height, 0, height - 110);
    bottomGrad.addColorStop(0, '#ff0033');
    bottomGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = bottomGrad;
    ctx.fillRect(0, height - 110, width, 110);

    ctx.restore();
  }

  /**
   * Warm orange/crimson pulsing Fever Time edge vignette (X2 Power).
   */
  public renderFeverVignette(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    time: number
  ): void {
    const pulse = (Math.sin(time * 7.5) + 1) * 0.5;
    const alpha = 0.16 + pulse * 0.18;
    const edgeW = 140;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;

    const leftGrad = ctx.createLinearGradient(0, 0, edgeW, 0);
    leftGrad.addColorStop(0, '#ff4500');
    leftGrad.addColorStop(0.55, 'rgba(255, 115, 0, 0.35)');
    leftGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, edgeW, height);

    const rightGrad = ctx.createLinearGradient(width, 0, width - edgeW, 0);
    rightGrad.addColorStop(0, '#ff4500');
    rightGrad.addColorStop(0.55, 'rgba(255, 115, 0, 0.35)');
    rightGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(width - edgeW, 0, edgeW, height);

    ctx.restore();
  }
}
