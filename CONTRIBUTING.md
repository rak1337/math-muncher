# Contributing

## Setup

```sh
npm ci
npm run check
```

The Rust toolchain is pinned in `rust-toolchain.toml`; rustup installs it, with the wasm target, on first use. Node 24+ runs the TypeScript tests natively.

## Changes

- **Engine**:
  - Add the operation or field in `crates/omd-core`, wire it in `protocol.rs`, and document it in `PROTOCOL.md`.
  - Add its type to `packages/math-core/src/protocol.ts`.
  - New fields are additive. A breaking change bumps `PROTOCOL`.
- **Apps**: keep app state in the URL hash (Dimensions) or local storage (Muncher). Never send data off the device.
- **Tests**:
  - Check mathematics against known identities or independent results.
  - Do not add tests that only restate the implementation.

Record user-visible changes in `CHANGELOG.md`. Report bugs with the expression, the operation, the expected result and the actual result.
