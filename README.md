<p align="center"><img src="apps/dimensions/public/mark.svg" width="64" alt=""></p>
<h1 align="center">One More Dimension</h1>

A small mathematics engine written in Rust, and two web apps built on it. Everything runs in the browser: no server, no account, and no network calls after the page loads.

| Piece | Folder | What it is |
| --- | --- | --- |
| **Engine** | [`crates/omd-core`](crates/omd-core) | Parses everyday notation, simplifies exactly, differentiates symbolically and computes bounded numerical results. It has no dependencies and compiles to WebAssembly. |
| **Dimensions** | [`apps/dimensions`](apps/dimensions) | An atlas of twenty interactive worlds: curves, the unit circle, series, a workbench, level sets, the complex plane, fractals, epicycles, flows, attractors, motion, surfaces, hyperspace, matrices, numbers, chance, waves, topology, spin and ladders. Live at [dimensions.rakshak.dev](https://dimensions.rakshak.dev). |
| **Muncher** | [`apps/muncher`](apps/muncher) | A timed tile game: eat every tile equal to the target before the clock runs out. Live at [muncher.rakshak.dev](https://muncher.rakshak.dev). |

## Quick start

You need [Node.js 24+](https://nodejs.org) and [Rust via rustup](https://rustup.rs). The repository pins the Rust version and the WebAssembly target in `rust-toolchain.toml`, and rustup installs both on first use.

```sh
git clone https://github.com/rak1337/one-more-dimension.git
cd one-more-dimension
npm ci
npm run dev            # Dimensions at http://127.0.0.1:5180
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Builds the engine and starts Dimensions. |
| `npm run dev:muncher` | Builds the engine and starts Muncher at http://127.0.0.1:5181. |
| `npm run build` | Builds the engine and both apps into `apps/*/dist`. |
| `npm run check` | Runs rustfmt, clippy, the Rust and engine tests, and the TypeScript typecheck. CI runs this too. |

## Use the engine

The engine has one public surface: a JSON request in and a JSON envelope out. [PROTOCOL.md](PROTOCOL.md) lists every operation, its fields and its limits.

From the command line:

```sh
echo '{"op":"derive","expr":"x^2 sin x"}' | cargo run -q -p omd-cli
# {"ok":true,"result":{"derivative":{"text":"x^2*cos(x) + 2x*sin(x)",…},"evidence":"exact",…}}
```

From TypeScript, in the browser or in Node (run `npm run build:wasm` once first):

```ts
import { loadEngine } from '@omd/math-core'

const engine = await loadEngine()
engine.request('integrate', { expr: 'sin x', from: 0, to: Math.PI })
// { value: 2, evidence: 'numerical', … }
```

From Rust:

```rust
let reply = omd_core::protocol::handle(r#"{"op":"equivalent","a":"(x+1)^2","b":"x^2+2x+1"}"#);
```

Every result says how it was obtained:

- **exact**: symbolic or rational arithmetic.
- **numerical**: floating point with an error estimate.
- **sampled**: finitely many samples, so features between samples can be missed. A plot is never presented as proof.

Errors come back as envelopes (`{"ok":false,"error":{"kind":"parse","span":[4,4],…}}`), never as panics, and every request is bounded in input length, samples and evaluations.

## How the repository fits together

```
crates/
  omd-core/            the engine: parser, simplifier, calculus and one module per exploration op
  omd-wasm/            the WebAssembly bridge (omd_alloc, omd_request, omd_free)
  omd-cli/             `omd`: one JSON request per line on stdin
packages/
  math-core/           typed TypeScript client; loads omd.wasm (built by scripts/build-wasm.mjs)
  appearance/          the four palettes, the Quiet and Starfield atmospheres, the Appearance menu
apps/
  dimensions/src/
    App.tsx            the shell: header, world crossings, journal
    atlas/             the home constellation and each world's glyph
    worlds/            one file per world, listed in worlds/registry.ts
    lib/               shared pieces: engine worker, canvas plane, colour, controls, routing
  muncher/src/         the game: App.tsx for the screens, game.ts for the rules
```

The apps never do mathematics themselves. They send requests to the engine, which runs in a Web Worker in Dimensions, and draw what comes back.

## Make it your own

- **Add a world** to Dimensions: write `apps/dimensions/src/worlds/MyWorld.tsx` with a default export taking `{ query }`, then add it to `WORLDS`, `EDGE_LIST` and `IMPORTERS` in `worlds/registry.ts` and give it a glyph in `atlas/glyphs.ts`. [`Circle.tsx`](apps/dimensions/src/worlds/Circle.tsx) is a short example to copy.
- **Add an engine operation**: see [CONTRIBUTING.md](CONTRIBUTING.md#engine).
- **Change the look**: palettes and atmospheres live in [`packages/appearance`](packages/appearance) and are shared by both apps.

## Deploy your own copy

Each app builds to a folder of static files, `apps/<app>/dist`, that any static host can serve. Route unknown paths to `index.html`; Dimensions keeps its state in the URL hash, so this matters only for direct links.

The repository deploys to Cloudflare Workers with static assets:

1. In `apps/<app>/wrangler.toml`, change `name` and the `[[routes]]` pattern to your own domain, or delete the `[[routes]]` block to use a `workers.dev` address.
2. Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as repository secrets on GitHub.
3. Push to `main`. Each app's workflow in [`.github/workflows`](.github/workflows) runs only when that app, the engine or a shared package changes. Without the secrets, the workflows build and skip deploying.

To deploy by hand: `npm run build`, then `npx wrangler deploy` from the app's folder.

## More

- [PROTOCOL.md](PROTOCOL.md): every engine operation, its fields, error kinds and limits.
- [CONTRIBUTING.md](CONTRIBUTING.md): how to change the engine and the apps.
- [CHANGELOG.md](CHANGELOG.md): what changed, release by release.
- [HANDOFF.md](HANDOFF.md): current state, what is unverified, and what comes next.

The previous version of this project (OCR, a Python kernel and research workspaces) is kept at the Git tag `legacy-v1`.
