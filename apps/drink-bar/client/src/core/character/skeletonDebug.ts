import type { RigFrame } from './skeletonRig';
import type { BoneSockets, SkeletonPose, Vec2 } from './types';

/** Admin "Debug Skeleton": bones, joints, socket axes and IK targets over the character. */

const BONE_COLOR = '#00E1FF';
const JOINT_COLOR = '#FFE45C';
const AXIS_X_COLOR = '#FF4D6D';
const AXIS_Y_COLOR = '#4DFF88';
const TARGET_COLOR = '#FF8A00';
const SOCKET_AXIS_PX = 9;

function line(ctx: CanvasRenderingContext2D, a: Readonly<Vec2>, b: Readonly<Vec2>): void {
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
}

function joint(ctx: CanvasRenderingContext2D, p: Readonly<Vec2>, r: number): void {
  ctx.moveTo(p.x + r, p.y);
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
}

function drawSocketAxes(ctx: CanvasRenderingContext2D, sockets: Readonly<BoneSockets>): void {
  ctx.lineWidth = 1.5;
  for (const name in sockets) {
    const t = sockets[name as keyof BoneSockets];
    ctx.strokeStyle = AXIS_X_COLOR;
    ctx.beginPath();
    ctx.moveTo(t.e, t.f);
    ctx.lineTo(t.e + t.a * SOCKET_AXIS_PX, t.f + t.b * SOCKET_AXIS_PX);
    ctx.stroke();
    ctx.strokeStyle = AXIS_Y_COLOR;
    ctx.beginPath();
    ctx.moveTo(t.e, t.f);
    ctx.lineTo(t.e + t.c * SOCKET_AXIS_PX, t.f + t.d * SOCKET_AXIS_PX);
    ctx.stroke();
  }
}

function drawTarget(ctx: CanvasRenderingContext2D, target: Readonly<Vec2> | null | undefined): void {
  if (!target) return;
  ctx.strokeStyle = TARGET_COLOR;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(target.x - 6, target.y - 6);
  ctx.lineTo(target.x + 6, target.y + 6);
  ctx.moveTo(target.x + 6, target.y - 6);
  ctx.lineTo(target.x - 6, target.y + 6);
  ctx.stroke();
}

export function drawSkeletonDebug(ctx: CanvasRenderingContext2D, rig: Readonly<RigFrame>, pose: Readonly<SkeletonPose>): void {
  const j = rig.joints;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = BONE_COLOR;
  ctx.lineWidth = 3;
  ctx.beginPath();
  line(ctx, j.waist, j.neck);
  line(ctx, j.neck, j.headCenter);
  line(ctx, j.leftShoulder, j.rightShoulder);
  line(ctx, j.leftShoulder, j.leftElbow);
  line(ctx, j.leftElbow, j.leftWrist);
  line(ctx, j.rightShoulder, j.rightElbow);
  line(ctx, j.rightElbow, j.rightWrist);
  line(ctx, j.leftHip, j.rightHip);
  line(ctx, j.leftHip, j.leftKnee);
  line(ctx, j.leftKnee, j.leftAnkle);
  line(ctx, j.rightHip, j.rightKnee);
  line(ctx, j.rightKnee, j.rightAnkle);
  ctx.stroke();

  ctx.fillStyle = JOINT_COLOR;
  ctx.beginPath();
  joint(ctx, j.waist, 4);
  joint(ctx, j.neck, 3.5);
  joint(ctx, j.headCenter, 4);
  joint(ctx, j.leftShoulder, 3.5);
  joint(ctx, j.rightShoulder, 3.5);
  joint(ctx, j.leftElbow, 3.5);
  joint(ctx, j.rightElbow, 3.5);
  joint(ctx, j.leftWrist, 3);
  joint(ctx, j.rightWrist, 3);
  joint(ctx, j.leftHip, 3.5);
  joint(ctx, j.rightHip, 3.5);
  joint(ctx, j.leftKnee, 3.5);
  joint(ctx, j.rightKnee, 3.5);
  joint(ctx, j.leftAnkle, 3);
  joint(ctx, j.rightAnkle, 3);
  ctx.fill();

  drawSocketAxes(ctx, rig.sockets);
  drawTarget(ctx, pose.leftArm.handTarget);
  drawTarget(ctx, pose.rightArm.handTarget);
  drawTarget(ctx, pose.leftLeg.footTarget);
  drawTarget(ctx, pose.rightLeg.footTarget);
  ctx.restore();
}
