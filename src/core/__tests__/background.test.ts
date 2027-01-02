import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";

it("lowers the priority of the script and of the engines it starts", () => {
  const code = `import("./scripts/background.ts").then(async () => {
    const { execFileSync } = await import("node:child_process");
    const child = execFileSync(process.execPath, ["-p", "os.getPriority()"], { encoding: "utf8" });
    console.log(JSON.stringify([(await import("node:os")).getPriority(), Number(child)]));
  })`;
  const [own, child] = JSON.parse(execFileSync(process.execPath, ["--import", "tsx", "-e", code], { encoding: "utf8" }));
  expect(own).toBeGreaterThanOrEqual(10);
  expect(child).toBe(own);
});
