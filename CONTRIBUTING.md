# Contributing

## Setup

```sh
npm ci
npm run check
```

The Rust toolchain and its WebAssembly target are pinned in `rust-toolchain.toml`; rustup installs them on first use. Node 24+ runs the TypeScript tests natively, with no test framework.

Run `npm run check` before every commit, and `npm run build` as well when an app changes. CI runs both.

## Engine

The mathematics lives only in `crates/omd-core`. The apps draw; they never compute results themselves.

To add an operation or a field:

1. Write it in `crates/omd-core`, usually as its own module, and bound its work: input length, samples, evaluations, steps.
2. Wire it into `handle` in `protocol.rs` and list it in `capabilities`.
3. Document it in `PROTOCOL.md`, including its evidence label and limits.
4. Add its request and result types to `Ops` in `packages/math-core/src/protocol.ts`.

Rules:

- Label every result `exact`, `numerical` or `sampled`.
- Keep the domain honest: an error envelope is better than a wrong answer.
- Keep the engine free of dependencies.
- New fields are additive. A breaking change bumps `PROTOCOL`.

## Apps

- **Dimensions** keeps each world's state in the URL hash, so every view can be shared. **Muncher** keeps scores in local storage. Neither sends data off the device.
- Shared controls, the canvas plane and the engine worker are in `apps/dimensions/src/lib`. Use them so worlds look and behave alike.
- Keep the four palettes and the two atmospheres in `packages/appearance` exactly as they are.
- Check UI changes at desktop and phone widths.

## Tests

- Check mathematics against known identities or independent results.
- Do not add tests that only restate the implementation.

## Reporting a bug

Give the expression, the operation, the result you expected and the result you got.

Record user-visible changes in `CHANGELOG.md`.
