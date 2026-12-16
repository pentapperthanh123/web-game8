import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getColliderBoxes,
  getNavAgentPosition,
  getNavNodePosition,
  NAV_DEBUG_APPROACH_NODES,
  navDebugRoutes,
  setNavDebugRecording,
  type ColliderBox2D,
} from '../core/salonNavigation';

/** Just above the floor and the rugs, so the lines never z-fight with them. */
const OVERLAY_Y = 0.015;
const BOX_COLOR = '#FF2D2D';
const APPROACH_COLOR = '#19C9B5';
const ROUTE_COLOR = '#FFD21F';
const APPROACH_RING_RADIUS_M = 0.12;
/** Route buffer: enough segments for every walker's polyline (debug only). */
const MAX_ROUTE_SEGMENTS = 2048;

function buildBoxOutline(boxes: readonly ColliderBox2D[]): THREE.BufferGeometry {
  const positions = new Float32Array(boxes.length * 8 * 3);
  let cursor = 0;
  const push = (x: number, z: number) => {
    positions[cursor] = x;
    positions[cursor + 1] = OVERLAY_Y;
    positions[cursor + 2] = z;
    cursor += 3;
  };
  for (const box of boxes) {
    push(box.minX, box.minZ);
    push(box.maxX, box.minZ);
    push(box.maxX, box.minZ);
    push(box.maxX, box.maxZ);
    push(box.maxX, box.maxZ);
    push(box.minX, box.maxZ);
    push(box.minX, box.maxZ);
    push(box.minX, box.minZ);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geometry;
}

/**
 * Floor overlay for checking the navigation (`?debugNav=1` or the admin's "Hiện Khung Va Chạm"):
 * red outlines = furniture boxes that block walking (before A* inflation), teal rings = Approach_*
 * points, yellow polylines = each walker's remaining A* route.
 */
export const NavDebugOverlay: React.FC = () => {
  const boxLinesRef = useRef<THREE.LineSegments>(null);
  const lastBoxesRef = useRef<readonly ColliderBox2D[] | null>(null);
  const approachGroupRef = useRef<THREE.Group>(null);
  const routeGeometry = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_ROUTE_SEGMENTS * 2 * 3), 3));
    geometry.setDrawRange(0, 0);
    return geometry;
  }, []);
  const ringGeometry = useMemo(() => new THREE.RingGeometry(APPROACH_RING_RADIUS_M * 0.75, APPROACH_RING_RADIUS_M, 24).rotateX(-Math.PI / 2), []);

  useEffect(() => {
    setNavDebugRecording(true);
    return () => {
      setNavDebugRecording(false);
      routeGeometry.dispose();
      ringGeometry.dispose();
      boxLinesRef.current?.geometry.dispose();
    };
  }, [routeGeometry, ringGeometry]);

  useFrame(() => {
    // Furniture boxes and Approach_* points change only when a model (re)registers its colliders
    const boxes = getColliderBoxes();
    const boxLines = boxLinesRef.current;
    if (boxLines && boxes !== lastBoxesRef.current) {
      lastBoxesRef.current = boxes;
      boxLines.geometry.dispose();
      boxLines.geometry = buildBoxOutline(boxes);
      approachGroupRef.current?.children.forEach((ring, index) => {
        const node = getNavNodePosition(NAV_DEBUG_APPROACH_NODES[index]);
        ring.position.set(node.x, OVERLAY_Y, node.z);
      });
    }

    const attribute = routeGeometry.getAttribute('position') as THREE.BufferAttribute;
    const positions = attribute.array as Float32Array;
    let segments = 0;
    const pushSegment = (ax: number, az: number, bx: number, bz: number) => {
      if (segments >= MAX_ROUTE_SEGMENTS) return;
      const offset = segments * 6;
      positions[offset] = ax;
      positions[offset + 1] = OVERLAY_Y;
      positions[offset + 2] = az;
      positions[offset + 3] = bx;
      positions[offset + 4] = OVERLAY_Y;
      positions[offset + 5] = bz;
      segments += 1;
    };
    navDebugRoutes.forEach((route, agentId) => {
      const waypoints = route.waypoints;
      if (waypoints.length === 0) return;
      const agent = getNavAgentPosition(agentId);
      let prevX = agent ? agent.x : waypoints[0].x;
      let prevZ = agent ? agent.z : waypoints[0].z;
      for (const point of waypoints) {
        pushSegment(prevX, prevZ, point.x, point.z);
        prevX = point.x;
        prevZ = point.z;
      }
    });
    routeGeometry.setDrawRange(0, segments * 2);
    attribute.needsUpdate = true;
  });

  return (
    <group name="nav_debug_overlay" renderOrder={10}>
      <lineSegments ref={boxLinesRef}>
        <lineBasicMaterial color={BOX_COLOR} depthTest={false} transparent />
      </lineSegments>
      <lineSegments geometry={routeGeometry} frustumCulled={false}>
        <lineBasicMaterial color={ROUTE_COLOR} depthTest={false} transparent />
      </lineSegments>
      <group ref={approachGroupRef}>
        {NAV_DEBUG_APPROACH_NODES.map((nodeId) => (
          <mesh key={nodeId} geometry={ringGeometry}>
            <meshBasicMaterial color={APPROACH_COLOR} depthTest={false} transparent side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
    </group>
  );
};
