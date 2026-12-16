import type { ServiceStepId } from '../core/types';
import { MODEL_NODE_NAMES, type CustomerExpression, type TechnicianClipName, type ToolName } from './scene';

/** What the technician does from `from` (0..1 of the step) until the next action of the same step. */
export interface TechnicianAction {
  from: number;
  clip: TechnicianClipName;
  /** Tool in the right hand (Socket_Hand.R); null = hands only. */
  tool: ToolName | null;
}

const NO_TOOL = null;

/**
 * Technician choreography per service step (technician_rigged.glb clips). Timings follow the
 * flows in constants/services.ts: nail 32 s, hair 22 s, herbal 35 s, facial 26 s, pedicure 29 s.
 */
export const STEP_ACTIONS: Record<ServiceStepId, TechnicianAction[]> = {
  // Làm nail — hand onto the cushion, file, paint nail by nail, charm, UV, showcase
  nailPrep: [{ from: 0, clip: 'nail_prep', tool: NO_TOOL }],
  nailFile: [{ from: 0, clip: 'nail_file', tool: MODEL_NODE_NAMES.NAIL_FILE }],
  nailPaint: [{ from: 0, clip: 'nail_paint', tool: MODEL_NODE_NAMES.NAIL_BRUSH }],
  nailCharm: [{ from: 0, clip: 'nail_detail', tool: MODEL_NODE_NAMES.NAIL_BRUSH }],
  nailCure: [{ from: 0, clip: 'nail_cure', tool: NO_TOOL }],
  nailShowcase: [{ from: 0, clip: 'nail_showcase', tool: NO_TOOL }],
  // Gội thường — shower, foam massage, rinse, blow-dry
  hairWet: [{ from: 0, clip: 'wash_rinse', tool: MODEL_NODE_NAMES.SHOWER_HEAD }],
  hairFoam: [{ from: 0, clip: 'wash_massage', tool: NO_TOOL }],
  hairRinse: [{ from: 0, clip: 'wash_rinse', tool: MODEL_NODE_NAMES.SHOWER_HEAD }],
  hairDry: [{ from: 0, clip: 'wash_dry', tool: MODEL_NODE_NAMES.HAIR_DRYER }],
  // Gội dưỡng sinh — open the points, halo water, herbal acupressure, warm towel, rinse + dry
  herbalOpen: [{ from: 0, clip: 'wash_massage', tool: NO_TOOL }],
  herbalHalo: [{ from: 0, clip: 'wash_halo_rinse', tool: NO_TOOL }],
  herbalAcupressure: [{ from: 0, clip: 'wash_acupressure', tool: NO_TOOL }],
  herbalTowel: [{ from: 0, clip: 'wash_warm_towel', tool: NO_TOOL }],
  herbalFinish: [
    { from: 0, clip: 'wash_rinse', tool: MODEL_NODE_NAMES.SHOWER_HEAD },
    { from: 0.45, clip: 'wash_dry', tool: MODEL_NODE_NAMES.HAIR_DRYER },
  ],
  // Spa mặt — steam, mask / cucumbers, lifting massage, remove + glow
  faceSteam: [{ from: 0, clip: 'spa_steam', tool: NO_TOOL }],
  faceMask: [{ from: 0, clip: 'spa_mask', tool: NO_TOOL }],
  faceMassage: [{ from: 0, clip: 'spa_massage', tool: NO_TOOL }],
  faceGlow: [
    { from: 0, clip: 'spa_mask', tool: NO_TOOL },
    { from: 0.4, clip: 'spa_finish', tool: NO_TOOL },
  ],
  // Móng chân — herbal soak, scrub + file, paint the toes, foot massage (seated on the low stool)
  pediSoak: [{ from: 0, clip: 'nail_prep', tool: NO_TOOL }],
  pediScrub: [
    { from: 0, clip: 'wash_massage', tool: NO_TOOL },
    { from: 0.5, clip: 'nail_file', tool: MODEL_NODE_NAMES.NAIL_FILE },
  ],
  pediPaint: [{ from: 0, clip: 'nail_paint', tool: MODEL_NODE_NAMES.NAIL_BRUSH }],
  pediMassage: [{ from: 0, clip: 'spa_massage', tool: NO_TOOL }],
};

/** Allocation-free lookup of the action active at `stepProgress` (0..1). */
export function resolveTechnicianAction(stepId: ServiceStepId, stepProgress: number): TechnicianAction {
  const actions = STEP_ACTIONS[stepId];
  let current = actions[0];
  for (const action of actions) {
    if (stepProgress >= action.from) current = action;
  }
  return current;
}

export const IDLE_AT_RECEPTION_CLIP: TechnicianClipName = 'idle_welcome';
export const WALK_CLIP: TechnicianClipName = 'walk';
/** How long an admin "test animation" button overrides the technician's clip. */
export const CLIP_TEST_DURATION_MS = 4500;

/** Customer expression per step (customer_rigged.glb morph targets); unlisted steps keep the station default. */
export const STEP_EXPRESSION: Partial<Record<ServiceStepId, CustomerExpression>> = {
  nailPrep: 'face_smile',
  nailFile: 'face_smile',
  nailPaint: 'face_smile',
  nailCharm: 'face_happy',
  nailCure: 'face_smile',
  nailShowcase: 'face_happy',
  faceGlow: 'face_smile',
  hairDry: 'face_smile',
  pediPaint: 'face_smile',
  pediMassage: 'face_happy',
};

/** Tool shown with a clip when the admin plays it on its own (first step that uses the clip). */
export const TOOL_BY_CLIP: ReadonlyMap<TechnicianClipName, ToolName | null> = new Map(
  Object.values(STEP_ACTIONS)
    .flat()
    .reverse()
    .map((action) => [action.clip, action.tool])
);
