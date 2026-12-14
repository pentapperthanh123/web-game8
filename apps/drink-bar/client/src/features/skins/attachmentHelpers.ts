import type { AttachmentDrawFn, AttachmentLayer, BoneAttachment, BoneName } from '../../core/character/types';

/**
 * Head accessories here are drawn in Classic head-center coordinates (y = 0 at the head center, the legacy
 * numbers). Pinned on `headTop`, whose origin is the top of the head, they move down by the Classic head radius.
 */
export const HEAD_TOP_TO_CENTER_PX = 33;

/** A vector accessory on a bone with no extra offset (pass `placement` to move / rotate / scale it). */
export function vectorAttachment(
  bone: BoneName,
  layer: AttachmentLayer,
  drawVector: AttachmentDrawFn,
  placement: Partial<Pick<BoneAttachment, 'offsetX' | 'offsetY' | 'pivotX' | 'pivotY' | 'scale' | 'rotation'>> = {}
): BoneAttachment {
  return {
    bone,
    layer,
    offsetX: placement.offsetX ?? 0,
    offsetY: placement.offsetY ?? 0,
    pivotX: placement.pivotX ?? 0,
    pivotY: placement.pivotY ?? 0,
    scale: placement.scale ?? 1,
    rotation: placement.rotation ?? 0,
    drawVector,
  };
}

/** A PNG / WebP accessory centered on the bone socket (loaded and cached by the sprite cache). */
export function spriteAttachment(
  bone: BoneName,
  layer: AttachmentLayer,
  spriteUrl: string,
  width: number,
  height: number,
  placement: Partial<Pick<BoneAttachment, 'offsetX' | 'offsetY' | 'pivotX' | 'pivotY' | 'scale' | 'rotation'>> = {}
): BoneAttachment {
  return {
    bone,
    layer,
    offsetX: placement.offsetX ?? 0,
    offsetY: placement.offsetY ?? 0,
    pivotX: placement.pivotX ?? 0,
    pivotY: placement.pivotY ?? 0,
    scale: placement.scale ?? 1,
    rotation: placement.rotation ?? 0,
    spriteUrl,
    spriteWidth: width,
    spriteHeight: height,
  };
}
