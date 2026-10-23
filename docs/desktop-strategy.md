# Website and desktop strategy

Status: proposal, 2026-09-08. No desktop shell has been implemented.

## Recommendation

Keep one React interface and shared experiment format. Build the mathematical capabilities first, then package a desktop edition for people who need offline work, local files, and longer calculations. Do not fork the product into separate web and desktop implementations.

The current development app already uses the local device: MathJS evaluates plots in the browser, and a Python process evaluates symbolic requests. A desktop wrapper does not automatically increase speed, numerical precision, or the range of solvable problems.

## Where hardware helps

| Workload | Likely constraint | Useful investment |
| --- | --- | --- |
| Dense plots and independent parameter sweeps | Many repeated evaluations | Workers, batched evaluation, then measured parallel execution |
| Large exact expressions and high precision | Algorithm, CPU, memory, expression growth | Specialist kernels and explicit resource budgets |
| Suitable dense numerical arrays or rendering | Parallel arithmetic and data transfer | GPU implementation after checking precision requirements |
| Long experiments | Process lifetime and recovery | Durable jobs, cancellation, checkpoints, saved provenance |

A faster GPU is not a general accelerator for symbolic algebra. More memory can permit larger jobs but does not make an intractable problem tractable. Browser workers can already move calculations away from the interface thread; desktop packaging is not a prerequisite for that improvement.

## Product split

- **Website:** accessible exploration, browser-local plotting and scanning, portable records. A deployed static website cannot automatically use the developer’s localhost Python service; symbolic tools need a separately designed backend or browser-compatible kernel.
- **Desktop:** the same interface with a bundled local calculation runtime, native experiment files, offline assets, and managed jobs. Start with desktop rather than mobile for the heavy-computation use case.
- **Optional remote compute, later:** explicit user-selected execution on a workstation or cluster, with authentication, quotas, and visible data transfer. No automatic upload of private research.

## Candidate desktop approach

Evaluate Tauri with a bundled calculation sidecar. Tauri supports shipping external executables, including packaged Python applications, but each operating system and CPU architecture needs appropriate builds. This is a packaging option, not an established performance advantage for One More Dimension.

Before choosing it, prototype startup/shutdown, sidecar communication, offline plotting, camera support, and one representative long job on the target platforms. Compare against keeping the browser plus a local service. Account for installer signing, macOS notarization, updates, crash recovery, kernel dependency licenses, and release testing.

Keep calculation requests behind an interface so browser HTTP and desktop IPC can share the same request/result schemas. A desktop service should use a restricted IPC channel or authenticated loopback connection; do not simply expose the current development server. Preserve process isolation and input limits.

## Sequence and decision gates

1. Measure representative plot, contour, symbolic, and precision workloads. Record latency, memory, correctness checks, and cancellation response.
2. Move expensive browser calculations into workers. Add progress and cancellation to larger jobs. Verify the interface stays responsive before increasing limits.
3. Add durable experiment storage and versioned calculation records. Record engine version, assumptions, precision, and execution environment.
4. Prototype one desktop target with a bundled runtime. Require reproducible installation without a separate Python setup.
5. Ship additional platforms only after their packaging and mathematical regression checks pass.

Do not raise the current five-second symbolic limit merely because the device looks powerful. Introduce explicit bounded job modes, cancellation, and recovery first. GPU support should follow benchmarks demonstrating a useful workload and an acceptable precision model.

## Sources

- [MDN: Using Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers)
- [Tauri: Embedding external binaries](https://v2.tauri.app/develop/sidecar/)

The proposed product architecture and sequence are engineering recommendations, not performance measurements.

## Implemented foundation

Research raster plots, implicit contours, and circular integrals now use browser workers. Each job owns its worker; replacing inputs terminates obsolete work, and contour jobs expose cancellation. A 20-second limit bounds browser jobs. This implements part of step 2 above; broad performance benchmarks, durable jobs, GPU kernels, and desktop packaging remain future work.


## October 23 update: first shared numerical kernel

A small Rust/WASM domain-colour kernel now runs in the existing plot worker, with a JavaScript fallback and compiled-artifact numerical parity checks. React remains the UI, MathJS remains the restricted expression evaluator, and SymPy remains the symbolic service. The measured warmed raster improvement is modest; see the README for reproducible commands and startup-cost limits. No desktop shell, GPU backend or general Rust expression engine has been implemented.
