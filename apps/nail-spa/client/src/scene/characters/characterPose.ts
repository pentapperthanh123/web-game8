import type { VRM } from '@pixiv/three-vrm';
import { CHARACTER_TUNING, type TechnicianClipName } from '@shared/constants/scene';
import type { LoadedCharacter, RiggedCharacter } from '../../core/vrmLoader';
import type { ChibiRig } from '../models/chibiTechnician';

export interface PoseFrame {
  isWalking: boolean;
  isWorking: boolean;
  /** Clip for the rigged technician (walk, idle, a step's work clip or an admin test clip). */
  clip: TechnicianClipName;
  elapsed: number;
  delta: number;
}

const BOB_HEIGHT = 0.015;
const WALK_BOB_HEIGHT = 0.03;
const WALK_SWING = 0.55;
const WORK_REACH = -0.95;
const WORK_SWING = 0.3;
const VRM_ARM_REST = 1.15;
const VRM_WORK_ELBOW = 1.1;

function animateProcedural(rig: ChibiRig, pose: PoseFrame): void {
  const { elapsed } = pose;
  const bobSpeed = CHARACTER_TUNING.IDLE_BOB_SPEED * (pose.isWalking ? 4 : 1);
  const bobHeight = pose.isWalking ? WALK_BOB_HEIGHT : BOB_HEIGHT;
  rig.root.position.y = Math.abs(Math.sin(elapsed * bobSpeed)) * bobHeight;
  rig.head.rotation.z = Math.sin(elapsed * CHARACTER_TUNING.IDLE_BOB_SPEED * 0.5) * 0.06;

  if (pose.isWorking) {
    const wave = Math.sin(elapsed * CHARACTER_TUNING.WORK_ARM_SPEED);
    rig.leftArm.rotation.x = WORK_REACH + wave * WORK_SWING;
    rig.rightArm.rotation.x = WORK_REACH - wave * WORK_SWING;
    rig.head.rotation.x = 0.25;
    return;
  }
  const swing = pose.isWalking ? Math.sin(elapsed * bobSpeed) * WALK_SWING : Math.sin(elapsed) * 0.05;
  rig.leftArm.rotation.x = swing;
  rig.rightArm.rotation.x = -swing;
  rig.head.rotation.x = 0;
}

function animateVrm(vrm: VRM, pose: PoseFrame): void {
  const humanoid = vrm.humanoid;
  const leftUpperArm = humanoid.getNormalizedBoneNode('leftUpperArm');
  const rightUpperArm = humanoid.getNormalizedBoneNode('rightUpperArm');
  const rightLowerArm = humanoid.getNormalizedBoneNode('rightLowerArm');
  const leftLowerArm = humanoid.getNormalizedBoneNode('leftLowerArm');
  const spine = humanoid.getNormalizedBoneNode('spine');
  const wave = Math.sin(pose.elapsed * CHARACTER_TUNING.WORK_ARM_SPEED);
  // Normalised VRM bones start in T-pose: bring the arms down, then bend the elbows to work
  if (leftUpperArm) leftUpperArm.rotation.set(pose.isWorking ? -0.6 : 0, 0, -VRM_ARM_REST);
  if (rightUpperArm) rightUpperArm.rotation.set(pose.isWorking ? -0.6 : 0, 0, VRM_ARM_REST);
  if (leftLowerArm) leftLowerArm.rotation.set(0, pose.isWorking ? VRM_WORK_ELBOW + wave * 0.2 : 0, 0);
  if (rightLowerArm) rightLowerArm.rotation.set(0, pose.isWorking ? -VRM_WORK_ELBOW + wave * 0.2 : 0, 0);
  if (spine) spine.rotation.set(pose.isWorking ? 0.15 : 0, 0, Math.sin(pose.elapsed) * 0.03);
  vrm.update(pose.delta);
}

/** Cross-fades to the clip for the current state (only when it changes), then advances the mixer. */
function animateRigged(character: RiggedCharacter, pose: PoseFrame): void {
  const clipName = pose.clip;
  if (clipName !== character.currentClip) {
    const next = character.actions.get(clipName);
    const previous = character.currentClip ? character.actions.get(character.currentClip) : undefined;
    if (next) {
      next.reset().setEffectiveWeight(1).fadeIn(CHARACTER_TUNING.CLIP_FADE_S).play();
      previous?.fadeOut(CHARACTER_TUNING.CLIP_FADE_S);
    }
    character.currentClip = clipName;
  }
  character.mixer.update(pose.delta);
}

/** Idle bob, walk swing and "working hands" for whichever character kind is loaded. */
export function animateCharacterPose(character: LoadedCharacter, pose: PoseFrame): void {
  if (character.kind === 'rigged') {
    animateRigged(character, pose);
    return;
  }
  if (character.kind === 'procedural') {
    animateProcedural(character.rig, pose);
    return;
  }
  if (character.kind === 'vrm') {
    animateVrm(character.vrm, pose);
    return;
  }
  character.root.position.y = Math.abs(Math.sin(pose.elapsed * CHARACTER_TUNING.IDLE_BOB_SPEED)) * BOB_HEIGHT;
}
