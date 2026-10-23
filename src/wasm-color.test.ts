import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { colorizerFromWasm } from "./wasm-color";
import { domainColor } from "./research-plot-math";
import { executeJob, type ComputeJob } from "./compute-job";
test("Rust/WASM preserves undefined domains and reference raster colours across scales and branch cuts", async () => {
  const { instance } = await WebAssembly.instantiate(
    await readFile(new URL("./engine/numerics.wasm", import.meta.url)),
  );
  const color = colorizerFromWasm(instance);
  for (const value of [
    null,
    { re: NaN, im: 0 },
    { re: Infinity, im: 1 },
    { re: 0, im: 0 },
  ])
    assert.deepEqual(color(value), domainColor(value));
  for (let exponent = -14; exponent <= 14; exponent++)
    for (let angle = -32; angle <= 32; angle++) {
      const t = (angle * Math.PI) / 32,
        m = 10 ** exponent,
        value = { re: m * Math.cos(t), im: m * Math.sin(t) };
      const expected = domainColor(value),
        actual = color(value);
      actual.forEach((channel, i) =>
        assert.ok(
          Math.abs(channel - expected[i]) <= 1,
          `channel ${i} at ${exponent}, ${angle}`,
        ),
      );
    }
  const job: ComputeJob = {
    kind: "plot",
    expression: "1/z",
    mode: "complex",
    parameters: { a: 1, b: 1, c: 1 },
    extent: 4,
    resolution: 33,
  };
  const js = executeJob(job),
    wasm = executeJob(job, () => {}, color);
  assert.ok(js.kind === "raster" && wasm.kind === "raster");
  js.pixels.forEach((channel, i) =>
    assert.ok(Math.abs(channel - wasm.pixels[i]) <= 1),
  );
});
