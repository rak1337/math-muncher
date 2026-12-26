# Working on Math Muncher

Read README.md, PROTOCOL.md and HANDOFF.md. Check Git and the source before trusting any recorded status. The user's current instructions define the task.

## Shape of the project

- This repository is mathematics only. Gravity, spacetime, physical dimensions and time belong in the separate Time Dilation project. The existing worlds stay as they are.
- The product is the Rust engine (`crates/omd-core`). Everything and Muncher are its consumers.
  - New mathematics goes into the engine behind the JSON protocol, never into an app.
  - Keep the engine free of dependencies, and keep renderers and React out of it.
- Each app is a static site on its own one-level subdomain, with its own `wrangler.toml` and its own Cloudflare Workers Builds project, filtered by build watch paths. Do not merge them or add a backend.
- Everything runs in the browser. Pyodide/SymPy is an optional future add-on for one app, never a requirement of the engine.

## Mathematics

- Label every result `exact`, `numerical` or `sampled`. A sampled plot is never a certificate.
- Preserve domains. A wrong answer is worse than an error envelope.
- Bound all work: input length, sample budget, evaluation budget, derivative order. Run heavy jobs in a worker.

## Interface

- Keep the four palettes and the Quiet/Starfield atmospheres exactly; they live in `packages/appearance`.
- Cut taglines, helper text and secondary labels. If a screen needs them to make sense, fix the layout.
- Before interface work, read `frontend-design` and `emil-design-eng`. Review with `web-design-guidelines`, and with `review-animations` when motion changes.
- Verify browser journeys at desktop and phone widths after UI work.

## Workflow

- While editing, `npm run check:quick` skips the WebAssembly build and the TypeScript tests. Run `npm run check` before committing; run `npm run build` for app changes.
- Add tests only for mathematical invariants, protocol boundaries or real regressions.
- Keep scratch files outside the checkout. Use real commit dates. Never force-push. Never add AI attribution lines to commits or PRs.
- Keep HANDOFF.md current: what changed, what passed, what was not checked, and the next step.

## Skills

Selected with skill-hub from agent-skills on 2026-11-11. Re-run skill-hub when the work changes. Installs are symlinks into the hub and are not committed.

| Skill | Why it is here |
| --- | --- |
| frontend-design | Visual direction for Everything and Muncher. |
| emil-design-eng | Interaction polish; `frontend-design` leans on it. |
| web-design-guidelines | Accessibility and keyboard review of both apps. |
| react-best-practices | Both apps are React 19. |
| review-animations | Muncher's bite, shake and timer motion. |
| mobile-native | Muncher is played on phones. |
| break-ui | Worst-case expressions, long tiles and narrow screens. |
| api-and-interface-design | The versioned JSON protocol is the product's contract. |

Left out: performance-optimization, until a measured problem exists.
Plugins to install: none.
Missing setup: the `agent-browser` CLI is not installed, so that global skill cannot run here.

## Merging and CI

- Merge only when every check on the pull request's latest commit has finished and passed. A check that is already red
  on `main` still blocks the merge. If the cause is a clear bug that you can fix and verify, fix it in its own pull
  request first. If the fix would change design, dependencies or anything else nobody asked for, leave this one open
  and say which check is red and what you would change. Do not loosen or skip a check to get there.
- In cloud sessions `gh pr`, `gh issue` and `gh release list` can fail because they need GraphQL. Use REST:
  `gh api repos/{owner}/{repo}/pulls -f title=... -f head=... -f base=main -f body=...`.
- To wait for CI, follow the run itself (`gh run watch <id>`) instead of sleeping for a fixed time.
