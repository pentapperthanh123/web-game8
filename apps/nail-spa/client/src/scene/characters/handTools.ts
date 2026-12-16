import * as THREE from 'three';
import { HAND_TOOL_NAMES, type ToolName } from '@shared/constants/scene';
import { cloneWithMaterials } from '../../core/modelLoader';
import type { LoadedCharacter } from '../../core/vrmLoader';

export interface HandTools {
  tools: Map<ToolName, THREE.Object3D>;
  shown: ToolName | null;
}

/**
 * Read by the stations every frame: while the technician holds the tools, the stations
 * hide their own floating dryer / nail brush so a tool is never shown twice.
 */
export const handToolState: { isHeldByTechnician: boolean; shownTool: ToolName | null; shownObject: THREE.Object3D | null } = {
  isHeldByTechnician: false,
  /** Tool currently in the technician's hand, so a station can hide its docked copy. */
  shownTool: null,
  /** The held tool's object, so a station can emit water / air from its working end. */
  shownObject: null,
};

/** Procedural chibi: the hand sphere sits at the end of the arm group (see chibiTechnician.ts). */
const PROCEDURAL_HAND_Y = -0.27;

/**
 * Where tools attach. The rigged GLB has Socket_Hand.R; the procedural chibi gets a socket at
 * its hand, turned so the tools' -Z (working end) follows the arm. VRM models carry no tools.
 */
export function resolveToolSocket(character: LoadedCharacter): THREE.Object3D | null {
  if (character.kind === 'rigged') return character.toolSocket;
  if (character.kind !== 'procedural') return null;
  const socket = new THREE.Object3D();
  socket.name = 'tool_socket';
  socket.position.set(0, PROCEDURAL_HAND_Y, 0);
  socket.rotation.x = -Math.PI / 2;
  character.rig.rightArm.add(socket);
  return socket;
}

/** Clones every hand tool from spa_tools into the socket, all hidden. */
export function createHandTools(socket: THREE.Object3D, toolsRoot: THREE.Object3D): HandTools {
  const tools = new Map<ToolName, THREE.Object3D>();
  for (const name of HAND_TOOL_NAMES) {
    const source = toolsRoot.getObjectByName(name);
    if (!source) continue;
    const tool = cloneWithMaterials(source);
    tool.visible = false;
    socket.add(tool);
    tools.set(name, tool);
  }
  return { tools, shown: null };
}

/** Shows one tool (or none); a no-op when nothing changes, so it is safe to call every frame. */
export function showHandTool(handTools: HandTools, name: ToolName | null): void {
  if (handTools.shown === name) return;
  if (handTools.shown) {
    const previous = handTools.tools.get(handTools.shown);
    if (previous) previous.visible = false;
  }
  const next = name ? handTools.tools.get(name) : undefined;
  if (next) next.visible = true;
  handTools.shown = name;
  handToolState.shownTool = next ? name : null;
  handToolState.shownObject = next ?? null;
}

export function disposeHandTools(handTools: HandTools): void {
  handTools.tools.forEach((tool) => {
    tool.removeFromParent();
    tool.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      materials.forEach((material) => material.dispose());
    });
  });
  handTools.tools.clear();
  handTools.shown = null;
  handToolState.shownTool = null;
  handToolState.shownObject = null;
}
