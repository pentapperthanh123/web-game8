import { getMessages } from '@shared/i18n';
import { roundedRectPath } from '../../core/character/canvasShapes';
import type { AttachmentDrawFn, SkinDefinition } from '../../core/character/types';
import { vectorAttachment } from './attachmentHelpers';

const NINJA = {
  BAND: '#4C6FB5',
  PLATE: '#D9DEE7',
  PLATE_DARK: '#B8C2D1',
  LEAF: '#7BD389',
  SCARF: '#C8413B',
  SCARF_SHADE: '#A53530',
  GLOVE: '#232C45',
  /** Headband / scarf tails flutter this fast (rad/s) and this far (rad). */
  FLUTTER_SPEED: 9,
  FLUTTER_RAD: 0.14,
} as const;

/** Metal-plate headband with a leaf emblem and two tails (Classic head-center space, the legacy ninja band). */
const drawHeadband: AttachmentDrawFn = (ctx, _socket, state) => {
  const outline = state.palette.outline;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-37, -12);
  ctx.quadraticCurveTo(0, -17, 37, -12);
  ctx.lineTo(37, -5);
  ctx.quadraticCurveTo(0, -10, -37, -5);
  ctx.closePath();
  ctx.fillStyle = NINJA.BAND;
  ctx.fill();
  ctx.stroke();
  // Tails knotted at the back, fluttering with the head swing
  const flutter = state.swingRad * 0.8 + Math.sin(state.elapsedSec * NINJA.FLUTTER_SPEED) * NINJA.FLUTTER_RAD;
  ctx.save();
  ctx.translate(36, -9);
  ctx.rotate(flutter);
  ctx.beginPath();
  ctx.moveTo(0, -1);
  ctx.quadraticCurveTo(12, 3, 16, 13);
  ctx.lineTo(10, 15);
  ctx.quadraticCurveTo(7, 8, -1, 3);
  ctx.closePath();
  ctx.moveTo(0, 1);
  ctx.quadraticCurveTo(14, 1, 22, 6);
  ctx.lineTo(18, 11);
  ctx.quadraticCurveTo(10, 6, 0, 4);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  roundedRectPath(ctx, -12, -17, 24, 13, 3);
  ctx.fillStyle = NINJA.PLATE;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, -10.5, 6, 3, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = NINJA.LEAF;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-4.5, -8);
  ctx.lineTo(4.5, -13);
  ctx.stroke();
};

/** Scarf wrapped around the neck (torso-top space). */
const drawScarfWrap: AttachmentDrawFn = (ctx, _socket, state) => {
  ctx.beginPath();
  ctx.ellipse(0, 4, 21, 7.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = NINJA.SCARF;
  ctx.fill();
  ctx.strokeStyle = state.palette.outline;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = NINJA.SCARF_SHADE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-14, 6);
  ctx.quadraticCurveTo(0, 10, 14, 6);
  ctx.stroke();
};

/** Two scarf tails streaming out behind the shoulder, waving and lifted by the swing. */
const drawScarfTails: AttachmentDrawFn = (ctx, _socket, state) => {
  const t = state.elapsedSec * NINJA.FLUTTER_SPEED * 0.6;
  const lift = state.swingRad * 18 + (state.isDancing ? -6 : 0);
  ctx.fillStyle = NINJA.SCARF;
  ctx.strokeStyle = state.palette.outline;
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 2; i += 1) {
    const y0 = 4 + i * 6;
    const len = 46 - i * 10;
    const wave = Math.sin(t + i * 1.3) * 5;
    ctx.beginPath();
    ctx.moveTo(-12, y0 - 3);
    ctx.quadraticCurveTo(-12 - len * 0.5, y0 - 6 + wave + lift * 0.5, -12 - len, y0 + wave * 1.4 + lift);
    ctx.lineTo(-12 - len + 3, y0 + 7 + wave * 1.4 + lift);
    ctx.quadraticCurveTo(-12 - len * 0.5, y0 + 4 + wave + lift * 0.5, -12, y0 + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
};

/** Light chest armor plate with rivets (torso-top space). */
const drawChestPlate: AttachmentDrawFn = (ctx, _socket, state) => {
  roundedRectPath(ctx, -27, 32, 19, 17, 4);
  ctx.fillStyle = NINJA.PLATE_DARK;
  ctx.fill();
  ctx.strokeStyle = state.palette.outline;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = state.palette.outline;
  ctx.beginPath();
  ctx.arc(-23.5, 35.5, 1.2, 0, Math.PI * 2);
  ctx.arc(-11.5, 35.5, 1.2, 0, Math.PI * 2);
  ctx.arc(-23.5, 45.5, 1.2, 0, Math.PI * 2);
  ctx.arc(-11.5, 45.5, 1.2, 0, Math.PI * 2);
  ctx.fill();
};

/** Bracer near the wrist (forearm space: +y runs from the elbow to the wrist). */
const drawBracer: AttachmentDrawFn = (ctx, _socket, state) => {
  roundedRectPath(ctx, -7.5, 26, 15, 16, 3);
  ctx.fillStyle = NINJA.GLOVE;
  ctx.fill();
  ctx.strokeStyle = state.palette.outline;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  roundedRectPath(ctx, -4.5, 29.5, 9, 9, 2);
  ctx.fillStyle = NINJA.PLATE;
  ctx.fill();
  ctx.stroke();
};

export const ninjaSkin: SkinDefinition = {
  id: 'ninja',
  displayName: getMessages('VI').skinDisplayNames.ninja,
  outfitStyle: 'ninjaGi',
  paletteOverrides: {
    shirt: '#2F3B5C',
    sleeve: '#2F3B5C',
    collar: '#D9D4C7',
    trim: '#1E2740',
    apronFill: NINJA.SCARF,
    apronTrim: NINJA.SCARF_SHADE,
    skirt: '#232C45',
    sock: '#E9E4DA',
    shoe: '#3B2820',
    glove: NINJA.GLOVE,
  },
  hairAccessoryOverride: { tieColor: NINJA.SCARF },
  boneAttachments: [
    vectorAttachment('neck', 'behindCharacter', drawScarfTails),
    vectorAttachment('faceMask', 'bodyLayer', drawHeadband),
    vectorAttachment('neck', 'bodyLayer', drawScarfWrap),
    vectorAttachment('torsoFront', 'bodyLayer', drawChestPlate),
    vectorAttachment('leftForearm', 'bodyLayer', drawBracer),
    vectorAttachment('rightForearm', 'bodyLayer', drawBracer),
  ],
  ambientParticles: {
    kind: 'leaf',
    count: 10,
    colors: ['#7BD389', '#A8E06C', '#5FB36F'],
    halfWidth: 130,
    top: -90,
    bottom: 160,
    fallSpeed: 30,
    swayAmplitude: 16,
    sizeMin: 3.2,
    sizeMax: 5.4,
    alpha: 0.85,
  },
};
