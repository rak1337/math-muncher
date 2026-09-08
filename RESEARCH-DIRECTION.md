# From visualizer to research workspace

Prepared 7 September 2026. This is a proposal, not a record of implemented engines.

## What is implemented

The app remains an educational explicit-function plotter with comparison, numerical calculus, small matrix examples and curated physics scenes. The new Scan formula section accepts images, camera captures, crop/rotation and local text OCR. Recognition must be reviewed before plotting. The app now uses charcoal, white and blue.

The scanner uses locally served Tesseract.js worker, WASM and English model files; photos are not sent to an external OCR service. It is a fallback for clear printed one-line formulas. It does not reliably interpret two-dimensional mathematical notation, handwriting, LaTeX, matrices or proofs. Recognition confidence is not a mathematical correctness score.

## Mathematical input is its own project

Research input should follow:

image or typed mathematics → editable LaTeX → structured mathematical expression → assumptions and domains → chosen computation → reproducible result

Keep the original crop beside the interpreted formula. Users should explicitly check exponents, limits, variable names and denominator grouping. Pasting typeset mathematics as plain text can lose spatial structure before a parser ever sees it.

For specialist OCR, evaluate [pix2tex / LaTeX-OCR](https://github.com/lukas-blecher/LaTeX-OCR) for self-hosted formula-to-LaTeX recognition and [Mathpix](https://docs.mathpix.com/) for a hosted STEM recognition service. Benchmark both on user-provided representative material before choosing. Hosted recognition needs a backend for credentials, explicit data-handling policy and service costs; local recognition needs model packaging, compute and maintenance. Neither eliminates human review.

## A black hole needs a renderer, not a universal engine

The current canvas scene is a stylized illustration. Increasing its particle count would not turn it into a physically meaningful view.

The supplied [video reference](https://www.youtube.com/watch?v=QCIGciNcCbU) was sampled visually: a large planet and figure keep a stable composition while red fabric flows. It demonstrates ambient animation rather than a traversable space. A black-hole explorer should make camera position, viewing direction, scale and observer motion explicit.

| Approach | What it delivers | Main limitation | Rough effort |
| --- | --- | --- | --- |
| Licensed prerecorded/360 footage with explanations | Cinematic presentation | Camera and physical parameters cannot be changed arbitrarily | Several days to 2 weeks |
| Integrate an existing relativistic renderer | Camera motion and physically motivated lensing | Constrained by its supported metric and disk model | 2–4 weeks |
| Build a custom Schwarzschild renderer | Control over nonrotating metric, interface and teaching overlays | Needs numerical and graphics validation | 1–3 months |
| Build a robust Kerr renderer | Spin, frame dragging and more demanding optics | More difficult equations, validation and GPU optimization | 3–6+ months |
| Simulate evolving magnetized accretion flows or merging black holes | Research simulation rather than an interactive illustration | Specialist solvers, large datasets and substantial compute | Separate research program |

These are planning estimates for experienced graphics developers with relevant scientific review; not benchmarked delivery commitments. Integration scope, device targets and quality requirements can change them substantially.

Start by evaluating [Eric Bruneton’s renderer](https://ebruneton.github.io/black_hole_shader/), whose [BSD-3-Clause source](https://github.com/ebruneton/black_hole_shader) includes a WebGL2 implementation for nonrotating black holes. It uses precomputed beam-tracing tables and models lensing, an accretion disk, background stars, Doppler shifts and relativistic beaming. Its scientific assumptions must remain visible.

A custom renderer needs a specified metric, camera/observer model, null-geodesic integration or validated lookup tables, disk intersections/emission, background sampling, frequency/intensity shifts, tone mapping, antialiasing, GPU performance work and reference comparisons. Solving light propagation in a known geometry is a different problem from evolving the geometry or the gas itself. The [Interstellar renderer paper](https://arxiv.org/abs/1502.03808) describes ray bundles in a spinning Kerr spacetime.

## Research mathematics: compose mature kernels

Do not start by rebuilding a general computer algebra system. The product opportunity is the workflow across established computation and visualization tools.

| Capability | Existing foundation | What our application must add |
| --- | --- | --- |
| Symbolic expressions and calculus | SymPy | Domain/assumption controls, expression provenance, readable transformations |
| Algebra, number theory, exact computation | SageMath | Specialist workflows, examples and validated result presentation |
| Numerical analysis | SciPy; Julia/SciML where justified | Solver choice, tolerances, parameter sweeps, convergence and failure reporting |
| Rigorous numerical bounds | FLINT/Arb or an appropriate interval library | Expose certified enclosures instead of presenting arbitrary precision as proof |
| Formal proof checking | Lean and mathlib | Faithful theorem statements, proof validation, dependency/axiom inspection |
| Rendering and exploration | React plus a suitable 2D/3D graphics layer | Interactive plots, notebooks, comparison, annotations and accessible controls |

Sources: [SageMath tour](https://www.sagemath.org/tour.html), [SymPy assumptions](https://docs.sympy.org/latest/guides/assumptions.html), [SciML differential equations](https://docs.sciml.ai/DiffEqDocs/stable/), [FLINT/Arb](https://flintlib.org/doc/arb.html), [Lean proof validation](https://lean-lang.org/doc/reference/latest/ValidatingProofs/).

A kernel API should run computations as isolated jobs with cancellation, time/memory limits and saved outputs. Persist inputs, assumptions, exact values, solver versions, methods, precision and errors. Never execute arbitrary submitted notebook code in the web server's own process. Separate permissions and resource budgets when collaboration or hosting is added.

## A focused first research product

Start with 3–5 working researchers in one area and reproduce an actual research workflow, including cases where a calculation fails. Two plausible tracks:

1. Nonlinear dynamics: coupled ODEs, phase portraits, equilibria, Jacobians/eigenvalues, stability, parameter sweeps, bifurcations and solver comparisons.
2. Complex analysis / computational number theory: complex-valued functions, domain coloring, implicit algebraic curves, special functions, high precision, exact algebra and numerical-zero exploration. Plotting zeros or checking many cases must never be presented as proof of a general theorem.

Foundational priorities for either: mathematical editor, robust notation, domain/assumption controls, implicit and parametric curves, complex numbers, reproducible notebook cells, saved experiments and publication-quality exports. Then add specialist operations validated against established tools. Add AI explanations or conjecture suggestions only with clear result-status labels.

## What “unsolvable” can mean

- No convenient closed form: numerical computation may still be very effective.
- Open research problem: experimentation, counterexamples, conjectures and proof assistance may contribute, with no guarantee of a breakthrough.
- Undecidable class of problems: no algorithm correctly decides every instance. More compute does not remove that limitation.

Label results as numerical evidence, symbolic results under assumptions, conjectures or verified proofs. An attractive plot is not proof. A Lean file containing an unfinished proof or an inappropriate added axiom is not sufficient validation of the intended claim.

## Team and time

For two experienced engineers and a part-time domain researcher, budget roughly 6–10 weeks for one focused prototype, 3–6 months for a researcher-tested pilot, and 12+ months for a broader dependable platform. These are estimates. A new competitive CAS or automated solver for arbitrary open problems is a multi-year research undertaking with uncertain outcomes.

The next milestone should be a useful, testable workflow—not a count of new screens or a promise to solve every equation.
