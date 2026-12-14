/**
 * Image cache for skin attachments that use a PNG / WebP (`BoneAttachment.spriteUrl`). The first request starts
 * the load and returns null; later frames get the decoded image. Failed URLs are remembered and never retried.
 */
const spriteImages = new Map<string, HTMLImageElement>();
const failedSprites = new Set<string>();

export function getCachedSprite(url: string): HTMLImageElement | null {
  if (failedSprites.has(url) || typeof Image === 'undefined') return null;
  let image = spriteImages.get(url);
  if (!image) {
    image = new Image();
    image.decoding = 'async';
    image.onerror = () => {
      failedSprites.add(url);
      spriteImages.delete(url);
    };
    image.src = url;
    spriteImages.set(url, image);
  }
  return image.complete && image.naturalWidth > 0 ? image : null;
}

/** Starts loading every sprite of a skin ahead of time (call when the skin is picked). */
export function preloadSprites(urls: readonly string[]): void {
  for (let i = 0; i < urls.length; i += 1) getCachedSprite(urls[i]);
}
