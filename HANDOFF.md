# One More Dimension continuation tracker

Updated: 2026-10-26. This file is the model-independent checkpoint. Read it before implementing; verify live Git and process state rather than assuming this snapshot is current. It does not automatically switch models or bypass account limits.

## Current checkpoint

- Branch: `main`; remote: `git@github.com:rak1337/one-more-dimension.git`.
- Local checkout: `/Users/5thdimension/Documents/ChatGPT/one-more-dimension`. The chat was detached from Sentry and still needs a dedicated Codex project assigned to this folder; project creation and source-folder access require a user sidebar action. Do not use the Sentry vault as the source workspace.
- Latest milestone: full-canvas plotting interface revision. Prior milestones: One More Dimension rename, independent checkout, imported Azmuth design skills, and bounded Rust/WASM domain colouring. Find its exact commit with `git log -5 --oneline` (no self-referential commit hash needed).
- Previous pushed checkpoint: `6e6f042`, probability lab.
- The dimensional engine has a working foundation; the full user brief is partial. See the active-work delivery matrix.
- Local app was restarted on October 23: frontend 5177, Python service 5178. Processes can stop between sessions; check before starting duplicates.
- Validation: 60 TypeScript tests, 25 Python tests, production build and Rust clippy passed. Production browser confirmed the WASM renderer, with no console errors. Development browser verified calculus, matrix rotation, symbolic output, exact integers, animation playback, probability zero-conditioning and local sample OCR through reviewed plotting. All nine workspaces fit a 390 CSS-pixel viewport without document overflow. Existing bundle-size warning remains.
- Remote CI: an earlier Linux/macOS run was verified successful; current milestone CI has not been verified. Do not equate local checks with remote CI success.

## Resume procedure

1. Read `AGENTS.md`, this file and `CONTRIBUTING.md`. Inspect `git status --short`, `git log -5 --oneline`, and `git remote -v`; preserve unrelated edits.
2. Review the next task below and the relevant source. Update the active-work section before editing, including any outstanding work from the previous model.
3. Use Node 22 and Python 3.11+. Fresh clone: `npm ci` then `npm run setup:backend`. Start both services with `npm run dev`; open http://127.0.0.1:5177/.
4. For code milestones run `npm test`, `npm run test:backend`, and `npm run build`; inspect affected browser flows. Record exactly what passed, failed, or was not tested.
5. Update this file and changelog before committing. User has authorized meaningful commits and pushes to this remote. Use actual timestamps, never fabricated historical dates. Verify the push and leave a concrete next step.
6. Before stopping for a limit or interruption, record partial files, commands still running, failures and the very next action. Never store passwords or private experiment contents here.

## Active work

October 26 — user rejected the reference-led refinement and requested a fresh first-principles start. Entry now opens the actual shared mathematical workspace, framed by a minimal horizontal Functions/Derivatives/Integrals menu, editorial heading and equation dock. No screenshot art, galaxy backdrop, promotional cards or separate entry step. New scoped observatory.css; existing reference implementation remains unused and recoverable. No mathematical feature changes. Browser verified y=sin(x) switches to 2D with 641 samples and mobile width 390 has no horizontal overflow. Build and existing 69 frontend/25 backend tests pass. User rating pending; do not resume feature work until design direction is accepted.

October 26 — landing/theme refinement only, following the user's 7/10 rating. Replaced the uncommitted image-and-hotspot draft with native responsive typography, form, dimension buttons, capability cards, footer and keyboard-accessible About dialog. Selected reference artwork remains in CSS illustration regions; it is static illustration, not a live input plot. Existing SpaceWorkspace and numerical features are unchanged. Narrow layout stacks the hero and uses two-column cards; inline input errors retain focus. User acceptance at 9/10 is still pending. Do not resume feature work before their design feedback.

Installed six pinned project-local skills from the user's local agent-skills catalog into `.agents/skills/`; removed two duplicate copies under tools/skills. See tools/skills/README.md and sources.json for scope, pins and license provenance. No global installation, symlinks or automatic updates. Fresh sessions discover the installed skills; AGENTS routes current work to them.

Validation: 69 frontend tests, 25 backend tests and production build passed (existing large-chunk warning). Catalog doctor checked all six copies without problems. Browser verified keyboard About/Escape, invalid-input focus and error, valid y=x^2 opening 2D, return navigation, and 390/1200 CSS-pixel widths without horizontal overflow. No remote CI verification. Review: docs/landing-refinement.md.

October 25 — user explicitly selected the supplied galaxy landing-page reference, superseding design studies. Functions now opens CosmicHome with matching split hero, generated galaxy background, animated illustrative sine ribbon, equation input, dimension buttons, feature strip, six illustrated cards and lower engine panel/footer. Brand stays One More Dimension. Entry points open the existing real SpaceWorkspace at the selected dimension; formula submission validates the supported scalar grammar. The design-study switcher is removed. Existing editor and all other workspaces remain accessible. Reference copy overrides older no-tagline guidance for this landing page. Do not advertise unfinished engine features; cards list implemented subsets. Hero wave is labelled an illustration, not a sampled result of the input. Asset: public/dimension-galaxy.png, generated with imagegen.

Validation: production build, 69 frontend and 25 backend tests pass. Browser verified 4D entry, back navigation, y=x^2 opening 2D with 641 samples, desktop catalog and 390px layout without overflow; fixed inherited header-height collision on mobile. Hero has pause and reduced-motion support. Rating pending.

October 25 — three live composition studies replace single-layout iteration after another 5/10. User supplied two generated references emphasizing spatial narrative; third study was changed from folio to Dimensional passage during implementation. Top switcher: Light field (open asymmetric canvas), Coordinate atlas (simultaneous XY/XZ/YZ projections with expansion), Dimensional passage (linked 1D/2D sample projections leading into the live view). Shared equation defaults to z=sin(x)*cos(y); changing compositions preserves applied/draft equation and Space. Line colors now blend cool to warm as presentation, not a scientific scalar encoding. Passage previews are decimated projections of the same sample set, not separate mathematical objects. Browser checked composition switching, retained equation, XZ expansion, resubmission to 3D, and mobile layouts. Build/69 frontend/25 backend tests pass. New files: compositions.css, Passage.tsx. User choice/rating pending; do not propagate a direction across all workspaces yet.

October 25 — user rated the optical pass 5/10 and authorized a composition revision. The 3D object is larger and offset to the right on wide screens; a live sample inspector occupies the left. Its marker/connector tracks the projected point under orbit and Givens rotations, while readouts show original n-dimensional coordinates. A keyboard-operable slider selects samples. Mobile recenters the geometry and places the inspector beneath it. Sample index refers to the current finite mesh, so coarse/full resampling can change the selected location. Browser checked sample 1→2 coordinate change, rotation/pause and mobile no-overflow. Build, 69 frontend tests, 25 backend tests pass; no new presentation-only tests. Visual rating pending.

October 25 — SodiumDream reference pass: user requested the luminous technical atmosphere from the linked X images. Added actual Three.js bloom/output passes, blue-violet line light, brighter point vertices, sparse 3D stars, compact projection/sample annotations, coordinate-frame corners and a visible rotation toggle. Clifford torus is the initial preset; presets and equation input remain functional. Bloom is presentation only, not a mathematical encoding. Pixel ratio capped at 1.5 for the postprocessing workload; frame-rate target remains unverified. Browser checked rotation/pause, restored full-resolution geometry and 390px layout without document overflow or console errors. Build and existing 69 frontend/25 backend tests pass. Latest visual direction still awaits user acceptance.

October 25 — user rated the glass/amber revision 3/10 and authorized a continuous-canvas redesign. Removed the three-column cards. Dimension/preset text rail now sits above a full-width viewport; equation input is an integrated dock beneath it; view controls open in a compact disclosure inspector without reflow. Near-black, white and cool-blue palette replaces amber; horizontal navigation and stars remain. Browser verified inspector rotation, equation submission to a 3D surface and 390px layout without document overflow. Build, 69 frontend tests and 25 backend tests pass. No new presentation-only tests. User rating remains pending; do not treat this revision as accepted.

October 25 — dimensional engine foundation and reference-inspired UI supersede the earlier design-choice checkpoint. Functions now opens `SpaceWorkspace`; existing Fold/editor remains reachable. Shared Space, worker geometry, Canvas/Three.js, rotations, 1–12D shape presets, slices, parallel/scatter views and tour controls are delivered. The user then supplied a spacecraft dashboard reference: adopted black glass panels, silver geometry, amber controls and stars. No user rating for this revision yet. Full dimensional brief remains incomplete; see **[delivery matrix](docs/dimensional-engine.md)** for exact implemented and pending features.

Validation: 69 TypeScript tests, 25 backend tests, production build; browser checked worker restart, tesseract counts, empty sphere slice, 5D counts, scatter expansion, tour freeze, 12D bounded cube and equation-driven 3D surface. Desktop/mobile inspected. No 60fps guarantee, no remote CI verification. Next: obtain UI feedback, complete 1D/2D behaviors; retain Functions → Derivatives → Integrals priority and defer physics.

### Historical checkpoints

October 25 — three structural design prototypes: user rejected palette-only alternatives and asked to choose genuinely different designs before applying one across the product. Functions opens DesignStudies with A Orbital Instrument (edge-anchored controls on a starfield), B Living Manuscript (selectable terms and margin notes), C Dimensional Lens (linked selectable projections). All use the same bounded helix and share radius, pitch, camera and time state for fair comparison. These are interaction prototypes, not full equation editors. Workbench opens the existing Functions editor; Compare design concepts returns to the prototypes. Rejected uncommitted palette experiments were saved to /tmp and replaced; the committed Fold is preserved.

Validation: 66 TypeScript tests, 25 backend tests and production build passed. All three prototypes reviewed in browser; 390 CSS-pixel layouts have no document overflow. Verified term-driven pitch control, b=0 circle transition, linked x-y view promotion, reset and workbench access. No presentation-only tests added. Screenshots /tmp/omd-study-a.png, /tmp/omd-study-b.png, /tmp/omd-study-c.png. Next action: user selects A/B/C or requests changes. Do not apply a design across the app before that choice. Overall score remains 6.5/10; target at least 9/10. Physics deferred.


October 25 Functions-first milestone: user rejected the physics direction and explicitly ordered Functions → Derivatives → Integrals → Physics/rest. Physics is deferred. Overall redesign remains 6/10 with minimum user acceptance 9/10. Integrated y=f(x) into the dimensional stage, added editable sampling intervals, labelled equal-scale real-function axes, zoom and direct/keyboard 3D camera rotation. Applied function/parametric formulas and intervals are retained separately during representation changes; hidden coordinate formulas survive lowering/restoring dimension. Existing Cartesian calculus remains reachable.

Validation: production build, 66 TypeScript tests and 25 Python tests pass. Browser checked x²−1 on [-2,2] at x=.5 gives y=−.75, undefined-domain feedback, coordinate retention, function retention, keyboard camera rotation and 390 CSS-pixel layout without overflow. No presentation-only tests added. Finite sampling and jump suppression are heuristic; poles can still distort auto-fit and missed discontinuities are not certified. Next action: obtain the user's Functions rating. Do not move to physics; Derivatives follows Functions review.


October 25 physics overhaul milestone: overall design is still rated 6/10; user now requires at least 9/10, superseding the previous above-7 target. Added PhysicsStudio with damped/driven spring, nonlinear pendulum and normalized central orbit; bounded fixed-step RK4, shared playback, phase portrait and energy diagnostic. Existing analytic and black-hole lessons remain under Analytic lessons; no relativistic renderer was added. Equation-family coverage and ordered expansion plan: docs/equation-coverage.md.

Validation: 66 TypeScript tests (three additional physics invariant tests), 25 Python tests and production build. Browser verified numerical orbit playback/pause, parameter restart, close-approach stopping, pendulum scrubbing to 20 seconds, and 390 CSS-pixel layout without document overflow. Numerical checks compare spring against analytic motion, damping against energy decrease, circular orbit radius/energy, and large-angle pendulum energy conservation. Fixed-step energy drift is not a guaranteed error bound. User visual acceptance remains pending; remote CI not checked.


October 25 menu refinement: user rated the dimensional studio 6/10 and specifically approved the dimension feature. Moved the logo into the horizontal navigation, removed the separate wordmark row, and reduced the header to 60px. Keep this direction; above-7 acceptance remains pending. Build and existing test suites pass; desktop reviewed visually.

October 25 — dimensional studio iteration: replaced the fixed Euler demonstration with an editable parametric-curve workspace. Supports 1–5D buttons and 6–12D selection, coordinate expressions in t, circle/helix/trefoil/4D presets, traversal, rotation in x1–xj planes, camera yaw and an explicit orthographic projection label. Removed the large plot-your-own button; a quiet Cartesian link preserves existing calculus access. This is bounded n-dimensional curve exploration, not arbitrary-dimensional surfaces, slicing or a complete general geometry engine. User rating pending (previous Fold rating 3/10); keep horizontal navigation and continue iterating until the user rates above 7.

Validation: 63 TypeScript tests, 25 Python tests and production build pass. Two new high-signal tests protect norm/reversibility/hidden-coordinate rotation and formula/domain boundaries. Browser exercised trefoil, 4D automatic rotation, 12D editing, undefined coordinate readouts, and narrow layout at 300 CSS pixels without document overflow. Desktop screenshot reviewed. Animation remains opt-in and stops when hidden/unmounted. Existing bundle-size warning persists; remote CI not checked. Sources: src/Fold.tsx, src/dimensions.ts, src/fold.css. Next: obtain the user's visual rating; do not infer aesthetic acceptance from checks.


October 24 — The Fold, iteration 1: user rated the previous interface 1.5/10 and asked for iterations until they rate it above 7/10. Keep horizontal navigation. Added an interactive complex-exponential entry scene to Functions: angle playback/scrubbing, circle-to-helix unfolding, linked real/imaginary projections, numerical coordinates and expandable mathematical explanation. Existing plotting remains one click away; scanner and learning handoffs bypass the scene. This is a focused design prototype, not a completed redesign of every workspace. Await the user's rating before selecting the next aesthetic iteration; never infer acceptance from tests.

Validation: 61 TypeScript and 25 Python tests passed; production build passed with the existing chunk-size warning. Browser verified zero angle gives (1,0), circle endpoint, playback/pause/reset, entry/return to the plotting workspace and no document overflow at 390 CSS pixels. Animation is opt-in and stops on hidden document/unmount. Remote CI not checked. Sources: src/Fold.tsx and src/fold.css.


October 24 canvas revision implemented after the user rejected the observatory design. The plot now fills its workspace, with a floating equation editor, named top navigation and a compact parameter inspector. Removed the icon dock and oversized titles. Added responsive equal-scale axes, pointer/keyboard panning and center reset. Design acceptance remains the user's judgment.

Validation for this revision: 61 TypeScript tests, 25 backend tests and production build passed. Browser verified equation submission, keyboard pan/reset, integral of x² on [-2,2] ≈ 5.333, and all nine workspace links at 390 CSS pixels without document overflow. Visually reviewed desktop and narrow layouts. No presentation-only tests added. Existing bundle-size warning remains; remote CI and detailed flows in other workspaces were not repeated. Local services restarted on ports 5177/5178.

October 24 checkpoint: unit-circle implementation is complete in `src/UnitCircle.tsx`, `src/unit-circle.ts` and `src/unit-circle.css`, linked from Trigonometry in Math explorer. 61 TypeScript tests, 25 backend tests and production build passed. Browser validation is pending: the local server was stopped, restarted successfully, but acquiring the existing browser error page was blocked by browser security policy. User was asked to reopen http://127.0.0.1:5177/. Next action: verify 90°/270° undefined tangent, 45° exact values, playback/pause/full-turn stop, leaving the workspace, and mobile layout; save a screenshot. Do not report this feature as visually verified yet.

Previous revision (superseded visually): observatory redesign completed locally. New dimensional SVG identity, compact expandable tool dock, italic workspace titles, connected coordinate-plane/editor surface, open parameter controls, collapsible formula explanations and sampled preset previews. The shared theme was replaced rather than stacking another override file. Numerical engines and saved-data identifiers are unchanged.

Validation: 60 TypeScript tests, 25 Python tests and production build passed. All nine workspaces were checked at actual 390 and 1440 CSS-pixel widths without document overflow. Browser verified equation submission, parameter adjustment, derivative output, integral of x² on [-2,2] ≈ 5.333, 90° matrix rotation, symbolic ζ(2) = π²/6, animation playback/pause, sample OCR through explicit review into Functions, and keyboard dock expansion/Escape. No browser console errors were recorded. No presentation-only tests were added. Existing bundle-size warning remains. Physical camera and encrypted download round-trips were not repeated. Remote CI for this milestone has not been checked.

Design decisions: `docs/interface-design.md`; shared theme: `src/workbench-theme.css`; composition: `src/main.tsx`. Development app remains on port 5177 and local symbolic service on 5178. Check process health before restarting.

Next bounded task: finish unit-circle browser verification above, then extend durable experiment records to the integer workspaces. For heavier Rust work, specify and benchmark a restricted expression IR before porting semantics; the current kernel only computes pixel colours. Do not claim desktop packaging, a general Rust CAS, GPU acceleration or proof certification. The dedicated Codex project/folder assignment remains a user sidebar action unless the live app project state says otherwise.

Known limitations: animation and contour histories each retain 20 snapshots in plaintext browser storage without live multi-tab synchronization. Cooperating tabs running this version serialize snapshot writes; older already-open versions must be reloaded to participate. Symbolic history still lacks cross-tab locking. Corrupt history disables saving. Contour files contain settings only; applying redraws the plot but does not run the integral. Full browser download round-trip still needs verification; encrypted file upload and review/application were verified.

## Delivered capabilities and source map

| Area | Current implementation | Main files |
| --- | --- | --- |
| Functions/calculus/vectors | Parameters, decomposition, derivatives, numerical integrals, 2D matrices | `src/main.tsx`, `src/math.ts` |
| Comparison/physics | Four formulas; analytical spring/projectile; stylized black-hole illustration | `src/Explore.tsx`, `src/physics.ts` |
| Photo input | Local printed-text OCR, crop/rotate, manual review | `src/Scanner.tsx`, `src/scan.ts` |
| Symbolic research | Restricted scalar SymPy operations, assumptions, exact/numerical/unresolved output | `src/ResearchWorkbench.tsx`, `backend/kernel.py`, `backend/server.py` |
| Complex/implicit plots | Domain coloring, sampled zero sets, circular contour quadrature | `src/ResearchPlots.tsx`, `src/research-plot-math.ts`, `src/contour.ts` |
| Background computation | Bounded per-job workers with progress/cancel/timeout | `src/compute-job.ts`, `src/compute-client.ts`, `src/compute.worker.ts` |
| Number theory | BigInt GCD/Bézout, inverse, modular powers, generalized two-equation CRT | `src/number-theory.ts`, `src/NumberTheory.tsx`, `src/ChineseRemainder.tsx` |
| Notebook | Last 20 symbolic experiments, titles/notes, validated legacy/current import | `src/ResearchWorkbench.tsx`, `src/experiment-import.ts` |
| Encrypted export | PBKDF2 + AES-GCM files; browser history remains plaintext | `src/experiment-crypto.ts`, `docs/security-and-scraping.md` |
| Animation | Editable scalar curve/surface formulas and three presets, shared timeline and snapshot notebook; integer algorithm step player | `src/AnimationLab.tsx`, `src/StepPlayer.tsx` |
| CI | Linux/macOS test/build matrix, manual trigger supported | `.github/workflows/checks.yml` |

## Prioritized follow-ups

1. Outstanding browser checks and notebook race audit (criteria above).
2. Extend durable experiment records to integer workspaces; currently those are session-only. Preserve compatibility and do not autoexecute imports.
3. Audit asynchronous import versus notebook edits and add a regression test if a lost-update race is confirmed.
4. Design opt-in encryption at rest with explicit unlock, migration and recovery expectations. Encrypted exports do not encrypt browser storage or conceal shipped client code.
5. Benchmark representative workloads before selecting GPU/native compute. Desktop strategy is a proposal in `docs/desktop-strategy.md`, not a delivered desktop app.

## Decisions and limits to preserve

- Product name: One More Dimension; repository: `rak1337/one-more-dimension`. Dark charcoal, white, electric blue. Imported design skills and the workbench redesign are delivered. Preserve Axioryn/Forma serialization, storage and lock identifiers for compatibility.
- Research focus: complex analysis and number theory. This is an exploratory workspace, not a theorem prover or a promise to solve open problems.
- Do not build a black-hole simulation engine without a new explicit request. Current 3D animation is a projected wireframe on Canvas2D, not a GPU or relativistic simulation.
- Keep symbolic service loopback-only, AST restrictions, input/time/process budgets, original domain exclusions, and explicit approximation warnings.
- Preserve legacy Forma imports and the `forma.research.history.v1` storage key.
- OCR remains local and requires user review. Physical camera capture is not fully verified.
- Sampled plots can miss features; contour N/2N differences are diagnostics, not certified error bounds or proofs.
- Public browser assets can be copied. Do not claim obfuscation/encryption prevents scraping.
- Never edit the parent project's synced `sources/` or unrelated projects. Do not commit dependencies, builds, virtual environments, credentials or personal exports.

## Prompt for another model

> Continue One More Dimension in this repository. Read AGENTS.md and HANDOFF.md, verify the working tree and latest commits, and resume the active task or the next bounded milestone. Preserve the recorded constraints, validate your changes, update the tracker, and commit/push working milestones using actual dates. If interrupted, record the precise remaining work before stopping.
