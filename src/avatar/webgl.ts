/** One-time WebGL support probe. OWNER: avatar. */
let webgl: boolean | null = null;

/** True when the browser can create a WebGL context (false in jsdom and very old devices). */
export function canUseWebGL(): boolean {
  if (webgl !== null) return webgl;
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof WebGLRenderingContext === 'undefined') {
    webgl = false;
    return webgl;
  }
  try {
    const c = document.createElement('canvas');
    const ctx = c.getContext('webgl2') ?? c.getContext('webgl');
    webgl = !!ctx;
    // Release the probe context right away (browsers cap live WebGL contexts).
    ctx?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webgl = false;
  }
  return webgl;
}
