# Working on One More Dimension

Read README.md, PROTOCOL.md and HANDOFF.md. Check Git and the source before trusting any recorded status. The user's current instructions define the task.

## Shape of the project

- The product is the Rust engine (`crates/omd-core`). Dimensions and Muncher are its consumers.
  - New mathematics goes into the engine behind the JSON protocol, never into an app.
  - Keep the engine free of dependencies, and keep renderers and React out of it.
- Each app is a static site on its own one-level subdomain, with its own `wrangler.toml` and its own path-filtered deploy workflow. Do not merge them or add a backend.
- Everything runs in the browser. Pyodide/SymPy is an optional future add-on for one app, never a requirement of the engine.

## Mathematics

- Label every result `exact`, `numerical` or `sampled`. A sampled plot is never a certificate.
- Preserve domains. A wrong answer is worse than an error envelope.
- Bound all work: input length, sample budget, evaluation budget, derivative order. Run heavy jobs in a worker.

## Interface

- Keep the four palettes and the Quiet/Starfield atmospheres exactly; they live in `packages/appearance`.
- Cut taglines, helper text and secondary labels. If a screen needs them to make sense, fix the layout.
- Before interface work, read `frontend-design` and `emil-design-eng`. Review with `web-design-guidelines`, and with `review-animations` when motion changes. These skills are indexed in `tools/skills/README.md`, and `.agents/skills/` is the only canonical skill directory.
- Verify browser journeys at desktop and phone widths after UI work.

## Workflow

- Run `npm run check` before committing; run `npm run build` for app changes.
- Add tests only for mathematical invariants, protocol boundaries or real regressions.
- Keep scratch files outside the checkout. Use real commit dates. Never force-push. Never add AI attribution lines to commits or PRs.
- Keep HANDOFF.md current: what changed, what passed, what was not checked, and the next step.
