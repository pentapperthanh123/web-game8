import { DRINK_BAR_PALETTE } from '@shared/config';
import { getMessages } from '@shared/i18n';
import type { CharacterBlueprint, HairStrandConfig } from '../../core/character/types';

/**
 * The original barista, measured off the legacy drawing (drawBartender.ts): head 37 x 33 px centered 30 px above
 * the torso top, shoulders (±36, +22), waist pivot +74, hips (±15, +100), floor +154, arms 50 + 48 px, legs
 * 28 + 28 px, two round back-hair lobes and swept curtain bangs, solid dot eyes.
 */
function backLobe(anchorX: number): HairStrandConfig {
  return {
    kind: 'lobe',
    layer: 'back',
    anchorX,
    anchorY: 14,
    segmentCount: 1,
    segmentLength: 6,
    restAngle: 0,
    widthStart: 0,
    widthEnd: 0,
    lobeRadius: 19,
  };
}

export const classicBarista: CharacterBlueprint = {
  id: 'classicBarista',
  displayName: getMessages('VI').characterDisplayNames.classicBarista,
  proportions: {
    torsoHeight: 74,
    chestHalfWidth: 44,
    waistHalfWidth: 37,
    headRadiusX: 37,
    headRadiusY: 33,
    neckToHeadCenter: 30,
    shoulderHalfSpan: 36,
    shoulderDrop: 22,
    hipHalfSpan: 15,
    hipDrop: 26,
    upperArmLength: 50,
    forearmLength: 48,
    thighLength: 28,
    shinLength: 28,
    armWidth: 10.4,
    legWidth: 14,
    skirtLength: 32,
    skirtHemHalfWidth: 40,
  },
  basePalette: {
    skin: DRINK_BAR_PALETTE.SKIN,
    outline: DRINK_BAR_PALETTE.OUTLINE,
    hairMain: '#4B3227',
    hairHighlight: '#7A5444',
    eye: DRINK_BAR_PALETTE.OUTLINE,
    mouth: '#E47B92',
    blush: '#F48BA3',
    hairTie: '#F0788C',
  },
  hairConfig: {
    backStyle: 'twinLobes',
    bangStyle: 'sweptCurtain',
    tailStyle: 'none',
    strands: [backLobe(-28), backLobe(28)],
    stiffness: 60,
    damping: 7,
    gravity: 900,
    bangSwayGain: 0.2,
  },
  faceStyle: {
    eyeShape: 'dot',
    eyeSpacing: 14,
    eyeY: 5,
    eyeRadius: 4.6,
    browThickness: 0,
    browY: -6,
    mouthY: 14,
    blushStyle: 'oval',
    blushOffsetX: 20,
    blushY: 12,
  },
};
