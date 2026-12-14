import { DRINK_BAR_PALETTE, SHAKER_MACHINE_MOTION, SHOP_PLAQUE_TITLE } from '@shared/config';
import { CHOCO_SAUCE_INGREDIENT, type SyrupIngredientSpec } from '@shared/ingredients';
import { DEFAULT_DRINK_BAR_THEME_ID, getDrinkBarTheme, type DrinkBarThemeConfig, type ThemeSurfaceCapVariant } from '@shared/themes';
import { TOPPING_SWATCH } from '@shared/toppings';
import type { FruitGarnishType, Language, ToppingId } from '@shared/types';
import { drawChibiFruitPiece, drawMatchaCanister, drawRealisticBobaShaker } from '../brewEffects';
import { drawThemeCounterFront, drawThemePlaqueFrame, drawThemeShelfAccent, drawThemeSurfaceCap } from '../themeDecorRegistry';
import { drawShakerSpeedLines } from '../toolFx';
import {
  COUNTER_END_Y,
  COUNTER_GUIDE_RAIL_OFFSET_Y,
  COUNTER_SURFACE_HEIGHT,
  COUNTER_TOP_Y,
  ESPRESSO_MACHINE_H,
  ESPRESSO_MACHINE_W,
  ESPRESSO_MACHINE_X,
  OUTLINE_MEDIUM,
  OUTLINE_THICK,
  resolveShakerMachinePhase,
  roundedRectPath,
  SHAKER_OPEN_CLAMP_Y,
  TEA_URN_LAYOUT,
  WIDTH,
} from './sceneConstants';
import { drawCounterEspressoMachine } from './sceneEspressoAndNeko';
import { drawCounterBrownSugarBottle, drawCounterJuicerMachine } from './sceneJuicerAndFridge';
export function drawUpperShelfDecor(
  ctx: CanvasRenderingContext2D,
  x: number,
  shelfY: number,
  isTakingCacao: boolean,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  ctx.save();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // 1. Mini potted plant on left end (falls back to default pastel pot when slot is 'none')
  if (!drawThemeShelfAccent(ctx, theme.slots.shelfAccent, x, shelfY)) {
    roundedRectPath(ctx, x, shelfY - 22, 22, 22, 5);
    ctx.fillStyle = '#F4A6BE';
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#8BC478';
    ctx.beginPath();
    ctx.ellipse(x + 5, shelfY - 27, 6.5, 4.2, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x + 17, shelfY - 27, 6.5, 4.2, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x + 11, shelfY - 32, 5, 6.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#A7D397';
    ctx.fill();
    ctx.stroke();
  }

  // 1b. "CACAO" chocolate-brown canister beside plant (hides while barista lifts it!)
  const cacaoX = 266;
  if (!isTakingCacao) {
    roundedRectPath(ctx, cacaoX, shelfY - 28, 28, 28, 6);
    ctx.fillStyle = '#7B462B';
    ctx.fill();
    ctx.stroke();

    roundedRectPath(ctx, cacaoX + 3, shelfY - 19, 22, 11, 2.5);
    ctx.fillStyle = '#F3DFCE';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.font = '900 5.4px "Fredoka", "Nunito", sans-serif';
    ctx.fillStyle = '#4E2918';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CACAO', cacaoX + 14, shelfY - 13.5);

    ctx.lineWidth = 2.1;
    roundedRectPath(ctx, cacaoX + 2, shelfY - 33, 24, 6, 3);
    ctx.fillStyle = '#D99B66';
    ctx.fill();
    ctx.stroke();
  } else {
    roundedRectPath(ctx, cacaoX + 2, shelfY - 4, 24, 4, 2);
    ctx.fillStyle = 'rgba(133, 94, 104, 0.22)';
    ctx.fill();
  }

  // 2. Cute pastel wooden café plaque in center (falls back to clean wood plaque when slot is 'none')
  const signX = 304;
  if (!drawThemePlaqueFrame(ctx, theme.slots.plaqueFrame, signX, shelfY - 30, 112, 28, theme.palette.plaqueInnerBg)) {
    roundedRectPath(ctx, signX, shelfY - 30, 112, 28, 8);
    ctx.fillStyle = '#FFFDF9';
    ctx.fill();
    ctx.stroke();
    roundedRectPath(ctx, signX + 4, shelfY - 26, 104, 20, 5);
    ctx.fillStyle = theme.palette.plaqueInnerBg;
    ctx.fill();
  }

  ctx.font = '900 10px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = theme.palette.plaqueText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(SHOP_PLAQUE_TITLE, signX + 56, shelfY - 15.5);

  // 3. Coffee beans glass canister on right
  const beanX = 434;
  roundedRectPath(ctx, beanX, shelfY - 32, 28, 32, 6);
  ctx.fillStyle = 'rgba(255, 253, 249, 0.9)';
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, beanX + 3, shelfY - 18, 22, 16, 3.5);
  ctx.fillStyle = '#6F4732';
  ctx.fill();
  roundedRectPath(ctx, beanX + 4, shelfY - 37, 20, 6, 3);
  ctx.fillStyle = '#D99B66';
  ctx.fill();
  ctx.stroke();

  // 4. Chocolate sauce squeeze bottle on far right (shelf decoration)
  drawChocoSauceBottle(ctx, 481, shelfY);

  ctx.restore();
}

function drawChocoSauceBottle(ctx: CanvasRenderingContext2D, cx: number, baseY: number): void {
  ctx.save();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  // Nozzle cap
  ctx.beginPath();
  ctx.moveTo(cx - 4.5, baseY - 26);
  ctx.lineTo(cx + 4.5, baseY - 26);
  ctx.lineTo(cx + 1.2, baseY - 35);
  ctx.lineTo(cx - 1.2, baseY - 35);
  ctx.closePath();
  ctx.fillStyle = CHOCO_SAUCE_INGREDIENT.capColor;
  ctx.fill();
  ctx.stroke();
  // Soft squeeze body
  roundedRectPath(ctx, cx - 8, baseY - 27, 16, 27, 6);
  ctx.fillStyle = CHOCO_SAUCE_INGREDIENT.bodyColor;
  ctx.fill();
  ctx.stroke();
  // Label: cream oval with a chocolate drip
  ctx.beginPath();
  ctx.ellipse(cx, baseY - 13, 5.5, 6.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF1DC';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 3, baseY - 16);
  ctx.quadraticCurveTo(cx, baseY - 18, cx + 3, baseY - 16);
  ctx.lineTo(cx + 3, baseY - 14);
  ctx.quadraticCurveTo(cx + 1.5, baseY - 12, cx + 0.5, baseY - 14);
  ctx.quadraticCurveTo(cx - 0.8, baseY - 10, cx - 1.8, baseY - 13.5);
  ctx.quadraticCurveTo(cx - 3, baseY - 12.5, cx - 3, baseY - 14);
  ctx.closePath();
  ctx.fillStyle = CHOCO_SAUCE_INGREDIENT.bodyColor;
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(cx - 5.5, baseY - 24, 2, 8);
  ctx.restore();
}

export function drawShelfMatchaTin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number
): void {
  drawMatchaCanister(ctx, x + 18, y + 25, false);
}

export function drawSoftArchSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  alpha: number,
  fill: string
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * 0.18, cy - r * 0.18, cx + r, cy);
  ctx.quadraticCurveTo(cx + r * 0.18, cy + r * 0.18, cx, cy + r);
  ctx.quadraticCurveTo(cx - r * 0.18, cy + r * 0.18, cx - r, cy);
  ctx.quadraticCurveTo(cx - r * 0.18, cy - r * 0.18, cx, cy - r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawBackEquipmentShelf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  roundedRectPath(ctx, x + 6, y + 8, w - 12, 9, 4.5);
  ctx.fillStyle = 'rgba(181, 115, 120, 0.16)';
  ctx.fill();

  ctx.fillStyle = theme.palette.shelfBracket;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2;
  roundedRectPath(ctx, x + 22, y + 10, 11, 11, 4);
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, x + w - 33, y + 10, 11, 11, 4);
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, x, y, w, 13, 6.5);
  ctx.fillStyle = theme.palette.shelfBg;
  ctx.fill();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.stroke();

  roundedRectPath(ctx, x + 7, y + 2.4, w - 14, 3, 1.5);
  ctx.fillStyle = theme.palette.shelfHighlight;
  ctx.fill();
}

export function drawStainlessTeaUrn(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  labelLines: readonly [string, string],
  isDispensing: boolean,
  streamColor: string
): void {
  const w = TEA_URN_LAYOUT.WIDTH;
  const h = TEA_URN_LAYOUT.HEIGHT;
  const cx = x + w * 0.5;

  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Black insulated base stand
  roundedRectPath(ctx, x + 4, y + h - 7, w - 8, 9, 3);
  ctx.fillStyle = '#4B3630';
  ctx.fill();
  ctx.stroke();

  // Brushed stainless cylinder body
  const bodyGrad = ctx.createLinearGradient(x, y, x + w, y);
  bodyGrad.addColorStop(0, '#CBD3DC');
  bodyGrad.addColorStop(0.28, '#F6F8FA');
  bodyGrad.addColorStop(0.65, '#DCE3EA');
  bodyGrad.addColorStop(1, '#B8C2CC');
  roundedRectPath(ctx, x, y + 10, w, h - 16, 7);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.stroke();

  // Black domed top insulated lid
  roundedRectPath(ctx, x + 2.5, y + 3, w - 5, 10, 5);
  ctx.fillStyle = '#4B3630';
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, cx - 6, y, 12, 4.5, 2.2);
  ctx.fillStyle = '#6A5149';
  ctx.fill();
  ctx.stroke();

  // Crisp 2-line white tape label strip with color-coded accent bar
  roundedRectPath(ctx, x + 3, y + 18, w - 6, 19, 3);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.stroke();

  roundedRectPath(ctx, x + 5, y + 19.8, w - 10, 2.3, 1.1);
  ctx.fillStyle = streamColor;
  ctx.fill();

  ctx.font = '900 6.5px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = DRINK_BAR_PALETTE.TEXT_PRIMARY;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labelLines[0], cx, y + 26.2);
  ctx.fillText(labelLines[1], cx, y + 33);

  // Subtle vertical specular streak along left barrel edge
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fillRect(x + 3.5, y + 13, 2, 4);

  // Prominent black spigot housing & lever
  ctx.lineWidth = 2.0;
  roundedRectPath(ctx, cx - 5, y + 42, 10, 11, 2.8);
  ctx.fillStyle = '#3B2820';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, cx - 3, y + 51, 6, 8, 2);
  ctx.fillStyle = '#2B1B14';
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(cx, y + 44);
  ctx.rotate(isDispensing ? -0.35 : 0);
  roundedRectPath(ctx, -10, -3, 13.5, 5, 2.2);
  ctx.fillStyle = '#3B2820';
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (isDispensing) {
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(cx, y + 59);
    ctx.lineTo(cx, y + 84);
    ctx.stroke();

    ctx.strokeStyle = streamColor;
    ctx.lineWidth = 3.2;
    ctx.stroke();
  }

  ctx.restore();
}

/** Syrup bottle width at full scale; the bottle center sits on SYRUP_BOTTLE_POSITIONS[slot].x. */
export const SYRUP_BOTTLE_W = 20;
const SYRUP_ACTIVE_LIFT_PX = 3;

/**
 * Syrup pump bottle with its own silhouette and a hand-drawn fruit label (no text, so no i18n needed).
 * `shelfY` is the shelf top; bottles stand on it.
 */
export function drawSyrupShelfBottle(
  ctx: CanvasRenderingContext2D,
  x: number,
  shelfY: number,
  spec: SyrupIngredientSpec,
  pressOffset: number,
  isActive: boolean,
  elapsedSec: number
): void {
  const w = SYRUP_BOTTLE_W;
  const cx = x + w * 0.5;
  const lift = isActive ? SYRUP_ACTIVE_LIFT_PX : 0;
  const baseY = shelfY - lift;
  // Silhouette: body height + corner radius per shape
  const bodyH = spec.shape === 'tall' ? 36 : spec.shape === 'square' ? 30 : 32;
  const bodyR = spec.shape === 'square' ? 3.5 : spec.shape === 'round' ? 9 : 6;
  const bodyTopY = baseY - bodyH;
  const neckH = spec.shape === 'tall' ? 5 : 7;

  ctx.save();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  if (isActive) {
    ctx.save();
    ctx.globalAlpha = 0.45 + Math.sin(elapsedSec * 6) * 0.2;
    ctx.fillStyle = DRINK_BAR_PALETTE.SIGNATURE_GLOW;
    ctx.beginPath();
    ctx.ellipse(cx, baseY - bodyH * 0.55, w * 0.95, bodyH * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Pump head + stem (pressed down while pumping)
  const stemTopY = bodyTopY - neckH;
  const headY = stemTopY - 12 + pressOffset;
  ctx.fillStyle = '#FFFDF9';
  ctx.fillRect(cx - 2, headY + 4, 4, stemTopY - headY - 4);
  ctx.strokeRect(cx - 2, headY + 4, 4, stemTopY - headY - 4);
  roundedRectPath(ctx, cx - 5, headY, 14, 5.5, 2.5);
  ctx.fill();
  ctx.stroke();

  // Neck collar
  roundedRectPath(ctx, cx - 5, stemTopY, 10, neckH + 2, 2);
  ctx.fillStyle = spec.syrupColor;
  ctx.fill();
  ctx.stroke();

  // Glass body + syrup level + curved meniscus highlight
  roundedRectPath(ctx, x, bodyTopY, w, bodyH, bodyR);
  ctx.fillStyle = spec.bodyColor;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const levelY = bodyTopY + bodyH * 0.42;
  ctx.fillStyle = spec.syrupColor;
  ctx.fillRect(x, levelY, w, bodyH);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(x, levelY, w, 1.8);
  ctx.restore();
  roundedRectPath(ctx, x, bodyTopY, w, bodyH, bodyR);
  ctx.stroke();

  // Cream label with fruit icon (slightly larger for mobile readability)
  const labelCy = bodyTopY + bodyH * 0.52;
  ctx.beginPath();
  ctx.arc(cx, labelCy, 6.8, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawSyrupFruitIcon(ctx, cx, labelCy, spec);

  // Crisp glass specular reflection
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.fillRect(x + 3.2, bodyTopY + 4, 2.2, Math.max(6, bodyH * 0.32));
  ctx.restore();
}

/** Chibi fruit drawn inside the round syrup label (label radius 6.2px). */
const SYRUP_LABEL_FRUIT_SCALE = 0.4;

function drawSyrupFruitIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spec: SyrupIngredientSpec
): void {
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  switch (spec.fruit) {
    case 'strawberry': {
      ctx.beginPath();
      ctx.moveTo(cx - 3.6, cy - 1.6);
      ctx.quadraticCurveTo(cx, cy - 3.2, cx + 3.6, cy - 1.6);
      ctx.quadraticCurveTo(cx + 2.6, cy + 2.8, cx, cy + 4);
      ctx.quadraticCurveTo(cx - 2.6, cy + 2.8, cx - 3.6, cy - 1.6);
      ctx.fillStyle = '#E04F6D';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7FB86B';
      ctx.fillRect(cx - 2.4, cy - 3.8, 4.8, 1.6);
      ctx.fillStyle = '#FFF1C2';
      ctx.fillRect(cx - 1.4, cy - 0.2, 0.9, 0.9);
      ctx.fillRect(cx + 0.8, cy + 1.2, 0.9, 0.9);
      break;
    }
    case 'peach': {
      ctx.beginPath();
      ctx.arc(cx, cy + 0.6, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = '#FFB38A';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx + 2, cy - 3.2, 2.2, 1.1, -0.5, 0, Math.PI * 2);
      ctx.fillStyle = '#7FB86B';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'lime': {
      ctx.beginPath();
      ctx.arc(cx, cy, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = '#9BD17E';
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#4E8A3A';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let i = 0; i < 3; i += 1) {
        const angle = (i / 3) * Math.PI;
        ctx.moveTo(cx - Math.cos(angle) * 2.8, cy - Math.sin(angle) * 2.8);
        ctx.lineTo(cx + Math.cos(angle) * 2.8, cy + Math.sin(angle) * 2.8);
      }
      ctx.stroke();
      break;
    }
    case 'taro': {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 0.4, 3.2, 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#B48BCB';
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#7A4F95';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(cx - 2.6, cy - 0.8);
      ctx.lineTo(cx + 2.6, cy - 0.8);
      ctx.moveTo(cx - 2.8, cy + 1.6);
      ctx.lineTo(cx + 2.8, cy + 1.6);
      ctx.stroke();
      break;
    }
    case 'blueberry': {
      ctx.fillStyle = '#5B6FD8';
      ctx.beginPath();
      ctx.arc(cx - 1.8, cy + 1, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 1.9, cy + 0.4, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy - 2.4, 2.1, 0, Math.PI * 2);
      ctx.fillStyle = '#3F4FB0';
      ctx.fill();
      ctx.stroke();
      break;
    }
    default: {
      // Fruits added later (guava, soursop, mint, mulberry, kiwi) reuse the shared chibi fruit art
      drawChibiFruitPiece(ctx, cx, cy, SYRUP_LABEL_FRUIT_SCALE, spec.fruit as FruitGarnishType);
      break;
    }
  }
  ctx.restore();
}

export function drawShelfOatsideCarton(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number
): void {
  const w = 26;
  const h = 44;
  const bodyY = y + 3;
  const bodyH = h - 3;
  const sideW = 7;

  ctx.save();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // White ribbed twist screw cap on top-right of carton
  roundedRectPath(ctx, x + w - 11, y - 2, 7.5, 5.5, 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.stroke();

  // Main tall crisp white Tetra Pak 1L OATSIDE carton body
  roundedRectPath(ctx, x, bodyY, w, bodyH, 2.5);
  ctx.fillStyle = '#FAFAFC';
  ctx.fill();
  ctx.stroke();

  // Left shaded 3D side panel + tiny comic art squares (matching photo)
  ctx.save();
  roundedRectPath(ctx, x, bodyY, w, bodyH, 2.5);
  ctx.clip();
  ctx.fillStyle = '#E4E8EE';
  ctx.fillRect(x, bodyY, sideW, bodyH);

  // Triangular top flap crease on side panel
  ctx.beginPath();
  ctx.moveTo(x, bodyY);
  ctx.lineTo(x + sideW, bodyY);
  ctx.lineTo(x + sideW * 0.5, bodyY + 7);
  ctx.closePath();
  ctx.fillStyle = '#D5DBE3';
  ctx.fill();

  // Miniature colorful comic panels on side panel
  const comicColors = ['#8ECAE6', '#A7D397', '#FFD166'];
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = comicColors[i];
    ctx.fillRect(x + 1.5, bodyY + 11 + i * 9, sideW - 3, 6.5);
  }
  ctx.restore();

  // Side-edge divider crease line
  ctx.beginPath();
  ctx.moveTo(x + sideW, bodyY + 1);
  ctx.lineTo(x + sideW, bodyY + bodyH - 1);
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.25)';
  ctx.stroke();

  // Outer crisp border
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  roundedRectPath(ctx, x, bodyY, w, bodyH, 2.5);
  ctx.stroke();

  // Tiny yellow Barista Blend diamond badge on right side
  const diaX = x + w - 4.2;
  const diaY = bodyY + 21;
  ctx.beginPath();
  ctx.moveTo(diaX, diaY - 2.6);
  ctx.lineTo(diaX + 2.6, diaY);
  ctx.lineTo(diaX, diaY + 2.6);
  ctx.lineTo(diaX - 2.6, diaY);
  ctx.closePath();
  ctx.fillStyle = '#F7C95B';
  ctx.fill();

  // Bold vertical "OATSIDE" black lettering on crisp white front panel
  ctx.save();
  ctx.translate(x + sideW + (w - sideW) * 0.45, bodyY + bodyH * 0.54);
  ctx.rotate(-Math.PI / 2);
  ctx.font = '900 6.2px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = '#241D1B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OATSIDE', 0, 0);
  ctx.restore();

  ctx.restore();
}

/** Shared coordinates for the two hanging pendant lamps so the lamp bodies and breathing halos stay aligned. */
export const PENDANT_LAMPS = {
  LEFT_X: 246,
  RIGHT_X: 474,
  ANCHOR_Y: 86,
  CORD_LEN: 46,
  DOME_HEIGHT: 19,
  BULB_OFFSET_Y: 6,
  BULB_CENTER_Y: 86 + 46 + 19 + 6,
} as const;

/** Extra amber halo the pendant lamps add once the sun goes down (scaled by the scene's lamp warmth). */
const PENDANT_WARM_GLOW = {
  RADIUS_SCALE: 1.2,
  ALPHA: 0.3,
} as const;

export function drawPendantLamp(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  cordLen: number,
  glowPulse: number,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID),
  lampLevel = 1,
  lampWarmth = 1
): void {
  const { palette } = theme;
  const lampX = anchorX;
  const domeTopY = anchorY + cordLen;
  const domeRadiusX = 22;
  const domeHeight = 19;
  const rimY = domeTopY + domeHeight;
  const bulbCenterY = rimY + 6;

  // Halo + light cone follow the window's time of day: soft in daylight, full and amber-warm after sunset
  const haloRadius = 74 * glowPulse;
  ctx.save();
  ctx.globalAlpha = lampLevel;
  const glow = ctx.createRadialGradient(lampX, bulbCenterY, 5, lampX, bulbCenterY, haloRadius);
  glow.addColorStop(0, palette.lampGlowInner);
  glow.addColorStop(0.45, palette.lampGlowMid);
  glow.addColorStop(1, palette.lampGlowOuter);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(lampX, bulbCenterY, haloRadius, 0, Math.PI * 2);
  ctx.fill();
  if (lampWarmth > 0.02) {
    const warmRadius = haloRadius * PENDANT_WARM_GLOW.RADIUS_SCALE;
    const warm = ctx.createRadialGradient(lampX, bulbCenterY, 4, lampX, bulbCenterY, warmRadius);
    warm.addColorStop(0, `rgba(255, 196, 112, ${(PENDANT_WARM_GLOW.ALPHA * lampWarmth).toFixed(3)})`);
    warm.addColorStop(1, 'rgba(255, 196, 112, 0)');
    ctx.fillStyle = warm;
    ctx.beginPath();
    ctx.arc(lampX, bulbCenterY, warmRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  const coneGrad = ctx.createLinearGradient(lampX, rimY + 2, lampX, rimY + 190);
  coneGrad.addColorStop(0, 'rgba(255, 245, 212, 0.12)');
  coneGrad.addColorStop(1, 'rgba(255, 245, 212, 0)');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(lampX - 16, rimY + 2);
  ctx.lineTo(lampX + 16, rimY + 2);
  ctx.lineTo(lampX + 74, rimY + 190);
  ctx.lineTo(lampX - 74, rimY + 190);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.beginPath();
  ctx.moveTo(lampX, anchorY);
  ctx.lineTo(lampX, domeTopY - 4);
  ctx.stroke();

  const bulbGrad = ctx.createRadialGradient(
    lampX - 2,
    bulbCenterY - 1,
    1.5,
    lampX,
    bulbCenterY,
    8.2
  );
  bulbGrad.addColorStop(0, '#FFFDF5');
  bulbGrad.addColorStop(0.65, '#FFF2B2');
  bulbGrad.addColorStop(1, '#FCD97D');
  ctx.beginPath();
  ctx.ellipse(lampX, bulbCenterY, 7.2, 7.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = bulbGrad;
  ctx.fill();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(lampX, rimY - 2, domeRadiusX, domeHeight, 0, Math.PI, 0, false);
  ctx.closePath();
  ctx.fillStyle = palette.lampShade;
  ctx.fill();
  if (palette.lampStripe) {
    // Festive candy-cane pastel stripes clipped inside the dome shade
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = palette.lampStripe;
    ctx.lineWidth = 4.5;
    for (let sx = -26; sx <= 26; sx += 12) {
      ctx.beginPath();
      ctx.moveTo(lampX + sx - 8, rimY + 2);
      ctx.lineTo(lampX + sx + 10, domeTopY - 4);
      ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(lampX, rimY - 2, domeRadiusX, domeHeight, 0, Math.PI, 0, false);
    ctx.closePath();
  }
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(
    lampX,
    rimY - 2,
    domeRadiusX - 5.5,
    domeHeight - 5,
    0,
    Math.PI * 1.12,
    Math.PI * 1.48,
    false
  );
  ctx.strokeStyle = 'rgba(255, 251, 253, 0.72)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  roundedRectPath(ctx, lampX - domeRadiusX - 0.5, rimY - 4.5, domeRadiusX * 2 + 1, 5.5, 2.75);
  ctx.fillStyle = palette.lampTrim;
  ctx.fill();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  roundedRectPath(ctx, lampX - 5.5, domeTopY - 5, 11, 6, 2.5);
  ctx.fillStyle = palette.lampTrim;
  ctx.fill();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

export function renderCounterStructure(
  ctx: CanvasRenderingContext2D,
  language: Language,
  ordersPaused = false,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  const { palette } = theme;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const bodyY = COUNTER_TOP_Y + COUNTER_SURFACE_HEIGHT;
  const bodyHeight = COUNTER_END_Y - bodyY;

  // 1. Main counter body
  ctx.fillStyle = palette.counterFront;
  ctx.fillRect(0, bodyY, WIDTH, bodyHeight);

  const downlight = ctx.createLinearGradient(0, bodyY, 0, bodyY + 76);
  downlight.addColorStop(0, 'rgba(255, 240, 245, 0.45)');
  downlight.addColorStop(1, 'rgba(255, 240, 245, 0)');
  ctx.fillStyle = downlight;
  ctx.fillRect(0, bodyY, WIDTH, 76);

  // Vertical fluted wood paneling
  const slatSpacing = 16;
  ctx.lineWidth = 1.4;
  for (let sx = 24; sx <= WIDTH - 24; sx += slatSpacing) {
    ctx.strokeStyle = 'rgba(59, 40, 32, 0.22)';
    ctx.beginPath();
    ctx.moveTo(sx, bodyY + 8);
    ctx.lineTo(sx, COUNTER_END_Y - 24);
    ctx.stroke();

    ctx.strokeStyle = palette.counterStripeLight;
    ctx.beginPath();
    ctx.moveTo(sx + 2.5, bodyY + 9);
    ctx.lineTo(sx + 2.5, COUNTER_END_Y - 25);
    ctx.stroke();
  }

  // Cute scalloped pastel trim rủ nhẹ beneath counter top ledge
  drawCounterScallopedTrim(ctx, bodyY, theme);

  // Horizontal trim rail + centered order plaque, kept high so front-row guests (y >= 746) never cover it
  const trimY = bodyY + COUNTER_GUIDE_RAIL_OFFSET_Y;
  roundedRectPath(ctx, 18, trimY, WIDTH - 36, 10, 4.5);
  ctx.fillStyle = palette.counterPanel;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(24, trimY + 2.5);
  ctx.lineTo(WIDTH - 24, trimY + 2.5);
  ctx.strokeStyle = 'rgba(255, 244, 248, 0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // The bulletin plaque is drawn live on top (drawCounterBulletin): its first line rotates

  // Bottom kickplate baseboard
  const kickY = COUNTER_END_Y - 18;
  ctx.fillStyle = palette.counterKickplate;
  ctx.fillRect(0, kickY, WIDTH, 18);
  ctx.beginPath();
  ctx.moveTo(0, kickY);
  ctx.lineTo(WIDTH, kickY);
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.stroke();

  // Counter front slot decorations (swags, garlands, banners)
  drawThemeCounterFront(ctx, theme.slots.counterFront, bodyY, trimY, kickY);

  ctx.fillStyle = 'rgba(59, 40, 32, 0.16)';
  ctx.fillRect(0, bodyY, WIDTH, 12);

  // 2. Wooden counter top surface
  ctx.fillStyle = palette.counterTop;
  ctx.fillRect(0, COUNTER_TOP_Y, WIDTH, COUNTER_SURFACE_HEIGHT);

  ctx.fillStyle = palette.counterHighlight;
  ctx.fillRect(0, COUNTER_TOP_Y + 2, WIDTH, 11);

  // Centered barista rubber mat beneath compact ~70% primary cup (x = 318..402)
  roundedRectPath(ctx, 318, COUNTER_TOP_Y + 7, 84, 20, 7.5);
  ctx.fillStyle = palette.counterMatTint;
  ctx.fill();
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Crisp #3B2820 counter edge lines
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_THICK;
  ctx.beginPath();
  ctx.moveTo(0, COUNTER_TOP_Y);
  ctx.lineTo(WIDTH, COUNTER_TOP_Y);
  ctx.moveTo(0, bodyY);
  ctx.lineTo(WIDTH, bodyY);
  ctx.moveTo(0, COUNTER_END_Y);
  ctx.lineTo(WIDTH, COUNTER_END_Y);
  ctx.stroke();

  drawCounterTissueBox(ctx, 446, COUNTER_TOP_Y + 16);
  ctx.restore();
}

export function renderRestingCounterProps(ctx: CanvasRenderingContext2D, surfaceCap: ThemeSurfaceCapVariant): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  drawDoubleShakerMachine(ctx, 12, COUNTER_TOP_Y + 14, false, false, 0, '#D89E68', false, 0);
  drawSugarJarAndButton(ctx, 108, COUNTER_TOP_Y + 16, false, 0);
  drawCounterBrownSugarBottle(ctx, 148, COUNTER_TOP_Y + 16, false);
  drawCounterToppingTray(ctx, COUNTER_TOP_Y + 16, null);
  drawCounterIceBin(ctx, 219, COUNTER_TOP_Y + 16, false);
  drawCounterJuicerMachine(
    ctx,
    268,
    COUNTER_TOP_Y + 16,
    null,
    null,
    0,
    false,
    false,
    false,
    false,
    0,
    false,
    false,
    0
  );
  drawCupAndLidStacks(ctx, 486, COUNTER_TOP_Y + 16, false, false);
  drawCounterEspressoMachine(ctx, ESPRESSO_MACHINE_X, COUNTER_TOP_Y + 16, false, 0, 0);
  drawThemeSurfaceCap(ctx, surfaceCap, ESPRESSO_MACHINE_X, COUNTER_TOP_Y + 16 - ESPRESSO_MACHINE_H, ESPRESSO_MACHINE_W, 8.5);
  drawFrotherStandAndPlant(ctx, 646, COUNTER_TOP_Y + 16, false);
  ctx.restore();
}

export function drawSugarJarAndButton(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  isPressing: boolean,
  elapsedSec: number
): void {
  const pressDepth = isPressing ? Math.abs(Math.sin(elapsedSec * 12)) * 4.5 : 0;
  const w = 36;
  const h = 40;
  const cx = x + w * 0.5;
  const bodyTopY = baseY - h;

  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // 1. Sleek 1-piece rounded glass sugar pump dispenser body (zero messy side pedestal!)
  roundedRectPath(ctx, x, bodyTopY, w, h, 8);
  ctx.fillStyle = 'rgba(255, 253, 249, 0.92)';
  ctx.fill();
  ctx.stroke();

  // Warm golden liquid sugar / syrup inside lower 68% of bottle
  roundedRectPath(ctx, x + 2.5, bodyTopY + 13, w - 5, h - 15.5, 5.5);
  ctx.fillStyle = '#FCE397';
  ctx.fill();

  // Subtle amber depth band at bottom
  roundedRectPath(ctx, x + 2.5, baseY - 12, w - 5, 9.5, 4);
  ctx.fillStyle = 'rgba(224, 168, 72, 0.35)';
  ctx.fill();

  // Vertical glass highlight streak
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillRect(x + 5, bodyTopY + 4, 3, h - 9);

  // Crisp centered "ĐƯỜNG" pastel label pill
  roundedRectPath(ctx, x + 3, bodyTopY + 15, w - 6, 11, 3.5);
  ctx.fillStyle = '#FFF9FA';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = '900 6px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = DRINK_BAR_PALETTE.TEXT_PRIMARY;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ĐƯỜNG', cx, bodyTopY + 20.8);

  // 2. Integrated metallic screw collar + centered press pump nozzle on top
  ctx.lineWidth = OUTLINE_MEDIUM;
  roundedRectPath(ctx, cx - 10, bodyTopY - 5, 20, 6.5, 3);
  ctx.fillStyle = '#E4E9EE';
  ctx.fill();
  ctx.stroke();

  // Pump stem
  const nozzleY = bodyTopY - 15 + pressDepth;
  ctx.fillStyle = '#FFFDF9';
  ctx.fillRect(cx - 2.4, nozzleY + 4, 4.8, 11 - pressDepth * 0.6);
  ctx.lineWidth = 2.0;
  ctx.strokeRect(cx - 2.4, nozzleY + 4, 4.8, 11 - pressDepth * 0.6);

  // Ergonomic press-pump head & side spout pointing slightly right
  roundedRectPath(ctx, cx - 6, nozzleY, 17, 5.8, 2.8);
  ctx.fillStyle = isPressing ? '#F7C95B' : '#F4A6BE';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Subtle golden syrup drop + pulse ring when pressing pump!
  if (isPressing) {
    const pulseR = 6 + ((elapsedSec * 20) % 8);
    const pulseAlpha = Math.max(0, 1 - (pulseR - 6) / 8) * 0.72;
    ctx.beginPath();
    ctx.arc(cx, nozzleY + 2, pulseR, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(247, 201, 91, ${pulseAlpha.toFixed(2)})`;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    const dropPhase = (elapsedSec * 5.2) % 1;
    const dropY = nozzleY + 7 + dropPhase * 15;
    ctx.fillStyle = '#F4B83E';
    ctx.beginPath();
    ctx.arc(cx + 10, dropY, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Two-tier stainless topping tray (replaces the old single boba jar):
 * back row = 3 round pearl bins (black / white / golden), front row = 2 jelly bins (pudding / coffee).
 */
const TOPPING_TRAY = {
  X: 165,
  W: 52,
  BACK_BIN_W: 15.5,
  BACK_BIN_H: 12,
  BACK_GAP: 2,
  FRONT_BIN_W: 24.5,
  FRONT_BIN_H: 15,
  FRONT_GAP: 3,
  BASE_H: 5,
} as const;
const TOPPING_TRAY_BACK: readonly ToppingId[] = ['boba_pearls', 'white_pearls', 'golden_pearls'];
const TOPPING_TRAY_FRONT: readonly ToppingId[] = ['pudding_jelly', 'coffee_jelly'];

interface TrayBin {
  x: number;
  topY: number;
  w: number;
  h: number;
}

function resolveTrayBin(id: ToppingId, baseY: number): TrayBin | null {
  const back = TOPPING_TRAY_BACK.indexOf(id);
  if (back >= 0) {
    return {
      x: TOPPING_TRAY.X + 0.75 + back * (TOPPING_TRAY.BACK_BIN_W + TOPPING_TRAY.BACK_GAP),
      topY: baseY - TOPPING_TRAY.BASE_H - 8 - TOPPING_TRAY.BACK_BIN_H,
      w: TOPPING_TRAY.BACK_BIN_W,
      h: TOPPING_TRAY.BACK_BIN_H,
    };
  }
  const front = TOPPING_TRAY_FRONT.indexOf(id);
  if (front >= 0) {
    return {
      x: TOPPING_TRAY.X + front * (TOPPING_TRAY.FRONT_BIN_W + TOPPING_TRAY.FRONT_GAP),
      topY: baseY - TOPPING_TRAY.BASE_H - TOPPING_TRAY.FRONT_BIN_H + 1,
      w: TOPPING_TRAY.FRONT_BIN_W,
      h: TOPPING_TRAY.FRONT_BIN_H,
    };
  }
  return null;
}

/** Stage point (bin center x, just above its contents) the barista scoops a topping from. */
export function resolveToppingTraySlot(id: ToppingId): { x: number; y: number } {
  const bin = resolveTrayBin(id, COUNTER_TOP_Y + 16);
  if (!bin) return { x: TOPPING_TRAY.X + TOPPING_TRAY.W * 0.5, y: COUNTER_TOP_Y - 14 };
  return { x: bin.x + bin.w * 0.5, y: bin.topY - 4 };
}

function drawTrayBinContents(ctx: CanvasRenderingContext2D, id: ToppingId, bin: TrayBin): void {
  const { fill, shade } = TOPPING_SWATCH[id];
  const cx = bin.x + bin.w * 0.5;
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  if (TOPPING_TRAY_BACK.includes(id)) {
    for (const [ox, oy] of [[-4, 1], [0.5, -0.5], [4.5, 1]] as const) {
      ctx.beginPath();
      ctx.arc(cx + ox, bin.topY + oy, 3, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + ox - 0.9, bin.topY + oy - 0.9, 0.9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fill();
    }
    return;
  }
  for (const [ox, oy, rot] of [[-7, 0.5, 0.15], [0, -1, -0.12], [7, 0.5, 0.2]] as const) {
    ctx.save();
    ctx.translate(cx + ox, bin.topY + oy);
    ctx.rotate(rot);
    roundedRectPath(ctx, -3, -3, 6, 6, 1.4);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = shade;
    ctx.fillRect(-2.2, 1.2, 4.4, 1);
    ctx.restore();
  }
}

function drawTrayBin(ctx: CanvasRenderingContext2D, id: ToppingId, bin: TrayBin, isActive: boolean): void {
  if (isActive) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = DRINK_BAR_PALETTE.SIGNATURE_GLOW;
    ctx.beginPath();
    ctx.ellipse(bin.x + bin.w * 0.5, bin.topY + bin.h * 0.3, bin.w * 0.85, bin.h, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  drawTrayBinContents(ctx, id, bin);
  roundedRectPath(ctx, bin.x, bin.topY, bin.w, bin.h, 3);
  const steel = ctx.createLinearGradient(bin.x, 0, bin.x + bin.w, 0);
  steel.addColorStop(0, '#F1F4F7');
  steel.addColorStop(1, '#CBD3DC');
  ctx.fillStyle = steel;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  // Color tab on the bin front + subtle top rim sheen so each compartment reads at a glance
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fillRect(bin.x + 2, bin.topY + 1.5, bin.w - 4, 1.5);
  roundedRectPath(ctx, bin.x + bin.w * 0.5 - 3.5, bin.topY + bin.h * 0.43, 7, 3.8, 1.2);
  ctx.fillStyle = TOPPING_SWATCH[id].fill;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawCounterToppingTray(ctx: CanvasRenderingContext2D, baseY: number, activeTopping: ToppingId | null): void {
  ctx.save();
  // Back row (raised behind), then front row, then the base plate
  for (const id of TOPPING_TRAY_BACK) {
    const bin = resolveTrayBin(id, baseY);
    if (bin) drawTrayBin(ctx, id, bin, id === activeTopping);
  }
  // Resting ladle in the black-pearl bin while nobody is scooping
  if (activeTopping === null) {
    const restBin = resolveTrayBin('boba_pearls', baseY);
    if (restBin) {
      ctx.save();
      ctx.translate(restBin.x + restBin.w * 0.7, restBin.topY - 3);
      ctx.rotate(0.42);
      roundedRectPath(ctx, -2.2, -10, 4.4, 12, 2);
      ctx.fillStyle = '#D99B66';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
      ctx.stroke();
      ctx.restore();
    }
  }
  for (const id of TOPPING_TRAY_FRONT) {
    const bin = resolveTrayBin(id, baseY);
    if (bin) drawTrayBin(ctx, id, bin, id === activeTopping);
  }
  roundedRectPath(ctx, TOPPING_TRAY.X - 1.5, baseY - TOPPING_TRAY.BASE_H, TOPPING_TRAY.W + 3, TOPPING_TRAY.BASE_H, 2.4);
  ctx.fillStyle = '#B8C2CC';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();
}

export function drawCounterIceBin(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  isScooping: boolean
): void {
  const w = 44;
  const h = 28;
  const topY = baseY - h;

  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Gleaming ice cubes peeking above insulated bin rim
  ctx.fillStyle = '#FFFFFF';
  roundedRectPath(ctx, x + 5, topY - 7, 9, 9, 2.2);
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, x + 16, topY - 9, 9, 9, 2.2);
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, x + 27, topY - 6, 9, 9, 2.2);
  ctx.fill();
  ctx.stroke();

  // Resting stainless ice scoop handle peeking out when barista isn't holding it
  if (!isScooping) {
    ctx.save();
    ctx.translate(x + 34, topY - 6);
    ctx.rotate(0.45);
    roundedRectPath(ctx, -2.5, -10, 5.5, 13, 2.2);
    ctx.fillStyle = '#CBD3DC';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.stroke();
    ctx.restore();
  }

  // Insulated pastel-ice-blue bin body with subtle frost gradient
  ctx.lineWidth = OUTLINE_MEDIUM;
  roundedRectPath(ctx, x, topY, w, h, 6);
  ctx.fillStyle = '#D9F1F7';
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(x + 3, topY + 6, 3.5, h - 10);
  ctx.stroke();

  // Subtle rim lip & crisp "ĐÁ VIÊN" badge
  roundedRectPath(ctx, x - 1.5, topY - 1, w + 3, 6.5, 3);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, x + 5, topY + 10.5, w - 10, 11.5, 3.5);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.font = '900 6.8px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = '#274C5B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ĐÁ VIÊN', x + w * 0.5, topY + 16.5);

  ctx.restore();
}

export function drawDoubleShakerMachine(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  isShaking: boolean,
  isShakerDetached: boolean,
  shakerFillRatio: number,
  shakerLiquidColor: string,
  isFastBoost: boolean,
  elapsedSec: number,
  isLidOff = false,
  shakerFoamColor?: string
): void {
  const w = 88;
  const h = 104;
  const topY = baseY - h;

  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  const metalGrad = ctx.createLinearGradient(x, topY, x + w, topY);
  metalGrad.addColorStop(0, '#D4DCE3');
  metalGrad.addColorStop(0.45, '#F3F6F9');
  metalGrad.addColorStop(1, '#C5CFD8');
  roundedRectPath(ctx, x, topY + 6, w, h - 6, 8);
  ctx.fillStyle = metalGrad;
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, x + 6, topY + 12, 24, 12, 3);
  ctx.fillStyle = '#3B2820';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 13, topY + 18, 3, 0, Math.PI * 2);
  ctx.fillStyle = isShaking ? '#7FD972' : '#F7C95B';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 23, topY + 18, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#F4A6BE';
  ctx.fill();

  const leftColX = x + 24;
  const rightColX = x + 64;
  ctx.fillStyle = '#B4C0CB';
  ctx.fillRect(leftColX - 3, topY + 12, 6, h - 22);
  ctx.strokeRect(leftColX - 3, topY + 12, 6, h - 22);
  ctx.fillRect(rightColX - 3, topY + 12, 6, h - 22);
  ctx.strokeRect(rightColX - 3, topY + 12, 6, h - 22);

  roundedRectPath(ctx, leftColX - 12, baseY - 18, 24, 14, 4);
  ctx.fillStyle = '#E4E9EE';
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, leftColX - 9, topY + 34, 18, 7, 3);
  ctx.fillStyle = '#CBD3DC';
  ctx.fill();
  ctx.stroke();

  // Right active shaker arm: empty clamp when barista detaches shaker to pour in P4!
  if (isShakerDetached) {
    roundedRectPath(ctx, rightColX - 12, baseY - 18, 24, 14, 4);
    ctx.fillStyle = '#E4E9EE';
    ctx.fill();
    ctx.stroke();
    roundedRectPath(ctx, rightColX - 9, topY + 34, 18, 7, 3);
    ctx.fillStyle = '#CBD3DC';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  drawClampedShaker(
    ctx,
    rightColX,
    baseY,
    isShaking,
    isFastBoost,
    shakerLiquidColor,
    shakerFillRatio,
    elapsedSec,
    isLidOff,
    shakerFoamColor
  );
  ctx.restore();
}

/** A boba shaker clamped in one column of the shaker machine; shakes while `isShaking` (same motion for both columns). */
export function drawClampedShaker(
  ctx: CanvasRenderingContext2D,
  colX: number,
  baseY: number,
  isShaking: boolean,
  isFastBoost: boolean,
  liquidColor: string,
  fillRatio: number,
  elapsedSec: number,
  isLidOff = false,
  foamColor?: string
): void {
  const shakePhase = resolveShakerMachinePhase(isFastBoost, elapsedSec);
  const shakeDy = isShaking ? Math.sin(shakePhase) * SHAKER_MACHINE_MOTION.AMP_PX : 0;
  const shakeRot = isShaking ? Math.cos(shakePhase) * SHAKER_MACHINE_MOTION.ROT_RAD : 0;

  ctx.save();
  ctx.translate(colX, baseY - 38 + shakeDy);
  ctx.rotate(shakeRot);

  if (isShaking) {
    drawShakerSpeedLines(ctx, shakePhase);
  }

  // Realistic 3-piece tapered 700ml boba shaker clamped in the shaker arm
  drawRealisticBobaShaker(ctx, {
    liquidColor,
    fillRatio,
    isCapClosed: true,
    isPouringTilted: false,
    isShaking,
    elapsedSec,
    isLidOff,
    foamColor,
  });

  // Top & bottom mechanical stainless shaker machine clamping brackets (top clamp swings up while filling)
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  roundedRectPath(ctx, -12, isLidOff ? SHAKER_OPEN_CLAMP_Y : -35.5, 24, 5.5, 2.5);
  ctx.fillStyle = '#B4C0CB';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, -12.5, 17, 25, 11, 4);
  ctx.fillStyle = '#E4E9EE';
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawShelfSodaBottle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  elapsedSec: number
): void {
  const w = 22;
  const h = 46;

  ctx.save();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Slender glass bottle neck & lip at top
  roundedRectPath(ctx, x + 6, y + 4, 10, 11, 2.5);
  ctx.fillStyle = '#E8F7FA';
  ctx.fill();
  ctx.stroke();

  // Metallic golden crown cap on bottle mouth
  roundedRectPath(ctx, x + 5, y - 1, 12, 5.5, 2);
  ctx.fillStyle = '#F7C95B';
  ctx.fill();
  ctx.stroke();

  // Main glass bottle body
  roundedRectPath(ctx, x, y + 13, w, h - 13, 5);
  ctx.fillStyle = 'rgba(232, 247, 250, 0.95)';
  ctx.fill();
  ctx.stroke();

  // Refreshing turquoise soda liquid fill inside bottle
  roundedRectPath(ctx, x + 2.2, y + 15, w - 4.4, h - 17.5, 3.5);
  ctx.fillStyle = '#7FC8D9';
  ctx.fill();

  // Sparkling animated effervescent bubbles rising
  const b1Y = y + 38 - ((elapsedSec * 14) % 20);
  const b2Y = y + 36 - (((elapsedSec + 0.45) * 12) % 18);
  const b3Y = y + 34 - (((elapsedSec + 0.9) * 16) % 16);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.beginPath();
  ctx.arc(x + 6, b1Y, 1.2, 0, Math.PI * 2);
  ctx.arc(x + 16, b2Y, 1.0, 0, Math.PI * 2);
  ctx.arc(x + 11, b3Y, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Vertical glass highlight shine
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillRect(x + 3.5, y + 16, 2, 25);

  // Crisp retro soda label pill
  roundedRectPath(ctx, x + 1.8, y + 25, w - 3.6, 12.5, 3);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.stroke();

  roundedRectPath(ctx, x + 3.2, y + 26.5, w - 6.4, 9.5, 2);
  ctx.fillStyle = '#E2F4F7';
  ctx.fill();

  ctx.font = '900 5.4px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = '#2C6272';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SODA', x + w * 0.5, y + 31.5);

  ctx.restore();
}

export function drawCounterTissueBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number
): void {
  const w = 34;
  const h = 19;
  const topY = baseY - h;
  const cx = x + w * 0.5;

  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Soft white pulled tissue peeking gracefully out of top slot
  ctx.beginPath();
  ctx.moveTo(cx - 7, topY + 2);
  ctx.quadraticCurveTo(cx - 11, topY - 12, cx - 2, topY - 11);
  ctx.quadraticCurveTo(cx + 3, topY - 15, cx + 9, topY - 9);
  ctx.quadraticCurveTo(cx + 8, topY - 3, cx + 6, topY + 2);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.stroke();

  // Subtle fold crease inside pulled tissue sheet
  ctx.beginPath();
  ctx.moveTo(cx - 1, topY - 10);
  ctx.quadraticCurveTo(cx + 1, topY - 4, cx + 1, topY + 1);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = '#C7D3DF';
  ctx.stroke();

  // Main pastel cream tissue box body
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  roundedRectPath(ctx, x, topY, w, h, 4.5);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  // Pastel sakura stripe band across front of tissue box
  ctx.fillStyle = '#F7D2DF';
  ctx.fillRect(x + 2, topY + 7, w - 4, 6);

  // Dispenser slot rim on top edge
  roundedRectPath(ctx, cx - 9, topY - 1, 18, 4, 2);
  ctx.fillStyle = '#6E483B';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Cute tiny mint dot accent on front band
  ctx.beginPath();
  ctx.arc(cx, topY + 10, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.restore();
}

export function drawCupAndLidStacks(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  isPickingCup: boolean,
  isPickingLid: boolean
): void {
  ctx.save();
  ctx.lineWidth = 2.3;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Tray beneath cup & dome lid stacks
  roundedRectPath(ctx, x - 2, baseY - 6, 62, 12, 4.5);
  ctx.fillStyle = '#C48285';
  ctx.fill();
  ctx.stroke();

  // 1. Stack of clear takeaway plastic cups (drops from 4 -> 3 while barista lifts top cup!)
  const cupCount = isPickingCup ? 3 : 4;
  for (let c = 0; c < cupCount; c += 1) {
    const cy = baseY - 19 - c * 7.5;
    ctx.beginPath();
    ctx.moveTo(x + 2, cy);
    ctx.lineTo(x + 24, cy);
    ctx.lineTo(x + 21, cy + 16);
    ctx.lineTo(x + 5, cy + 16);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 253, 249, 0.88)';
    ctx.fill();
    ctx.stroke();
  }

  // 2. Stack of dome lids beside cups (drops from 4 -> 3 while barista lifts top lid for P5!)
  const lidCount = isPickingLid ? 3 : 4;
  for (let l = 0; l < lidCount; l += 1) {
    const ly = baseY - 10 - l * 6;
    ctx.beginPath();
    ctx.arc(x + 44, ly, 10, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 250, 252, 0.88)';
    ctx.fill();
    ctx.lineWidth = 2.1;
    ctx.stroke();
  }

  ctx.restore();
}


export function drawFrotherStandAndPlant(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  isUsingFrother: boolean
): void {
  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Slim coaster strip
  roundedRectPath(ctx, x, baseY - 4, 58, 9, 4);
  ctx.fillStyle = '#D99B9C';
  ctx.fill();
  ctx.stroke();

  // Pitcher + frother are in the barista's hands while frothing; the holder cup stays on the counter
  if (!isUsingFrother) {
    drawRestingMilkPitcher(ctx, x + 5, baseY - 4);
  }
  drawFrotherHolderCup(ctx, x + 43, baseY - 4, !isUsingFrother);

  ctx.restore();
}

/** Brushed stainless milk pitcher with a pointed spout (base-left corner at x, standing on baseY). */
function drawRestingMilkPitcher(ctx: CanvasRenderingContext2D, x: number, baseY: number): void {
  const w = 20;
  const h = 25;
  const topY = baseY - h;

  // Handle (right)
  ctx.beginPath();
  ctx.moveTo(x + w - 1, topY + 6);
  ctx.quadraticCurveTo(x + w + 8, topY + 7, x + w + 6, topY + 14);
  ctx.quadraticCurveTo(x + w + 5, topY + 19, x + w - 1, topY + 19);
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Body: slightly tapered towards the rim, spout lip on the left
  ctx.beginPath();
  ctx.moveTo(x + 1, baseY);
  ctx.lineTo(x + 2.5, topY + 3);
  ctx.lineTo(x - 3, topY - 1);
  ctx.lineTo(x + 4, topY);
  ctx.lineTo(x + w - 2.5, topY);
  ctx.lineTo(x + w - 1, baseY);
  ctx.closePath();
  const steel = ctx.createLinearGradient(x, 0, x + w, 0);
  steel.addColorStop(0, '#F4F7FA');
  steel.addColorStop(0.55, '#DCE3EA');
  steel.addColorStop(1, '#C4CDD7');
  ctx.fillStyle = steel;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Rim band + specular streak
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x + 3, topY + 4);
  ctx.lineTo(x + w - 2.3, topY + 4);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.fillRect(x + 5, topY + 7, 2.2, 13);
}

/**
 * Pastel ceramic holder cup; when `hasFrother`, the handheld milk frother stands inside it
 * (whisk hidden in the cup, handle leaning out over the rim).
 */
function drawFrotherHolderCup(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  hasFrother: boolean
): void {
  const bottomHalfW = 7.5;
  const topHalfW = 9.5;
  const h = 20;
  const rimY = baseY - h;

  // Inner back rim (dark opening)
  ctx.beginPath();
  ctx.ellipse(cx, rimY, topHalfW, 2.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#B57378';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.stroke();

  if (hasFrother) {
    // Frother leans right; its shaft disappears into the cup, the handle sticks out above
    ctx.save();
    ctx.translate(cx - 1, rimY + 6);
    ctx.rotate(0.16);

    // Steel shaft (from inside the cup up to the handle)
    ctx.strokeStyle = '#9BA7B4';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -14);
    ctx.stroke();

    // Handle body
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    roundedRectPath(ctx, -5, -38, 10, 25, 4.5);
    ctx.fillStyle = '#FFFDF9';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.stroke();

    // Pink grip band + power button
    roundedRectPath(ctx, -5, -21, 10, 5, 2);
    ctx.fillStyle = '#F4A6BE';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -31, 2.1, 0, Math.PI * 2);
    ctx.fillStyle = '#E84A6F';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(-3, -35, 1.6, 9);
    ctx.restore();
  }

  // Cup body (front) covers the shaft and whisk
  ctx.beginPath();
  ctx.moveTo(cx - topHalfW, rimY);
  ctx.lineTo(cx - bottomHalfW, baseY - 2);
  ctx.quadraticCurveTo(cx - bottomHalfW, baseY, cx - bottomHalfW + 2, baseY);
  ctx.lineTo(cx + bottomHalfW - 2, baseY);
  ctx.quadraticCurveTo(cx + bottomHalfW, baseY, cx + bottomHalfW, baseY - 2);
  ctx.lineTo(cx + topHalfW, rimY);
  ctx.ellipse(cx, rimY, topHalfW, 2.6, 0, 0, Math.PI, false);
  ctx.closePath();
  ctx.fillStyle = '#FDEBF1';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Heart decal + glaze highlight
  const heartY = baseY - 10;
  ctx.beginPath();
  ctx.moveTo(cx, heartY + 3);
  ctx.bezierCurveTo(cx - 4.5, heartY - 0.5, cx - 2.5, heartY - 4, cx, heartY - 1.8);
  ctx.bezierCurveTo(cx + 2.5, heartY - 4, cx + 4.5, heartY - 0.5, cx, heartY + 3);
  ctx.fillStyle = '#F48BA3';
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillRect(cx - topHalfW + 3, rimY + 4, 1.8, 9);
}

export function drawCounterScallopedTrim(
  ctx: CanvasRenderingContext2D,
  bodyY: number,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  const scallopW = 24;
  const scallopH = 7.5;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, bodyY);
  for (let sx = 0; sx < WIDTH; sx += scallopW) {
    ctx.quadraticCurveTo(sx + scallopW * 0.5, bodyY + scallopH, sx + scallopW, bodyY);
  }
  ctx.lineTo(WIDTH, bodyY);
  ctx.closePath();
  ctx.fillStyle = theme.palette.counterScallopFill;
  ctx.fill();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Subtle accent line along the counter ledge
  ctx.beginPath();
  ctx.moveTo(0, bodyY + 1.5);
  ctx.lineTo(WIDTH, bodyY + 1.5);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = theme.palette.counterScallopAccent;
  ctx.stroke();
  ctx.restore();
}

// Order call-to-action plaque on the counter front: a pastel pill tied to the rail with two ribbon bows.
// Only the order guide: an unanswered gift call-to-action makes a quiet stream look flopped.
