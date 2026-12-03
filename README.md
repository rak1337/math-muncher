<div align="center">

<img src="apps/muncher/public/mark.svg" width="88" alt="Math Muncher: a tile with an equals sign and a bite taken out of it">

# Math Muncher

**A dependency-free Rust mathematics engine that runs in your browser, plus two apps built on it.**

Parse everyday notation, simplify exactly, differentiate symbolically and compute bounded numerical results. Every answer tells you whether it is *exact*, *numerical* or *sampled*.

[Everything](https://maths.rakshak.dev) · [Muncher](https://muncher.rakshak.dev) · [Protocol](PROTOCOL.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md)

</div>

<table>
<tr>
<td width="50%"><a href="https://maths.rakshak.dev"><img src="docs/atlas.png" alt="Everything: an atlas of 24 mathematical worlds, from Ramanujan and Numbers to Fractals, Attractors and Topology"></a></td>
<td width="50%"><a href="https://muncher.rakshak.dev"><img src="docs/muncher.png" alt="Muncher: a 4 by 4 grid of sums; eat every tile equal to 11"></a></td>
</tr>
<tr>
<td align="center"><b>Everything</b> · <a href="https://maths.rakshak.dev">maths.rakshak.dev</a></td>
<td align="center"><b>Muncher</b> · <a href="https://muncher.rakshak.dev">muncher.rakshak.dev</a></td>
</tr>
</table>

```console
$ echo '{"op":"equivalent","a":"sqrt(x^2)","b":"x"}' | cargo run -q -p omd-cli
{"ok":true,"result":{"verdict":"different","evidence":"numerical","at":{"x":-1.4257…},"a":1.4257…,"b":-1.4257…}}
```

The engine won't let you treat `sqrt(x^2)` and `x` as the same thing: it gives you the point where they differ.

## What's in the box

| | Folder | What it is |
| --- | --- | --- |
| **Engine** | [`crates/omd-core`](crates/omd-core) | About 12k lines of Rust with no dependencies, 34 operations behind one JSON protocol, and a 633 KiB WebAssembly build. |
| <img src="apps/everything/public/mark.svg" width="20" alt=""> **Everything** | [`apps/everything`](apps/everything) | An atlas of interactive worlds with a scored film, *Everything*, at the centre. |
| <img src="apps/muncher/public/mark.svg" width="20" alt=""> **Muncher** | [`apps/muncher`](apps/muncher) | A timed tile game: eat every tile equal to the target before the clock runs out. |

Everything runs on the device. There's no server, no account and no network call once the page has loaded.

<details>
<summary><b>The 24 worlds in Everything</b></summary>

| Theme | Worlds |
| --- | --- |
| Functions and calculus | Curves, Series, Workbench, Ladders (derivatives, repeated integrals, partials), Zoom (limits and derivatives by zooming in) |
| Geometry and shape | Circle, Level sets, Surfaces, Topology, Hyperspace, Spin |
| Complex and chaotic | Complex plane, Fractals, Flows, Attractors, Epicycles |
| Motion and waves | Motion, Waves |
| Algebra, number, chance | Matrices, Numbers, Chance, Ramanujan |
| Stories | Seventeen (Ian Stewart's seventeen equations), Everything (an ~8¾-minute film in nine chapters, with a generative score) |

Each world keeps its state in the URL hash, so you can share any view as a link.

</details>

## Quick start

**You need** [Node.js 24+](https://nodejs.org) and [Rust via rustup](https://rustup.rs). `rust-toolchain.toml` pins Rust 1.94.0, rustfmt, clippy and the `wasm32-unknown-unknown` target, and rustup installs all of them the first time you run `cargo`.

```bash
git clone https://github.com/rak1337/math-muncher.git
cd math-muncher
npm ci
npm run dev
```

Open http://127.0.0.1:5180 and you should see the atlas. The first run also compiles the engine to WebAssembly, so it takes a moment.

| Command | What it does |
| --- | --- |
| `npm run dev` | Builds the engine and starts Everything on port 5180. |
| `npm run dev:muncher` | Builds the engine and starts Muncher on port 5181. |
| `npm run build` | Builds the engine and both apps into `apps/*/dist`. |
| `npm test` | Runs the Rust tests, rebuilds the wasm and runs the engine's Node tests. |
| `npm run check` | Runs rustfmt, clippy with warnings as errors, `npm test` and the TypeScript typecheck. CI runs this as well as `npm run build`. |

## Use the engine

There is one public surface: a JSON request goes in and a JSON envelope comes out. [PROTOCOL.md](PROTOCOL.md) documents every operation, its fields, its evidence label and its limits.

**From the command line:** the `omd` binary reads one request per line on stdin.

```bash
echo '{"op":"derive","expr":"x^2 sin x"}' | cargo run -q -p omd-cli
```

```json
{"ok":true,"result":{"derivative":{"text":"x^2*cos(x) + 2x*sin(x)","latex":"…","mathml":"…"},"evidence":"exact","note":null}}
```

**From TypeScript**, in a browser, a worker or Node (run `npm run build:wasm` once first):

```ts
import { loadEngine } from '@omd/math-core'

const engine = await loadEngine()
engine.request('integrate', { expr: 'sin x', from: 0, to: Math.PI })
// { value: 2, errorEstimate: 1.8e-12, converged: true, evidence: 'numerical', … }
```

`request` is typed per operation and throws an `EngineError` (with `kind` and `span`) when the engine returns an error. `raw(json)` gives you the string protocol directly.

**From Rust:**

```rust
let reply = omd_core::protocol::handle(r#"{"op":"equivalent","a":"(x+1)^2","b":"x^2+2x+1"}"#);
// {"ok":true,"result":{"verdict":"identical","evidence":"exact"}}
```

### What the engine covers

| Area | Operations |
| --- | --- |
| Core | `parse`, `simplify`, `expand`, `derive` (up to order 8), `evaluate`, `equivalent`, `capabilities` |
| Calculus | `antiderivative` (symbolic, checked by differentiating back), `limit` (exact, one- and two-sided), `integrate` (adaptive quadrature), `analyze` (roots and extrema), `study`, `taylor`, `riemann`, `ladder`, `zoom` (L'Hôpital, tangents, squeeze, chain rule, Newton) |
| Plotting and fields | `sample`, `grid`, `contour`, `parametric`, `ode` (RK4), `iterate` (orbits, bifurcation, Lyapunov) |
| Complex and Fourier | `complex.grid`, `complex.contour` (residues by winding), `fourier` (series and epicycles), `fractal` |
| Algebra and number | `matrix` (exact det, inverse, characteristic polynomial), `number` (gcd, CRT, factoring, partitions, taxicab numbers, Ramanujan's π), `zeta` (Riemann zeros and the explicit formula) |
| Geometry and simulation | `polytope` (n-cubes, simplices, cross-polytopes), `morse` (surfaces and Euler characteristic), `chance`, `wave` |
| Games | `muncher.round`, a pure function of `(seed, tier, level, count)` |

### Honest results

Each result says how it was obtained:

- **exact**: symbolic or rational arithmetic.
- **numerical**: floating point with an error estimate.
- **sampled**: finitely many samples, so something between two samples can be missed. A plot is never presented as proof.

When something fails you get an error envelope, never a panic:

```json
{"ok":false,"error":{"kind":"parse","message":"Expression ended early","span":[4,4]}}
```

The error kinds are `parse`, `invalid`, `unsupported`, `budget` and `undefined`. Every request is bounded: requests are capped at 64 KB, and expression length, samples, quadrature evaluations and derivative order all have limits. `capabilities` reports the current ones.

## How it fits together

```mermaid
flowchart LR
  core["omd-core<br/>parser · simplifier · calculus · one module per op"]
  core --> wasm["omd-wasm<br/>omd.wasm (C ABI)"]
  core --> cli["omd-cli<br/>omd on stdin"]
  wasm --> client["@omd/math-core<br/>typed TypeScript client"]
  client --> everything["Everything<br/>engine in a Web Worker"]
  client --> muncher["Muncher"]
  look["@omd/appearance<br/>palettes · atmospheres"] --> everything
  look --> muncher
```

The apps never do the mathematics themselves. They send requests to the engine and draw what comes back. New mathematics goes into `omd-core` behind the protocol, never into an app.

```
crates/
  omd-core/            the engine: one module per area (calculus.rs, zoom.rs, zeta.rs, …), protocol.rs routes requests
  omd-wasm/            the WebAssembly bridge: omd_alloc, omd_request, omd_free
  omd-cli/             the `omd` binary
packages/
  math-core/           typed client and Node tests; omd.wasm is built here by scripts/build-wasm.mjs
  appearance/          the four palettes, the Quiet and Starfield atmospheres, the Appearance menu
apps/
  everything/src/
    App.tsx            the shell: header, world crossings, journal
    atlas/             the home constellation and each world's glyph
    worlds/            one file or folder per world, listed in worlds/registry.ts
    guide/             the explanations behind each world's book button
    lib/               shared pieces: engine worker, canvas plane, colour, controls, routing, clock
  muncher/src/         App.tsx for the screens, game.ts for the rules
```

## Contributing

Run `npm run check` before every commit, and `npm run build` too when you change an app. [CONTRIBUTING.md](CONTRIBUTING.md) covers the details. In short:

- **Add an engine operation:** write it in `omd-core` and bound its work, wire it into `protocol.rs` and `capabilities`, document it in `PROTOCOL.md`, and add its types to `packages/math-core/src/protocol.ts`. New fields are additive, and a breaking change bumps the protocol version.
- **Add a world:** write `apps/everything/src/worlds/MyWorld.tsx` with a default export that takes `{ query }`. Add it to `WORLDS`, `EDGE_LIST` and `IMPORTERS` in `worlds/registry.ts`, and give it a glyph in `atlas/glyphs.ts`. [`Circle.tsx`](apps/everything/src/worlds/Circle.tsx) is a short example to copy.
- **Tests** cover mathematical invariants, protocol boundaries and real regressions, checked against known identities or independent results.
- **Bug reports:** include the expression, the operation, what you expected and what you got.

## Deploy your own copy

Each app builds to static files in `apps/<app>/dist`, which any static host can serve. Route unknown paths to `index.html`. Everything keeps its state in the URL hash, so this only matters for direct links. `public/_headers` sets a strict CSP that allows `'wasm-unsafe-eval'`; keep that if you change hosts.

The repository is set up for Cloudflare Workers with static assets:

1. In `apps/<app>/wrangler.toml`, change `name` and the `[[routes]]` pattern to your own domain, or delete `[[routes]]` to use a `workers.dev` address.
2. In Cloudflare, create one Worker per app from this repository (Workers Builds). Build command: `./scripts/cloudflare-build.sh <app>`. Deploy command: `npx wrangler deploy -c apps/<app>/wrangler.toml`. Build watch paths: `apps/<app>/**`, `packages/**`, `crates/**`, `Cargo.*`, `rust-toolchain.toml`, `package-lock.json`, `scripts/**`.
3. Push to `main`. Cloudflare builds only the app whose paths changed and needs no API token in GitHub. Other branches get a preview URL.

To deploy by hand, run `npm run build`, then `npx wrangler deploy` from the app's folder.

<details>
<summary><b>Troubleshooting</b></summary>

- **`can't find crate for core` / missing `wasm32-unknown-unknown`:** you're probably running a Rust that isn't managed by rustup (Homebrew, for example). Install rustup so it can read `rust-toolchain.toml`, then run `rustup show` in the repository to install the pinned toolchain.
- **`Cannot find module '…/omd.wasm'` in Node or tests:** run `npm run build:wasm`. The wasm is a build output and isn't committed.
- **Port 5180 or 5181 already in use:** the dev servers use `--strictPort`, so stop the other process instead of expecting a new port.
- **Engine fails to load after deploying elsewhere:** serve `.wasm` as `application/wasm`, and make sure your CSP's `script-src` includes `'wasm-unsafe-eval'`.
- **Node errors on `.ts` imports:** you need Node 24+, which runs the TypeScript tests natively.

</details>

## Status

The latest release is [0.4.1](CHANGELOG.md#041-2026-12-03), live at [maths.rakshak.dev](https://maths.rakshak.dev) and [muncher.rakshak.dev](https://muncher.rakshak.dev), and the project is under active development. [HANDOFF.md](HANDOFF.md) holds the current state, what hasn't been verified (real phones, Safari and Firefox) and what's next. [CHANGELOG.md](CHANGELOG.md) records user-visible changes. The previous version of the project (OCR, a Python kernel and research workspaces) is kept at the Git tag `legacy-v1`.

## Licence

Licensed under either of [Apache License 2.0](LICENSE-APACHE) or [MIT](LICENSE-MIT), at your option.

Unless you say otherwise, any contribution you intentionally submit for inclusion in this project, as defined in the Apache-2.0 licence, is dual-licensed as above with no extra terms or conditions.

---

Built by [Rakshak D S](https://rakshak.dev). If you reuse this work, keep its copyright and license notices ([MIT](LICENSE-MIT), or [Apache-2.0](LICENSE-APACHE) with [NOTICE](NOTICE)).
