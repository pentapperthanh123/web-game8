import { DRINK_BAR_PALETTE } from '@shared/config';
import { getMessages } from '@shared/i18n';
import type { CharacterBlueprint } from '../../core/character/types';

/**
 * Second model: bigger chibi head, big sparkly anime eyes, long hair with a high ponytail and two side locks on
 * springs. The torso keeps the Classic shoulder / waist layout so every skin and the legacy work arms fit it.
 */
export const chibiGirlBarista: CharacterBlueprint = {
  id: 'chibiGirlBarista',
  displayName: getMessages('VI').characterDisplayNames.chibiGirlBarista,
  proportions: {
    torsoHeight: 74,
    chestHalfWidth: 42,
    waistHalfWidth: 35,
    headRadiusX: 42,
    headRadiusY: 38,
    neckToHeadCenter: 33,
    shoulderHalfSpan: 36,
    shoulderDrop: 22,
    hipHalfSpan: 14,
    hipDrop: 26,
    upperArmLength: 50,
    forearmLength: 48,
    thighLength: 28,
    shinLength: 28,
    armWidth: 10,
    legWidth: 13,
    skirtLength: 34,
    skirtHemHalfWidth: 43,
  },
  basePalette: {
    skin: DRINK_BAR_PALETTE.SKIN,
    outline: DRINK_BAR_PALETTE.OUTLINE,
    hairMain: '#6B3E2E',
    hairHighlight: '#A8664B',
    eye: '#7B4FA6',
    mouth: '#E86A87',
    blush: '#FF8FAB',
    hairTie: '#FF7EB6',
  },
  hairConfig: {
    backStyle: 'longFlow',
    bangStyle: 'bluntChibi',
    tailStyle: 'highPonytail',
    strands: [
      // High ponytail (first strand = the tail: its root carries the hair tie)
      {
        kind: 'lock',
        layer: 'back',
        anchorX: 30,
        anchorY: -26,
        segmentCount: 6,
        segmentLength: 10,
        restAngle: -0.75,
        widthStart: 18,
        widthEnd: 5,
        lobeRadius: 0,
      },
      // Side locks framing the face
      {
        kind: 'lock',
        layer: 'front',
        anchorX: -37,
        anchorY: -2,
        segmentCount: 3,
        segmentLength: 9,
        restAngle: 0.08,
        widthStart: 10,
        widthEnd: 4,
        lobeRadius: 0,
      },
      {
        kind: 'lock',
        layer: 'front',
        anchorX: 37,
        anchorY: -2,
        segmentCount: 3,
        segmentLength: 9,
        restAngle: -0.08,
        widthStart: 10,
        widthEnd: 4,
        lobeRadius: 0,
      },
    ],
    stiffness: 38,
    damping: 5.2,
    gravity: 900,
    bangSwayGain: 0.3,
  },
  faceStyle: {
    eyeShape: 'anime',
    eyeSpacing: 16,
    eyeY: 9,
    eyeRadius: 6.4,
    browThickness: 1.8,
    browY: -6,
    mouthY: 22,
    blushStyle: 'lines',
    blushOffsetX: 24,
    blushY: 17,
  },
};
