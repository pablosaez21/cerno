/** A real GPU adapter. Software adapters (SwiftShader) are far slower than WASM. Without one Maia runs
 *  on WASM; with one it may still, if the session cannot be created (see maia-worker.ts). */
export async function hardwareGpu(): Promise<boolean> {
  const nav = navigator as unknown as { gpu?: { requestAdapter(): Promise<{ isFallbackAdapter?: boolean; info?: { architecture?: string } } | null> } };
  const adapter = await nav.gpu?.requestAdapter().catch(() => null);
  if (!adapter || adapter.isFallbackAdapter) return false;
  return adapter.info?.architecture !== "swiftshader";
}
