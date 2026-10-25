# Dimensional engine delivery tracker

Updated 2026-10-25. The full user brief is not complete. This records the architecture milestone and remaining acceptance criteria. Existing equation/calculus tools are preserved through **Existing equation tools**.

## Delivered foundation

- `src/space/engine.ts`: shared Space model, arbitrary Givens-plane composition, orthonormal projection, slices, bounded geometry and scalar evaluation.
- `src/space/space.worker.ts`: geometry and projection off the main thread. One in-flight request and one replaceable pending request; stale dimension/shape replies ignored. Development StrictMode restart resets the queue.
- `src/space/Viewport.tsx`: Canvas projections/parallel/scatter views and Three.js orbit controls, wireframes and faint surface fills.
- `src/space/SpaceWorkspace.tsx`: 1–12 dimensions, arbitrary plane rotations, slice controls, optional hidden axes in projection, tour pause/freeze, equation dimension detection on submission.
- Reference-inspired black glass panels, silver geometry, amber selection and starfield. Horizontal main navigation preserved. User aesthetic acceptance remains pending.

## Coverage against requested behavior

| Area | Available | Remaining |
| --- | --- | --- |
| Shared UI | Slim dimension switcher; 550–600ms reveal; labelled projections/slices | Geometric unfold morph, shared draw-in animation; detection while typing |
| 1D | Number line; sin mapping connectors; prime gaps | Points/interval editing, inequalities, moving mapping ticks, inertial pan |
| 2D | y=f(x), rose, Lissajous, zoom/pan | General parametric/polar input, vector fields; migrate existing implicit/complex tools into Space, conformal grid |
| 3D | Torus, saddle, sinc, z=f(x,y), orbit damping, plane auto-spin | General parametric input, marching cubes, vector fields, contour slices |
| 4D | Tesseract, Clifford torus, sphere cross-sections; arbitrary composed planes; exact axis-aligned cube/sphere/ball slices | Three simultaneous hidden-plane dials, color-w encoding, time-w scrubber |
| 5D | Penteract, regular 5-simplex, sphere slices with w/v | Embedded 4-simplex, Gaussian slices, color/size encodings, slice contact sheet |
| nD | Cube/simplex/cross-polytope/sphere/ball; parallel range controls; scatter cells and keyboard plane expansion; orthonormal tour/freeze; unit-ball volume | Direct brush gestures, volume curve, distance-concentration experiment, n-variable scalar slices/gradient/partial bars |
| Performance | Bounded samples, worker math, coarse while interacting then full; DPR capped at 2; queue coalescing | Device frame-time profiling, adaptive frame-budget controller, transferred buffers/reused GPU buffers |

## Mathematical boundaries

Sphere means the boundary of the unit ball in the selected ambient dimension (e.g. 3-sphere in R4). Slice presets fix hidden coordinates before projection. Rotation is disabled while slicing. Sphere/ball sections use radius sqrt(1-sum(hidden^2)); outside the unit radius the section is empty. Ball samples and sphere samples are deterministic finite samples, not exact rendered manifolds.

Scalar input supports restricted real arithmetic and elementary functions. Unsupported n-variable expressions fail explicitly. Finite curve sampling and jump suppression are heuristic, not discontinuity certificates. A tour uses smoothly interpolated random frames followed by Gram–Schmidt; it is not a uniform sampler of the Grassmannian. Cube counts are exact combinatorics; numeric unit-ball volume is floating point. No proof or complete equation coverage claim.

## Validation

69 TypeScript tests and 25 backend tests pass; production build passes with the existing large-chunk warning. Added three high-signal tests covering orthogonal rotation reversibility, shape topology/slice radii, and dimension/projection/volume invariants.

Browser verified: StrictMode worker startup; 4D tesseract 16 vertices/32 edges; sphere empty beyond radius; 5D penteract 32/80; parallel controls; scatter-cell expansion; tour freeze; 12D cube 4096/24576; z=sin(x)*cos(y) switches to a 3D mesh. Desktop three-column and 390 CSS-pixel mobile layouts inspected; no horizontal document overflow. The observed 12D geometry job was about 23ms in the worker; this is not a rendering-frame benchmark. No 60fps guarantee or remote-CI claim.

Next: obtain reference-inspired layout feedback, then complete 1D inequalities/mapping animation and unified 2D input before deeper dimension encodings. Physics remains deferred.
