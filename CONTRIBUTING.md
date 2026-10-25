# Contributing

## Local setup

Follow the README to install the locked JavaScript dependencies and the pinned Python dependencies. Keep development services bound to localhost. Do not commit generated OCR assets, virtual environments, build output, credentials, or personal experiment exports.

## Changes and validation

Keep each commit focused on a working milestone. Use descriptive commit messages and actual commit timestamps. Record feature changes in `CHANGELOG.md`; do not manufacture historical development dates.

Run `npm test`, `npm run test:backend`, and `npm run build` before submitting code changes. For interface changes, also check the affected browser workflow and narrow layouts. Documentation-only edits need link and command review rather than a full test rerun.

Add tests only when they protect a meaningful mathematical invariant, security boundary, data-loss scenario, or observed regression. Remove redundant coverage and avoid assertions tied to incidental implementation details. Test counts are not a quality target.

Mathematical changes need meaningful checks against known identities or independent results. Preserve domain restrictions and distinguish exact symbolic answers, numerical approximations, and unresolved computations. A plot or sampled value is not proof.

## Boundaries

- Preserve compatibility with existing Forma experiment exports and browser history.
- Keep photo recognition local and require review before using recognized input.
- Do not expose the local calculation service as a public execution endpoint.
- Do not add a black-hole simulation engine as incidental work.
- Use the scoped project skills in `.agents/skills/`; selection and provenance are indexed in `tools/skills/README.md`.
- The UI direction is charcoal, white and electric blue; prioritize legible mathematics, workspace hierarchy and responsive controls.

Report bugs with the expression, workspace, operation, assumptions, expected result, and actual result. Remove private information from any attached experiment.
