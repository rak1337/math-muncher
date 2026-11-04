import { sampleImplicit, boundedPlotResolution } from '@one-more-dimension/math-core';
import {
  compileResearchExpression,
  domainColor,
  type PlotParameters,
  type ResearchPlotMode,
  type ComplexValue,
  type ContourSegment,
} from "./research-plot-math";
import { circleIntegral, type CirclePath } from "./contour";
export type ComputeJob =
  | {
      kind: "plot";
      expression: string;
      mode: ResearchPlotMode;
      parameters: PlotParameters;
      extent: number;
      resolution: number;
    }
  | {
      kind: "integral";
      expression: string;
      parameters: PlotParameters;
      path: CirclePath;
      samples: number;
    };
export type ComputeResult =
  | {
      kind: "raster";
      pixels: Uint8ClampedArray;
      size: number;
      colorEngine: "javascript" | "wasm";
    }
  | { kind: "contours"; segments: ContourSegment[] }
  | { kind: "integral"; coarse: ComplexValue; fine: ComplexValue };
export type ComputeMessage =
  | { type: "progress"; percent: number }
  | { type: "result"; result: ComputeResult }
  | { type: "error"; message: string };
/** Pure job execution shared by the worker and numerical regression checks. */
export function executeJob(
  job: ComputeJob,
  progress: (percent: number) => void = () => {},
  colorize: typeof domainColor = domainColor,
): ComputeResult {
  if (job.kind === "integral") {
    if (
      !Number.isInteger(job.samples) ||
      job.samples < 32 ||
      job.samples > 2048
    )
      throw Error("Choose 32–2048 base samples.");
    const expression = compileResearchExpression(job.expression, "complex");
    const f = (re: number, im: number) =>
      expression.evaluate(re, im, job.parameters);
    const coarse = circleIntegral(f, job.path, job.samples);
    progress(33);
    const fine = circleIntegral(f, job.path, job.samples * 2);
    progress(100);
    return { kind: "integral", coarse, fine };
  }
  if (job.kind !== "plot" || !["complex", "implicit"].includes(job.mode))
    throw Error("Unknown calculation type.");
  if (!Number.isFinite(job.extent) || job.extent <= 0 || job.extent > 10000)
    throw Error("Invalid plot extent.");
  if (
    !Number.isInteger(job.resolution) ||
    job.resolution < 16 ||
    job.resolution > 512
  )
    throw Error("Plot resolution must be 16–512.");
  if (job.mode === "implicit") {
    const {segments} = sampleImplicit({expression:job.expression, parameters:job.parameters, extent:job.extent, resolution:boundedPlotResolution(job.resolution)});
    progress(100);
    return { kind: "contours", segments };
  }
  const expression = compileResearchExpression(job.expression, job.mode);
  const n = job.resolution,
    pixels = new Uint8ClampedArray(n * n * 4);
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const color = colorize(
        expression.evaluate(
          -job.extent + ((col + 0.5) / n) * 2 * job.extent,
          job.extent - ((row + 0.5) / n) * 2 * job.extent,
          job.parameters,
        ),
      );
      pixels.set(color, (row * n + col) * 4);
    }
    if ((row + 1) % 16 === 0 || row === n - 1)
      progress(Math.round(((row + 1) / n) * 100));
  }
  return {
    kind: "raster",
    pixels,
    size: n,
    colorEngine: colorize === domainColor ? "javascript" : "wasm",
  };
}
