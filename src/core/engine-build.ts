// Which Stockfish build this runtime can load. Both give the same output, line by line, for the
// same position and nodes (engine-build.test.ts); they differ in speed only, so they share the
// cache (AnalysisSettings.engineId).

/** The npm package's build: any WebAssembly SIMD. Safari has nothing better (WebKit 26.5). */
export const BASE_BUILD = "lite-single";
/** Ours, with relaxed SIMD (engine/README.md): Chrome, Edge, Firefox, Node. */
export const FAST_BUILD = "lite-relaxed";

/** (module (func (result v128) … i32x4.relaxed_dot_i8x16_i7x16_add_s)) with three zero vectors. */
const PROBE = [0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 19, 1, 17, 0, 65, 0, 253, 15, 65, 0, 253, 15, 65, 0, 253, 15, 253, 147, 2, 11];

export function engineBuild(): string {
  return WebAssembly.validate(new Uint8Array(PROBE)) ? FAST_BUILD : BASE_BUILD;
}
