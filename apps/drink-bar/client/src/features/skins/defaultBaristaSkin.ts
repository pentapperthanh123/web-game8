import { getMessages } from '@shared/i18n';
import { getDrinkBarTheme } from '@shared/themes';
import { roundedRectPath } from '../../core/character/canvasShapes';
import type { AttachmentDrawFn, SkinDefinition } from '../../core/character/types';
import { HEAD_TOP_TO_CENTER_PX, vectorAttachment } from './attachmentHelpers';

const CAP = {
  CROWN: '#7D4D4A',
  BUTTON: '#F7C95B',
  VISOR: '#F4A6BE',
  EMBLEM: '#FFF9FA',
  EMBLEM_DOT: '#F0788C',
  TAG: '#FFF9FA',
  TAG_STRIPE: '#F0788C',
  TAG_TEXT: 'rgba(59, 40, 32, 0.55)',
} as const;

/** Barista cap of the legacy drawing: cocoa crown, gold button, pastel visor and emblem. */
const drawBaristaCap: AttachmentDrawFn = (ctx, _socket, state) => {
  const outline = state.palette.outline;
  ctx.translate(0, HEAD_TOP_TO_CENTER_PX);
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, -10, 38, Math.PI * 1.03, Math.PI * 1.97, false);
  ctx.closePath();
  ctx.fillStyle = CAP.CROWN;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -49, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = CAP.BUTTON;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-38, -11);
  ctx.quadraticCurveTo(0, -22, 42, -11);
  ctx.quadraticCurveTo(10, -3, -38, -11);
  ctx.closePath();
  ctx.fillStyle = CAP.VISOR;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -26, 7, 0, Math.PI * 2);
  ctx.fillStyle = CAP.EMBLEM;
  ctx.fill();
  ctx.lineWidth = 1.9;
  ctx.stroke();
  ctx.fillStyle = CAP.EMBLEM_DOT;
  ctx.beginPath();
  ctx.arc(0, -26, 2.8, 0, Math.PI * 2);
  ctx.fill();
};

/** Small name tag clipped on the apron bib (torso-top space). */
const drawNameTag: AttachmentDrawFn = (ctx, _socket, state) => {
  roundedRectPath(ctx, 7, 31, 16, 10, 2.5);
  ctx.fillStyle = CAP.TAG;
  ctx.fill();
  ctx.strokeStyle = state.palette.outline;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = CAP.TAG_STRIPE;
  ctx.fillRect(8, 32, 14, 2.4);
  ctx.strokeStyle = CAP.TAG_TEXT;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(10, 37);
  ctx.lineTo(20, 37);
  ctx.stroke();
};

const DEFAULT_THEME = getDrinkBarTheme('default').palette;

export const defaultBaristaSkin: SkinDefinition = {
  id: 'defaultBarista',
  displayName: getMessages('VI').skinDisplayNames.defaultBarista,
  linkedThemeId: 'default',
  outfitStyle: 'barista',
  paletteOverrides: {
    shirt: '#FFFDF9',
    sleeve: '#FFFDF9',
    apronFill: DEFAULT_THEME.apronFill,
    apronTrim: DEFAULT_THEME.apronTrim,
    apronBow: DEFAULT_THEME.apronBow,
    apronHasFurTrim: DEFAULT_THEME.apronHasFurTrim,
    skirt: '#6E483B',
    sock: '#FFF9FA',
    shoe: '#7D4D4A',
  },
  boneAttachments: [
    vectorAttachment('headTop', 'bodyLayer', drawBaristaCap),
    vectorAttachment('torsoFront', 'bodyLayer', drawNameTag),
  ],
};
