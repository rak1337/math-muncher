# Handoff

Updated 2026-11-11. This file holds the current state, the lasting decisions, what is unverified and what comes next. The step-by-step history is in Git (`git log`), and the old app is at tag `legacy-v1`.

## Where things stand

- `main` holds the engine, Dimensions (19 worlds, 32 journal discoveries) and Muncher. The latest Dimensions work (Chance rebuilt, the smoothness pass, Waves, Topology and Spin) was merged in 91dd684 and **is not deployed**.
- Branch `tidy-for-newcomers`, pushed but not merged, contains:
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

## Known rough edges

- The printer orders factors as the engine wrote them (`−2c e^(−x²) x`, and `1 + x^4` beside `x^4 + 3`), and `1/2*4` prints as `4/2`. A canonical ordering pass in `print.rs` fixes both.
- The Curves readout gets tall on phones when the area and the features are both shown.
- On phones the world-crossing icons sit over the Workbench plot.

## Next steps

1. Decide on a licence and on making the repository public, so the README's quick start works for others.
2. Merge `tidy-for-newcomers` into `main`.
3. Review on a real phone, then add the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets and attach the two domains to deploy.
4. Make printing canonical (the rough edges above).
5. Grow the engine, in order: symbolic integrals for polynomials and elementary forms; limits; Taylor series; implicit curves.
6. Muncher: a daily seed shared by everyone, which needs no backend because rounds are deterministic.
