# Handoff

Updated 2026-12-03. This file holds the current state, the lasting decisions, what is unverified and what comes next. History is in Git and [CHANGELOG.md](CHANGELOG.md); the old app is at tag `legacy-v1`.

## Where things stand

- **Released 0.5.0** (tag `v0.5.0`): the 0.4.1 apps plus the engine work below (rational antiderivatives up to degree 12, Gruntz limits, the overflow fix). **0.4.1** (tag `v0.4.1`): the engine with 34 operations, including symbolic `antiderivative` and `limit`, Everything (24 worlds with the film at the centre) and Muncher. The repository is public and licensed MIT OR Apache-2.0.
- **Deploys run on Cloudflare Workers Builds** (since 3 Dec 2026): one Worker per app (`omd-everything` at maths.rakshak.dev, `omd-muncher` at muncher.rakshak.dev), built by `scripts/cloudflare-build.sh`, which installs the pinned Rust toolchain in Cloudflare's image. No API token lives in GitHub. The repository is public.
- **New in 0.4.1:** the film's breath layer is low, warm noise (two lowpasses at 340 Hz, a 50 Hz highpass, a slow 0.03 Hz level drift) scaled by `BREATH_LEVEL` in `score.ts`, replacing the swept 700 Hz band that read as harsh wind. Not yet listened to on real speakers or phones.
- **New in 0.4.0:** the Workbench view is centred on the origin, and the Workbench has `∫A dx` and `lim A` cards (the `l` hash key holds the limit point; ±11 on its slider means ±∞). The `A at` point drives a tangent, the shaded area from 0, a dotted Taylor polynomial (the `n` hash key holds its order, 1–8) and `∫₀ˣ A` and Taylor cards; roots and turning points on screen are marked. `taylor` no longer prints float noise. Zoom shows the exact limit beside L'Hôpital and Squeeze and undoes the chain rule with `antiderivative`. See CHANGELOG `## 0.4.0`.
- **Unreleased:** rational-function integration (`ratint.rs`) behind `antiderivative`, and Gruntz's algorithm (`gruntz.rs`) behind `limit`. No protocol change. The wasm is 726 KB, up from 650 KB. See CHANGELOG `## Unreleased`.
- **Fixed after 0.5.0, not released:** a round of app bugs, each its own commit; see CHANGELOG `## Unreleased`. They were reproduced and checked in headless Chrome at desktop and phone widths, not on real devices.
- `npm run check` runs rustfmt, clippy `-D warnings`, the Rust tests, the wasm build, the engine's Node tests and the typecheck. `npm run build` builds both apps. Both pass.

### Notes per world

Things that aren't obvious from the code. Each world's file is in `apps/everything/src/worlds/`.

- **Everything** (`everything/`): `script.ts` holds narration, sound cues and sky keyframes; `scenes.ts` draws each chapter on a 2D canvas; `score.ts` is a generative WebAudio score; `sky.ts` is a WebGL 2 sky with a perturbation-rendered Mandelbrot zoom to 10¹¹ (2D fallback without WebGL 2). The zoom's iteration budget is `min(4000, 260·1.4^log₁₀ m)`, measured: escape counts near the target pass 1,000 by 10⁸ and reach about 3,500 at 10¹¹. Controls: Space, ← →, M, scrubbing the thread, `?from=<chapter>`. `place()` in `atlas/Atlas.tsx` nudges overlapping nodes and labels apart, which matters on phones.
- **Waves**: `lib/water.ts` draws with WebGL 2 (an RGBA16F texture of u, ∂x, ∂y, ∇², read through a cubic B-spline and lit per pixel), with a 2D fallback. The `wave` op keeps up to 8 recent states (`play` in `wave.rs`) and resumes bit-identically; a 2 s stretch at 64k cells costs about 65 ms. Slit scenes use damping 0.01, the lowest that keeps a run from rest inside the budget. Drops scale to the water already showing, and the gain acts as a compressor.
- **Ladders**: integrals use two cumulative-trapezoid chains on grids h and 2h, combined by Richardson; disagreement beyond 1e-4 of the scale is an `undefined` error. That is why the "square" preset is `tanh(6 sin t)`.
- **Seventeen and Ramanujan** share `Gallery.tsx` and `kit.ts`. Physics is allowed in Seventeen as an exception the user granted; Navier–Stokes links to the separate `navier-stokes` project on GitHub. The taxicab list is capped at 600 (`MAX_TAXICAB_LIST`).
- **Printing**: canonical order lives in the simplifier (`factor_class` in `simplify.rs`), not the printer, so Muncher's unsimplified tiles still print as typed (`as_written` in `print.rs`). Muncher's derivatives tier puts the constant first on purpose (`muncher.rs`, `derivatives`).
- **Cubic eigenvalues** (`unit_cubic` in `linalg.rs`): the discriminant is taken from whichever of two formulas has the smaller error bound, then one real root is divided out. Checked on 2,987 random 3×3 matrices against 60-digit `mpmath`: no wrong eigenvalue (0.5.0: 489 wrong values or vectors). Not solved: a defective matrix whose coupling is under 10⁻⁷ of the largest entry in its row still gets one eigenvector too many (8 of 428).
- **`antiderivative`** (`antiderivative.rs`): rules, then `derivative(F)` is compared with the integrand by `equivalent`; anything but `identical` or numerical agreement is refused. Substitution uses the unparseable variable `#u`.
- **Rational integration** (`ratint.rs`): `antiderivative` falls back to it when the rules fail and the integrand is a rational function with rational coefficients. Hermite reduction comes first, then exact partial fractions over the linear and quadratic factors of the denominator (`small_factors`). Only what is left goes to Rothstein–Trager, with residues taken from numerical roots and confirmed by exact gcds. Recovering residues from floats fails when their denominators are large, so keep the exact split first.
  - Checked on 2,000 random rational functions against Simpson quadrature in Python: 1,443 answered, 1,442 compared, 0 wrong. All but 6 refusals had an irreducible cubic in the denominator; 5 of the 6 were over the degree limit. `1/(x^4 + 1)` and `1/(x^3 - 2)` are refused.
- **Gruntz** (`gruntz.rs`): used only when the rules in `limit.rs` give up. `fastest` finds the most rapidly varying element, `series` expands in ω = e^(−H), and `leading` reads the answer. When the fastest element is x itself, its replacement eˣ is used directly; recomputing the class there would recurse forever. A coefficient that might be 0 but does not simplify to 0 is a refusal. Oscillating forms, including `x sin(1/x)`, stay refused, which Zoom's Squeeze relies on.
  - Checked on 1,200 random exp-log limits against 500-digit `decimal` arithmetic: 1,136 agree, 0 wrong, 4 refused, the rest could not be compared. 0.4.0 refused 710 of the same 1,200.
  - About a quarter of those answers carry `check: none`, because f64 overflows near infinity.
- **`cross_check` in `limit.rs`**: overflow near the point gives NaN, which 0.4.0 reported as "undefined" (even for `(x + 1)^100/x^100`). `leaves_domain` now requires a real domain violation.
- **`limit`** (`limit.rs`): x → a± becomes a ± t and x → ±∞ becomes ±1/t, with t → 0⁺. The sign of something tending to 0 comes from its first derivative with a nonzero limit. Roots of sums have their dominant power of t pulled out first (`pull`). Answers are cross-checked on samples at t = 10⁻²…10⁻⁹; all-NaN samples near the point mean the side is outside the domain. Not handled: squeeze (`x sin(1/x)`), oscillation, parameters.
- **Muncher daily** (`game.ts`): `dailySeed` is FNV-1a over the UTC date `YYYY-MM-DD`, always in mixed mode. The best score is kept under `daily:<date>` in `omd.muncher.best`, and older days are dropped when a new one is saved. Checked in the browser: two starts on the same day give the same board.
- **Workbench framing** (`frameFor` in `Workbench.tsx`): the examples keep hand-made windows. A typed equation is framed on its `analyze` roots and turning points in [−10, 10]. The y range comes from samples near them, with one sample per x-bucket and the top and bottom 3% trimmed, so poles don't dominate. The view refits on resize unless it has been panned or zoomed. Height is capped at four times the half-width, centred on the features. The fitted window is then made symmetric about (0, 0) in `centre()`, so the origin is always mid-plot. Mid-plot means the visible part: `useCover` measures how far `.doors` and an open `.guide` cover the plot's right edge (re-measured on DOM changes, resize and `transitionend`, because the guide scales in) and shifts the centre left by half of that. Labels (`labelCurve`) go at the visible sample nearest 70% across for A and 35% for B, clear of the axis labels and the world crossings, and never overlapping each other. Checked in the browser: `x^3 - 3x + 5`, `(x + 1)^2`, pan then Centre, `1/x` at phone width, and `sin(x)` at x = 1.5 with the guide open and closed and at phone width.
- **Zoom**: the `zoom` op samples cell midpoints so the point itself is never evaluated. L'Hôpital and Squeeze also ask the `limit` op for the same limit and show it as `direct`, labelled exact; when the op declines (x sin(1/x) oscillates), its message shows instead, which is the case Squeeze exists for. Chain sends the composite's derivative to `antiderivative`, which gives back f(g(x)) for every preset. The answers are keyed to the inputs, so a stale reply never shows. Checked in the browser at desktop and phone width on each preset of the three scenes.
- **Shared pieces**: one clock (`lib/clock.ts`) drives every animation, so pause holds `t` and zeroes `dt`; real-time measures stay on `performance.now()`. The guide (`lib/guide.ts`, content in `src/guide/`) loads lazily; its few computed numbers are small arithmetic labelled `exact` or `numerical`, not engine ops.

## Decisions and why

1. **One monorepo, three deployables.** One engine change reaches both apps in one commit. Each app has its own `wrangler.toml` and its own Workers Builds project, filtered by build watch paths, on a one-level subdomain, so the universal certificate covers it.
2. **The engine is Rust with no dependencies.** It has its own JSON, rationals and PRNG, so builds are hermetic and easy to audit; `omd.wasm` is about 710 KiB before compression. The symbolic layer is small (simplify, expand, differentiate, equivalence); it is not a CAS. Pyodide/SymPy stays an optional future add-on.
3. **One JSON protocol, not bindgen.** The same `handle()` serves Rust, the CLI, the browser and Node ([PROTOCOL.md](PROTOCOL.md)). Errors are envelopes with spans, never panics.
4. **Evidence labels everywhere.** Every result is exact, numerical or sampled, and they are never confused.
5. **Apps only draw.** Everything runs the engine in a worker where the latest request wins. The world list is `apps/everything/src/worlds/registry.ts`.
6. **Muncher is an original game.** Rounds come from a seed through the engine; the rules in `game.ts` are pure functions.
7. **Licence: MIT OR Apache-2.0**, the Rust convention, so the engine can be reused anywhere; Apache adds a patent grant.
8. **Parser judgement.** Unknown words split into variables, so `foo(x)` means `f*o^2*x` (`parse.rs`). This is why the Spin ode uses `w_1`, not `w1`.
9. **Maths only.** Gravity, spacetime, physical dimensions and time go to the separate Time Dilation project. The existing worlds stay.
10. **Names.** The project is Math Muncher; the internal `omd` names (crates, the `@omd` scope, storage keys, Worker names) stay, because renaming them would wipe saved palettes and journals.
11. **Marks.** Everything's mark is a spiral closing into a ring on its own dark disc, so it reads on light tabs; Muncher's bitten `=` tile is also the project's mark. `apple-touch-icon.png` files were rendered from the SVGs with headless Chrome.

## Not verified

- `ratint` has not been tested on coefficients beyond ±5. Some answers print awkwardly, for example an unfactored `x^4 + 2x^2 + 1`.

- Real phones and real touch; every check used an emulated viewport and mouse events. An iOS home-screen icon.
- Safari, Firefox (including MathML rendering) and screen readers.
- Frame rate in a visible window; the in-app browser pane was often hidden, which throttles animation.
- The production build in a browser, and real Cloudflare deploys.
- The Muncher timeout path in a browser.
- There is no keyboard way to move the measuring point in pointer worlds.
- The film's score has never been listened to: levels, the mix and the mood crossfades need a human ear. Nor a full uninterrupted run, the no-WebGL fallback or fullscreen on iOS Safari.
- Most worlds were checked in one or two palettes only, and reduced motion was not checked in Ladders, Zoom or the film.
- Changing the URL hash inside a world (for example `?s=double` in Waves) does not switch the scene; worlds read the URL only when they open.
- Clicks made while paused are queued and stay invisible until play. That is deliberate and untested with real users.

## Known rough edges

- The Workbench plot still runs under the world-crossing icons and the guide; only the centring leaves them out.

## Next steps

Engine depth (from the 2026-12-03 failure corpus):

- `limit` refuses `(3^x + 5^x)^(1/x)`: ln 3/ln 5 is irrational, and ω's exponents are rationals. Real exponents in `Series` would fix it. Some very slow limits are withheld because samples have not converged.
- SymPy's `test_limits.py` and the Rubi suite, named as outside checks in the plan, have not been run; SymPy is not installed.
- `1/(x^4 + 1)`: residues pair into quadratics over Q(√2), not Q. Allowing a quadratic factor's coefficients in one Q(√m), found from the numerical roots, would cover the biquadratic textbook cases.
- Parameters (`(1 + a/x)^x`) need assumptions such as `a > 0` first.

Recent mathematics (checked 2026-12-03; nothing added yet):

- The reported 2026 results include Alpöge's Lean proof of the Riemann hypothesis (announced 20 November) and an OpenAI claim that the matrix-multiplication exponent ω is 2.25. Only Wikipedia and Scientific American could be read; the papers themselves were not. Nature's page needed a login and Axios's was blocked. Before any of this reaches a world, read the primary papers and reproduce a computable piece in the engine; a headline is not enough.

1. Watch and listen to the film end to end with sound on, and tune the mix and pacing.
2. Review both live apps on a real phone. Each build writes `dist/version.json`; `scripts/update-notice.js` shows a Reload bar when a newer build is live. `dimensions.rakshak.dev` is reserved for a separate project.
