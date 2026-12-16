import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { getSalonMetrics } from '../environment/salonAnchors';
import type { MattressKind } from './CustomerAvatar';

const CLOTH_THICKNESS_M = 0.008;
const CLOTH_SEGMENTS_X = 20;
const CLOTH_SEGMENTS_Z = 16;
/** Side fall curve: low enough to round over the chibi's narrow legs instead of standing up like a tunnel. */
const EDGE_DROP_POWER = 2.4;

const BLANKET_COLORS = {
  SPA_MAIN: '#F6C6D4',
  WASH_MAIN: '#F5E5D9',
  FOLD_CUFF: '#FFF8FB',
} as const;

interface BlanketSpec {
  width: number;
  length: number;
  zCenter: number;
  baseLiftY: number;
  /** Station-local group height; set when the blanket is fitted to a visible station bed instead of the mattress metric. */
  absoluteY?: number;
  slopeRad: number;
  /** How far the side hems fall (m): brings them down to ~2 cm above the mattress. */
  edgeDrop: number;
  color: string;
}

/**
 * Fitted to the reclined customer's measured body profile (scripts/blender/audit_salon.py
 * `*_body_profile`: highest body point above the mattress per 5 cm along station-local Z).
 * Wash: thighs 0.20–0.23 m, toes 0.256 m, belly ends at z≈0.10, feet end at z≈0.35.
 * Spa: re-fitted to the visible facial_station bed (see `spa` below).
 * Each blanket starts below the belly, ends just past the toes and clears the body by ~1 cm.
 */
const BLANKET_SPECS: Record<MattressKind, BlanketSpec> = {
  // Fitted to the guest on the facial_station bed (RECLINE_FIT.spa): legs z 0.15-0.42, leg tops 0.46-0.50 m
  spa: {
    width: 0.44,
    length: 0.34,
    zCenter: 0.29,
    baseLiftY: 0.13,
    absoluteY: 0.406,
    slopeRad: 0,
    edgeDrop: 0.2,
    color: BLANKET_COLORS.SPA_MAIN,
  },
  wash: {
    width: 0.44,
    length: 0.3,
    zCenter: 0.25,
    baseLiftY: 0.16,
    slopeRad: 0,
    edgeDrop: 0.23,
    color: BLANKET_COLORS.WASH_MAIN,
  },
};

function evaluateClothPoint(u: number, v: number, spec: BlanketSpec): [number, number, number] {
  const x = u * (spec.width * 0.5);
  const z = (v - 0.5) * spec.length;
  // Soft arched leg contour draping gently down onto mattress at edges with subtle woven cloth folds
  const edgeDrop = -spec.edgeDrop * Math.pow(Math.abs(u), EDGE_DROP_POWER);
  const legContour = 0.022 * Math.cos(u * Math.PI * 1.5) * (1 - 0.55 * Math.abs(u)) * (1 - 0.28 * v);
  const clothFold = 0.006 * Math.sin(u * Math.PI * 5 + v * 2.2) * Math.pow(Math.abs(u), 1.25);
  const legSlope = -v * Math.sin(spec.slopeRad) * spec.length * 0.35;
  const y = 0.092 + edgeDrop + legContour + clothFold + legSlope;
  return [x, y, z];
}

/**
 * Generates a real 0.008m-thick contoured cloth sheet (top surface + underside + closed stitched rim)
 * hugging the customer's thighs & knees cleanly without thick balloon volume.
 */
function buildThinClothGeometry(spec: BlanketSpec): THREE.BufferGeometry {
  const cols = CLOTH_SEGMENTS_X + 1;
  const rows = CLOTH_SEGMENTS_Z + 1;
  const surfaceVerts = cols * rows;
  const positions = new Float32Array(surfaceVerts * 2 * 3);
  const indices: number[] = [];

  for (let iz = 0; iz < rows; iz += 1) {
    const v = iz / CLOTH_SEGMENTS_Z;
    for (let ix = 0; ix < cols; ix += 1) {
      const u = (ix / CLOTH_SEGMENTS_X) * 2 - 1;
      const [x, y, z] = evaluateClothPoint(u, v, spec);
      const topIdx = (iz * cols + ix) * 3;
      const botIdx = (surfaceVerts + iz * cols + ix) * 3;
      positions[topIdx] = x;
      positions[topIdx + 1] = y + CLOTH_THICKNESS_M * 0.5;
      positions[topIdx + 2] = z;
      positions[botIdx] = x;
      positions[botIdx + 1] = y - CLOTH_THICKNESS_M * 0.5;
      positions[botIdx + 2] = z;
    }
  }

  for (let iz = 0; iz < CLOTH_SEGMENTS_Z; iz += 1) {
    for (let ix = 0; ix < CLOTH_SEGMENTS_X; ix += 1) {
      const a = iz * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      // Top cloth surface (+Y normal)
      indices.push(a, c, b, b, c, d);
      // Bottom cloth surface (-Y normal)
      const ba = surfaceVerts + a;
      const bb = surfaceVerts + b;
      const bc = surfaceVerts + c;
      const bd = surfaceVerts + d;
      indices.push(ba, bb, bc, bb, bd, bc);
    }
  }

  // Stitch the 4 perimeter edges closed for crisp 0.008m cloth rim
  const stitchEdge = (t0: number, t1: number) => {
    const b0 = surfaceVerts + t0;
    const b1 = surfaceVerts + t1;
    indices.push(t0, t1, b1, t0, b1, b0);
  };
  for (let ix = 0; ix < CLOTH_SEGMENTS_X; ix += 1) {
    stitchEdge(ix, ix + 1);
    const lastRow = CLOTH_SEGMENTS_Z * cols;
    stitchEdge(lastRow + ix + 1, lastRow + ix);
  }
  for (let iz = 0; iz < CLOTH_SEGMENTS_Z; iz += 1) {
    stitchEdge((iz + 1) * cols, iz * cols);
    stitchEdge(iz * cols + CLOTH_SEGMENTS_X, (iz + 1) * cols + CLOTH_SEGMENTS_X);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

interface BedBlanketDrapeProps {
  mattressKind: MattressKind;
}

/** Thin 0.008m contoured fabric drape with gentle folds hugging a reclined customer's lower body & knees. */
export const BedBlanketDrape: React.FC<BedBlanketDrapeProps> = ({ mattressKind }) => {
  const { spaMattressTopY, washMattressTopY } = getSalonMetrics();
  const topY = mattressKind === 'spa' ? spaMattressTopY : washMattressTopY;
  const spec = BLANKET_SPECS[mattressKind];
  const clothGeometry = useMemo(() => buildThinClothGeometry(spec), [spec]);

  useEffect(() => () => clothGeometry.dispose(), [clothGeometry]);

  return (
    <group name={`${mattressKind}_active_blanket`} position={[0, spec.absoluteY ?? topY + spec.baseLiftY, spec.zCenter]}>
      <mesh geometry={clothGeometry} receiveShadow>
        <meshStandardMaterial color={spec.color} roughness={0.91} />
      </mesh>
      {/* Delicate folded pastel-cream upper hem tucked smoothly inside waist contour */}
      <mesh position={[0, 0.094, -spec.length * 0.47]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.012, spec.width * 0.4, 6, 12]} />
        <meshStandardMaterial color={BLANKET_COLORS.FOLD_CUFF} roughness={0.9} />
      </mesh>
    </group>
  );
};
