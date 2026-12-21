/** `window.__tidy` is installed by src/core/test-hooks.ts when the URL has `?e2e`. */
declare global {
  interface Window {
    __tidy?: Record<string, unknown>;
  }
}
export {};
