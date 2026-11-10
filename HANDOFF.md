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

- **Atlas.** The home screen is a drifting constellation of 16 worlds, each node a live glyph. Hovering lights its links; Wander jumps to a random unseen world. Each world has doors to related worlds.
- **Worlds** (`apps/dimensions/src/worlds/`, listed in `registry.ts`): Curves (the old workspace), Circle, Series (Taylor, Fourier, Riemann), Workbench, Level sets, Complex plane, Fractals, Epicycles (draw any closed path), Flows, Attractors, Motion, Surfaces, Hyperspace, Matrices, Numbers, Chance. All maths comes from the engine ops added in f49687b; the app only draws.
- **Journal.** 32 discoveries (`lib/journal.ts`, stored in localStorage) are found by playing, announced with a toast and collected in a bottom sheet.
- **Shared pieces** in `lib/`: the canvas plane (pan, zoom, drag), colour from the palettes, frame and size hooks, hash routing for shareable state, and the common controls.
- **Engine:** `env` now reports an invalid variable name as such, instead of "must be a finite number".
- **Bugs fixed during review:** the Attractors scale was divided by the radius twice; Flows trails now fade by time, not by frame; Motion used an env key the engine rejects; the Fractals precision discovery fired at zoom 1; long readout labels overlapped; chip labels wrapped on phones.
- **Checked:** `npm run check` and `npm run build` pass. All 16 worlds were opened at desktop width in the in-app browser with no console errors; the atlas, Circle, Workbench and the Journal at 375 px; Muncher still loads.
- **Not checked:** every world at phone width; Safari and Firefox; real frame rates (the in-app browser throttles animation to a few fps); keyboard-only use of every world.
- **Rough edges:** the Chance histogram sits partly under the readout; the Surfaces ripple is tall.

## Known rough edges

- The printer orders factors as written by the engine, which gives forms like `−2c e^(−x²) x` and `1 + x^4` next to `x^4 + 3`. A canonical ordering pass in `print.rs` would fix both.
- The Dimensions readout gets tall on phones when the area and the features are both shown.
- `1/2*4` prints as `4/2`, an unreduced rational display in one path.

## Next steps

1. Add the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets and attach the two custom domains. Deploys then run on their own.
2. Make printing canonical (the rough edges above).
3. Engine growth, in order: integrals symbolic for polynomials and elementary forms; limits; Taylor series (which Dimensions can overlay); implicit curves.
4. Muncher: a daily seed shared by everyone, which needs no backend because rounds are deterministic.
