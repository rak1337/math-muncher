# Working on One More Dimension

Read README.md, CONTRIBUTING.md and HANDOFF.md; verify Git and source before relying on recorded status. Current user instructions define the task. This guidance adapts Azmuth HLD's agent workflow, not its architecture-specific rules.

- Use the project-local skills indexed in `tools/skills/README.md`. `.agents/skills/` is the only canonical skill directory. For interface work read `frontend-design` and `emil-design-eng`; review with `web-design-guidelines`, plus `review-animations` when motion changes. Preserve pinned upstream files and licenses. Do not create duplicate adapters.
- React owns interaction and presentation. Pure numerical functions belong outside components; bounded heavy jobs run in disposable workers. Symbolic semantics remain in the restricted Python kernel.
- Preserve mathematical domains and distinguish exact answers, numerical evidence and proof. Never present a sampled plot as a certificate.
- Preserve local OCR review, legacy export compatibility, bounded computation and localhost-only services. Do not expose APIs or add a black-hole engine incidentally.
- Preserve unrelated edits. Keep scratch artifacts outside the checkout. Use actual commit dates and never force-push or fabricate history.
- Run meaningful checks and verify browser journeys after major UI work. Add tests only for important invariants, security/data-loss boundaries or real regressions; avoid duplicated implementation checks.
- Maintain the user-requested HANDOFF.md continuation checkpoint and changelog. Record unrun checks and partial work honestly. Commit and push working milestones to the authorized existing remote.

## Product and implementation decisions

Cut taglines, helper text and secondary labels. If a screen needs them to make sense, fix the layout.

Make the best decision that will elevate all three: the user experience (UX), developer experience (DX), and agent experience (AX) always, without breaking anything.

## Current priority

The user approved the Research flight deck on October 27. Use it as the shared UI/UX baseline: plot-first layout, compact horizontal navigation, consistent readable typography, one-row range and interaction controls, one Play/Pause toggle, opt-in Follow pointer, and one Appearance menu. Keep all four palettes and only Quiet/Starfield. Do not restart visual concept exploration. Follow docs/ui-overhaul.md; migrate Functions, Derivatives and Integrals before other workspaces. Preserve mathematical behavior and existing tools. Final whole-app visual acceptance remains the user's judgment.

## Engine-first priority — 3 November 2026

The user reprioritized the reusable mathematics engine as the product and this UI as its reference demo. Follow docs/engine-first.md. Preserve the approved flight deck; repair regressions, but do not continue aesthetic expansion ahead of engine extraction. Start with an independently consumable scalar-calculus core and prove reuse through the app and a headless consumer. Keep renderers and React outside the mathematical API. Earlier UI completion evidence remains valid; aesthetic acceptance is deferred, not achieved.
