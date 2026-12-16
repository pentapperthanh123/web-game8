import * as THREE from 'three';
import { MODEL_NODE_NAMES, type ToolName } from '@shared/constants/scene';
import {
  createHandTools,
  disposeHandTools,
  handToolState,
  resolveToolSocket,
  showHandTool,
  type HandTools,
} from './handTools';

export { createHandTools, disposeHandTools, handToolState, resolveToolSocket, showHandTool, type HandTools };

/**
 * Contact tip offset inside each tool's local space so working tips sit within
 * 0.008m-0.015m of the customer surface without clipping through skin or nails.
 */
export const TOOL_TIP_OFFSETS: Partial<Record<string, THREE.Vector3>> = {
  [MODEL_NODE_NAMES.NAIL_FILE]: new THREE.Vector3(0, 0, -0.052),
  [MODEL_NODE_NAMES.NAIL_BRUSH]: new THREE.Vector3(0, 0, -0.068),
  [MODEL_NODE_NAMES.SHOWER_HEAD]: new THREE.Vector3(0, -0.016, -0.082),
  [MODEL_NODE_NAMES.HAIR_DRYER]: new THREE.Vector3(0, 0.02, -0.095),
  [MODEL_NODE_NAMES.WARM_TOWEL]: new THREE.Vector3(0, -0.015, -0.045),
};

const PALM_CONTACT_LOCAL = new THREE.Vector3(0, 0.04, 0);

/** Computes the active working contact point in world space (held tool tip or hand palm). */
export function resolveToolTipWorldPosition(
  toolObj: THREE.Object3D | null,
  toolName: ToolName | null,
  handBone: THREE.Object3D,
  out: THREE.Vector3
): THREE.Vector3 {
  const tipOffset = toolName ? TOOL_TIP_OFFSETS[toolName] : undefined;
  if (toolObj && tipOffset) {
    toolObj.updateWorldMatrix(true, false);
    return toolObj.localToWorld(out.copy(tipOffset));
  }
  handBone.updateWorldMatrix(true, false);
  return handBone.localToWorld(out.copy(PALM_CONTACT_LOCAL));
}
