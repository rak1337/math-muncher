# One More Dimension math core

An independently built ESM scalar-calculus package. The website consumes this package through `src/math.ts`; `examples/headless/calculus.mjs` is a second consumer using only public exports. Version 0.1 is private and experimental, not a published stable SDK.

From the repository root:

```sh
npm ci
npm run build:core
npm run test:core
npm run demo:headless
```

```js
import { calculate } from '@one-more-dimension/math-core';
const result = calculate({
  expression: 'y = a*x^2', parameters: { a: 3 },
  operation: 'integral', lower: -2, upper: 2,
});
// status: 'ok', value approximately 16, evidence: 'numerical'
```

`calculate` supports `value` and `derivative` at a finite `x`, and `integral` over finite `lower`/`upper` bounds. Results discriminate `ok` from `error`; errors distinguish invalid input from an undefined/nonfinite real result. Missing used parameters are invalid inputs. Results are serializable; no browser, renderer or React is required.

Expressions accept x, pi, e, parameters a/b/c/d/k/m/n, arithmetic + - * / ^, implicit multiplication and sin/cos/tan/asin/acos/atan/sinh/cosh/tanh/sqrt/abs/exp/log/log10. Optional `y =` and `f(x) =` prefixes normalize away. Arrays, assignments and arbitrary function calls are rejected. Input is capped at 240 characters.

Derivatives use MathJS symbolic differentiation when available, with a central-difference fallback. Results remain floating-point values, not formal proofs. Integration uses composite Simpson quadrature with 800 intervals by default; an even count from 2 through 100000 is required. Reversed bounds retain their sign. Sampled singularities produce an undefined result; unsampled singularities, narrow features and oscillations can be missed. No adaptive error bound or convergence certificate is provided. This synchronous API is not a time-isolated service: use bounded workers for untrusted workloads.

Compatibility exports `compileFormula`, `integrate` and `Formula` preserve the demo's low-level API. `compileFormula` throws for invalid grammar; its evaluator uses NaN for undefined values. `integrate` returns NaN for invalid interval counts. Prefer `calculate` at serialization boundaries.

The engine owns scalar calculus, deterministic time/tracks, sampled scenes and linear projection primitives. Formatting, cameras, rendering, geometry generation and symbolic service execution remain outside this package. It is an experimental reusable core, not a universal math engine.

## Deterministic playback time

`timelineAt(state, now)` evaluates seconds from a finite monotonic clock and an anchor. State specifies duration, position at the anchor, nonnegative speed, playing and optional `clamp`/`loop` mode. Paused positions are fixed. `rebaseTimeline(state, now, changes)` preserves the current position when changing speed or playback. Seeking means constructing a new in-range position and anchor. Invalid clocks/ranges throw RangeError. No global clock, requestAnimationFrame or renderer is read by the package.

Run `node examples/headless/timeline.mjs` after building the core to evaluate nonconsecutive offline frames. The browser Animation lab consumes the same timeline API; hiding the workspace still pauses playback. Timeline values can drive the scene and parameter-track APIs below. Anchor browser playback on the first animation-frame timestamp; do not mix an earlier frame timestamp with a later performance.now() anchor.

## Parameter tracks

`compileTrack({version:1, interpolation:'linear'|'step', keyframes:[{time,value}, …]})` returns a pure sampler. Input is serializable JSON data, copied at compilation so later edits do not silently alter the sampler. Times must be finite, nonnegative and strictly increasing; values must be finite. Tracks contain 1–4096 keyframes. Invalid data throws; duplicate times are rejected rather than silently sorted. Sampling outside the track holds the nearest endpoint. Step interpolation takes the new value exactly at its keyframe. Sampling order does not matter; sample time must be finite, and may be negative (holding the first value).

Run `node examples/headless/parameter-track.mjs` after building to drive a calculus parameter across nonsequential frames. Scenes bind these tracks to parameters and rotation angles. Browser controls and video export remain consumer responsibilities.

## Scalar scenes (experimental version 1)

`compileScene(scene)` validates and compiles a serializable scene, returning `at(time): SceneFrame`. Each object has a unique `id`, `kind:'scalar-curve'`, expression, parameter values or tracks, increasing `[min,max]` domain, and sample count. Optional `operation:'derivative'` samples the derivative instead of the function. Missing used parameters are errors. Compilation copies the relevant data; callers can edit source scenes without changing existing evaluators.

Budgets: 1–32 objects, 2–16384 samples each, at most65536 samples per frame. These are allocation/work bounds, not a wall-clock guarantee; use workers for isolation. Frames are JSON-safe, contain explicit evaluated parameter values and carry `evidence:'sampled'`. Undefined/nonfinite samples use `y:null`: renderers must break the curve there. Unsampled singularities can still be missed; adjacent finite points do not certify continuity. Domain endpoints are included. Invalid scenes/times throw; this is a typed experimental API, not a hardened public network parser.

Run `node examples/headless/scene.mjs` for a wave and its derivative driven by the same amplitude track. Camera, colour, layout and playback clock stay outside scene data. The browser linked derivative plot consumes this scene API. Projection objects are supported below; sampled surfaces and offline video rendering remain future work.

## Rotation and projection primitives

The Dimensions workspace now imports its existing `identity`, `compose`, `mul` and `orthonormal` implementation from this package. `compose(n, rotations)` applies Givens rotations in listed order; each `{a,b,angle}` uses zero-based axes and radians. Matrix dimensions are bounded to1–32 and rotation lists to4096. `orthonormal(rows)` applies Gram–Schmidt to independent finite rectangular rows, rejecting residual norms below1e-10. It is floating-point orthogonalization, not an exact or arbitrarily conditioned solver. `mul(matrix, vector)` is the low-level hot-path helper: callers must provide compatible finite dimensions; it does not validate each multiply or guarantee freedom from overflow.

`node examples/headless/projection.mjs` emits 3D projections of a rotating 4D cube using the same implementation as the browser. These are projections, not literal 4D rendering. Geometry generation remains outside the package; the projection scene schema below accepts generated points and edges.

Projection scene objects use `kind:'projection'`, a source `dimension` (2–12), finite point arrays, indexed edges, a finite2×n or3×n projection matrix, and ordered `{a,b,angle}` rotations. Angles accept constants or tracks. Limits are16384 points,65536 edges and64 rotation planes per object; points count toward the shared65536 frame-sample budget. Frames retain source/target dimensions, the supplied projection matrix, composed rotation and copied edges. Consumers must label these as projections. Matrices are applied as supplied: nonorthonormal projections may scale/distort geometry. Overflowed projected points become null and incident edges must be omitted by renderers. Browser Dimensions now consumes projection scene frames inside its geometry worker for finite2–12D geometry. Its adapter preserves original undefined-sample slots and connectivity;1D and empty geometry retain their previous path.

Geometry benchmark: after `npm run build:core`, run `npx tsx scripts/benchmark-scenes.ts` from the repository root. It reports median/p95 worker-computation time for representative shapes after warmup; browser messaging, rendering and scheduling are excluded. It is diagnostic evidence, not a frame-rate guarantee or timing-sensitive test.

Scene-wide compilation caps also limit total connectivity to131072 edges and supplied animation data to16384 keyframes (including supplied unused parameter tracks). These supplement per-object limits and are checked before object compilation.

## Complex, implicit and animated expressions

`compileResearchExpression(source, mode)` exposes the existing research compiler independently of plotting. Modes are `complex` (z), `implicit` (x,y; one equality is normalized to a residual), and `animation` (x,y,t). The returned evaluator takes `(x, y, parameters?, time?)`; in complex mode x/y are the real/imaginary parts of z. It returns `{re, im}` or `null` for undefined, nonfinite, nonreal-in-real-mode, or out-of-budget values. This is floating-point evaluation, not a zero-set certificate or symbolic proof.

This grammar deliberately differs from the scalar calculus compiler: a/b/c default to1 and are limited to absolute value10; source length220, AST90 nodes/depth14, constants up to10^12, output components up to10^100. Powers accept literal exponents within±16 or a/b/c. Supported unary functions: sin, cos, tan, sinh, cosh, exp, log, sqrt, abs, conj, re, im. Arbitrary statements, indexing and imports are rejected. Retaining these established limits avoids widening the demo's evaluation boundary during extraction. The Animation workspace applies its own time/spatial/amplitude bounds on top.

Run `node examples/headless/research.mjs` after building to evaluate a complex reciprocal, an implicit circle residual and a time-varying wave through public exports. Browser complex/implicit plots and animations use this same compiler through their compatibility module; contour sampling and rendering remain in the app.

## Implicit contour geometry

`implicitContours(f, extent, requestedResolution = 88)` samples the zero set of a real scalar callback over the square `[-extent,extent]²`, returning endpoint pairs `{x,y}`. It shares the demo's marching-squares implementation, including residual checks to reject many pole-induced sign changes. Empty output means no accepted sampled segments; it does not prove the zero set is empty. Tangencies, small components and unresolved topology may be missed. Callback exceptions propagate; callbacks must be deterministic and bounded in cost.

Extent must be finite, positive and at most10000; invalid extents return an empty array for compatibility. Resolution rounds/clamps to16–160 (nonfinite requests use16). At most51200 segments and1894721 callback evaluations are possible at maximum resolution; these are worst-case operation/allocation bounds, not timing guarantees. Heavy sampling belongs in an execution worker. `boundedPlotResolution` retains its optional custom bounds for existing consumers; only the contour sampler's fixed bounds provide this budget guarantee.

The compatibility module keeps domain colouring in the app: colour is renderer policy, not mathematical geometry. The headless research example verifies a sampled circle through the same public sampler used by the browser worker.

`sampleImplicit({expression, parameters?, extent, resolution})` is the serializable computation entry point. Unlike the compatibility sampler, it rejects invalid extents, noninteger/out-of-range16–160 resolutions and used parameters outside±10 with RangeError. Missing used parameters default to1 as in the research compiler. It returns segments plus the expression, effective parameters, extent, actual resolution, `method:'marching-squares'` and `evidence:'sampled'`. An empty valid result remains distinct from invalid input. The browser worker uses this boundary, explicitly retaining its previous resolution clamping; invalid used parameters now report an error rather than silently yielding an empty plot. Execution is synchronous; worker lifecycle, cancellation and transport are adapter responsibilities.
