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
