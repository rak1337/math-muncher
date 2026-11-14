# Handoff

Updated 2026-11-14. This file holds the current state, the lasting decisions, what is unverified and what comes next. The step-by-step history is in Git (`git log`), and the old app is at tag `legacy-v1`.

## Where things stand

- `main` holds the engine, Dimensions (20 worlds, 35 journal discoveries) and Muncher. The latest Dimensions work (Chance rebuilt, the smoothness pass, Waves, Topology and Spin) was merged in 91dd684 and **is not deployed**.
- Branch `tidy-for-newcomers`, merged into `main` in acb3ce2 and not deployed, contains:
  - the README rewritten so others can clone, run, extend and deploy the project;
  - CONTRIBUTING, the CHANGELOG `Unreleased` entry and this file, rewritten;
  - `npm run dev`;
  - CI limited to `main`;
  - the shared Dimensions files moved into `src/lib/`, with `engine-client.ts` renamed `lib/engine.ts`;
  - a Waves visual pass.
- **Waves at high resolution.** The first pass still looked coarse, so Waves was rebuilt:
  - `lib/water.ts` draws the water with WebGL 2. Each cell sends (u, ∂x, ∂y, ∇²) in an RGBA16F texture; each screen pixel reads it through a cubic B-spline and is lit there: a `tanh` height colour, side light from the slope, caustics from −∇²u, glints, antialiased walls and dither. Without WebGL 2, or after a lost context, the old 2D per-cell path draws instead.
  - The look: the floor is graph paper seen through the surface, bent by its slope, with caustics as thin seams and a side light so long plane waves still read as relief. The GPU path runs at twice the 2D gain and compresses slope and curvature softly, so faint waves past a slit stay visible without the source blowing out. Drops are ring packets (`wavelength` on a `wave` drop), so a click leaves a train of ripples.
  - The tank is about 64,000 cells (from 28,000). Scenes were scaled to match: λ defaults to 14 (8 to 40), drops are wider, slit walls are 3 cells.
  - The slit scenes: the wall sits at 22% of the width, damping is 0.01 (the lowest that keeps a run from rest inside the engine's budget at 64k cells), the picture's gain is measured from the water past the wall (`focus` on a `Tank`), and the single slit is 3λ wide so its dark wedges show. Changing c or λ restarts a driven scene instead of recomputing from the decay horizon. Until the first wave crosses the wall the gain sits at its maximum, so the source side looks bright for a few seconds.
  - The engine's `wave` op keeps up to 8 recent states of the same tank (`play` in `wave.rs`) and resumes from one when the scene before it is unchanged, which is bit-identical to a run from rest (tested). A 2 s stretch at 64k cells now costs about 65 ms in wasm. Limits rose to 640 a side and 100,000 cells (PROTOCOL.md).
  - Frames stay packed until played, so a stretch never lands as one long task.
  - Clicks and drags are smooth. A drop's strength follows the water already showing, between 0.12 and 0.5 of the scene's range, so it is never clipped. Drag drops are thinned to one every 90 ms. While a stretch is being computed, new drops wait and are folded into the next request instead of cancelling it. The gain works like a compressor: it ducks within about 0.2 s under a new drop and brightens again over about 1.5 s.
- **The guide (merged to `main` at 6ce90fd, not deployed).** Every world has a book button beside the appearance menu (and `?`) that opens a non-modal panel explaining what is on screen:
  - `lib/guide.ts` is a tiny store: each world calls `useGuide(world, topic, state, moment)` with its scene, its settings and the last thing touched (a tap, a hover, a release). `useLast` keeps a hover reading alive while the pointer travels to the panel.
  - Content lives in `src/guide/` (`motion.ts`, `functions.ts`, `space.ts`), loaded lazily on first open. An entry has a world-level summary, per-scene topics (equations, how it works, cases, things to try, real-world uses) and an optional `read(now)` that turns the current moment into a short, labelled "Now" paragraph.
  - Flows' predator–prey read names the region of a tapped point from its nullclines (x = 4, y = 2.75) as recovery, feast, overshoot or crash, and gives the conserved quantity of the orbit through it. Motion, Fractals, Complex, Curves, Level sets and Numbers explain the point tapped; the rest explain their current settings.
  - The panel sits under the bar on wide screens and becomes a bottom sheet at 720px and below. Escape closes it before the world hears the key. Its open state is kept in `localStorage` (`omd.dimensions.guide`).
  - The few numbers the reads compute (an LV constant, a determinant, a cardioid test) are small arithmetic in the guide, not engine ops, and are labelled `exact` or `numerical`. Moving them into the engine is a later choice.
  - Flows' frame loop now also skips a zero-height stage, which threw a `drawImage` error during layout changes.
- **Pause (merged to `main` at 6ce90fd, not deployed).** One clock for every animation (`lib/clock.ts`). `useFrame` reads it, so while paused frames still draw but `t` holds and `dt` is 0; ages that used `performance.now()` (Flows paths, Attractors, Chance, Numbers, Matrices, Level sets, the atlas, the Curves sweep) use `clock()` instead. Real-time measures stay on `performance.now()`: Waves' request latency and drag thinning, Motion's throw speed. The bar's play/pause button (worlds only, not the atlas), Space, or a click on the readout toggles it; a paused readout says so. Leaving a world clears the pause. The pause, guide and close icons share one outline style tinted with the palette's `--dp-mid`. Trails that grew every frame (Spin, Motion) now grow only when time passes, or a pause would have eaten them.
- **Ladders (merged to `main` at c84ae2b, not deployed).** A twentieth world, made from a "derivatives of position" infographic, with three scenes:
  - Derivatives: x, v, a, j, s, c, p (then lock and drop, up to order 8) as a column of cards. Each card shows its Leibniz chain, the engine's exact expression and a plot. One cursor sweeps every card. The short tangent on each curve has the next card's value as its slope.
  - Integrals: x, absement, absity, abseleration, abserk (up to 5). Each card shows its chain with Cauchy's repeated-integral form. The area shaded up to the cursor is the next card's value.
  - Partials: a triangle of heat maps for f(x, y) and its partials up to order 3, with a shared crosshair, the gradient arrow on f, and the engine's exact verdict on ∂²f/∂y∂x against ∂²f/∂x∂y.
  - Engine: one `ladder` op (`explore.rs`, documented in PROTOCOL.md) bounds all three scenes. Integrals use `calculus::repeated_integrals`: two cumulative-trapezoid chains on grids h and 2h, combined by Richardson. A run where the two disagree beyond 1e-4 of the scale is an `undefined` error, which is what rejects `1/t` across 0 and real jumps. For that reason the "square" preset is `tanh(6 sin t)`, not `sign(sin t)`.
  - Discoveries: `ladders.end`, `ladders.cycle` and `ladders.clairaut`. There is also a glyph and a guide entry in `guide/functions.ts`.
- **Ladders motion pass (merged to `main` at 560b97f, not deployed).** All of it is in `worlds/Ladders.tsx` and the Ladders block of `styles.css`:
  - Readings: each card gets a fixed format from its own range (`reader`): the same decimals, a figure-space slot for the sign and a fixed width. Values are written at 20 Hz, so digits change in place instead of jostling. A thin meter beside each value runs from zero to the reading.
  - The cursor: a critically damped spring (`chase`) follows the pointer or the sweep, so it glides instead of snapping. The sweep runs on the shared clock and fades out at the end, then fades back in at the start, instead of jumping. Arrow keys move it (Shift for bigger steps), and so do the partial maps in two directions. With reduced motion it does not sweep and does not ease.
  - A new result morphs: curves and windows blend from what was on screen over 420 ms; partial maps cross-fade, including on a palette change.
  - New pictures: a sticky track at the top shows x(t) as a body with a stroboscope trail. The derivative ladder adds v and a arrows; the integral ladder adds the displacement that absement piles up. A thread joins the cursor through every plot on wide screens. Zero ticks and turning rings line up from card to card and light as the cursor passes. The curve ahead of the cursor is dimmer.
  - Partials: maps are drawn three times finer, lit by their own slope, with level lines and a firmer zero line, in place of the cosine bands. The gradient arrow reads bilinearly.
- **Renamed to Math Muncher (merged to `main` at 560b97f).** The project name in the README, AGENTS.md, package names and descriptions, and the Dimensions meta description is now Math Muncher, slug `math-muncher`. The internal `omd` names stay: crates, the `@omd` scope, storage keys and wrangler names. Renaming those would wipe saved palettes and journals. The GitHub repository and the local folder still carry the old name.
- **Seventeen and Ramanujan (merged to `main` at 560b97f, not deployed).** Two new worlds, made from Ian Stewart's *Seventeen Equations that Changed the World*, which brings the atlas to 22:
  - Seventeen (`worlds/seventeen/`): one scene per equation, ordered by year on a dial, each with several media (real settings), a live canvas and facts the engine checks. Navier–Stokes is a pointer card to the separate `~/Projects/navier-stokes` project, which holds its simulation. Physics is allowed here as an exception the user granted for this world.
  - Ramanujan (`worlds/ramanujan/`): taxicab numbers (all 485 sums below 10⁸, the three-way one is 87539319), partitions with Hardy–Ramanujan estimates and the congruences, π from his 1/π series, the −1/12 with a smooth against a sharp cutoff, and the nested radical.
  - Both share `Gallery.tsx` and `kit.ts`. Engine: `ramanujan.rs` (partitions, taxicab, `ramanujan-pi` as `number` tasks), a new `iterate` op (orbits, bifurcation sweeps, Lyapunov exponent) and `erf` in the parser (PROTOCOL.md). The taxicab list is capped at `MAX_TAXICAB_LIST` = 600, not 64, which cut the slider off at 1 845 649.
  - Guide: `guide/equations.ts` has a topic for every scene (equation, how it works, things to try, real uses, cases), a paragraph for every scene/medium pair, and reads for the chaos regime of k and the −1/12 cutoffs.
  - Finding your way: the plate (name, equation, settings) is centred at the top of both worlds. Seventeen's dial sits in the middle with named previous and next buttons (names hide below 960px), each dot shows its name and year on hover or focus, ← and → move through the equations from anywhere that is not a control, and on first open the dots appear in order and the next button pulses twice. The settings (Proof, Rope, …) moved from the bar to under the equation, beside a How it works button that opens the guide (`openGuide` in `lib/guide.ts`). On a wide screen the guide now opens by itself on a first-ever visit to any world.
  - Eight discoveries (`seventeen.*`, `ramanujan.*`), two glyphs, and atlas edges to Circle, Chance, Epicycles, Attractors, Numbers and Series.
- **Zoom (on branch `zoom` at c8ca47c, not merged or deployed).** A 23rd world, made from a post that explains L'Hôpital's rule by zooming in until 0/0 becomes two straight lines. It has five scenes, each with presets and a depth slider from ×1 to ×10⁶:
  - L'Hôpital: f and g are drawn rescaled by the window, so they flatten into their tangent lines and f/g settles on f′/g′ (sin(π(x−1)) over ln x gives π). Up to six rounds when the first derivatives also vanish.
  - Straight: a curve becomes its tangent, or shows a corner, a vertical tangent, a jump, or a wiggle that straightens out.
  - Squeeze: two bounds pinch f (x² sin(1/x), sin x / x).
  - Chain: the stretch of g times the stretch of f equals the composite's slope.
  - Newton: iterates walk down tangent lines, the camera follows them, and the digits that agree with the root turn bold. There are also cycle and escape presets.
  - Engine: one `zoom` op (`zoom.rs`, PROTOCOL.md). It samples cell midpoints so the point itself is never evaluated, labels values at the point exact where it can, labels windows sampled and labels Newton numerical.
  - Six discoveries (`zoom.*`), a glyph, a guide entry in `guide/functions.ts`, and atlas edges to Curves, Ladders and Series.
- `npm run check` runs rustfmt, clippy `-D warnings`, the Rust tests, the wasm build, the engine's Node tests and the typecheck. `npm run build` builds both apps.

## Decisions and why

1. **One monorepo, three deployables.** One engine change reaches both apps in one commit. Each app has its own `wrangler.toml` and a path-filtered deploy workflow on a one-level subdomain, so the universal certificate covers it.
2. **The engine is Rust with no dependencies.**
   - It has its own JSON, rationals and PRNG. Builds are hermetic and easy to audit, and `omd.wasm` is about 480 KB before compression.
   - The symbolic layer is small (simplify, expand, differentiate, equivalence). It is not a CAS.
   - Pyodide/SymPy stays an optional future add-on.
3. **One JSON protocol, not bindgen.** The same `handle()` serves Rust, the CLI, the browser and Node ([PROTOCOL.md](PROTOCOL.md)). Errors are envelopes with spans, never panics.
4. **Evidence labels everywhere.** Every result is exact, numerical or sampled, and they are never confused.
5. **Apps only draw.** The mathematics lives in engine ops; Dimensions runs the engine in a worker where the latest request wins. The world list is `apps/dimensions/src/worlds/registry.ts`.
6. **Muncher is an original game.** Rounds are generated from a seed by the engine; the rules in `game.ts` are pure functions.
7. **Licence.** There is no licence file. Packages are `UNLICENSED` and the GitHub repository is private, so nobody else can legally use the project or clone it yet. Choosing a licence and the repo's visibility is the user's call.
8. **Parser judgement.** Unknown words split into variables, so `foo(x)` means `f*o^2*x` (`parse.rs`). This is also why the Spin ode uses `w_1`, not `w1`.
9. **Maths only.** Gravity, spacetime, physical dimensions and time go to the separate Time Dilation project. The existing worlds stay.

## Not verified

- Real phones and real touch. Every check so far used an emulated viewport and mouse events.
- Safari, Firefox (including MathML rendering) and screen readers.
- Frame rate in a visible window. The in-app browser pane was hidden for the last three passes, which throttles animation.
- The production build in a browser.
- Real Cloudflare deploys.
- The Muncher timeout path in a browser.
- There is no keyboard way to move the measuring point in pointer worlds.
- Waves' latest look was checked at desktop width in Ripple tank, Double slit, Single slit and Drum, and at 375x812 in Ripple tank, Double slit and Single slit, with no new console errors. Click and drag smoothing was checked in Double slit at desktop width and in Ripple tank at 375x812, but not with real touch. Lens and Two sources were not re-checked after λ moved to 14, nor were the light palettes. The frame rate in a visible window, on a real phone GPU and in Safari's WebGL 2 is unchecked.
- Changing the URL hash within Waves (for example `?s=double`) does not switch the scene; worlds read the URL only when they open.

- The guide was checked in the in-app browser at 800x600 (Flows predator–prey in all four regions, Escape, Matrices, Topology, Series) and at 375x812 (the Flows bottom sheet). The other worlds' reads were type-checked but not opened one by one, and no screen reader has read the panel.

- Pause was checked by comparing canvas frames before and after a held second in every animated world at 800x600 and on Motion at 375x812. The bar icons were checked in all four palettes, and the atlas was checked to have no button and no leftover pause. Clicks made while paused (a Flows tap, a Waves drop, a Motion release) are queued but stay invisible until play; that is deliberate and untested with real users.

- The Ladders motion pass was checked in the in-app browser at 800x900 in all three scenes and at 375x812 in Derivatives and Partials, in Solar dust only, with no console errors. Reading widths were measured as constant over 30 samples. Not checked: the other palettes, reduced motion, keyboard stepping, and the frame rate in a visible window (the morph and fades were seen only in stills).

- Ladders was checked at 1024x768 in all three scenes and at 375x812 in Derivatives and Partials, in Moonlight and Ultraviolet, with no console errors. Not checked: Aurora, Solar dust, order 3 partials on a phone, typing a bad expression on a phone, and the guide panel's Ladders text in the browser.

- Seventeen and Ramanujan were checked in the in-app browser at desktop width in every Ramanujan scene and a sample of Seventeen scenes and media, and at 375x812, with no new console errors. The guide's medium paragraphs and the chaos read were seen live. The centred plate and dial were checked at desktop width and 375x812 (clear of the related-world icons), with keyboard stepping and How it works tested. Not checked: every Seventeen scene/medium pair one by one, the light palettes, reduced motion, real phones, Safari and Firefox.

- Zoom was checked in the in-app browser at desktop width in every scene and every preset (each result matched the expected value and label), and at 375x812 in Newton and L'Hôpital with no horizontal overflow. The palette tokens it uses resolve in all four palettes and both atmospheres, but the canvas was only looked at in Solar dust, because the pane was hidden for the last checks. Not checked: reduced motion, keyboard use of the depth slider, real phones, Safari and Firefox.

## Known rough edges

- The printer orders factors as the engine wrote them (`−2c e^(−x²) x`, and `1 + x^4` beside `x^4 + 3`), and `1/2*4` prints as `4/2`. A canonical ordering pass in `print.rs` fixes both.
- The Curves readout gets tall on phones when the area and the features are both shown.
- On phones the world-crossing icons sit over the Workbench plot.

## Next steps

1. Decide on a licence and on making the repository public, so the README's quick start works for others.
2. Review on a real phone, then add the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets and attach the two domains to deploy.
3. Make printing canonical (the rough edges above).
4. Grow the engine, in order: symbolic integrals for polynomials and elementary forms; limits; Taylor series; implicit curves.
5. Muncher: a daily seed shared by everyone, which needs no backend because rounds are deterministic.
