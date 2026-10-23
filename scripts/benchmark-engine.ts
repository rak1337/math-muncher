import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { colorizerFromWasm } from "../src/wasm-color";
import { executeJob, type ComputeJob } from "../src/compute-job";
const started = performance.now();
const { instance } = await WebAssembly.instantiate(
  await readFile(new URL("../src/engine/numerics.wasm", import.meta.url)),
);
const wasm = colorizerFromWasm(instance);
console.log(
  `WASM file read + instantiation: ${(performance.now() - started).toFixed(2)} ms`,
);
for (const expression of ["z^2", "sin(z)", "1/z"]) {
  const job: ComputeJob = {
    kind: "plot",
    expression,
    mode: "complex",
    parameters: { a: 1, b: 1, c: 1 },
    extent: 4,
    resolution: 256,
  };
  const samples = { js: [] as number[], wasm: [] as number[] };
  for (let run = 0; run < 12; run++)
    for (const engine of run % 2
      ? (["wasm", "js"] as const)
      : (["js", "wasm"] as const)) {
      const start = performance.now();
      executeJob(job, () => {}, engine === "wasm" ? wasm : undefined);
      if (run >= 2) samples[engine].push(performance.now() - start);
    }
  const median = (values: number[]) => {
    values.sort((a, b) => a - b);
    return (values[4] + values[5]) / 2;
  };
  const js = median(samples.js),
    rust = median(samples.wasm);
  console.log(
    `${expression}: JS ${js.toFixed(2)} ms, WASM ${rust.toFixed(2)} ms, ratio ${(js / rust).toFixed(2)}x (whole raster, warmed median, 256²)`,
  );
}
