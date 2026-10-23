# One More Dimension continuation tracker

Updated: 2026-10-23. This file is the model-independent checkpoint. Read it before implementing; verify live Git and process state rather than assuming this snapshot is current. It does not automatically switch models or bypass account limits.

## Current checkpoint

- Branch: `main`; remote: `git@github.com:rak1337/one-more-dimension.git`.
- Local checkout: `/Users/5thdimension/Documents/ChatGPT/one-more-dimension`. The chat was detached from Sentry and still needs a dedicated Codex project assigned to this folder; project creation and source-folder access require a user sidebar action. Do not use the Sentry vault as the source workspace.
- Latest milestone: One More Dimension rename and independent local checkout. Prior milestone: workbench redesign, imported Azmuth design skills, and bounded Rust/WASM domain colouring. Find its exact commit with `git log -5 --oneline` (no self-referential commit hash needed).
- Previous pushed checkpoint: `6e6f042`, probability lab.
- No partially implemented feature is intentionally left in progress at this checkpoint.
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

Status: One More Dimension rename complete locally, repository renamed on GitHub, and checkout moved to the independent folder above. Codex project creation and assigning the chat to this folder remain a user sidebar action; native control of Codex is blocked and the available project tool only supports existing projects. Rename validation: Rust rebuild/clippy, frontend/backend tests and production build passed; the live browser shows the new title, logo asset and two-line navigation name. Development services were restarted from the new folder. Legacy format, storage and lock identifiers remain unchanged.

Previous milestone: redesign and Rust/WASM foundation complete and validated. Verify publication with `git status -sb` and `git log -1` when resuming. Both user-requested product decision rules are recorded verbatim in AGENTS.md. The final copy pass removed shell taglines, redundant headers, badges and navigation subtitles. Imported skills are under `tools/skills/`; shell is in `src/main.tsx`, theme in `src/workbench-theme.css`, Rust source in `engine/`, and loader/parity check in `src/wasm-color.ts` and `.test.ts`. `npm run build:engine` regenerates the committed binary; ordinary frontend development uses that artifact without requiring Rust.

Next bounded task: interactive unit-circle/trigonometry foundations, or further visual refinement from user feedback. For heavier Rust work, specify and benchmark a restricted expression IR before porting semantics; the current kernel only computes pixel colours. Startup cost can outweigh its modest warmed speedup. Do not claim desktop packaging, a general Rust CAS, GPU acceleration or proof certification. Physical camera, browser file-download round trips, and older sweep-cancellation checks were not repeated in this redesign.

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
