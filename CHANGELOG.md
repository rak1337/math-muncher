# Changelog

## Unreleased

- A new Dimensions world, Zoom: limits and derivatives seen by zooming in. L'Hôpital shows 0/0 turning into two straight lines whose slope ratio is the limit. Straight shows a curve becoming its tangent, or failing to at a corner, a cusp or a jump. Squeeze shows bounds pinching a function. Chain shows two stretches multiplying. Newton follows the tangent-line steps to a root, with matching digits in bold. The engine's new `zoom` op does the sampling and gives exact values at the point where it can.
- Two new Dimensions worlds. Seventeen sets each of Ian Stewart's seventeen equations to work in motion, in several real settings, with numbers the engine checks; Navier–Stokes points to its own simulation project. Ramanujan explores taxicab numbers, partitions and their congruences, his series for π, the −1/12 and his nested radical. Both have full guide entries and their own journal discoveries. The engine gains `partitions`, `taxicab` and `ramanujan-pi` tasks for `number`, an `iterate` op for orbits, bifurcation diagrams and Lyapunov exponents, and `erf`.
- A new Dimensions world, Ladders: a function stacked with its derivatives (position, velocity, acceleration, jerk, snap, crackle, pop), its repeated integrals (absement, absity, …) or, for f(x, y), its partial derivatives as a triangle of maps. One cursor runs through every card: a tangent on one card has the next card's value as its slope, and a shaded area is the next card's value. The engine's new `ladder` op gives exact expressions, Richardson-checked integrals and an exact check that mixed partials agree. The cursor glides, its readings hold still in fixed-width slots, results morph into each other, a track at the top shows the motion itself with its velocity and acceleration, turning points and zeros line up from card to card, and the partial maps are lit as relief with level lines. Arrow keys move the cursor.
- One play/pause for every animation in Dimensions: the button in the bar, Space, or a click on the values at the foot of a world holds everything still, and play carries on from the same instant. The button lives only inside worlds and takes the palette's colour.
- Every Dimensions world has a guide: a book button (or `?`) opens a panel that explains the scene, its equations, things to try and where it appears in the real world, and reads the last thing you touched. In Flows' predator–prey, tapping a point says which of the four regions it is in and why the populations move that way there.
- Waves is drawn on the GPU at screen resolution: the field's height, slope and curvature are read through a cubic B-spline and lit per pixel, over a tank of about 64,000 cells. The water refracts a graph-paper floor, gathers caustics under crests and catches a thin glint, and drops leave as trains of ripples (the new `wavelength` field on a `wave` drop). The engine's `wave` op resumes from recent states of the same tank, so a stretch costs its own steps instead of the whole decay horizon, and its limits rose to 640 cells a side and 100,000 cells. The slit scenes were reworked: the wall sits at 22% of the tank, damping is 0.01 so the fans carry across, brightness is set from the water past the wall, the single slit is three wavelengths wide, λ defaults to 14, and a change of c or λ restarts the source. Clicking or dragging in the tank no longer blows the picture out: drops are scaled to the water already showing, drag drops are batched while a stretch computes, and the brightness ducks quickly and recovers slowly.

- Dimensions became an atlas of nineteen worlds. The home screen is a constellation of live glyphs, and each world opens through a portal and links to related worlds. The worlds are Curves, Circle, Series, Workbench, Level sets, Complex plane, Fractals, Epicycles, Flows, Attractors, Motion, Surfaces, Hyperspace, Matrices, Numbers, Chance, Waves, Topology and Spin.
- A journal of 32 discoveries, found by playing and kept on the device.
- Pointing at a world measures it, with the evidence label beside the value.
- Engine operations for exploration: `grid`, `contour`, `parametric`, `ode`, `taylor`, `fourier`, `riemann`, `fractal`, `polytope`, `matrix`, `number`, `chance`, `wave` (a leapfrog wave equation) and `morse` (meshed surfaces whose critical points sum to the Euler characteristic).
- `chance` bins with an honest window and counts values that fall outside it, instead of clamping them into the end bars.
- `npm run dev` starts Dimensions. Shared Dimensions code moved into `src/lib`.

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
