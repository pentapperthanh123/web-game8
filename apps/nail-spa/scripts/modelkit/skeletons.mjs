// Skeleton specs (model space, metres, character faces +Z, left = +X) measured from ortho renders.
const TORSO = { seed: 0.12, radiusScale: 2 };
const LIMB = { seed: 0.04 };

function mirrorSide(spec) {
  const flip = (p) => (p ? [-p[0], p[1], p[2]] : undefined);
  return {
    ...spec,
    name: spec.name.replace('.L', '.R'),
    parent: spec.parent?.replace('.L', '.R'),
    head: flip(spec.head),
    tail: flip(spec.tail),
  };
}

function withMirror(leftSpecs) {
  return [...leftSpecs, ...leftSpecs.map(mirrorSide)];
}

export function technicianSkeleton() {
  return [
    { name: 'Root', parent: null, head: [0, 0, 0], deform: false },
    { name: 'Pelvis', parent: 'Root', head: [0, 0.47, 0.03], blend: 0.05, ...TORSO },
    { name: 'Spine', parent: 'Pelvis', head: [0, 0.56, 0.045], blend: 0.06, ...TORSO },
    { name: 'Chest', parent: 'Spine', head: [0, 0.65, 0.05], blend: 0.06, ...TORSO },
    { name: 'Neck', parent: 'Chest', head: [0, 0.75, 0.045], blend: 0.03, seed: 0.04 },
    { name: 'Head', parent: 'Neck', head: [0, 0.795, 0.03], tail: [0, 1.1, 0], blend: 0.025, seed: 0.3, radiusScale: 3, seedMinY: 0.8 },
    ...withMirror([
      { name: 'Shoulder.L', parent: 'Chest', head: [0.03, 0.725, 0.045], blend: 0.03, seed: 0.035 },
      { name: 'UpperArm.L', parent: 'Shoulder.L', head: [0.115, 0.71, 0.03], blend: 0.055, ...LIMB },
      { name: 'Forearm.L', parent: 'UpperArm.L', head: [0.147, 0.62, -0.035], blend: 0.03, ...LIMB },
      { name: 'Hand.L', parent: 'Forearm.L', head: [0.124, 0.566, 0.0], tail: [0.089, 0.523, 0.038], blend: 0.02, seed: 0.035 },
      { name: 'Socket_Hand.L', parent: 'Hand.L', head: [0.1, 0.548, 0.012], deform: false },
      { name: 'Thigh.L', parent: 'Pelvis', head: [0.05, 0.44, 0.03], blend: 0.05, ...LIMB },
      { name: 'Shin.L', parent: 'Thigh.L', head: [0.042, 0.27, 0.03], blend: 0.035, ...LIMB },
      { name: 'Foot.L', parent: 'Shin.L', head: [0.055, 0.085, 0.0], tail: [0.065, 0.01, 0.11], blend: 0.025, ...LIMB },
    ]),
  ];
}

export function customerSkeleton() {
  return [
    { name: 'Root', parent: null, head: [0, 0, 0], deform: false },
    { name: 'Pelvis', parent: 'Root', head: [0, 0.37, 0.09], blend: 0.05, ...TORSO },
    { name: 'Spine', parent: 'Pelvis', head: [0, 0.46, 0.1], blend: 0.06, ...TORSO },
    { name: 'Chest', parent: 'Spine', head: [0, 0.55, 0.1], blend: 0.06, ...TORSO },
    { name: 'Neck', parent: 'Chest', head: [0, 0.655, 0.09], blend: 0.03, seed: 0.04 },
    { name: 'Head', parent: 'Neck', head: [0, 0.7, 0.08], tail: [0, 1.0, 0.05], blend: 0.025, seed: 0.3, radiusScale: 3, seedMinY: 0.725 },
    ...withMirror([
      { name: 'Shoulder.L', parent: 'Chest', head: [0.035, 0.645, 0.09], blend: 0.03, seed: 0.035 },
      { name: 'UpperArm.L', parent: 'Shoulder.L', head: [0.125, 0.655, 0.095], blend: 0.035, ...LIMB },
      { name: 'Forearm.L', parent: 'UpperArm.L', head: [0.222, 0.637, 0.14], blend: 0.03, ...LIMB },
      { name: 'Hand.L', parent: 'Forearm.L', head: [0.192, 0.795, 0.175], tail: [0.19, 0.885, 0.18], blend: 0.02, seed: 0.035 },
      { name: 'Socket_Hand.L', parent: 'Hand.L', head: [0.19, 0.83, 0.175], deform: false },
      { name: 'Thigh.L', parent: 'Pelvis', head: [0.045, 0.345, 0.09], blend: 0.05, ...LIMB },
      { name: 'Shin.L', parent: 'Thigh.L', head: [0.042, 0.17, 0.07], blend: 0.035, ...LIMB },
      { name: 'Foot.L', parent: 'Shin.L', head: [0.042, 0.05, 0.055], tail: [0.045, 0.01, 0.14], blend: 0.025, ...LIMB },
    ]),
  ];
}
