import { getMessages } from '@shared/i18n';
import { getDrinkBarTheme } from '@shared/themes';
import type { AttachmentDrawFn, SkinDefinition } from '../../core/character/types';
import { drawSantaHat } from '../../engine/drawThemeDecor';
import { HEAD_TOP_TO_CENTER_PX, vectorAttachment } from './attachmentHelpers';

/** Santa hat of the Noel theme (legacy barista placement: 11 px above the head center, x1.32). */
const SANTA_HAT = { DY: -11, SCALE: 1.32, BASE_TILT: 0.04, SWAY_SPEED: 3.2, SWING_TILT: 0.35, SWING_BOUNCE: 4 } as const;
const HOLLY = { LEAF: '#5E9E6E', BERRY: '#D94B57' } as const;

/** The pompom tip bobs on its own spring: the hat's sway follows the accessory swing of the head. */
const drawNoelHat: AttachmentDrawFn = (ctx, _socket, state) => {
  ctx.translate(0, HEAD_TOP_TO_CENTER_PX);
  const sway = state.elapsedSec * SANTA_HAT.SWAY_SPEED + state.swingRad * SANTA_HAT.SWING_BOUNCE + state.beatPulse;
  drawSantaHat(ctx, 0, SANTA_HAT.DY, SANTA_HAT.SCALE, SANTA_HAT.BASE_TILT + state.swingRad * SANTA_HAT.SWING_TILT, sway);
};

/** Holly sprig pinned on the left apron strap (torso-top space). */
const drawHollyPin: AttachmentDrawFn = (ctx, _socket, state) => {
  ctx.strokeStyle = state.palette.outline;
  ctx.lineWidth = 1.4;
  ctx.fillStyle = HOLLY.LEAF;
  ctx.beginPath();
  ctx.ellipse(-21, 20, 5.5, 2.6, -0.5, 0, Math.PI * 2);
  ctx.ellipse(-13, 20, 5.5, 2.6, 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = HOLLY.BERRY;
  ctx.beginPath();
  ctx.arc(-18.5, 17.5, 2.4, 0, Math.PI * 2);
  ctx.arc(-15, 17.8, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
};

const NOEL_THEME = getDrinkBarTheme('noel').palette;

export const noelSkin: SkinDefinition = {
  id: 'noel',
  displayName: getMessages('VI').skinDisplayNames.noel,
  linkedThemeId: 'noel',
  outfitStyle: 'barista',
  paletteOverrides: {
    shirt: '#FFFDF9',
    sleeve: '#FFFDF9',
    apronFill: NOEL_THEME.apronFill,
    apronTrim: NOEL_THEME.apronTrim,
    apronBow: NOEL_THEME.apronBow,
    apronHasFurTrim: NOEL_THEME.apronHasFurTrim,
    skirt: '#8E2D38',
    sock: '#FFF9FA',
    shoe: '#5E3A2E',
  },
  boneAttachments: [
    vectorAttachment('headTop', 'bodyLayer', drawNoelHat),
    vectorAttachment('torsoFront', 'bodyLayer', drawHollyPin),
  ],
};
