# Engine-first product direction

Decision: 3 November 2026, following the user's explicit reprioritization.

One More Dimension is to become a reusable mathematics and mathematical-animation engine. The current website is its reference demo, not the product boundary. Preserve the approved interface and repair regressions, but stop cosmetic expansion as the primary workstream.

## Current evidence

- `src/math.ts`: restricted scalar input, evaluation, differentiation and integration.
- `src/space/engine.ts`: dimension-aware geometry, rotations, projections and slices.
- `src/research-plot-math.ts`: complex and implicit evaluation/plot computation.
- `src/compute-job.ts`, worker entry points: bounded background jobs.
- `engine/`: existing Rust crate; `src/engine/numerics.wasm`: browser artifact.
- `backend/kernel.py`: restricted symbolic service using SymPy.

These are existing components, not yet a unified independently consumable SDK. Audit their actual exports and limitations before extraction. TheMathFlow was supplied as inspiration; X returned403 during inspection, so no particular post or animation is claimed reviewed.

## Target boundaries

1. **Mathematical model**: expressions, variables, parameter domains, assumptions, coordinate spaces and explicit exact/numerical/undefined outcomes. Versioned serializable requests and results.
2. **Computation**: scalar calculus first, then geometry/linear algebra and complex operations. Keep established symbolic dependencies behind adapters. Port measured numerical bottlenecks to Rust with native/WASM parity; do not rewrite everything merely to use Rust.
3. **Scene and time model**: mathematical objects, mappings, constraints, trajectories and parameter tracks. `evaluate(scene, time)` produces renderer-independent samples/geometry plus mathematical provenance. Seek, pause and replay must not depend on accumulated browser frame timing. Random sampling requires explicit seeds.
4. **Execution adapters**: synchronous headless execution, cancellable browser-worker jobs, native execution and optional symbolic service. Explicit sample/time/memory budgets and capability negotiation.
5. **Renderers**: Canvas, Three.js and later offline frame/video export consume engine results. Cameras, colours, typography and UI state stay outside the mathematical kernel.
6. **Consumers**: this reference website, an animation-authoring tool, teaching embeds, research notebooks and domain-specific applications. These are possible consumers, not commitments to build every application now.

## First implementation milestone

Extract an independently consumable scalar-calculus package without changing its mathematical semantics. Both the existing app and a headless Node example must consume its public API. Include expression normalization, parameter/domain handling and structured failures. Do not bundle React, DOM, Canvas or Three.js in the core.

Acceptance:
- The current Functions/Derivatives/Integrals workflows still work.
- A second consumer evaluates the same problem through only public package exports.
- Important domain/discontinuity and signed-integration regressions pass; no test-count target.
- Public API and supported notation are documented, including numerical limitations.
- Package builds independently and has a deliberate export boundary, not a barrel re-exporting app internals.

## Following milestones

- Shared deterministic scene/time contract demonstrated by a rotating projection and a calculus animation, using the same engine in browser and headless execution.
- Extract geometry/complex capabilities incrementally, maintaining existing validation.
- Benchmark targeted Rust/WASM acceleration against the reference implementation; verify numerical parity and cancellation.
- Prove reuse with a genuinely separate small consumer before expanding mathematical scope.

No claim of supporting every equation, proving open conjectures, or implementing a general physics simulator. Every capability must declare its domain, method, resource limits and evidence level.

## Extraction checkpoint — 3 November 2026

Scalar implementation now lives in `packages/math-core`, with ESM/declaration exports and no UI dependency. The app imports it through a compatibility entry, and `examples/headless/calculus.mjs` consumes only its public API. A packed tarball was installed in `/tmp/omd-core-consumer`; its standalone consumer produced value12, derivative12 and integral≈16 for3x². Structured `calculate` results distinguish input errors from undefined values and label finite results numerical. Invalid Simpson interval counts are bounded/rejected.

Validation: independent package build, app production build,73 existing frontend tests,3 public-core boundary regressions and25 backend tests passed. No new live browser check after extraction yet. The npm install reported3 existing high-severity dependency advisories; remediation was not mixed into this extraction. Package is private/experimental and not published. Next: live app smoke check, then define the deterministic scene/time contract and extract it with a second consumer.

Browser checkpoint: Functions renders and Research animation play/pause plus keyboard seeking were checked live after extraction. Paused time held across observations; both plots updated at t=6.00. Speed-change continuity and a fresh complete calculus workflow remain to check. The timeline primitive is implemented; the full scene contract is still pending.

Follow-up live smoke completed: x² retained across all three primary workspaces; derivative/secant values matched 2x and 2x+1; numerical integral was ±5.333 under bound reversal. Animation speed change from1× to0.25× preserved current time. This closes the basic extraction browser acceptance check; no full scene API or exhaustive playback validation claim.

Rotation/projection extraction browser checkpoint: the4D tesseract renders16 vertices/32 edges, XW playback advances, and pause holds its angle across observations. Root test wrapper already includes nested dimensional invariants. Scene integration for projections remains pending.

November4 live scene-worker verification: XW rotation advances; sphere slice outside radius is empty, restoringw0.60 returns450 interactive then1800 full samples with the correct slice caption. Screenshot inspection confirms the sphere cross-section. No browser frame-rate guarantee is inferred from worker benchmarks.
