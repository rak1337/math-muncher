# Axioryn continuation tracker

Updated: 2026-09-12. This file is the model-independent checkpoint. Read it before implementing; verify live Git and process state rather than assuming this snapshot is current. It does not automatically switch models or bypass account limits.

## Current checkpoint

- Branch: `main`; remote: `git@github.com:rak1337/generic-math-muncher.git`.
- Latest milestone: editable restricted 2D/3D animation formulas with traveling, standing and decaying presets. Find its exact commit with `git log -5 --oneline` (no self-referential commit hash needed).
- Previous pushed checkpoint: `3702a53`, animation and handoff foundations.
- No partially implemented feature is intentionally left in progress at this checkpoint.
- Local app was restarted on September 12: frontend 5177, Python service 5178. Processes can stop between sessions; check before starting duplicates.
- Validation: 37 TypeScript tests and 25 Python tests passed; production build passed. Existing large-chunk warning remains. Browser verified synchronized playback and scrubbing at t=4, matching values 0.7568 and rendered 2D/3D canvases; GCD playback reached step 5 of 5 and stopped correctly. Full mobile and hidden-tab lifecycle regression remain follow-up checks.
- Remote CI: an earlier Linux/macOS run was verified successful; current milestone CI has not been verified. Do not equate local checks with remote CI success.

## Resume procedure

1. Read `AGENTS.md`, this file and `CONTRIBUTING.md`. Inspect `git status --short`, `git log -5 --oneline`, and `git remote -v`; preserve unrelated edits.
2. Review the next task below and the relevant source. Update the active-work section before editing, including any outstanding work from the previous model.
3. Use Node 22 and Python 3.11+. Fresh clone: `npm ci` then `npm run setup:backend`. Start both services with `npm run dev`; open http://127.0.0.1:5177/.
4. For code milestones run `npm test`, `npm run test:backend`, and `npm run build`; inspect affected browser flows. Record exactly what passed, failed, or was not tested.
5. Update this file and changelog before committing. User has authorized meaningful commits and pushes to this remote. Use actual timestamps, never fabricated historical dates. Verify the push and leave a concrete next step.
6. Before stopping for a limit or interruption, record partial files, commands still running, failures and the very next action. Never store passwords or private experiment contents here.

## Active work

Status: editable formula animation delivered; no partial code task remains. Files: `AnimationLab.tsx`, `animation-math.ts`, `animation-math.test.ts`, shared restricted compiler and animation styles.

Validation: 40 TypeScript tests plus 25 Python tests pass; production build passes with the existing chunk warning. Browser checked custom cosine formulas at t=3.14 (both origin readouts −1.0000), assignment rejection, disabled playback, preset recovery and desktop layout. Full narrow-layout and hidden-tab lifecycle regression remain unverified.

Next bounded task: complete those UI lifecycle checks, then persist animation experiments with validated import/export. Save formulas, time, amplitude, speed and viewing angle; imports must start paused and must not execute automatically. Preserve legacy symbolic experiment formats. Add round-trip and malformed-record tests before integrating storage.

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
| Animation | Editable scalar curve/surface formulas and three presets, shared timeline; integer algorithm step player | `src/AnimationLab.tsx`, `src/StepPlayer.tsx` |
| CI | Linux/macOS test/build matrix, manual trigger supported | `.github/workflows/checks.yml` |

## Prioritized follow-ups

1. UI lifecycle checks and durable animation experiments (acceptance criteria above).
2. Extend durable experiment records to contour, integer and animation workspaces; currently those are session-only. Preserve compatibility and do not autoexecute imports.
3. Audit asynchronous import versus notebook edits and add a regression test if a lost-update race is confirmed.
4. Design opt-in encryption at rest with explicit unlock, migration and recovery expectations. Encrypted exports do not encrypt browser storage or conceal shipped client code.
5. Benchmark representative workloads before selecting GPU/native compute. Desktop strategy is a proposal in `docs/desktop-strategy.md`, not a delivered desktop app.

## Decisions and limits to preserve

- Product working name: Axioryn; repository name stays generic-math-muncher. Dark charcoal, white, electric blue. Major UI revamp waits for user samples; skill integration waits for supplied skills.
- Research focus: complex analysis and number theory. This is an exploratory workspace, not a theorem prover or a promise to solve open problems.
- Do not build a black-hole simulation engine without a new explicit request. Current 3D animation is a projected wireframe on Canvas2D, not a GPU or relativistic simulation.
- Keep symbolic service loopback-only, AST restrictions, input/time/process budgets, original domain exclusions, and explicit approximation warnings.
- Preserve legacy Forma imports and the `forma.research.history.v1` storage key.
- OCR remains local and requires user review. Physical camera capture is not fully verified.
- Sampled plots can miss features; contour N/2N differences are diagnostics, not certified error bounds or proofs.
- Public browser assets can be copied. Do not claim obfuscation/encryption prevents scraping.
- Never edit the parent project's synced `sources/` or unrelated projects. Do not commit dependencies, builds, virtual environments, credentials or personal exports.

## Prompt for another model

> Continue Axioryn in this repository. Read AGENTS.md and HANDOFF.md, verify the working tree and latest commits, and resume the active task or the next bounded milestone. Preserve the recorded constraints, validate your changes, update the tracker, and commit/push working milestones using actual dates. If interrupted, record the precise remaining work before stopping.
