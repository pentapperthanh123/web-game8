import type { DanceStyle } from './types';

export const POSE_TUNER_HAND_SPRITES = [
  'open',
  'fist',
  'handSealPoint',
  'handSealCross',
  'flatPalmDown',
  'blade',
  'fingerHeart',
  'wave',
  'holdCup',
  'holdShaker',
  'none',
] as const;

export type PoseTunerHandSprite = (typeof POSE_TUNER_HAND_SPRITES)[number];

export const POSE_TUNER_HAND_LABELS: Readonly<Record<PoseTunerHandSprite, string>> = {
  open: 'Mở (open)',
  fist: 'Nắm đấm (fist)',
  handSealPoint: 'Kết ấn chỉ (handSealPoint)',
  handSealCross: 'Kết ấn chéo (handSealCross)',
  flatPalmDown: 'Úp lòng bàn tay (flatPalmDown)',
  blade: 'Chém cạnh tay (blade)',
  fingerHeart: 'Bắn tim (fingerHeart)',
  wave: 'Vẫy tay (wave)',
  holdCup: 'Cầm ly (holdCup)',
  holdShaker: 'Cầm shaker (holdShaker)',
  none: 'Ẩn bàn tay (none)',
};

export const POSE_TUNER_ARM_LAYERS = ['front', 'back'] as const;
export type PoseTunerArmLayer = (typeof POSE_TUNER_ARM_LAYERS)[number];

export const POSE_TUNER_ARM_LAYER_LABELS: Readonly<Record<PoseTunerArmLayer, string>> = {
  front: 'Trước thân (front)',
  back: 'Sau thân (back)',
};

export const POSE_TUNER_LIMITS = {
  ANGLE_DEG: { min: -180, max: 180, step: 1 },
  IK_X: { min: 180, max: 540, step: 1 },
  IK_Y: { min: 340, max: 700, step: 1 },
  HEAD_TILT_DEG: { min: -45, max: 45, step: 1 },
  PELVIS_OFFSET_X: { min: -80, max: 80, step: 1 },
  PELVIS_OFFSET_Y: { min: -80, max: 80, step: 1 },
  KNEE_DEG: { min: -90, max: 90, step: 1 },
  SCRUB_RATIO: { min: 0, max: 1, step: 0.005 },
} as const;

export interface PoseTunerArmOverride {
  shoulderDeg: number;
  elbowDeg: number;
  wristDeg: number;
  useIk: boolean;
  handTargetX: number;
  handTargetY: number;
  armLayer: PoseTunerArmLayer;
  handSprite: PoseTunerHandSprite;
}

export interface PoseTunerState {
  enabled: boolean;
  danceStyle: DanceStyle;
  isPaused: boolean;
  scrubRatio: number;
  debugJoints: boolean;
  overridePose: boolean;
  leftArm: PoseTunerArmOverride;
  rightArm: PoseTunerArmOverride;
  headTiltDeg: number;
  pelvisOffsetY: number;
  pelvisOffsetX: number;
  kneeDeg: number;
}

const DEFAULT_LEFT_ARM: PoseTunerArmOverride = {
  shoulderDeg: 25,
  elbowDeg: -20,
  wristDeg: 0,
  useIk: false,
  handTargetX: 300,
  handTargetY: 575,
  armLayer: 'front',
  handSprite: 'open',
};

const DEFAULT_RIGHT_ARM: PoseTunerArmOverride = {
  shoulderDeg: -25,
  elbowDeg: 20,
  wristDeg: 0,
  useIk: false,
  handTargetX: 420,
  handTargetY: 575,
  armLayer: 'front',
  handSprite: 'open',
};

export const DEFAULT_POSE_TUNER_STATE: PoseTunerState = {
  enabled: false,
  danceStyle: 'lang_la',
  isPaused: true,
  scrubRatio: 0,
  debugJoints: true,
  overridePose: false,
  leftArm: DEFAULT_LEFT_ARM,
  rightArm: DEFAULT_RIGHT_ARM,
  headTiltDeg: 0,
  pelvisOffsetY: 0,
  pelvisOffsetX: 0,
  kneeDeg: 0,
};

export function createDefaultPoseTunerState(): PoseTunerState {
  return {
    ...DEFAULT_POSE_TUNER_STATE,
    leftArm: { ...DEFAULT_LEFT_ARM },
    rightArm: { ...DEFAULT_RIGHT_ARM },
  };
}

export function createDisabledPoseTunerState(base?: Readonly<PoseTunerState>): PoseTunerState {
  const source = base ?? DEFAULT_POSE_TUNER_STATE;
  return {
    ...source,
    enabled: false,
    isPaused: false,
    debugJoints: false,
    overridePose: false,
    leftArm: { ...source.leftArm },
    rightArm: { ...source.rightArm },
  };
}

const KNOWN_HAND_SPRITES = new Set<string>(POSE_TUNER_HAND_SPRITES);
const KNOWN_ARM_LAYERS = new Set<string>(POSE_TUNER_ARM_LAYERS);
const KNOWN_DANCE_STYLES = new Set<DanceStyle>([
  'heart_sway',
  'groove_wave',
  'party_hype',
  'super_spin',
  'hay_hay',
  'lang_la',
  'meo_meo',
  'rua_tay',
  'chat_thit',
  'tinh_tang',
  'cuoi_ngua',
  'apt',
]);

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function normalizeHandSprite(value: unknown, fallback: PoseTunerHandSprite): PoseTunerHandSprite {
  if (typeof value === 'string' && KNOWN_HAND_SPRITES.has(value)) {
    return value as PoseTunerHandSprite;
  }
  return fallback;
}

function normalizeArmLayer(value: unknown, fallback: PoseTunerArmLayer): PoseTunerArmLayer {
  if (typeof value === 'string' && KNOWN_ARM_LAYERS.has(value)) {
    return value as PoseTunerArmLayer;
  }
  return fallback;
}

function normalizeArmOverride(
  input: unknown,
  fallback: Readonly<PoseTunerArmOverride>
): PoseTunerArmOverride {
  if (!input || typeof input !== 'object') {
    return { ...fallback };
  }
  const raw = input as Partial<Record<keyof PoseTunerArmOverride, unknown>>;
  return {
    shoulderDeg: clampFinite(
      raw.shoulderDeg,
      POSE_TUNER_LIMITS.ANGLE_DEG.min,
      POSE_TUNER_LIMITS.ANGLE_DEG.max,
      fallback.shoulderDeg
    ),
    elbowDeg: clampFinite(
      raw.elbowDeg,
      POSE_TUNER_LIMITS.ANGLE_DEG.min,
      POSE_TUNER_LIMITS.ANGLE_DEG.max,
      fallback.elbowDeg
    ),
    wristDeg: clampFinite(
      raw.wristDeg,
      POSE_TUNER_LIMITS.ANGLE_DEG.min,
      POSE_TUNER_LIMITS.ANGLE_DEG.max,
      fallback.wristDeg
    ),
    useIk: typeof raw.useIk === 'boolean' ? raw.useIk : fallback.useIk,
    handTargetX: clampFinite(
      raw.handTargetX,
      POSE_TUNER_LIMITS.IK_X.min,
      POSE_TUNER_LIMITS.IK_X.max,
      fallback.handTargetX
    ),
    handTargetY: clampFinite(
      raw.handTargetY,
      POSE_TUNER_LIMITS.IK_Y.min,
      POSE_TUNER_LIMITS.IK_Y.max,
      fallback.handTargetY
    ),
    armLayer: normalizeArmLayer(raw.armLayer, fallback.armLayer),
    handSprite: normalizeHandSprite(raw.handSprite, fallback.handSprite),
  };
}

export function normalizePoseTunerState(input: unknown): PoseTunerState {
  if (!input || typeof input !== 'object') {
    return createDefaultPoseTunerState();
  }
  const raw = input as Partial<Record<keyof PoseTunerState, unknown>>;
  const styleCandidate = raw.danceStyle;
  const danceStyle: DanceStyle =
    typeof styleCandidate === 'string' && KNOWN_DANCE_STYLES.has(styleCandidate as DanceStyle)
      ? (styleCandidate as DanceStyle)
      : DEFAULT_POSE_TUNER_STATE.danceStyle;

  return {
    enabled: Boolean(raw.enabled),
    danceStyle,
    isPaused: typeof raw.isPaused === 'boolean' ? raw.isPaused : DEFAULT_POSE_TUNER_STATE.isPaused,
    scrubRatio: clampFinite(
      raw.scrubRatio,
      POSE_TUNER_LIMITS.SCRUB_RATIO.min,
      POSE_TUNER_LIMITS.SCRUB_RATIO.max,
      DEFAULT_POSE_TUNER_STATE.scrubRatio
    ),
    debugJoints:
      typeof raw.debugJoints === 'boolean' ? raw.debugJoints : DEFAULT_POSE_TUNER_STATE.debugJoints,
    overridePose: Boolean(raw.overridePose),
    leftArm: normalizeArmOverride(raw.leftArm, DEFAULT_LEFT_ARM),
    rightArm: normalizeArmOverride(raw.rightArm, DEFAULT_RIGHT_ARM),
    headTiltDeg: clampFinite(
      raw.headTiltDeg,
      POSE_TUNER_LIMITS.HEAD_TILT_DEG.min,
      POSE_TUNER_LIMITS.HEAD_TILT_DEG.max,
      DEFAULT_POSE_TUNER_STATE.headTiltDeg
    ),
    pelvisOffsetY: clampFinite(
      raw.pelvisOffsetY,
      POSE_TUNER_LIMITS.PELVIS_OFFSET_Y.min,
      POSE_TUNER_LIMITS.PELVIS_OFFSET_Y.max,
      DEFAULT_POSE_TUNER_STATE.pelvisOffsetY
    ),
    pelvisOffsetX: clampFinite(
      raw.pelvisOffsetX,
      POSE_TUNER_LIMITS.PELVIS_OFFSET_X.min,
      POSE_TUNER_LIMITS.PELVIS_OFFSET_X.max,
      DEFAULT_POSE_TUNER_STATE.pelvisOffsetX
    ),
    kneeDeg: clampFinite(
      raw.kneeDeg,
      POSE_TUNER_LIMITS.KNEE_DEG.min,
      POSE_TUNER_LIMITS.KNEE_DEG.max,
      DEFAULT_POSE_TUNER_STATE.kneeDeg
    ),
  };
}

function formatArmSnippet(arm: Readonly<PoseTunerArmOverride>): string {
  const lines = [
    `    shoulderAngle: degToRad(${Math.round(arm.shoulderDeg)}),`,
    `    elbowAngle: degToRad(${Math.round(arm.elbowDeg)}),`,
    `    wristAngle: degToRad(${Math.round(arm.wristDeg)}),`,
    `    armLayer: '${arm.armLayer}',`,
    `    handSprite: '${arm.handSprite}',`,
  ];
  if (arm.useIk) {
    lines.push(`    handTarget: { x: ${Math.round(arm.handTargetX)}, y: ${Math.round(arm.handTargetY)} },`);
  }
  return lines.join('\n');
}

/**
 * Formats the current manual pose into a clean TypeScript keyframe object ready to paste into a dance module.
 */
export function formatPoseKeyframeSnippet(state: Readonly<PoseTunerState>): string {
  const kneeDeg = Math.round(state.kneeDeg);
  return [
    '{',
    `  // dance: '${state.danceStyle}', scrub: ${Math.round(state.scrubRatio * 100)}%`,
    '  pelvis: {',
    `    offsetX: ${Math.round(state.pelvisOffsetX)},`,
    `    offsetY: ${Math.round(state.pelvisOffsetY)},`,
    '  },',
    '  head: {',
    `    tilt: degToRad(${Math.round(state.headTiltDeg)}),`,
    '  },',
    '  leftArm: {',
    formatArmSnippet(state.leftArm),
    '  },',
    '  rightArm: {',
    formatArmSnippet(state.rightArm),
    '  },',
    '  legs: {',
    `    leftKneeAngle: degToRad(${kneeDeg}),`,
    `    rightKneeAngle: degToRad(${kneeDeg}),`,
    '  },',
    '},',
  ].join('\n');
}
