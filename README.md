<p align="center"><img src="apps/dimensions/public/mark.svg" width="64" alt=""></p>
<h1 align="center">One More Dimension</h1>

A small mathematics engine written in Rust, and two web apps built on it.

| Piece | Where | What it is |
| --- | --- | --- |
| **Engine** | [`crates/omd-core`](crates/omd-core) | Parses everyday notation, simplifies exactly, differentiates symbolically and computes bounded numerical results. It has no dependencies. |
| **Dimensions** | [`apps/dimensions`](apps/dimensions) → `dimensions.rakshak.dev` | An atlas of nineteen mathematical worlds: curves, the unit circle, series, a workbench, level sets, complex maps, fractals, epicycles, flows, attractors, motion, surfaces, hyperspace, matrices, numbers, chance, waves, topology and spin. |
| **Muncher** | [`apps/muncher`](apps/muncher) → `muncher.rakshak.dev` | A timed tile game. Eat every tile equal to the target before the clock runs out. |

Everything runs in the browser. The engine compiles to a 270 KB WebAssembly module (112 KB gzipped) with no server, no account and no network calls after load.

## Engine, three ways

The engine has one public surface: a versioned JSON request in and a JSON envelope out. [PROTOCOL.md](PROTOCOL.md) lists every operation.

```sh
# Command line
echo '{"op":"derive","expr":"x^2 sin x"}' | cargo run -q -p omd-cli
```

```ts
// TypeScript (browser or Node), from @omd/math-core
import { loadEngine } from '@omd/math-core'
const engine = await loadEngine()
engine.request('integrate', { expr: 'sin x', from: 0, to: Math.PI }) // { value: 2, evidence: 'numerical', … }
```

```rust
// Rust
let reply = omd_core::protocol::handle(r#"{"op":"equivalent","a":"(x+1)^2","b":"x^2+2x+1"}"#);
```

Every result says how it was obtained:

- **exact**: symbolic or rational arithmetic.
- **numerical**: floating point with an error estimate.
- **sampled**: finitely many samples, so features between samples can be missed.

A plot is never presented as proof.

## Develop

Prerequisites:

- Rust: [rustup](https://rustup.rs). The pinned toolchain and wasm target install automatically.
- Node.js 24 or newer.

```sh
npm ci
npm run dev:dimensions   # http://127.0.0.1:5180
npm run dev:muncher      # http://127.0.0.1:5181
npm run check            # fmt, clippy, Rust + engine tests, typecheck
npm run build            # wasm + both apps
```

## Layout

```
crates/omd-core     engine (pure Rust, no dependencies)
crates/omd-wasm     C-ABI WebAssembly bridge: omd_alloc / omd_request / omd_free
crates/omd-cli      `omd`, one JSON request per line on stdin
packages/math-core  typed TypeScript client, loads the wasm
packages/appearance the four palettes, two atmospheres and the Appearance menu
apps/dimensions     explorer   (wrangler.toml → dimensions.rakshak.dev)
apps/muncher        game       (wrangler.toml → muncher.rakshak.dev)
```

Each app deploys on its own. Its workflow runs only when that app's folder, the engine or a shared package changes. See [.github/workflows](.github/workflows).

The previous app (OCR, Python kernel, research workspaces) is preserved at tag `legacy-v1`.
