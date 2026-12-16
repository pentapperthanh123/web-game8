let cachedSupport: boolean | null = null;

/** True when the browser can create a WebGL2/WebGL context (checked once per page). */
export function isWebGLAvailable(): boolean {
  if (cachedSupport !== null) return cachedSupport;
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    cachedSupport = Boolean(context);
    (context as WebGLRenderingContext | null)?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch (error) {
    console.warn('[nail-spa] WebGL probe failed', error);
    cachedSupport = false;
  }
  return cachedSupport;
}
