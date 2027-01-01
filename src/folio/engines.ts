// All browser entry points share these limits, including the cover calibration and a single game.
import { workerTransport } from "@/core/browser";
import { EnginePool } from "@/core/engine";
import { BASE_BUILD, engineBuild } from "@/core/engine-build";
import { devicePlan } from "./mobile";

export const browserPlan = () => devicePlan(navigator);
export const selectedBuild = (plan: ReturnType<typeof devicePlan>) => plan.small && plan.maxWorkers === 1 ? BASE_BUILD : engineBuild();

export function browserPool(workers: number, plan = browserPlan()) {
  const size = Math.max(1, Math.min(plan.maxWorkers, workers));
  const baseline = () => workerTransport(`/engine/stockfish-19-${BASE_BUILD}.js`);
  const build = selectedBuild(plan);
  // Both binaries declare a 128 MiB initial memory. Bound the total hash by worker count:
  // changing 16 MiB per engine changes the search tree, invalidating cached evaluations.
  return new EnginePool(
    () => workerTransport(`/engine/stockfish-19-${build}.js`),
    size, 16, plan.small ? 100 : undefined, plan.small ? baseline : undefined,
  );
}
