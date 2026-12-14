import { DRINK_BAR_PALETTE } from '@shared/config';
import { getMessages } from '@shared/i18n';
import { CHARACTER_TUNING } from '../../core/character/characterTuning';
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
    headRadiusX: Math.round(37 * CHARACTER_TUNING.headScale),
    headRadiusY: Math.round(33 * CHARACTER_TUNING.headScale),
    neckToHeadCenter: 30,
    shoulderHalfSpan: 36,
    shoulderDrop: 22,
    hipHalfSpan: 15,
    hipDrop: 26,
    upperArmLength: CHARACTER_TUNING.upperArm.length,
    forearmLength: CHARACTER_TUNING.forearm.length,
    thighLength: CHARACTER_TUNING.thigh.length,
    shinLength: CHARACTER_TUNING.shin.length,
    armWidth: CHARACTER_TUNING.upperArm.width,
    legWidth: CHARACTER_TUNING.thigh.width,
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
    stiffness: CHARACTER_TUNING.springStiffness,
    damping: CHARACTER_TUNING.springDamping,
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
