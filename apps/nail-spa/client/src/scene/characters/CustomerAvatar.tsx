import React, { useEffect, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { RECLINE_FIT } from '@shared/constants/scene';
import { getSalonMetrics, subscribeSalonMetrics } from '../environment/salonAnchors';

const MATTRESS_CLEARANCE_M = 0.02;
const LIE_FLAT_X_RAD = -Math.PI / 2;

export type MattressKind = 'spa' | 'wash';

/**
 * Aligns a reclined customer rig onto a bed cushion using Box3 measurement:
 * rotates horizontally onto her back (-PI/2 around X) and offsets Y so the back rests at mattressTopY + 0.015m.
 */
export function alignReclinedCustomer(guestRoot: THREE.Object3D, mattressKind: MattressKind, localBasePos: THREE.Vector3): void {
  const { spaMattressTopY, washMattressTopY } = getSalonMetrics();
  const targetTopY = mattressKind === 'spa' ? spaMattressTopY : washMattressTopY;

  const fit = RECLINE_FIT[mattressKind];
  guestRoot.rotation.order = 'YXZ';
  guestRoot.rotation.x = LIE_FLAT_X_RAD + fit.TILT_RAD;
  guestRoot.position.copy(localBasePos);
  if (fit.BASE_Y !== undefined) {
    // Height fitted to the visible bed: no Box3 snap onto a mattress measured elsewhere
    guestRoot.position.y += fit.BASE_Y;
    guestRoot.updateWorldMatrix(true, true);
    return;
  }
  guestRoot.updateWorldMatrix(true, true);

  const box = new THREE.Box3().setFromObject(guestRoot);
  if (box.isEmpty() || !Number.isFinite(box.min.y)) return;
  const deltaY = targetTopY + MATTRESS_CLEARANCE_M - box.min.y;
  guestRoot.position.y += deltaY;
  guestRoot.updateWorldMatrix(true, true);
}

interface CustomerAvatarProps {
  object: THREE.Object3D;
  mattressKind: MattressKind;
  isReclined?: boolean;
  baseOffset?: [number, number, number];
  children?: React.ReactNode;
}

/** Places a customer rig standing or Box3-aligned cleanly atop a spa or wash cushion. */
export const CustomerAvatar: React.FC<CustomerAvatarProps> = ({
  object,
  mattressKind,
  isReclined = true,
  baseOffset = [0, 0, 0],
  children,
}) => {
  const holderRef = useRef<THREE.Group>(null);
  const [baseX, baseY, baseZ] = baseOffset;

  useLayoutEffect(() => {
    const holder = holderRef.current;
    if (!holder) return;
    if (!isReclined) {
      holder.rotation.set(0, 0, 0);
      holder.position.set(baseX, baseY, baseZ);
      return;
    }
    alignReclinedCustomer(holder, mattressKind, new THREE.Vector3(baseX, baseY, baseZ));
  }, [object, mattressKind, isReclined, baseX, baseY, baseZ]);

  useEffect(() => {
    if (!isReclined) return undefined;
    return subscribeSalonMetrics(() => {
      const holder = holderRef.current;
      if (!holder) return;
      alignReclinedCustomer(holder, mattressKind, new THREE.Vector3(baseX, baseY, baseZ));
    });
  }, [mattressKind, isReclined, baseX, baseY, baseZ]);

  return (
    <group ref={holderRef}>
      <primitive object={object} />
      {children}
    </group>
  );
};
