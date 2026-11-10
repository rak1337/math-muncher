# Changelog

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

- Apply shared palette colours to animation curves, wireframes and canvas surfaces.

- Preserve the animation experiment when switching Research tabs and pause it while inactive.

- Make implicit contour strokes and plot backgrounds follow the shared palette; verify extracted worker circle rendering live.

- Refine workspace navigation into a two-row header with a full-width tab rail, restored brand name and quiet active styling.

- Replace All tools with peer-level workspace tabs across every deck; keep a single compact scrolling row on narrow screens and preserve direct Dimensions access.

- Add sampleImplicit request/results with sampling provenance and strict budgets; route the research worker through the public engine API and report invalid parameters explicitly.

- Extract renderer-independent implicit contour sampling into math-core with documented budgets and a headless circle example; retain app-only domain colouring.

- Expose the existing complex/implicit/animated expression compiler through math-core, with a headless consumer and documented limits. Remove unused legacy frame-delta timing code and its obsolete test.

- Keep looping timeline positions finite near numeric limits; add an overflow regression and refresh reusable-core capability documentation.

- Apply the animation-frame clock-origin correction to the Research animation workspace as well as calculus.

- Fix calculus playback clock origin: anchor on the first animation-frame timestamp to avoid intermittent resume failures. Automated checks pass; fresh browser verification pending.

- Unified calculus playback with the core timeline and added immediate hidden-page pause handling.

- Enforced scene-wide connectivity and keyframe budgets before compilation and clarified malformed scene errors.

- Combined rotation/projection matrices once per scene frame to reduce per-vertex work; added a reproducible geometry benchmark.

- Dimensions geometry worker now consumes shared projection scene frames while preserving undefined-sample slots and geometry connectivity.

- Extended math-core scenes with bounded projected geometry, animated rotation planes and explicit source/projection metadata; migrated headless tesseract example to the scene API.

- Extracted shared Givens rotation and orthonormal projection primitives into math-core; Dimensions and a headless rotating 4D cube example consume the same implementation.

- Connected the linked derivative plot to math-core scene frames; fixed calculus playback stopping on parent rerenders after the parameter-control update.

- Added experimental scalar scene API: versioned curve/derivative objects, parameter tracks, bounded sample frames and explicit undefined gaps, with headless scene export example.

- Added deterministic, serializable parameter tracks to math-core with bounded validation and a headless calculus animation example.

- Fixed shared Functions/calculus parameter controls: use the applied formula’s parameters, preserve values across mode changes, initialize new parameters, and permit zero/negative slider values.

## 2026-11-03

- Add clock-independent timeline evaluation and rebasing to math-core; use anchored playback in Animation lab and demonstrate direct offline frame evaluation.

- Extract scalar calculus into the independently built math-core package, consumed by the demo and a standalone headless example. Add structured numerical results/errors and bounded integration work. Verify external tarball installation and public API regressions.

## 2026-11-02

- Restore keyboard skip navigation on the primary flight deck and dimensional workspace. Verify plain and encrypted notebook recovery through the browser file chooser.

- Apply shared palettes to dimensional Canvas and WebGL geometry; Quiet now removes their stars. Appearance changes retain the existing 3D camera.

- Keep expanded dimensional controls in the page layout so they cannot cover rotation playback or the plot. Verify pointer playback and narrow-screen wrapping.

- Preserve applied equations when opening other workspaces from the flight deck.
- Open learning examples and reviewed scans in the shared Functions/calculus deck. Normalize equation prefixes before scalar rendering to prevent a blank screen after scanned `y = ...` formulas.

## 2026-10-31

- Use adaptive, independently bounded horizontal and vertical ticks in formula comparison; remove offscreen numeric labels.

## 2026-10-30

- Add retryable, announced symbolic-service connection status while preserving the current editor and notebook.

- Make All tools keyboard-dismissible with restored focus and accessible expanded state across every deck. Verify learning filters, signed fractions, singular angles, conditional-probability boundaries and paused playback.

- Keep calculus motion local: shortened tangent/secant segments, subdued inspection guides, removed decorative trails, and paused direct calculus entry. Added a tangent/secant legend and linked slope readout without changing the shared layout.

## 2026-10-29

- Consolidate all four flight-deck palettes into one shared stylesheet without changing their values.

- Distinguish curve inspection, secant convergence and rectangle refinement playback for assistive technology. Verified identical plot geometry across the three calculus modes.

- Give Functions, Derivatives and Integrals the same flight-deck composition and persistent view state. Add calculus overlays and retain convergence/bounds tools below the shared equation dock.

- Close All tools after choosing a workspace; show calculation-service status only where the symbolic service is needed.

- Removed duplicate legacy navigation and unrelated formula presets around Dimensions, found during live browser verification.

- Use shared bounded adaptive ticks across Functions and calculus grids, preserving distinct numeric labels at large offsets.

- Share applied equations and parameter values between the Functions flight deck, calculus and equation editor; calculus navigation no longer reloads the page from Functions.

- Unified dimensional workspace layout, palette, captions and rotation playback with the flight deck; removed conflicting legacy composition styles from its active imports.

- Replaced the obsolete Functions landing detour with a compact tool strip; dimensional exploration now shares the deck navigation and Appearance menu. Equation tools opens the editor directly.

Dates below record repository milestones, not an inferred start date for development.

## 2026-10-28

- Refined existing physics stage/control layout and verified playback, matrix rotation and comparison pack workflows in browser.

- Reclaimed matrix plot space, clarified transformed-vector output and synchronized main plot colours with the selected palette.

- Unified number-theory results and animation controls with deck typography and responsive layout; labelled algorithm progress.

- Unified learning-topic and lab styling; unit-circle playback now uses the shared control. Added a workspace verification ledger.

- Brought complex/implicit plot controls and inspector into the flight-deck theme without changing domain-colour meaning.

- Aligned formula comparison curves, editors and values table with the selected deck palette.

- Updated scanner photo/review layout and controls to the flight deck; verified local sample recognition through reviewed plotting.

- Applied flight-deck styling to the symbolic research editor and results, with readable controls and collapsible examples/file tools.

- Preserved equation state when switching calculus pages and reduced repeated curve/integral work during playback.

- Linked derivative domain to main pan/zoom and paused refinement on manual rectangle edits.

- Refined calculus linked-view spacing and made rectangle playback start from the current count.

## 2026-10-27

- Added linked calculus views with secant-to-tangent playback, accumulation curves and animated midpoint refinement.

- Synchronized appearance settings across mounted workspaces and browser storage changes.

- Unified animation, simulation and algorithm playback buttons with the flight-deck control.

- Reduced animation work by projecting radial spokes directly, caching radial samples and reusing stationary plot paths.

- Extended shared navigation and appearance to remaining workspaces; corrected narrow-screen navigation overlap. Individual workspace redesign remains in progress.

- Applied shared flight-deck navigation and plot-first layout to existing derivative and integral workspaces, preserving calculus controls.

- Extracted reusable flight-deck navigation, appearance and playback controls; palette and atmosphere preferences survive reloads.

- Restored the SVG navigation logo and established the approved flight deck as the tracked whole-app UI/UX baseline.

- Simplified playback to one Play/Pause toggle.

- Consolidated plot range and interaction controls into one compact desktop row.

- Grouped Follow pointer and Play/Pause at the top of the plot with consistent styling and explicit state labels.

- Increased bounded sampling for wide ranges, corrected associated quadrature spacing, and stopped out-of-domain radial marker clamping; reduced decorative rendering on dense plots.

- Added editable 2D plot bounds, generated ticks and sampled vertical fitting; corrected playback timing to elapsed time and exposed uniform-sampling limitations.

- Made plot pointer-follow explicitly opt-in and disabled by default, preventing incidental hovering from changing inspection or playback.

- Added explicit playback controls, consolidated Appearance menu, crisp fixed-size axis labels and curve-following light trails.

## 2026-10-26

- Restored compact consistent controls, expanded flight-deck graphs and linked playback to the inspection line across views, with pause-on-inspection and reduced-motion support.

- Compressed flight-deck header and main plot, brought controls upward and enlarged the bottom-left equation editor and readout.

- Removed rejected Nebula/Deep space options; retained all palettes and Quiet/Starfield. Enlarged flight-deck typography and controls, improved label contrast and stacked secondary plots on phones.

- Rebuilt Nebula and Deep space with textured dust, a distant galaxy and layered stars; removed the flat haze and planet cutout while preserving Quiet/Starfield and every palette.

- Kept the user-selected Research flight deck and added four independent palettes and four space-atmosphere levels for visual comparison.

- Added four selectable space-themed composition prototypes with shared equation/parameter state, linked sampled plots, radial surface and opt-in motion. Existing tools remain available.

- Preserve landing function parameters when opening the dimensional workspace and returning to Explore; typeset applied equations with accessible mathematical notation.

- Refined surface lighting and carried the selected landing treatment into Functions navigation, equation controls and sample inspection; preserved numerical geometry and dimensional interactions.

- Replaced rejected design studies with the user-selected cosmic exploration page: live sine-cosine surface, linked slices/contours and analytic partials, parameter controls, equation handoff and topic navigation. Research deep links open the intended complex/integer section.

- Restarted the entry design around the live plotting workspace after the reference-led landing was rejected. Added a restrained instrument shell, horizontal mathematics navigation and integrated equation dock; removed promotional imagery and cards from the entry flow.

- Refined the reference-led landing with native readable text, responsive cards, real equation controls, inline validation, focus states and an accessible About dialog. Preserved the chosen cosmic artwork and existing mathematical workspace.
- Consolidated project skills into six pinned copies under `.agents/skills/`, with scope, upstream provenance and licenses; removed the duplicate tools/skills copies.

## 2026-10-25

- Replaced design-study selection with the user-selected galaxy landing-page composition: split hero, animated wave illustration, six dimension cards and working entry into the mathematical workspace. Added a generated background asset, responsive layout and pause/reduced-motion handling.

- Added three switchable live compositions sharing equation state: Light field, Coordinate atlas with expandable orthogonal views, and Dimensional passage with linked sample projections. Added a cool-to-warm presentation ramp and initial geometry framing. Design selection pending.

- Enlarged and offset the 3D composition; added a linked sample marker, camera-aware connector and keyboard-accessible coordinate inspector. Mobile keeps geometry centered above the inspector.

- Added a luminous blue-violet rendering pass, live projection annotations and direct rotation control inspired by the supplied SodiumDream reference. Preserved the continuous canvas and real dimensional geometry; Clifford torus now opens by default.

- Replaced the rejected glass-panel layout with a continuous full-width mathematical canvas, integrated equation dock, slim dimension/preset rail and disclosure inspector. Restored a near-black/white/cool-blue palette; preserved dimensional tools.

- Added the shared 1–12D Space engine, worker geometry, Canvas/Three.js rendering, composed rotations, bounded shape presets, axis slices, parallel coordinates, scatter matrix and pausable projection tour. Preserved the existing editor.
- Reworked Functions around the supplied visual reference: smoked glass panels, starfield, silver geometry, amber controls and responsive separation of equation and view controls. Full dimensional requirements and remaining work tracked in `docs/dimensional-engine.md`.

- Added three separate interactive Functions design studies: Orbital Instrument, Living Manuscript and Dimensional Lens. They compare spatial controls, term-linked annotations and linked projections using the same helix; the existing workbench remains accessible. Design selection pending.


- Integrated real-function editing into the dimensional stage, with sampling intervals, scaled axes, zoom, direct/keyboard camera rotation and retained applied formulas across representation/dimension switches. Refocused delivery on Functions, then Derivatives and Integrals; physics deferred.


- Added a numerical physics studio with driven/damped oscillator, nonlinear pendulum and normalized central orbit, linked phase/energy views, playback and model limits. Preserved earlier analytic lessons.
- Added equation-family coverage and expansion tracker; recorded the user's minimum 9/10 design acceptance target.


- Integrated the logo into a single compact horizontal menu, reclaiming the separate brand row for the visualization.

- Turned The Fold into an editable 1–12 dimensional parametric-curve studio, with circle/helix/trefoil/4D presets, coordinate-plane rotations, traversal and camera controls. Higher dimensions use explicitly labelled projections. Replaced the oversized handoff button with an integrated coordinate editor.
- Added focused rotation-invariant and formula-domain tests; preserved undefined coordinates and bounded sampling.

## 2026-10-24

- Added The Fold design prototype to Functions: interactive complex-exponential geometry, circle-to-helix unfolding, linked projections and opt-in playback. Preserved horizontal navigation and direct access to existing plotting/import workflows. User aesthetic rating pending.

- Rebuilt the plotting workspace around a full-size coordinate canvas, inset equation editor, named navigation and edge inspector. Removed the icon dock and oversized titles. Added pointer/keyboard panning, center reset and responsive equal-scale axes; preserved the other workspaces and saved-data formats.

- Added a unit-circle lab to Math explorer with linked sine/cosine traces, degree/radian readouts, exact common angles, tangent singularities, keyboard controls and paused-by-default playback. Added one regression test for tangent-pole neighborhoods and exact full-turn closure.

## 2026-10-23

- Replaced the boxed workbench theme with the observatory interface: dimensional wireframe identity, compact expandable tool dock, expressive mathematical titles, connected plot/editor, collapsible explanations and sampled formula previews. Restyled the shared research, comparison, scanning and learning tools; retained mathematical behavior and saved-data compatibility. Verified all nine workspaces at mobile and desktop widths and exercised key browser flows.

- Renamed the app, npm package, Rust crate and repository to One More Dimension; moved the checkout to its own local folder. Updated branding, export filenames, setup links and continuation guidance while preserving legacy file formats and browser storage.

- Redesigned the app shell and shared workspace presentation with grouped navigation, direct workspace URLs, compact mathematical editors, consistent dark surfaces, stronger typography and responsive controls.
- Removed decorative shell copy and redundant secondary labels; recorded the UX/DX/AX and copy-reduction rules verbatim in AGENTS.md.
- Imported Azmuth HLD's frontend-design and web-design-guidelines skills with attribution/license, and adapted agent guidance to Axioryn.
- Added a small Rust/WASM domain-colour kernel in disposable plot workers, with bounded loading and JavaScript fallback. Added one high-signal compiled-artifact parity test covering numerical boundaries and full raster output.
- Added pinned Rust rebuild and benchmark commands, and a CI rebuild step. Local warmed raster measurements show a modest improvement; startup cost and cross-device performance remain explicit limitations.

## 2026-10-22

- Added a two-dice probability lab with exact conditional probabilities, event intersections and independence explanations.
- Removed redundant sequential snapshot coverage and internal lock-name coupling; documented a high-signal-only testing policy.

- Added Math explorer with searchable topics, level filters, prerequisites, working-tool navigation and planned-capability labels.
- Added an exact fraction lab with simplification, addition, multiplication and signed visual magnitude bars.

- Added real/imaginary radius-sweep scatter charts with failed-circle markers and accessible radius selection linked to the complex-plot circle.

- Added bounded radius sweeps with sequential workers, cancellation, per-radius errors and normalized integral diagnostics. Tested a circle expanding across a pole in both orientations.

- Added orientation-normalized contour results with conditional residue-sum interpretation and convergence diagnostics. Tests cover complex residues, clockwise traversal, multiple poles, cancellation, and non-holomorphic counterexamples.

## 2026-09-14

- Serialized animation and contour snapshot saves with Web Locks, a five-second wait limit, and an explicit file-export fallback when locks are unavailable.

- Animation and contour snapshots now read current storage before saving, preserving completed saves from other tabs and refusing to overwrite malformed history.

- Fixed symbolic imports and calculation completions overwriting history edits made while asynchronous work was pending; added deferred-completion regressions.

- Added versioned plain/encrypted contour files with bounded validation, review before application, and no imported numerical results. Verified encrypted file-picker loading in the browser.

- Added 20 named contour configurations in browser storage, bounded record validation, and explicit restoration that clears stale integral results.

## 2026-09-12

- Added a 20-snapshot animation notebook with validated, reviewed plain/encrypted import and export. Restored animations start paused.
- Verified narrow animation layout and pause when leaving the workspace; aligned curve clipping with the documented ±2 range.

- Extended animation to editable restricted scalar formulas with time, amplitude, traveling/standing/decaying presets, invalid-input feedback and domain/timeline tests.

- Added synchronized 2D wave and projected 3D surface animation with a scrubbable timeline, speed, amplitude and viewing angle controls.
- Added algorithm step playback for GCD/Bézout, modular inverse and modular powers.
- Added a model-independent handoff tracker and repository continuation instructions.

## 2026-09-10

- Added authenticated password-encrypted experiment exports/imports and documented plaintext workspace and scraping boundaries.

- Added a generalized two-equation Chinese remainder solver with compatibility checks and exhaustive small-case tests.

## 2026-09-09

- Added exact GCD/Bézout, modular inverse, and modular exponentiation tools with inspectable algorithm steps and 120-digit inputs.

- Added experiment titles and research notes with browser persistence and backward-compatible JSON imports/exports.

- Added Linux and macOS continuous checks for mathematics, worker lifecycle, backend request boundaries, and production builds.

## 2026-09-08

- Captured the existing local visualizer: functions, comparisons, calculus, vectors/matrices, photo scanning, and educational physics scenes.
- Added the research workbench with a local SymPy service, complex domain coloring, implicit curves, assumptions, and saved experiments.
- Introduced the Axioryn working name and SVG identity.
- Added validated import of current and legacy experiment exports.
- Prepared repository documentation and connected the GitHub remote.

- Added circular contour integration with orientation, path overlay, two-resolution estimates, and regression tests for poles and analytic/nonanalytic functions.
- Documented a proposed shared web/desktop architecture; desktop packaging remains unimplemented.

- Moved research plot sampling and circular integrals into browser workers, with progress, contour cancellation, stale-result rejection, and a 20-second job limit.
- Verified worker loading in the production build and added job-boundary and lifecycle regression tests.

- Refined peer-level workspace navigation: compact logo, text tabs, active underline, and balanced intermediate-width rows.

- Physics stage, phase portrait and energy traces now follow the shared appearance palette.

- Learn fraction bars and unit-circle diagrams follow appearance palettes; sine uses a dashed trace for distinction independent of colour.

- Probability outcomes use palette-aware patterns and a matching visual legend.
