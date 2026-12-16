// Pose authoring: aim bones at world directions (with twist) or set local Euler rotations, then
// convert to local quaternions for glTF rotation tracks. Rest rotations are identity.
import * as THREE from 'three';

function restDir(bone) {
  return new THREE.Vector3(bone.tail[0] - bone.head[0], bone.tail[1] - bone.head[1], bone.tail[2] - bone.head[2]).normalize();
}

/**
 * spec: { [bone]: { aim?: [x,y,z], twist?: rad, euler?: [x,y,z], quat?: [x,y,z,w] (local) } }
 * Returns { [bone]: THREE.Quaternion } local rotations for every bone of the skeleton.
 */
export function solvePose(skel, spec) {
  const world = new Map();
  const local = {};
  const visit = (b) => {
    if (world.has(b.name)) return;
    const parentWorld = b.parent ? (visit(skel.byName.get(b.parent)), world.get(b.parent)) : new THREE.Quaternion();
    const s = spec[b.name];
    let q;
    if (s?.aim) {
      const target = new THREE.Vector3(...s.aim).normalize();
      const wq = new THREE.Quaternion().setFromUnitVectors(restDir(b), target);
      if (s.twist) wq.premultiply(new THREE.Quaternion().setFromAxisAngle(target, s.twist));
      q = parentWorld.clone().invert().multiply(wq);
    } else if (s?.quat) {
      q = new THREE.Quaternion(...s.quat);
    } else if (s?.euler) {
      q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...s.euler, 'XYZ'));
    } else {
      q = new THREE.Quaternion();
    }
    local[b.name] = q;
    world.set(b.name, parentWorld.clone().multiply(q));
  };
  skel.bones.forEach(visit);
  return local;
}

/**
 * keys: [[t, spec], ...] ; bones animated = union of spec keys (plus their descendants are implicit).
 * Every bone named in any key, and every ancestor-driven aim chain, gets a track.
 */
export function clipFromPoses(skel, name, keys, { loop = true, duration, extraTracks = [] } = {}) {
  const frames = loop ? [...keys, [duration, keys[0][1]]] : keys;
  const solved = frames.map(([t, spec]) => [t, solvePose(skel, spec)]);
  const animated = new Set(frames.flatMap(([, spec]) => Object.keys(spec)));
  // Aimed bones depend on their parents' world rotation; children of animated bones whose own
  // spec is an aim must be re-solved, which solvePose already does per frame.
  const tracks = [];
  for (const bone of animated) {
    const times = [];
    const values = [];
    let prev = null;
    for (const [t, pose] of solved) {
      const q = pose[bone].clone();
      if (prev && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      prev = q;
      times.push(t);
      values.push(q.x, q.y, q.z, q.w);
    }
    tracks.push({ bone, times, values });
  }
  return { name, duration: frames[frames.length - 1][0], tracks: [...tracks, ...extraTracks] };
}

/** Sample a closed curve as keys: fn(phase 0..1) -> spec, `count` steps over `duration`. */
export function cyclicKeys(duration, count, fn) {
  return Array.from({ length: count }, (_, i) => [(duration * i) / count, fn(i / count)]);
}
