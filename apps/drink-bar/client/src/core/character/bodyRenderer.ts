import { blossomPath, roundedRectPath } from './canvasShapes';
import { CHARACTER_TUNING } from './characterTuning';
import type {
  CharacterBlueprint,
  CharacterProportions,
  HairAccessoryOverride,
  OutfitStyle,
  ResolvedCharacterPalette,
  Vec2,
} from './types';

/**
 * Body parts of the rigged character, each drawn in its own bone space (the skin renderer sets the transform).
 * The Classic Barista numbers below are the legacy drawing's numbers (drawBartender.ts), so the rig keeps the
 * same look; other characters scale them with their proportions.
 */

export const BODY_OUTLINE_W = 2.6;
const TAU = Math.PI * 2;
/** Legacy torso silhouette was drawn for a 44 px chest half width. */
const REFERENCE_CHEST_HALF_WIDTH = 44;
const REFERENCE_HEAD_RX = 37;
const REFERENCE_HEAD_RY = 33;
const PLEAT_LINE = 'rgba(59, 40, 32, 0.35)';
const POCKET_STITCH = 'rgba(255, 253, 249, 0.72)';
const STITCH_DASH: number[] = [4, 3];
const NO_DASH: number[] = [];
const LEAF_BADGE = '#89C073';
const GOLD_BADGE = '#F7C95B';
const FUR_WHITE = '#FFFDF9';
/** Sock starts this share of the shin below the knee (legacy DANCE_LEG_RIG.SOCK_START). */
const SOCK_START = 0.12;
const KNEE_CORNER_RADIUS_PX = 6;
const ELBOW_CORNER_RADIUS_MULT = CHARACTER_TUNING.elbowCurveTension;
const MIN_LIMB_CORNER_SHARE = 0.4;
export const LIMB_RENDER_STYLE = {
  SOCK_CUFF_SPAN_SCALE: 0.84,
  SOCK_CUFF_ARCH_PX: 1.6,
  SOCK_CUFF_OUTLINE_SCALE: 0.58,
  CUFF_SPAN_SCALE: 0.84,
  CUFF_ARCH_PX: 1.3,
  CUFF_BEND_LEAN_PX: 0,
  CUFF_OUTLINE_SCALE: 0.52,
  ELBOW_CREASE_THRESHOLD_RAD: (35 * Math.PI) / 180,
  ELBOW_CREASE_HALF_LEN_PX: 2.6,
  ELBOW_CREASE_WIDTH_PX: 1.5,
  ELBOW_CREASE_INSET_RATIO: 0.16,
  ELBOW_CREASE_CURVE_PX: 0.9,
  ELBOW_CREASE_STROKE: 'rgba(59, 40, 32, 0.45)',
  SHOULDER_BLEND_RADIUS_RATIO: 0.49,
  CROSSED_SHOULDER_INWARD_PX: 6,
  CROSSED_SHOULDER_DOWN_PX: 6,
  CROSSED_SHOULDER_OUTLINE_INSET_PX: 17,
  SHOULDER_CURVE_INSET_MAX_T: 0.14,
  FUR_CUFF_SHADE: 'rgba(59, 40, 32, 0.14)',
  UNDERARM_CREASE_RAISE_SIN: -0.15,
  UNDERARM_CREASE_MIN_OUTWARD_COS: 0.25,
  UNDERARM_CREASE_OFFSET_PX: 5,
  UNDERARM_CREASE_HALF_LEN_PX: 2.2,
  UNDERARM_CREASE_WIDTH_PX: 1.4,
  UNDERARM_CREASE_CURVE_PX: 1.2,
  UNDERARM_CREASE_STROKE: 'rgba(59, 40, 32, 0.36)',
} as const;
/** Two-bone arm: the sleeve covers the upper arm up to this share of total shoulder->wrist curve length. */
const ARM_SLEEVE_T = 0.42;
/** Curve arm: the sleeve covers the curve up to this parameter (legacy overhead-heart arms). */
const CURVE_SLEEVE_T = 0.46;

/** Apron colors forced over the skin (gift spectacle / honorary owner), or null. */
export interface ApronColorOverride {
  fill: string;
  trim: string;
  bow: string;
  hasFurTrim: boolean;
}

// -----------------------------------------------------------------------------
// Legs (stage space)
// -----------------------------------------------------------------------------

export function drawOpenCurvedCuff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tanX: number,
  tanY: number,
  limbWidth: number,
  outline: string,
  fill: string,
  spanScale: number,
  archPx: number,
  outlineWidth: number,
  bendLeanPx: number,
  hasFurTrim: boolean = false
): void {
  const len = Math.hypot(tanX, tanY);
  if (len < 0.001) return;
  const scale = outlineWidth / Math.max(0.001, BODY_OUTLINE_W * LIMB_RENDER_STYLE.CUFF_OUTLINE_SCALE);
  // Strictly stay within limbWidth * 0.5 so cuff never pokes outside the unified outer outline
  const radius = limbWidth * 0.5;
  const spanY = radius * spanScale;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(tanY, tanX));
  // Fill curved hem lune to join cleanly with the `butt`-ended fill behind x = 0
  ctx.beginPath();
  ctx.moveTo(0, -radius);
  ctx.quadraticCurveTo(archPx, bendLeanPx, 0, radius);
  ctx.closePath();
  ctx.fillStyle = hasFurTrim ? FUR_WHITE : fill;
  ctx.fill();
  if (hasFurTrim) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = LIMB_RENDER_STYLE.FUR_CUFF_SHADE;
    ctx.lineWidth = Math.max(1, outlineWidth * 0.85);
    ctx.beginPath();
    ctx.moveTo(-1.2 * scale, -spanY * 0.78);
    ctx.quadraticCurveTo(0, bendLeanPx * 0.5, -1.2 * scale, spanY * 0.78);
    ctx.stroke();
  }
  // Open C-shaped cuff arc (~140 deg) inset slightly from outer borders to avoid a hard cut line
  ctx.lineCap = 'round';
  ctx.strokeStyle = outline;
  ctx.lineWidth = outlineWidth;
  ctx.beginPath();
  ctx.moveTo(0, -spanY);
  ctx.quadraticCurveTo(archPx, bendLeanPx, 0, spanY);
  ctx.stroke();
  ctx.restore();
}

export function drawRigLeg(
  ctx: CanvasRenderingContext2D,
  hip: Readonly<Vec2>,
  knee: Readonly<Vec2>,
  ankle: Readonly<Vec2>,
  footAngle: number,
  side: number,
  P: Readonly<CharacterProportions>,
  palette: Readonly<ResolvedCharacterPalette>,
  scale: number
): void {
  const S = LIMB_RENDER_STYLE;
  const width = P.legWidth * scale;
  const outlineW = width + BODY_OUTLINE_W * 2 * scale;
  const upperDx = knee.x - hip.x;
  const upperDy = knee.y - hip.y;
  const upperLen = Math.hypot(upperDx, upperDy);
  const lowerDx = ankle.x - knee.x;
  const lowerDy = ankle.y - knee.y;
  const lowerLen = Math.hypot(lowerDx, lowerDy);
  const kneePad = Math.min(KNEE_CORNER_RADIUS_PX * scale, upperLen * MIN_LIMB_CORNER_SHARE, lowerLen * MIN_LIMB_CORNER_SHARE);

  // Pass 1: unified continuous outer stroke (hip -> rounded knee -> ankle)
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(hip.x, hip.y);
  if (upperLen > 0.001 && lowerLen > 0.001 && kneePad > 0.5) {
    ctx.lineTo(knee.x - (upperDx / upperLen) * kneePad, knee.y - (upperDy / upperLen) * kneePad);
    ctx.quadraticCurveTo(knee.x, knee.y, knee.x + (lowerDx / lowerLen) * kneePad, knee.y + (lowerDy / lowerLen) * kneePad);
  } else {
    ctx.lineTo(knee.x, knee.y);
  }
  ctx.lineTo(ankle.x, ankle.y);
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = outlineW;
  ctx.stroke();

  // Pass 2: interior skin fill + seamless sock fill (no inner outline ring crossing the shin)
  ctx.strokeStyle = palette.skin;
  ctx.lineWidth = width;
  ctx.stroke();

  const sockShare = lowerLen > 0.001 ? Math.max(SOCK_START, kneePad / lowerLen) : SOCK_START;
  const sockX = knee.x + lowerDx * sockShare;
  const sockY = knee.y + lowerDy * sockShare;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(sockX, sockY);
  ctx.lineTo(ankle.x, ankle.y);
  ctx.strokeStyle = palette.sock;
  ctx.lineWidth = width;
  ctx.stroke();
  drawOpenCurvedCuff(
    ctx,
    sockX,
    sockY,
    lowerDx,
    lowerDy,
    width,
    palette.outline,
    palette.sock,
    S.SOCK_CUFF_SPAN_SCALE,
    S.SOCK_CUFF_ARCH_PX * scale,
    BODY_OUTLINE_W * S.SOCK_CUFF_OUTLINE_SCALE * scale,
    0
  );
  ctx.lineCap = 'round';

  // Chibi shoe, toes toward the camera and slightly out (covers ankle butt cap)
  ctx.beginPath();
  ctx.ellipse(ankle.x + side * 1.5 * scale, ankle.y + 2.5 * scale, 9 * scale, 5.5 * scale, footAngle * 0.3, 0, TAU);
  ctx.fillStyle = palette.shoe;
  ctx.fill();
  ctx.lineWidth = BODY_OUTLINE_W * scale;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();
}

// -----------------------------------------------------------------------------
// Skirt / trousers (pelvis space, origin = waist pivot)
// -----------------------------------------------------------------------------

export function drawRigSkirt(
  ctx: CanvasRenderingContext2D,
  P: Readonly<CharacterProportions>,
  palette: Readonly<ResolvedCharacterPalette>,
  style: OutfitStyle,
  flapSwingRad: number
): void {
  const top = P.waistHalfWidth - 4;
  const hem = P.skirtHemHalfWidth;
  const len = P.skirtLength;
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = BODY_OUTLINE_W;
  if (style === 'aoDai') {
    drawAoDaiTrousersAndFlap(ctx, top, hem, len, palette, flapSwingRad);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(-top, 0);
  ctx.lineTo(-hem, len);
  ctx.quadraticCurveTo(0, len + 5, hem, len);
  ctx.lineTo(top, 0);
  ctx.closePath();
  ctx.fillStyle = palette.skirt;
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = PLEAT_LINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-22, 12);
  ctx.lineTo(-25, len - 2);
  ctx.moveTo(22, 12);
  ctx.lineTo(25, len - 2);
  if (style === 'ninjaGi') {
    // Split hakama shorts
    ctx.moveTo(0, 10);
    ctx.lineTo(0, len + 3);
  }
  ctx.stroke();
}

function drawAoDaiTrousersAndFlap(
  ctx: CanvasRenderingContext2D,
  top: number,
  hem: number,
  len: number,
  palette: Readonly<ResolvedCharacterPalette>,
  flapSwingRad: number
): void {
  // Loose silk trousers (quần lụa) under the tunic
  ctx.beginPath();
  ctx.moveTo(-top - 2, 0);
  ctx.lineTo(-hem + 2, len + 10);
  ctx.quadraticCurveTo(0, len + 14, hem - 2, len + 10);
  ctx.lineTo(top + 2, 0);
  ctx.closePath();
  ctx.fillStyle = palette.skirt;
  ctx.fill();
  ctx.stroke();
  // Long front panel of the áo dài, swinging from the waist
  ctx.save();
  ctx.rotate(flapSwingRad);
  ctx.beginPath();
  ctx.moveTo(-top + 8, -6);
  ctx.lineTo(-top + 4, len + 26);
  ctx.quadraticCurveTo(0, len + 32, top - 4, len + 26);
  ctx.lineTo(top - 8, -6);
  ctx.closePath();
  ctx.fillStyle = palette.shirt;
  ctx.fill();
  ctx.lineWidth = BODY_OUTLINE_W;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();
  ctx.strokeStyle = palette.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-top + 6, len + 22);
  ctx.quadraticCurveTo(0, len + 27, top - 6, len + 22);
  ctx.stroke();
  ctx.fillStyle = palette.trim;
  blossomPath(ctx, 0, len + 6, 6, 0.3);
  ctx.fill();
  ctx.restore();
}

// -----------------------------------------------------------------------------
// Torso outfit (torso-top space, origin = neck)
// -----------------------------------------------------------------------------

function traceShirtSilhouette(ctx: CanvasRenderingContext2D, sx: number): void {
  ctx.beginPath();
  ctx.moveTo(-25 * sx, 0);
  ctx.quadraticCurveTo(-44 * sx, 6, -42 * sx, 34);
  ctx.lineTo(-37 * sx, 80);
  ctx.quadraticCurveTo(0, 84, 37 * sx, 80);
  ctx.lineTo(42 * sx, 34);
  ctx.quadraticCurveTo(44 * sx, 6, 25 * sx, 0);
  ctx.closePath();
}

function drawScallopedHem(ctx: CanvasRenderingContext2D, fill: string, outline: string): void {
  ctx.save();
  roundedRectPath(ctx, -29, 25, 58, 74, 13);
  ctx.clip();
  const hemY = 89;
  ctx.beginPath();
  ctx.moveTo(-31, 102);
  ctx.lineTo(-31, hemY + 1);
  ctx.quadraticCurveTo(-21, hemY - 4, -12, hemY + 1);
  ctx.quadraticCurveTo(0, hemY - 4, 12, hemY + 1);
  ctx.quadraticCurveTo(21, hemY - 4, 31, hemY + 1);
  ctx.lineTo(31, 102);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.9;
  ctx.strokeStyle = outline;
  ctx.stroke();
  ctx.restore();
}

function drawBowTie(ctx: CanvasRenderingContext2D, fill: string, knot: string, outline: string): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = outline;
  ctx.lineWidth = BODY_OUTLINE_W;
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.lineTo(-11, 6);
  ctx.lineTo(-11, 17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.lineTo(11, 6);
  ctx.lineTo(11, 17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 11.5, 4.2, 0, TAU);
  ctx.fillStyle = knot;
  ctx.fill();
  ctx.stroke();
}

function drawBaristaOutfit(
  ctx: CanvasRenderingContext2D,
  sx: number,
  palette: Readonly<ResolvedCharacterPalette>,
  apron: Readonly<ApronColorOverride> | null
): void {
  const fill = apron ? apron.fill : palette.apronFill;
  const trim = apron ? apron.trim : palette.apronTrim;
  const bow = apron ? apron.bow : palette.apronBow;
  const hasFur = apron ? apron.hasFurTrim : palette.apronHasFurTrim;
  traceShirtSilhouette(ctx, sx);
  ctx.fillStyle = palette.shirt;
  ctx.fill();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = BODY_OUTLINE_W;
  ctx.stroke();

  roundedRectPath(ctx, -29, 25, 58, 74, 13);
  ctx.fillStyle = fill;
  ctx.fill();
  if (hasFur) drawScallopedHem(ctx, FUR_WHITE, palette.outline);
  roundedRectPath(ctx, -29, 25, 58, 74, 13);
  ctx.lineWidth = BODY_OUTLINE_W;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();

  // Straps
  ctx.fillStyle = trim;
  roundedRectPath(ctx, -22, 2, 9.5, 27, 4);
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, 12.5, 2, 9.5, 27, 4);
  ctx.fill();
  ctx.stroke();

  // Chest pin: holiday gold button or coffee leaf
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  if (hasFur) {
    ctx.arc(-17, 38, 4.8, 0, TAU);
    ctx.fillStyle = GOLD_BADGE;
  } else {
    ctx.ellipse(-17, 38, 5.8, 3.6, -0.4, 0, TAU);
    ctx.fillStyle = LEAF_BADGE;
  }
  ctx.fill();
  ctx.stroke();

  // Stitched front pocket
  ctx.lineWidth = BODY_OUTLINE_W;
  roundedRectPath(ctx, -16, 52, 32, 22, 7);
  ctx.fillStyle = trim;
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = POCKET_STITCH;
  ctx.lineWidth = 1.6;
  ctx.setLineDash(STITCH_DASH);
  ctx.beginPath();
  ctx.moveTo(-10, 58);
  ctx.lineTo(10, 58);
  ctx.stroke();
  ctx.setLineDash(NO_DASH);
  drawBowTie(ctx, bow, palette.badge, palette.outline);
}

function drawAoDaiTop(ctx: CanvasRenderingContext2D, sx: number, palette: Readonly<ResolvedCharacterPalette>): void {
  traceShirtSilhouette(ctx, sx);
  ctx.fillStyle = palette.shirt;
  ctx.fill();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = BODY_OUTLINE_W;
  ctx.stroke();
  // Diagonal closure from the collar to the right armpit, gold piping + knot buttons
  ctx.strokeStyle = palette.trim;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(4, 6);
  ctx.quadraticCurveTo(10, 18, 32 * sx, 26);
  ctx.stroke();
  ctx.fillStyle = palette.trim;
  ctx.beginPath();
  ctx.arc(9, 13, 1.8, 0, TAU);
  ctx.arc(17 * sx, 20, 1.8, 0, TAU);
  ctx.arc(26 * sx, 24, 1.8, 0, TAU);
  ctx.fill();
  // Gold blossom motifs
  blossomPath(ctx, -18 * sx, 40, 6.5, 0.2);
  blossomPath(ctx, 14 * sx, 56, 5.5, 1.1);
  ctx.globalAlpha *= 0.85;
  ctx.fill();
  ctx.globalAlpha /= 0.85;
  // Mandarin collar
  roundedRectPath(ctx, -10, -3, 20, 8, 3);
  ctx.fillStyle = palette.collar;
  ctx.fill();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawNinjaGiTop(
  ctx: CanvasRenderingContext2D,
  sx: number,
  palette: Readonly<ResolvedCharacterPalette>,
  sashSwingRad: number
): void {
  traceShirtSilhouette(ctx, sx);
  ctx.fillStyle = palette.shirt;
  ctx.fill();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = BODY_OUTLINE_W;
  ctx.stroke();
  // Inner shirt showing in the V of the wrap collar
  ctx.beginPath();
  ctx.moveTo(-13, 0);
  ctx.lineTo(0, 30);
  ctx.lineTo(13, 0);
  ctx.closePath();
  ctx.fillStyle = palette.collar;
  ctx.fill();
  ctx.stroke();
  // Lapel: the left side wraps over the right
  ctx.strokeStyle = palette.trim;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-14, 1);
  ctx.lineTo(4, 40);
  ctx.moveTo(14, 1);
  ctx.lineTo(2, 27);
  ctx.stroke();
  // Obi sash with a side knot and two tails
  roundedRectPath(ctx, -40 * sx, 60, 80 * sx, 13, 4);
  ctx.fillStyle = palette.apronFill;
  ctx.fill();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = BODY_OUTLINE_W;
  ctx.stroke();
  ctx.save();
  ctx.translate(24 * sx, 67);
  ctx.rotate(sashSwingRad * 0.6);
  ctx.beginPath();
  ctx.moveTo(-3, 2);
  ctx.lineTo(-6, 22);
  ctx.lineTo(1, 20);
  ctx.lineTo(3, 2);
  ctx.moveTo(3, 2);
  ctx.lineTo(9, 19);
  ctx.lineTo(14, 15);
  ctx.lineTo(6, 0);
  ctx.fillStyle = palette.apronTrim;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, TAU);
  ctx.fillStyle = palette.apronFill;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawRigTorsoOutfit(
  ctx: CanvasRenderingContext2D,
  P: Readonly<CharacterProportions>,
  palette: Readonly<ResolvedCharacterPalette>,
  style: OutfitStyle,
  apron: Readonly<ApronColorOverride> | null,
  swingRad: number
): void {
  const sx = P.chestHalfWidth / REFERENCE_CHEST_HALF_WIDTH;
  ctx.lineJoin = 'round';
  if (style === 'aoDai') drawAoDaiTop(ctx, sx, palette);
  else if (style === 'ninjaGi') drawNinjaGiTop(ctx, sx, palette, swingRad);
  else drawBaristaOutfit(ctx, sx, palette, apron);
}

/** Back view of the torso: shirt and the crossed apron straps / sash knot. */
export function drawRigTorsoBack(
  ctx: CanvasRenderingContext2D,
  P: Readonly<CharacterProportions>,
  palette: Readonly<ResolvedCharacterPalette>,
  style: OutfitStyle,
  apron: Readonly<ApronColorOverride> | null
): void {
  const sx = P.chestHalfWidth / REFERENCE_CHEST_HALF_WIDTH;
  traceShirtSilhouette(ctx, sx);
  ctx.fillStyle = palette.shirt;
  ctx.fill();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = BODY_OUTLINE_W;
  ctx.stroke();
  if (style !== 'barista') return;
  ctx.strokeStyle = apron ? apron.trim : palette.apronTrim;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-18, 4);
  ctx.lineTo(16, 62);
  ctx.moveTo(18, 4);
  ctx.lineTo(-16, 62);
  ctx.stroke();
  ctx.fillStyle = apron ? apron.bow : palette.apronBow;
  ctx.beginPath();
  ctx.ellipse(-9, 66, 9, 5, 0.3, 0, TAU);
  ctx.ellipse(9, 66, 9, 5, -0.3, 0, TAU);
  ctx.fill();
}

// -----------------------------------------------------------------------------
// Head + hair (head space, origin = head center)
// -----------------------------------------------------------------------------

/** Long hair mass behind the head and shoulders (the back of `longFlow` hair), swaying with the hair swing. */
export function drawRigBackHairSilhouette(
  ctx: CanvasRenderingContext2D,
  blueprint: Readonly<CharacterBlueprint>,
  palette: Readonly<ResolvedCharacterPalette>,
  swingRad: number
): void {
  if (blueprint.hairConfig.backStyle !== 'longFlow') return;
  const rx = blueprint.proportions.headRadiusX;
  const ry = blueprint.proportions.headRadiusY;
  const sway = swingRad * 10;
  ctx.beginPath();
  ctx.moveTo(-rx - 2, -4);
  ctx.quadraticCurveTo(-rx - 8, ry + 10, -rx + 2 + sway, ry + 40);
  ctx.quadraticCurveTo(-rx * 0.5 + sway, ry + 50, 0 + sway, ry + 44);
  ctx.quadraticCurveTo(rx * 0.5 + sway, ry + 50, rx - 2 + sway, ry + 40);
  ctx.quadraticCurveTo(rx + 8, ry + 10, rx + 2, -4);
  ctx.ellipse(0, -4, rx + 2, ry + 4, 0, 0, Math.PI, true);
  ctx.closePath();
  ctx.fillStyle = palette.hairMain;
  ctx.fill();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = BODY_OUTLINE_W;
  ctx.stroke();
}

function drawSweptCurtainBangs(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  ctx.beginPath();
  ctx.moveTo(-36 * sx, -6 * sy);
  ctx.quadraticCurveTo(-22 * sx, -22 * sy, 0, -20 * sy);
  ctx.quadraticCurveTo(22 * sx, -22 * sy, 36 * sx, -6 * sy);
  ctx.quadraticCurveTo(26 * sx, -1 * sy, 14 * sx, -7 * sy);
  ctx.quadraticCurveTo(0, 0, -14 * sx, -7 * sy);
  ctx.quadraticCurveTo(-26 * sx, -1 * sy, -36 * sx, -6 * sy);
  ctx.closePath();
}

function drawBluntChibiBangs(ctx: CanvasRenderingContext2D, rx: number, ry: number): void {
  const fringeY = -ry * 0.22;
  ctx.beginPath();
  ctx.moveTo(-rx - 1, 4);
  ctx.quadraticCurveTo(-rx - 1, -ry * 0.95, 0, -ry - 2);
  ctx.quadraticCurveTo(rx + 1, -ry * 0.95, rx + 1, 4);
  ctx.quadraticCurveTo(rx * 0.86, fringeY + 2, rx * 0.7, fringeY + 4);
  ctx.quadraticCurveTo(rx * 0.55, fringeY - 6, rx * 0.36, fringeY + 2);
  ctx.quadraticCurveTo(rx * 0.18, fringeY - 6, 0, fringeY + 3);
  ctx.quadraticCurveTo(-rx * 0.18, fringeY - 6, -rx * 0.36, fringeY + 2);
  ctx.quadraticCurveTo(-rx * 0.55, fringeY - 6, -rx * 0.7, fringeY + 4);
  ctx.quadraticCurveTo(-rx * 0.86, fringeY + 2, -rx - 1, 4);
  ctx.closePath();
}

export interface HeadDrawOptions {
  hair: Readonly<HairAccessoryOverride> | undefined;
  bangSwingRad: number;
  /** Back view: the hair covers the whole head, no ears / bangs. */
  isBackView: boolean;
}

/** Ears, head, top hair and bangs (the face and hats come after). */
export function drawRigHeadBase(
  ctx: CanvasRenderingContext2D,
  blueprint: Readonly<CharacterBlueprint>,
  palette: Readonly<ResolvedCharacterPalette>,
  options: Readonly<HeadDrawOptions>
): void {
  const P = blueprint.proportions;
  const rx = P.headRadiusX;
  const ry = P.headRadiusY;
  const sx = rx / REFERENCE_HEAD_RX;
  const sy = ry / REFERENCE_HEAD_RY;
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = BODY_OUTLINE_W;
  ctx.lineJoin = 'round';
  if (options.isBackView) {
    ctx.beginPath();
    ctx.ellipse(0, 2, rx, ry, 0, 0, TAU);
    ctx.fillStyle = palette.skin;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -1, rx + 1.5, ry + 1, 0, 0, TAU);
    ctx.fillStyle = palette.hairMain;
    ctx.fill();
    ctx.stroke();
    return;
  }

  ctx.fillStyle = palette.skin;
  ctx.beginPath();
  ctx.arc(-(rx - 1), 4, 7.5, 0, TAU);
  ctx.arc(rx - 1, 4, 7.5, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 2, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();

  const hideTop = Boolean(options.hair?.hideTopHair);
  if (!hideTop) {
    // Hair dome over the crown (a hat covers it; without one it frames the bangs)
    ctx.beginPath();
    ctx.ellipse(0, -2 * sy, rx + 1.5, ry + 2, 0, Math.PI * 1.02, Math.PI * 1.98, false);
    ctx.closePath();
    ctx.fillStyle = palette.hairMain;
    ctx.fill();
    ctx.stroke();
  }
  if (options.hair?.hideBangs) return;
  ctx.save();
  ctx.rotate(options.bangSwingRad);
  if (blueprint.hairConfig.bangStyle === 'bluntChibi') drawBluntChibiBangs(ctx, rx, ry);
  else drawSweptCurtainBangs(ctx, sx, sy);
  ctx.fillStyle = palette.hairMain;
  ctx.fill();
  ctx.stroke();
  // Hair shine
  ctx.strokeStyle = palette.hairHighlight;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(-rx * 0.35, -ry * 0.45, rx * 0.22, Math.PI * 1.15, Math.PI * 1.55);
  ctx.stroke();
  ctx.restore();
}

/** Hair tie of a ponytail, on the side of the head at the tail's root. */
export function drawRigHairTie(
  ctx: CanvasRenderingContext2D,
  blueprint: Readonly<CharacterBlueprint>,
  palette: Readonly<ResolvedCharacterPalette>,
  tieColor: string
): void {
  if (blueprint.hairConfig.tailStyle === 'none') return;
  const tail = blueprint.hairConfig.strands[0];
  if (!tail) return;
  ctx.beginPath();
  ctx.arc(tail.anchorX, tail.anchorY, 6.5, 0, TAU);
  ctx.fillStyle = tieColor;
  ctx.fill();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = 2;
  ctx.stroke();
}

// -----------------------------------------------------------------------------
// Arms (stage space)
// -----------------------------------------------------------------------------

export function drawArmElbowCrease(
  ctx: CanvasRenderingContext2D,
  midX: number,
  midY: number,
  shoulderX: number,
  shoulderY: number,
  elbowX: number,
  elbowY: number,
  wristX: number,
  wristY: number,
  armW: number,
  scale: number
): number {
  const S = LIMB_RENDER_STYLE;
  const ux = elbowX - shoulderX;
  const uy = elbowY - shoulderY;
  const uLen = Math.hypot(ux, uy);
  const fx = wristX - elbowX;
  const fy = wristY - elbowY;
  const fLen = Math.hypot(fx, fy);
  if (uLen < 0.001 || fLen < 0.001) return 0;

  const uxN = ux / uLen;
  const uyN = uy / uLen;
  const fxN = fx / fLen;
  const fyN = fy / fLen;
  const cross = uxN * fyN - uyN * fxN;
  const bendAngle = Math.atan2(cross, uxN * fxN + uyN * fyN);
  const bendSign = cross >= 0 ? 1 : -1;
  if (Math.abs(bendAngle) <= S.ELBOW_CREASE_THRESHOLD_RAD) return bendSign;

  // Inner concave bisector (-unit(upper) + unit(forearm)) points straight into the fold
  const bx = fxN - uxN;
  const by = fyN - uyN;
  const bLen = Math.hypot(bx, by);
  if (bLen < 0.001) return bendSign;

  const ix = bx / bLen;
  const iy = by / bLen;
  const tx = -iy;
  const ty = ix;
  const mx = midX + ix * (armW * S.ELBOW_CREASE_INSET_RATIO);
  const my = midY + iy * (armW * S.ELBOW_CREASE_INSET_RATIO);
  const half = S.ELBOW_CREASE_HALF_LEN_PX * scale;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = S.ELBOW_CREASE_STROKE;
  ctx.lineWidth = S.ELBOW_CREASE_WIDTH_PX * scale;
  ctx.beginPath();
  ctx.moveTo(mx - tx * half, my - ty * half);
  ctx.quadraticCurveTo(
    mx + ix * S.ELBOW_CREASE_CURVE_PX * scale,
    my + iy * S.ELBOW_CREASE_CURVE_PX * scale,
    mx + tx * half,
    my + ty * half
  );
  ctx.stroke();
  ctx.restore();
  return bendSign;
}

export function drawShoulderBlendAndCrease(
  ctx: CanvasRenderingContext2D,
  shoulderX: number,
  shoulderY: number,
  dirX: number,
  dirY: number,
  armW: number,
  sleeveFill: string,
  scale: number
): void {
  const S = LIMB_RENDER_STYLE;
  const dirLen = Math.hypot(dirX, dirY);
  ctx.beginPath();
  ctx.arc(shoulderX, shoulderY, armW * S.SHOULDER_BLEND_RADIUS_RATIO, 0, TAU);
  ctx.fillStyle = sleeveFill;
  ctx.fill();

  if (dirLen < 0.001) return;
  const uxN = dirX / dirLen;
  const uyN = dirY / dirLen;
  if (Math.abs(uxN) <= S.UNDERARM_CREASE_MIN_OUTWARD_COS || uyN >= S.UNDERARM_CREASE_RAISE_SIN) return;

  // Pick downward perpendicular (+y on screen) so the subtle fold always sits in the underarm
  const perpX = uxN >= 0 ? -uyN : uyN;
  const perpY = uxN >= 0 ? uxN : -uxN;
  const cx = shoulderX + uxN * S.UNDERARM_CREASE_OFFSET_PX * scale + perpX * (armW * 0.42);
  const cy = shoulderY + uyN * S.UNDERARM_CREASE_OFFSET_PX * scale + perpY * (armW * 0.42);
  const half = S.UNDERARM_CREASE_HALF_LEN_PX * scale;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = S.UNDERARM_CREASE_STROKE;
  ctx.lineWidth = S.UNDERARM_CREASE_WIDTH_PX * scale;
  ctx.beginPath();
  ctx.moveTo(cx - uxN * half, cy - uyN * half);
  ctx.quadraticCurveTo(
    cx - perpX * S.UNDERARM_CREASE_CURVE_PX * scale,
    cy - perpY * S.UNDERARM_CREASE_CURVE_PX * scale,
    cx + uxN * half,
    cy + uyN * half
  );
  ctx.stroke();
  ctx.restore();
}

/**
 * One cartoon arm through shoulder -> elbow -> wrist rendered in two passes:
 * unified outer stroke with quadratic elbow rounding, then seamless skin + sleeve interior fills,
 * open C-arc cuff, shoulder merge when sleeve matches shirt, and inner elbow fold crease on deep bends.
 */
export function drawRigArm(
  ctx: CanvasRenderingContext2D,
  shoulder: Readonly<Vec2>,
  elbow: Readonly<Vec2>,
  wrist: Readonly<Vec2>,
  P: Readonly<CharacterProportions>,
  palette: Readonly<ResolvedCharacterPalette>,
  scale: number,
  hasHand: boolean = true,
  side: -1 | 1 = -1
): number {
  const S = LIMB_RENDER_STYLE;
  const armW = P.armWidth * scale;
  const outlineW = armW + BODY_OUTLINE_W * 2 * scale;
  const blendShoulder = palette.sleeve === palette.shirt;
  const roundShoulder = !blendShoulder;
  const roundWrist = !hasHand;
  const upperDx = elbow.x - shoulder.x;
  const upperDy = elbow.y - shoulder.y;
  const upperLen = Math.hypot(upperDx, upperDy);
  const lowerDx = wrist.x - elbow.x;
  const lowerDy = wrist.y - elbow.y;
  const lowerLen = Math.hypot(lowerDx, lowerDy);
  const elbowPad = Math.min(armW * ELBOW_CORNER_RADIUS_MULT, upperLen * MIN_LIMB_CORNER_SHARE, lowerLen * MIN_LIMB_CORNER_SHARE);
  const hasCorner = upperLen > 0.001 && lowerLen > 0.001 && elbowPad > 0.5;
  const inX = hasCorner ? elbow.x - (upperDx / upperLen) * elbowPad : elbow.x;
  const inY = hasCorner ? elbow.y - (upperDy / upperLen) * elbowPad : elbow.y;
  const outX = hasCorner ? elbow.x + (lowerDx / lowerLen) * elbowPad : elbow.x;
  const outY = hasCorner ? elbow.y + (lowerDy / lowerLen) * elbowPad : elbow.y;
  // Normal arms start right at shoulder (seamless armpits); crossed-inward arms trim upper chest outline under crossed fists
  const isCrossedInward =
    blendShoulder && side * upperDx < -S.CROSSED_SHOULDER_INWARD_PX * scale && upperDy > S.CROSSED_SHOULDER_DOWN_PX * scale;
  const outlineInset =
    isCrossedInward && upperLen > 0.001 ? Math.min(S.CROSSED_SHOULDER_OUTLINE_INSET_PX * scale, upperLen * 0.45) : 0;
  const startX = upperLen > 0.001 ? shoulder.x + (upperDx / upperLen) * outlineInset : shoulder.x;
  const startY = upperLen > 0.001 ? shoulder.y + (upperDy / upperLen) * outlineInset : shoulder.y;

  // Pass 1: continuous outer contour across shoulder -> elbow -> wrist (`butt` ends avoid dark wrist blobs under hands)
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  if (hasCorner) {
    ctx.lineTo(inX, inY);
    ctx.quadraticCurveTo(elbow.x, elbow.y, outX, outY);
  } else {
    ctx.lineTo(elbow.x, elbow.y);
  }
  ctx.lineTo(wrist.x, wrist.y);
  ctx.lineWidth = outlineW;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();
  if (roundShoulder) {
    ctx.beginPath();
    ctx.arc(shoulder.x, shoulder.y, outlineW * 0.5, 0, TAU);
    ctx.fillStyle = palette.outline;
    ctx.fill();
  }
  if (roundWrist) {
    ctx.beginPath();
    ctx.arc(wrist.x, wrist.y, outlineW * 0.5, 0, TAU);
    ctx.fillStyle = palette.outline;
    ctx.fill();
  }

  // Pass 2: interior skin fill over the full path (re-trace since cap arcs may replace active path)
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  if (hasCorner) {
    ctx.lineTo(inX, inY);
    ctx.quadraticCurveTo(elbow.x, elbow.y, outX, outY);
  } else {
    ctx.lineTo(elbow.x, elbow.y);
  }
  ctx.lineTo(wrist.x, wrist.y);
  ctx.lineWidth = armW;
  ctx.strokeStyle = palette.skin;
  ctx.stroke();
  if (roundShoulder) {
    ctx.beginPath();
    ctx.arc(shoulder.x, shoulder.y, armW * 0.5, 0, TAU);
    ctx.fillStyle = palette.skin;
    ctx.fill();
  }
  if (roundWrist) {
    ctx.beginPath();
    ctx.arc(wrist.x, wrist.y, armW * 0.5, 0, TAU);
    ctx.fillStyle = palette.skin;
    ctx.fill();
  }

  // Keep sleeve end cleanly on the straight upper arm before the elbow bend so cuff never tilts into the corner
  const inDist = hasCorner ? Math.max(0, upperLen - elbowPad) : upperLen;
  const sleeveTargetDist = Math.min((upperLen + lowerLen) * ARM_SLEEVE_T, inDist);
  const segT = upperLen > 0.001 ? Math.min(1, sleeveTargetDist / upperLen) : ARM_SLEEVE_T * 2;
  const cuffX = shoulder.x + upperDx * segT;
  const cuffY = shoulder.y + upperDy * segT;
  const cuffTanX = upperDx;
  const cuffTanY = upperDy;
  ctx.lineCap = 'butt';
  ctx.lineWidth = armW;
  ctx.strokeStyle = palette.sleeve;
  ctx.beginPath();
  ctx.moveTo(shoulder.x, shoulder.y);
  ctx.lineTo(cuffX, cuffY);
  ctx.stroke();

  if (blendShoulder) {
    drawShoulderBlendAndCrease(ctx, shoulder.x, shoulder.y, upperDx, upperDy, armW, palette.sleeve, scale);
  }
  const midX = hasCorner ? 0.25 * inX + 0.5 * elbow.x + 0.25 * outX : elbow.x;
  const midY = hasCorner ? 0.25 * inY + 0.5 * elbow.y + 0.25 * outY : elbow.y;
  const bendSign = drawArmElbowCrease(
    ctx,
    midX,
    midY,
    shoulder.x,
    shoulder.y,
    elbow.x,
    elbow.y,
    wrist.x,
    wrist.y,
    armW,
    scale
  );
  drawOpenCurvedCuff(
    ctx,
    cuffX,
    cuffY,
    cuffTanX,
    cuffTanY,
    armW,
    palette.outline,
    palette.sleeve,
    S.CUFF_SPAN_SCALE,
    S.CUFF_ARCH_PX * scale,
    BODY_OUTLINE_W * S.CUFF_OUTLINE_SCALE * scale,
    bendSign * S.CUFF_BEND_LEAN_PX * scale,
    palette.apronHasFurTrim
  );
  ctx.lineCap = 'round';
  if (lowerLen > 0.001) return Math.atan2(lowerDy, lowerDx);
  return Math.atan2(wrist.y - shoulder.y, wrist.x - shoulder.x);
}

/**
 * One arm drawn as a smooth cubic shoulder -> cp1 -> cp2 -> wrist (the wide overhead-heart arms),
 * rendered in two passes with open C-arc sleeve cuff, shoulder blend, and inner fold crease.
 */
export function drawRigCurveArm(
  ctx: CanvasRenderingContext2D,
  shoulder: Readonly<Vec2>,
  cp1: Readonly<Vec2>,
  cp2: Readonly<Vec2>,
  wrist: Readonly<Vec2>,
  P: Readonly<CharacterProportions>,
  palette: Readonly<ResolvedCharacterPalette>,
  scale: number,
  sleeveT: number = CURVE_SLEEVE_T,
  hasHand: boolean = true,
  side: -1 | 1 = -1
): number {
  const S = LIMB_RENDER_STYLE;
  const armW = P.armWidth * scale;
  const outlineW = armW + BODY_OUTLINE_W * 2 * scale;
  const blendShoulder = palette.sleeve === palette.shirt;
  const roundShoulder = !blendShoulder;
  const roundWrist = !hasHand;
  const cp1Dx = cp1.x - shoulder.x;
  const cp1Dy = cp1.y - shoulder.y;
  const chordLen = Math.hypot(wrist.x - shoulder.x, wrist.y - shoulder.y);
  const isCrossedInward =
    blendShoulder && side * cp1Dx < -S.CROSSED_SHOULDER_INWARD_PX * scale && cp1Dy > S.CROSSED_SHOULDER_DOWN_PX * scale;
  const startT =
    isCrossedInward && chordLen > 0.001 ? Math.min(S.SHOULDER_CURVE_INSET_MAX_T, (S.CROSSED_SHOULDER_OUTLINE_INSET_PX * scale) / chordLen) : 0;
  let startX = shoulder.x;
  let startY = shoulder.y;
  let startCp1x = cp1.x;
  let startCp1y = cp1.y;
  let startCp2x = cp2.x;
  let startCp2y = cp2.y;
  if (startT > 0) {
    const q0x = shoulder.x + (cp1.x - shoulder.x) * startT;
    const q0y = shoulder.y + (cp1.y - shoulder.y) * startT;
    const q1x = cp1.x + (cp2.x - cp1.x) * startT;
    const q1y = cp1.y + (cp2.y - cp1.y) * startT;
    const q2x = cp2.x + (wrist.x - cp2.x) * startT;
    const q2y = cp2.y + (wrist.y - cp2.y) * startT;
    const r0x = q0x + (q1x - q0x) * startT;
    const r0y = q0y + (q1y - q0y) * startT;
    const r1x = q1x + (q2x - q1x) * startT;
    const r1y = q1y + (q2y - q1y) * startT;
    startX = r0x + (r1x - r0x) * startT;
    startY = r0y + (r1y - r0y) * startT;
    startCp1x = r1x;
    startCp1y = r1y;
    startCp2x = q2x;
    startCp2y = q2y;
  }

  // Pass 1: continuous outer stroke (`butt` ends avoid dark wrist blobs under hands)
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.bezierCurveTo(startCp1x, startCp1y, startCp2x, startCp2y, wrist.x, wrist.y);
  ctx.lineWidth = outlineW;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();
  if (roundShoulder) {
    ctx.beginPath();
    ctx.arc(shoulder.x, shoulder.y, outlineW * 0.5, 0, TAU);
    ctx.fillStyle = palette.outline;
    ctx.fill();
  }
  if (roundWrist) {
    ctx.beginPath();
    ctx.arc(wrist.x, wrist.y, outlineW * 0.5, 0, TAU);
    ctx.fillStyle = palette.outline;
    ctx.fill();
  }

  // Pass 2: interior skin fill over the trimmed cubic path (re-trace since cap arcs may replace active path)
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.bezierCurveTo(startCp1x, startCp1y, startCp2x, startCp2y, wrist.x, wrist.y);
  ctx.lineWidth = armW;
  ctx.strokeStyle = palette.skin;
  ctx.stroke();
  if (roundShoulder) {
    ctx.beginPath();
    ctx.arc(shoulder.x, shoulder.y, armW * 0.5, 0, TAU);
    ctx.fillStyle = palette.skin;
    ctx.fill();
  }
  if (roundWrist) {
    ctx.beginPath();
    ctx.arc(wrist.x, wrist.y, armW * 0.5, 0, TAU);
    ctx.fillStyle = palette.skin;
    ctx.fill();
  }

  const t = sleeveT;
  const p01x = shoulder.x + (cp1.x - shoulder.x) * t;
  const p01y = shoulder.y + (cp1.y - shoulder.y) * t;
  const p12x = cp1.x + (cp2.x - cp1.x) * t;
  const p12y = cp1.y + (cp2.y - cp1.y) * t;
  const p23x = cp2.x + (wrist.x - cp2.x) * t;
  const p23y = cp2.y + (wrist.y - cp2.y) * t;
  const p012x = p01x + (p12x - p01x) * t;
  const p012y = p01y + (p12y - p01y) * t;
  const p123x = p12x + (p23x - p12x) * t;
  const p123y = p12y + (p23y - p12y) * t;
  const cuffX = p012x + (p123x - p012x) * t;
  const cuffY = p012y + (p123y - p012y) * t;

  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(shoulder.x, shoulder.y);
  ctx.bezierCurveTo(p01x, p01y, p012x, p012y, cuffX, cuffY);
  ctx.lineWidth = armW;
  ctx.strokeStyle = palette.sleeve;
  ctx.stroke();

  if (blendShoulder) {
    drawShoulderBlendAndCrease(ctx, shoulder.x, shoulder.y, cp1.x - shoulder.x, cp1.y - shoulder.y, armW, palette.sleeve, scale);
  }
  const midX = 0.125 * shoulder.x + 0.375 * cp1.x + 0.375 * cp2.x + 0.125 * wrist.x;
  const midY = 0.125 * shoulder.y + 0.375 * cp1.y + 0.375 * cp2.y + 0.125 * wrist.y;
  const bendSign = drawArmElbowCrease(ctx, midX, midY, shoulder.x, shoulder.y, midX, midY, wrist.x, wrist.y, armW, scale);
  drawOpenCurvedCuff(
    ctx,
    cuffX,
    cuffY,
    p123x - p012x,
    p123y - p012y,
    armW,
    palette.outline,
    palette.sleeve,
    S.CUFF_SPAN_SCALE,
    S.CUFF_ARCH_PX * scale,
    BODY_OUTLINE_W * S.CUFF_OUTLINE_SCALE * scale,
    bendSign * S.CUFF_BEND_LEAN_PX * scale,
    palette.apronHasFurTrim
  );
  ctx.lineCap = 'round';
  const endDx = wrist.x - cp2.x;
  const endDy = wrist.y - cp2.y;
  if (Math.hypot(endDx, endDy) > 0.001) return Math.atan2(endDy, endDx);
  return Math.atan2(wrist.y - shoulder.y, wrist.x - shoulder.x);
}
