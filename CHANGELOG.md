# Changelog

## 0.6.1 (2026-12-30)

### Everything

- Seventeen: three equations carry the year they were published. Schrödinger's is 1926 (it said 1927), information theory 1948 (1949) and Black–Scholes 1973 (1990).

## 0.6.0 (2026-12-30)

### Engine

- `matrix` finds the eigenvalues of a 3×3 matrix when they differ greatly in size or are all very small. `diag(1, 2, 10⁸)` gave 3594268 twice instead of 1 and 2. Each eigenvalue also gets the right number of eigenvectors in those cases.
- `evaluate` says which variable has no value. It used 0 for the first one, so `x + 1` without an `x` was 1.
- `ode` accepts a state called `t`. It was mistaken for the time and gave a wrong path.
- `wave` gives the same picture after scrubbing back in a damped tank as it does from a fresh start.
- Results below about 10⁻³⁰⁰ are no longer lost as `null`, `0E400` is 0, and a broken surrogate pair in a request no longer swallows the next character.
- The wasm builds in a folder whose name has a space.

### Everything

- Seventeen: the normal density has the right factor in front, 1/(σ√(2π)) instead of 1/√(2πσ), and the measured share is counted again when you move the line.
- Seventeen: the Moon and the space station show the period and launch speed of the orbit you set, not always those of a circle. At 1.3× the Moon takes 158 days, not 27.3. The comet's period is labelled as Halley's.
- Seventeen: the molecule and dye sliders change the number of particles, and Schrödinger's detections start again when the level changes.
- Seventeen: Navier–Stokes links to its project on GitHub instead of naming a folder on the author's computer.
- Fractals: the readout counts orbit steps as the guide does, and the orbit is cleared when the power changes.
- Ladders: a ladder keeps its own names and formulas until the next one is ready.
- Physics: the ghost pendulum keeps the same time as the real one at every speed, and goes away when the run restarts.
- Flows: a shared link opens in the window of its own system.
- Curves: play stops when you switch to another function, instead of sweeping the old range.
- Topology: with reduced motion the plane rests at the top until you press play.
- Hyperspace: a link with an impossible spin plane no longer blanks the shape.
- A touch that the system cancels no longer counts as a tap.
- The film no longer gets louder each time you go back over chapter One.

### Muncher

- Playing the Daily again starts with a full clock.
- A new best in another topic no longer erases today's Daily best.

## 0.5.0 (2026-12-21)

### Docs

- README reorganised into the standard layout shared by all rakshak.dev projects. The repository's website link now
  points at maths.rakshak.dev.

### Engine

- `antiderivative` integrates rational functions up to denominator degree 12 instead of 2, whenever the answer can be written with rational numbers and square roots. A few, such as `1/(x^4 + 1)`, are still refused.
- `limit` settles forms where exponentials and logarithms compete, such as `e^(x + e^(-x)) - e^x` at infinity, with Gruntz's algorithm.
- `limit` no longer calls an expression undefined when floating point overflows near the point, as it did for `(x + 1)^100/x^100`.
- The wasm grows by about 77 KB, to 726 KB.

## 0.4.1 (2026-12-03)

The film's background hush is calmer.

### Everything

- The film's "breath" layer no longer sounds like harsh wind. It was white noise through a band around 700 Hz swept by an LFO; it is now warm, low noise kept under about 350 Hz with no sweep, its level drifting slowly. It sits about 13 dB (A-weighted) below the old layer.

## 0.4.0 (2026-12-02)

The Workbench draws tangents, areas and Taylor polynomials around a point and gains antiderivative and limit cards, and Zoom checks its pictures against exact answers.

### Everything

- The Workbench puts the origin in the middle of the plot, so the axes always cross at the centre. The window widens to keep each curve's roots and turning points in view.
- The Workbench has two new cards: `∫A dx`, the antiderivative checked by differentiating it back, and `lim A`, the limit as x approaches a point. The limit card's slider runs from −∞ to ∞ and gives both one-sided limits when they differ.
- The Workbench centres the origin in the part of the plot you can see, leaving out the world-crossing icons and, on wide screens, the open guide.
- The `A at` point now draws the tangent to A, shades the area from 0 to x, and draws the Taylor polynomial around x as a dotted curve. New cards give `∫₀ˣ A` and the Taylor polynomial, with a slider for its order. Roots and turning points on screen are marked.
- Zoom's L'Hôpital and Squeeze scenes add a `direct` line: the exact limit from the engine, with both one-sided limits when they differ, or the reason it has none. Chain adds `∫ (f∘g)′`, which integrates the chain-rule derivative back to f(g(x)).
- The Everything node in the atlas is the same size as the other worlds; it still sits at the centre.

### Engine

- `taylor` rounds the polynomial's coefficients again after simplifying, so expansions away from 0 no longer print float noise such as `0.8913891869999999`.

## 0.3.0 (2026-11-25)

The engine learns symbolic antiderivatives and exact limits, Muncher gets a daily game, and the Workbench frames and labels whatever you type.

### Engine

- **`antiderivative`**: symbolic integrals by linearity, a table of elementary forms, substitution, integration by parts and rational functions with denominators of degree at most 2. Every answer is checked by differentiating it back; anything that fails the check, or is outside the rules, is an `unsupported` error rather than a guess.
- **`limit`**: exact one- and two-sided limits at a point or at ±∞, by continuity, L'Hôpital's rule and rewrites of 0·∞, ∞ − ∞ and 1^∞. Both sides are reported when they differ; a side outside the domain is `undefined`; each answer is cross-checked against samples near the point.
- `analyze` no longer misses a turning point whose slope is exactly zero on a grid point, such as both turning points of `x^3 - 3x + 5` on [−10, 10].
- Products and sums print in a canonical order: numbers first, then variables and their powers, then other powers and functions (`-2c*x*e^(-x^2)`). Unsimplified input still prints as typed, so `1/2*4` stays `1/2*4`.

### Muncher

- **Daily**: one mixed game a day, the same for everyone. The seed comes from the UTC date, so no server is needed. The menu shows today's best.

### Everything

- On phones the Curves area readout takes two lines instead of four, and the Workbench plot keeps clear of the world crossings.
- The Workbench centres any equation, typed or picked, on its roots and turning points, and keeps it centred when the window resizes. A pole such as `1/x` no longer flattens the curve. **Centre** brings the curve back after panning or zooming.
- Each Workbench curve carries its equation beside it, in the curve's colour. When A and B are proven equal, one label reads `A = B`. A window much taller than it is wide is cut down, so a steep curve paired with a gentle one no longer squeezes both into a line.

## 0.2.0 (2026-11-15)

Dimensions grew into **Everything**, an atlas of 24 worlds at everything.rakshak.dev with a scored film at its centre, and the engine gained the operations behind them.

### Everything

- Renamed from Dimensions: `apps/everything`, package `@omd/everything`, Worker `omd-everything`, workflow `deploy-everything.yml`.
- **The film.** About nine minutes in full screen with a generative score, from the empty set to the unknown: numbers built from nothing, primes on a spiral, √2 between every fraction, Euler's identity, a Mandelbrot zoom ten billion deep, Cantor's infinities, and the Riemann zeros adding up to the primes. Every number on screen comes from the engine.
- **An atlas of worlds.** A constellation of live glyphs with the film at its centre; each world opens through a portal and links to related ones. The worlds are Curves, Circle, Series, Workbench, Level sets, Complex plane, Fractals, Epicycles, Flows, Attractors, Motion, Surfaces, Hyperspace, Matrices, Numbers, Chance, Waves, Topology, Spin, Ladders, Seventeen, Ramanujan and Zoom.
- **Zoom:** limits and derivatives by zooming in, in five scenes: L'Hôpital, Straight, Squeeze, Chain and Newton.
- **Ladders:** a function with its derivatives, repeated integrals or partials, with one cursor running through every card.
- **Seventeen** sets Ian Stewart's seventeen equations in motion; **Ramanujan** covers taxicab numbers, partitions, his series for π, the −1/12 and the nested radical.
- **Waves** is drawn on the GPU at screen resolution over a tank of about 64,000 cells, with ripple trains, refraction and caustics.
- **A guide** in every world explains the scene and reads the last thing you touched. **One pause** holds every animation. **A journal** keeps the discoveries you find by playing.
- Pointing at a world measures it, with the evidence label beside the value.

### Engine

- New operations: `grid`, `contour`, `parametric`, `ode`, `taylor`, `fourier`, `riemann`, `complex.grid`, `complex.contour`, `fractal`, `polytope`, `matrix`, `number` (including partitions, taxicab numbers and Ramanujan's π), `chance`, `wave`, `morse`, `ladder`, `iterate`, `zoom` and `zeta`. That makes 32 in all ([PROTOCOL.md](PROTOCOL.md)).
- `erf` in the parser.
- `wave` resumes from recent states of the same tank, so a stretch costs only its own steps, bit for bit the same as a run from rest.
- `chance` counts values outside its window instead of clamping them into the end bars.

### Project

- Licensed under MIT OR Apache-2.0.
- New marks for Everything and Muncher, with home-screen icons.
- README rewritten for newcomers; `npm run dev` starts Everything.

## 0.1.0 — rebuild (November 2026)

- Replace the React/Python/OCR workspace with a Rust engine and two small apps. The previous app is preserved at tag `legacy-v1`.
- Engine (`omd-core`):
  - parser for everyday notation with spans on errors;
  - exact rational simplification;
  - symbolic derivatives;
  - Gauss–Kronrod integration with error estimates;
  - adaptive sampling with break detection;
  - roots and turning points;
  - an equivalence check that gives a witness;
  - reproducible Muncher rounds.
  - Every result is labelled exact, numerical or sampled.
- One versioned JSON protocol, reached three ways: a C-ABI WebAssembly bridge, the `omd` CLI and the typed `@omd/math-core` client.
- Dimensions:
  - a plot-first explorer with derivative overlay, draggable signed area, live parameter sliders and Play;
  - Follow pointer, keyboard pan and zoom, and shareable URL state.
- Muncher: an original timed tile game with Sums, Products, Fractions, Powers, Derivatives and Mixed modes, streak multipliers, three lives and a best score per mode.
- Shared Appearance package that keeps the four palettes and Quiet/Starfield.
- Per-app Cloudflare configuration and path-filtered deploy workflows.

## Legacy (before the rebuild)

The history of the previous React/Python workspace lives in Git at tag `legacy-v1`.
