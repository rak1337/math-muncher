# Equation coverage and expansion plan

The goal is broad, explicit coverage of mathematical structures, not a claim that every equation can be solved or rendered. A valid equation can have no real solutions, infinitely many solutions, singularities, or no computable general solution. A visualization must say what it represents.

## Current inventory

| Family | Current support | Boundary / next work |
| --- | --- | --- |
| Explicit real functions | Restricted elementary expressions, parameters, comparison, derivative/integral views | Piecewise and special-function coverage needs a shared registry |
| Parametric curves | Editable 1–12 coordinates, bounded t interval, projection and coordinate-plane rotation | No arbitrary surfaces or higher-dimensional slices |
| Complex functions | Domain colouring and circular contour tools | Sampled numerical evidence; not a proof of analytic properties |
| Implicit planar equations | Existing sampled zero-set tools | Discontinuities and missed components require care |
| Scalar surfaces | Existing animated 3D surface tools | No general implicit 3D meshing |
| Linear algebra | 2×2 matrices and vector transformations | General matrix decompositions and higher-rank tensors planned |
| Elementary symbolic algebra/calculus | Restricted local SymPy operations | Unresolved answers remain unresolved; no general theorem proving |
| Integer arithmetic / number theory | Exact bounded algorithms and CRT | Analytic number theory research tooling incomplete |
| Fractions / probability / trigonometry | Dedicated bounded learning labs | Statistical inference and general distributions planned |
| Mechanics ODEs | Fixed-step numerical spring, nonlinear pendulum, central Newtonian orbit | Fixed models only; not a user-programmable ODE solver |
| Analytic mechanics | Existing spring/projectile lessons | No projectile drag or wind |
| Relativity | Schwarzschild readouts and labelled illustration | No geodesic integration or relativistic renderer |
| General ODE systems | Planned | Restricted expression compiler, worker cancellation, tolerances/events |
| PDEs / fields | Planned | Boundary conditions, mesh/discretization, stability diagnostics |
| Discrete systems / recurrences | Planned | Iteration bounds, divergence and fixed-point diagnostics |
| Geometry / topology | Planned | Parametric manifolds, charts, intersections and slices |
| Probability / stochastic dynamics | Planned | Seeded RNG, ensembles, uncertainty rather than single-path claims |
| Optimization / inequalities | Planned | Feasible regions, constraints and convergence diagnostics |

## Ordered implementation milestones

1. Consolidate expression capabilities across real, parametric and complex tools. Expose supported syntax and unsupported operations consistently. Preserve legacy expressions.
2. Add editable ODE systems in disposable workers, with bounded evaluation, cancellation, step/tolerance controls, events and convergence comparisons.
3. Add parametric surfaces and 4D slices. Show coordinate definitions, projection choice and slice value together.
4. Add implicit 3D surfaces with bounded meshing, singularity warnings and resolution controls.
5. Extend physics with drag, coupled oscillators, fields and N-body dynamics only after solver error and event handling are reliable.
6. Treat relativistic ray tracing as a separate scoped engine, with physical parameters, scientific references and renderer validation.

## Acceptance for any equation family

- Declare variables, parameters, units, domain and representation.
- Reject unsupported syntax; do not silently reinterpret it.
- Preserve undefined values and disclose sampling/solver limits.
- Provide known-solution or independent invariant checks where meaningful.
- State what is exact, approximated, projected, or unresolved.
- Verify interaction and responsive layout before publishing.

## Physics core implemented October 25

Deterministic RK4 at 1/240 time units, 20-unit horizon, at most 4800 steps. Three models: unit-mass spring with k=4, unit-length nonlinear pendulum with g=9.81, and normalized central orbit with μ=1. Damping and forcing apply only to spring/pendulum. Close orbital approaches below 0.12 distance units stop integration. This fixed-step core is not a production general-purpose scientific solver.

Reference for damping and forcing conventions: [OpenStax, Damped Oscillations](https://openstax.org/books/university-physics-volume-1/pages/15-5-damped-oscillations) and [Forced Oscillations](https://openstax.org/books/university-physics-volume-1/pages/15-6-forced-oscillations).

## Design acceptance

Current user score: 6/10. Required overall redesign score: **at least 9/10 from the user**. Passing numerical tests or completing an implementation milestone is not aesthetic approval.
