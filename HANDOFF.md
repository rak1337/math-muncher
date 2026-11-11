# Handoff

Updated 2026-11-11. The rebuild is merged into `main` (96d6630). The old app is preserved at tag `legacy-v1` (commit 13f6379).

## What the user asked for

The user asked to:

- focus on a core mathematics engine in Rust;
- expose it three ways: the engine, `dimensions.rakshak.dev` and `muncher.rakshak.dev`;
- keep the four palettes;
- drop almost everything else.

The work was done autonomously and is to be explained afterwards.

## Decisions and why

1. **One monorepo, three deployables.** One engine change reaches both apps in one commit, with no package publishing. Each app still has its own `wrangler.toml` and deploy workflow, and that workflow only runs when the app's folder, the engine or a shared package changes. Subdomains stay one level deep, so Cloudflare's universal certificate covers them.
2. **The engine is pure Rust with no dependencies.**
   - It has its own JSON, rationals and PRNG. That keeps the wasm at 112 KB gzipped, keeps builds hermetic and makes auditing simple.
   - The symbolic layer is deliberately small: simplify, expand, differentiate, an equivalence check. It is not a CAS.
   - SymPy-via-Pyodide (about 10 MB) stays an optional future add-on, not a dependency.
3. **One JSON protocol instead of bindgen.** The wasm exposes four C functions. The same `handle()` serves Rust, the CLI, the browser and Node, so agents, scripts and apps all speak one documented language ([PROTOCOL.md](PROTOCOL.md)). Errors are envelopes with spans, never panics.
4. **Evidence labels everywhere.** This carries over the one rule from the old project worth keeping: exact, numerical and sampled are never confused.
5. **Dimensions is the old "Functions" workspace done properly, and nothing else.**
   - One expression field and a plot-first canvas.
   - f′ overlay, a draggable signed area, roots and turning points.
   - Parameters are discovered automatically and get sliders with Play; Follow pointer is opt-in.
   - URL-hash state makes every view shareable.
   - The engine runs in a worker, and only the latest request wins.
6. **Muncher is an original game.** The idea: a timer, a target, and a grid of expressions; eat every tile equal to the target.
   - Derivatives mode flips the rule: eat the functions whose *derivative* is the target.
   - The engine generates reproducible rounds from a seed and marks which tiles are correct. The game rules (`game.ts`) are pure functions.
   - No characters, art or names were taken from any existing game.
7. **Dropped:** OCR, the Python service, number theory, the complex-analysis and research workspaces, animation notebooks, design studies, the old docs and the Tauri/desktop plans. All of it is recoverable from `legacy-v1`.
8. **Licence.** The repo had no licence file, so packages are marked `UNLICENSED` and the crates carry no licence field. Choosing one is the user's call.

## State

- `npm run check` covers rustfmt, clippy with `-D warnings`, the Rust tests, the wasm build, the engine's Node tests and the typecheck. `npm run build` builds both apps.
- Headless Chromium checks on 2026-11-10 (desktop 1280 px and phone 390 px), with no console errors:
  - **Dimensions:** plot, derivative, area drag, Follow pointer, pan and zoom, hash state, parse-error highlight, new parameters, Play, palettes.
  - **Muncher:** menu, a cleared round, the next round, game over, best score, keyboard munching, Derivatives on a phone.
- Not verified:
  - the Muncher timeout path (60 s) in a browser; its rule is covered by `game.ts`;
  - real Cloudflare deploys: they need `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets, and without them the workflows build and skip deploying;
  - Safari and Firefox MathML rendering.

## Cleanup on 2026-11-11

- Project skills now come from the skill hub as symlinks; the choice and reasons are in the `## Skills` section of [AGENTS.md](AGENTS.md). The committed skill copies, `tools/skills/` and their vendored licences are gone, and `.agents/skills/` and `.claude/skills/` are ignored.
- Removed the legacy changelog entries (they live at `legacy-v1`), an unused `interpolate` helper in Dimensions, an empty untracked `src/` tree and three untracked Finder duplicates (`* 2.*`).
- `npm run check` and `npm run build` pass. GitHub CI passed on the merged tree.

## Dimensions atlas on 2026-11-11 (branch `dimensions-atlas`)

The user missed the many views of the old app and asked for them back, with motion and depth that pull people in.

- **Atlas.** The home screen is a drifting constellation of 19 worlds (16 at first; Waves, Topology and Spin were added later), each node a live glyph. Hovering lights its links; Wander jumps to a random unseen world. Each world has doors to related worlds.
- **Worlds** (`apps/dimensions/src/worlds/`, listed in `registry.ts`): Curves (the old workspace), Circle, Series (Taylor, Fourier, Riemann), Workbench, Level sets, Complex plane, Fractals, Epicycles (draw any closed path), Flows, Attractors, Motion, Surfaces, Hyperspace, Matrices, Numbers, Chance. All maths comes from the engine ops added in f49687b; the app only draws.
- **Journal.** 32 discoveries (`lib/journal.ts`, stored in localStorage) are found by playing, announced with a toast and collected in a bottom sheet.
- **Shared pieces** in `lib/`: the canvas plane (pan, zoom, drag), colour from the palettes, frame and size hooks, hash routing for shareable state, and the common controls.
- **Engine:** `env` now reports an invalid variable name as such, instead of "must be a finite number".
- **Bugs fixed during review:** the Attractors scale was divided by the radius twice; Flows trails now fade by time, not by frame; Motion used an env key the engine rejects; the Fractals precision discovery fired at zoom 1; long readout labels overlapped; chip labels wrapped on phones.
- **Checked:** `npm run check` and `npm run build` pass. All 16 worlds were opened at desktop width in the in-app browser with no console errors; the atlas, Circle, Workbench and the Journal at 375 px; Muncher still loads.
- **Not checked:** every world at phone width; Safari and Firefox; real frame rates (the in-app browser throttles animation to a few fps); keyboard-only use of every world.

## Dimensions finishing pass on 2026-11-11 (branch `dimensions-atlas`)

The user approved the atlas and asked to verify that everything works, fix the header and surrounding layout, and smooth the motion. The landing page keeps its character.

- **Layout.** One borderless header holds the brand, world name, the world's controls and appearance. Controls portal into it through `Tools` in `lib/ui.tsx`, including in Curves and Workbench. Doors to related worlds moved to a right-hand rail. Phone chrome went from about 150 px to 92 px, and the toolbar scrolls sideways.
- **Motion.** Every world change is one View Transition. Entering portals from the clicked node for 560 ms, the one deliberately long moment; other UI motion is under 300 ms. An interrupted crossing can no longer clear the `leaving` class early. Worlds are prefetched after the atlas settles, so no spinner shows.
- **Fixed from the audit.** Series Riemann no longer errors when the bounds meet; Epicycles keeps its path when paused; Orbit stays on screen; the Galton histogram clears the phone readout; toasts no longer cover controls; Level sets Ripples no longer moires; Esc with the appearance menu open closes only the menu; Complex plane band edges no longer stair-step; Flows fits tall screens.
- **Accessibility and phones.** Safe-area insets, 16 px inputs on touch to stop focus zoom, no tap highlight, `main` landmark, and readouts no longer announce every frame.
- **Checked** in headless Chrome at 1280x800 and 390x844: all 16 worlds, every button and slider at desktop width, no console errors, no page overflow, 60 fps with a worst frame of 17 ms at rest. Portal entry, Back, Forward, Esc, doors, drag, wheel and tap in each world, typed valid and invalid expressions, URL restore, reduced motion, an interrupted crossing, and a double click on a node. Fourier and Riemann values match hand results. Muncher still loads. `npm run check` and `npm run build` pass.
- **Not checked:** real phones and real touch (mouse events and an emulated viewport only), Safari and Firefox (View Transitions fall back to an instant change where unsupported), screen readers.
- **Judgement call left in place:** the parser splits unknown words into variables, so `foo(x)` means `f*o^2*x` rather than an error (`parse.rs`).

## Dimensions surface and readings on 2026-11-11 (branch `dimensions-atlas`)

The user reported that the theme was misapplied (header and body looked like different surfaces), that the layout was too boxy, that Follow should become measurement on pointing, and that type was too small.

- **One surface.** Stages painted opaque `--dp-base`, so clouds and Starfield only showed in the header. `.app` now has the base colour and one `.omd-veil` layer draws clouds and stars above everything, without intercepting pointers. Palette values are unchanged. Complex and Fractals (`.bright`) get a longer fade under the header so their images do not meet it as a hard band.
- **No boxes.** Controls, readouts, Workbench cards, toasts and the atlas counter lost their borders and fills. Pressed state is text colour plus a 2 px underline.
- **Type.** Controls, readouts and canvas labels went up to 14 to 22 px. Nothing in the app renders below 14 px.
- **Pointing measures.** Follow is gone. `Reading` in `lib/ui.tsx` puts the measurement beside the pointer and stays inside the stage. Curves reads x, f, f′ and snaps to roots and turning points within 18 px. Complex, Flows, Fractals, Level sets and the prime spirals read their own values. Evidence labels stay on every reading except plain coordinates in Fractals. On touch a tap pins a reading and a second tap on it dismisses it.
- **Checked** in headless Chrome: Curves in all 4 palettes and both atmospheres; Complex, Fractals, the atlas and Area in other palettes; all 16 worlds at 1285x800 (audit at 1280x800) and 390x844 with no console errors, no page overflow and 60 fps; emulated touch pin and dismiss in the six pointer worlds; snapping to a root; readings stay in the stage at all four corners. `npm run check` and `npm run build` pass.
- **Not checked:** real phones, Safari, Firefox, screen readers. Readings need a mouse or touch; there is no keyboard way to move the measuring point.

## Dimensions Chance on 2026-11-11 (branch `dimensions-chance`)

The user asked to fix all of Chance: Galton, Walks, Bell, and the dice, coin, uniform and exponential sources.

- **Engine.** `chance` now bins means with `histogram`: the window is the mean plus or minus 4.2 sd, clipped to the distribution's axis, and values past it are counted as `outside`, never clamped into the end bars. Dice and coin means get one bar per reachable value, grouped at large n. The response gained `rms`, `n`, `trials`, `outside`, `normal`, `axis`, `discrete`, `parent` and `draws` (see PROTOCOL.md).
- **Galton.** Balls fall at an accelerating rate and continue down the channels to their stack. Each bin shows its expected height. Pointing at a bin shows its count, its expected count and up to 60 routes.
- **Walks.** Fixed scale, so the picture does not rescale mid-run. Bright heads, a measured rms ring and a dashed sqrt(n) ring. Steps are capped by walkers so the request stays in budget.
- **Bell.** The source is drawn at the top: die faces, coins, or the density. The first 40 trials show their draws collapsing into a mean that falls through a funnel, then the histogram fades in. Play on n runs up to 100.
- **Rule.** Sliders jump to the finished picture. A new experiment, source or seed plays from the start.
- **Checked** in headless Chrome: every source at n = 1, 2, 4, 30, 100; Galton rows 2, 12 and 30, 5000 balls, p = 0.15; walks with 1, 8 and 16 walkers; 1285x800 and 390x844, plus Bell and Galton at 844x390; no console errors and no page overflow. Sample means and variances match theory. Over 200 seeds, mean squared displacement divided by n is 0.97 to 1.01 with the expected spread. All 4 palettes and both atmospheres in each mode. Readings stay inside the stage. Emulated touch pin and dismiss, Play, Again, the steps cap. 60 fps with a worst frame of 17 ms in the heaviest cases. `npm run check` and `npm run build` pass.
- **Not checked:** real phones, Safari, Firefox, screen readers. There is no keyboard way to move the measuring point. Committed on the branch; not merged.
- **Next step:** review on a real phone, then merge and add the Cloudflare secrets.

## Smoothness pass (2026-11-11, merged to `main` in 91dd684, not deployed)

Changed: latest-wins channel now shows stale answers instead of starving under a steady stream; Complex and Fractals precompute per-pixel colouring so recolouring is a table lookup; Complex keeps its previous picture under a pan and Fractals keeps the sharp previous frame over the coarse pass; Level sets no longer replays its fade on pan and computes past the edges; Surfaces stopped allocating per quad and sorts packed keys without a comparator; Workbench examples each carry a frame that centres the curve, and curves are sampled past the edges.

Passed: `npm run check`, `npm run build`. Headless Chrome, dev server: at 1440x900 DPR 2 and at 390x844 DPR 3, Level sets, Complex, Fractals, Workbench and Surfaces hold 60 fps at rest, drag, wheel, hover and slide. At 4x CPU throttle all hold 60 except Surfaces interaction (drag 57, wheel 53, slide 49; was 46, -, 39). Contact sheet of the five worlds in all four palettes and both atmospheres with reduced motion: no console errors, colours unchanged in formula.

Not checked: real phones, Safari, Firefox, screen readers, production build in a browser. On phones the world-crossing icons sit over the Workbench plot (unchanged by this pass).

Slider readouts now have a fixed width taken from their whole range, including near-zero values like −0.000123, and never shrink while the range holds. Before, the Level sets sweep changed the `c` readout's width every frame and the preset chips after it (Ripples, Two wells…) jittered about 10 px. A layout tracker over 200 frames in all sixteen worlds, desktop and phone, now finds no toolbar movement.

Next: review on a real phone, then add the Cloudflare secrets to deploy.

## Three new worlds: Waves, Topology, Spin (2026-11-11, merged to `main` in 91dd684, not deployed)

The user asked for the wave equation u_tt = c²∇²u with its leapfrog step, the Morse-theory sweep from a matharium post, and the spinning T-handle (Dzhanibekov effect) from a TheMathFlow post. The atlas now has nineteen worlds.

- **Waves** (`wave` op, `wave.rs`). Leapfrog with optional damping, absorbing edges, walls, lenses (a local wave speed), drops and line or point tones. The op is stateless: frames come packed two symbols per cell, and a damped run restarts from rest a horizon before `from`. Scenes: ripple tank, double slit, single slit, lens, two sources, drum. The readout shows the update rule and the Courant number. Labelled numerical.
- **Topology** (`morse` op, `morse.rs`). Nine surfaces: sphere, torus, double and triple torus, Boy's surface, cross-cap, Klein bottle, figure-8 Klein and the Möbius band. Each is meshed, and the critical points of the height carry their Banchoff index, so minima − saddles + maxima = V − E + F = χ, exactly, at detail 1 to 3. A plane sweeps all nine at once; rings are the level sets, and each critical point flashes as the plane crosses it. A running Σ climbs to χ. Tap a surface (or press 1–9) to fill the stage with its finer mesh; hover for V − E + F, the counts, and the genus or cross-caps.
- **Spin** (the existing `ode` op). Euler's equations plus a quaternion, I = (1, I₂, 3), RK4 at dt 0.004. Choose the long, middle or flat axis and a nudge. About the middle axis the handle flips periodically; the readout counts the flips and their period, and shows the drift of |L| and E (about 1e-8 to 1e-7, numerical). Polhodes are drawn exactly on the momentum sphere, with the separatrix in warm.
- **Fixed during checking:** the ode parser reads `w1` as w times 1, so the variables are `w_1`, `q_a` and the constants `I_1`. On phones the Topology cells stack Σ over χ, the readout has its own room, and the grid stays clear of the crossing rail.
- **Checked** in the in-app browser (dev server, pane hidden so frames were throttled): all three worlds at desktop width and at 375x812 with no console errors and no page overflow; Moonlight, Aurora (Quiet), Ultraviolet and Solar dust; Topology hover and focus with the detail-2 mesh (Boy: 513 − 1536 + 1024 = 1); the first Spin flip at t ≈ 3.1 s. `npm run check` and `npm run build` pass.
- **Not checked:** real phones, Safari, Firefox, frame rate in a visible window, the production build in a browser.
- **Next step:** review on a real phone, then add the Cloudflare secrets to deploy.

## Known rough edges

- The printer orders factors as written by the engine, which gives forms like `−2c e^(−x²) x` and `1 + x^4` next to `x^4 + 3`. A canonical ordering pass in `print.rs` would fix both.
- The Dimensions readout gets tall on phones when the area and the features are both shown.
- `1/2*4` prints as `4/2`, an unreduced rational display in one path.

## Next steps

1. Add the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets and attach the two custom domains. Deploys then run on their own.
2. Make printing canonical (the rough edges above).
3. Engine growth, in order: integrals symbolic for polynomials and elementary forms; limits; Taylor series (which Dimensions can overlay); implicit curves.
4. Muncher: a daily seed shared by everyone, which needs no backend because rounds are deterministic.
