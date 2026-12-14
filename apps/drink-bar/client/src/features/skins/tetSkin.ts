import { getMessages } from '@shared/i18n';
import { blossomPath } from '../../core/character/canvasShapes';
import type { AttachmentDrawFn, SkinDefinition } from '../../core/character/types';
import { drawTetHeadpiece } from '../../engine/drawTetDecor';
import { HEAD_TOP_TO_CENTER_PX, vectorAttachment } from './attachmentHelpers';

/** Khăn đóng / mấn Tết headpiece of the Tết theme (legacy barista placement: 11 px above center, x1.28). */
const HEADPIECE = { DY: -11, SCALE: 1.28, BASE_TILT: 0.02, SWAY_SPEED: 3.2, SWING_TILT: 0.3, SWING_BOUNCE: 4 } as const;
const BLOSSOM = { PETAL: '#FFB7C9', CENTER: '#F6C344' } as const;

const drawTetHeadwear: AttachmentDrawFn = (ctx, _socket, state) => {
  ctx.translate(0, HEAD_TOP_TO_CENTER_PX);
  const sway = state.elapsedSec * HEADPIECE.SWAY_SPEED + state.swingRad * HEADPIECE.SWING_BOUNCE + state.beatPulse;
  drawTetHeadpiece(ctx, 0, HEADPIECE.DY, HEADPIECE.SCALE, HEADPIECE.BASE_TILT + state.swingRad * HEADPIECE.SWING_TILT, sway);
};

/** Peach blossom (hoa đào) hair pin above the left ear (Classic head-center space). */
const drawPeachBlossomPin: AttachmentDrawFn = (ctx, _socket, state) => {
  const x = -33;
  const y = -6;
  blossomPath(ctx, x, y, 8, state.elapsedSec * 0.4);
  ctx.fillStyle = BLOSSOM.PETAL;
  ctx.fill();
  ctx.strokeStyle = state.palette.outline;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 2.4, 0, Math.PI * 2);
  ctx.fillStyle = BLOSSOM.CENTER;
  ctx.fill();
};

export const tetSkin: SkinDefinition = {
  id: 'tet',
  displayName: getMessages('VI').skinDisplayNames.tet,
  linkedThemeId: 'tet',
  outfitStyle: 'aoDai',
  paletteOverrides: {
    shirt: '#D93B3B',
    sleeve: '#D93B3B',
    collar: '#F6C344',
    trim: '#F6C344',
    skirt: '#FFF4E0',
    sock: '#FFF9FA',
    shoe: '#C13B37',
    apronFill: '#DF5550',
    apronTrim: '#C13B37',
    apronBow: '#F6C85F',
  },
  hairAccessoryOverride: { tieColor: '#F6C344' },
  boneAttachments: [
    vectorAttachment('headTop', 'bodyLayer', drawTetHeadwear),
    vectorAttachment('headBack', 'bodyLayer', drawPeachBlossomPin),
  ],
  ambientParticles: {
    kind: 'petal',
    count: 12,
    colors: ['#FFB7C9', '#FFD1DC', '#FF9EB5'],
    halfWidth: 125,
    top: -95,
    bottom: 170,
    fallSpeed: 26,
    swayAmplitude: 14,
    sizeMin: 2.6,
    sizeMax: 4.6,
    alpha: 0.9,
  },
};
