<p align="center"><img src="public/one-more-dimension-mark.svg" width="80" alt="One More Dimension logo"></p>
<h1 align="center">One More Dimension</h1>
<p align="center">Explore the shape, structure, and meaning of mathematics.</p>

A local mathematics workspace for plotting, comparison, calculus, and experiments in complex analysis and number theory. Built with React, TypeScript, MathJS, a small Rust/WebAssembly numerical kernel, and a local SymPy service. No account required.

Engine-first development: the website is the reference consumer. The first reusable package is [`@one-more-dimension/math-core`](packages/math-core/README.md); run `npm run demo:headless` for a consumer without UI dependencies. See [engine direction](docs/engine-first.md).

Previously named Axioryn. Saved browser data and earlier Axioryn/Forma exports remain compatible; their internal format and storage identifiers are intentionally unchanged.

For continuing development with any model, start with [HANDOFF.md](HANDOFF.md). It records the current checkpoint, validation evidence, constraints, and the next bounded tasks.

## Start locally

Prerequisites: Node.js 22 and Python 3.11 or newer. The development launcher currently targets macOS/Linux.

```sh
git clone git@github.com:rak1337/one-more-dimension.git
cd one-more-dimension
npm ci
npm run setup:backend
npm run dev
```

Open [localhost:5177](http://127.0.0.1:5177/). The launcher starts both Vite on port 5177 and the calculation service on port 5178. Both bind to loopback. Ctrl+C stops both.

For browser-only features, use `npm run prepare:ocr` followed by `npm run dev:frontend`. Symbolic calculations require the Python service.

Equation-family support and expansion priorities: [coverage tracker](docs/equation-coverage.md).

## What you can explore

| Workspace | Capabilities |
| --- | --- |
| Functions | Equation input, parameter sliders, component curves, curated explanations |
| Compare | Up to four formulas with independent parameters and a shared inspection cursor |
| Calculus | Symbolic derivatives, moving tangents, signed numerical integration |
| Linear algebra | 2D vectors, matrix transformations, determinant and transformed grids |
| Research | Simplify, factor, expand, differentiate, integrate, solve, numerical evaluation |
| Complex plots | Domain coloring, phase/magnitude inspection, zeros and poles, circular contour integration |
| Implicit curves | Sampled zero sets, including elliptic-curve families |
| Scan formula | Image upload, camera capture, crop/rotate, local printed-text OCR, manual review |
| Animation | Editable 2D curves and projected 3D surfaces using x/y/t and amplitude a; shared timeline, three presets, scrubbing and viewing controls |
| Number theory | Exact GCD/Bézout, modular inverse, modular powers, generalized CRT; step playback for the first three |
| Reality lab | Analytical spring/projectile animations and a stylized black-hole illustration |

### Try a few questions

- Functions: `a sin(b x) + c cos(x)` — change the parameters and inspect the components.
- Research / Simplify: `zeta(2)` — retain an exact symbolic result.
- Research / Solve: `z^2 + 1 = 0` — compare real and complex domains.
- Research / Simplify: `sqrt(x^2)` — inspect how assumptions affect simplification.
- Complex plots: `(z^2-1)/(z^2+1)` — compare zeros with poles.
- Implicit curves: `y^2=x^3-x` — inspect the real slice of an algebraic curve.

The Functions parser accepts implicit multiplication. Research expressions use explicit multiplication (`2*x`) and powers (`x^2`). General LaTeX input is not implemented. Trigonometric arguments use radians.

## Portable experiments

The research workbench stores the last 20 successful calculations in this browser. Records contain the submitted expression, operation, domain, assumptions, result, engine version, and timestamp. Copy LaTeX or export a JSON record to keep it elsewhere.

**Import experiment** accepts One More Dimension, Axioryn and legacy Forma exports up to 256 KB. Imports are validated and never execute automatically. Imported outputs remain unverified records; run the calculation again to check them. Existing Forma browser history remains available after the rename.

## Local data and computation

Formula photos are processed in the browser using locally served Tesseract assets. Symbolic expressions are sent only to the Python service on your computer. Optional Google Fonts requests may occur; local font fallbacks are available.

Each symbolic request uses a fresh worker with restricted mathematical input, a five-second timeout, and a limit of two concurrent jobs. Memory limits are best effort on macOS. This is a personal local tool, not a hardened public computation service.

## Mathematical limits

- Symbolic results depend on the displayed assumptions and are not formally verified proofs.
- Requested numerical precision (15–100 digits) is not a certified error bound.
- Plots use sampled floating-point values and may miss narrow features, isolated points, tangencies, or fine topology.
- Numerical integration is intended for ordinary finite-interval functions, not improper integrals or singularities.
- OCR is basic printed-text recognition, not reliable handwritten or structured mathematical recognition. Review every scan.
- The black-hole scene is an illustration, not a ray tracer or a numerical relativity engine.

The project does not claim to solve open mathematical problems. See [research direction](RESEARCH-DIRECTION.md) for possible research kernels and rendering approaches.

## Development

```sh
npm test
npm run test:backend
npm run build
```

Production frontend output is written to `dist/`; building it does not package or deploy the Python service. OCR assets are prepared automatically before development and production builds.

```text
src/             React interface, plots, maths helpers, frontend tests
backend/         Restricted parser, SymPy workers, HTTP service, backend tests
scripts/         Local startup, Python setup, OCR asset preparation
public/          One More Dimension logo and generated local OCR assets
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) before making changes. See [CHANGELOG.md](CHANGELOG.md) for recorded milestones.

## Project status

An actively developed local prototype. One More Dimension is a working identity; name availability has not been checked. No project license has been selected yet; this repository does not currently grant an open-source license.

## Circular contour experiments

In **Research → Complex & implicit plots**, choose a complex function and scroll to the contour panel. Set its center, radius, orientation, and base sample count. The dashed circle overlays the path. Estimates compare midpoint quadrature at N and 2N samples; the difference is a diagnostic, not a certified error bound. Sampled undefined points are rejected, but singularities between samples and branch discontinuities can still invalidate results. Contour settings have their own notebook and exports; estimates remain session-only and are not included in symbolic experiment exports.

See [website and desktop strategy](docs/desktop-strategy.md) for the proposed shared-app approach and the distinction between packaging and computational performance.

## Background calculations

Research domain-coloring, implicit-curve sampling, and contour estimates run in browser workers. Plot progress is visible; changing plot inputs terminates the previous plot worker. Contour calculations provide a cancel button and stop when their inputs change or the contour panel unmounts. Workers also stop after 20 seconds and ignore late results after cancellation. These limits are separate from the Python service’s five-second budget.

This keeps the numerical loops off the interface thread; it does not claim a measured speedup or introduce GPU acceleration. Workers must be available in the browser. Calculation results are not cached or checkpointed, and worker startup adds overhead for small jobs.

## Continuous checks

GitHub Actions runs the frontend tests, backend tests, and production build on Linux and macOS for pushes to `main` and pull requests. Dependencies come from the npm lockfile and pinned Python requirements. The workflow has read-only repository permissions and does not deploy the app. See [workflow runs](https://github.com/rak1337/one-more-dimension/actions/workflows/checks.yml).

## Research notes

Saved symbolic experiments support a title (120 characters) and plain-text notes (8000 characters). Edits save in browser storage and travel with JSON exports, while older records without notes still import. Notes do not change the calculation result or original timestamp. Export important work: browser storage can be cleared, and the history retains only the latest 20 records.

## Exact number theory

Open **Research workbench → Number theory** for GCD and Bézout coefficients, modular inverses, and modular powers. Inputs are signed decimal integers up to 120 digits; moduli must be at least 2 and modular-power exponents nonnegative. Calculations use BigInt arithmetic and show Euclidean divisions or repeated-squaring steps. These bounded tools work without Python. Results are session-only and are not yet part of notebook exports.

The number-theory workspace also solves two simultaneous congruences, including compatible non-coprime moduli, and reports the full residue class or the reason no solution exists.

## Encrypted exports

Set a file passphrase in the research sidebar and choose **Export encrypted**. To reopen it, enter the passphrase and use Import experiment. AES-GCM protects the exported file; browser history and imported decrypted records remain plaintext. Plain JSON export is still available explicitly. See [privacy and scraping boundaries](docs/security-and-scraping.md) for the implemented protections and deployment requirements. Public client-side code cannot be kept secret by encryption.

### Animation bounds

In Research → 2D & 3D animation, enter scalar expressions such as `a*cos(x-t)` or `a*cos(x+y-t)`. Time spans 0–12 and amplitude 0–2. Inputs share the research compiler’s 220-character, 90-node and bounded-power restrictions. Only `a` is supported as a parameter here. Undefined/non-real samples and heights outside ±2 are omitted. Rendering is sampled Canvas geometry, not certified discontinuity detection or a physical simulation. The Animation notebook saves up to 20 named snapshots in plaintext browser storage. Plain or password-encrypted JSON exports preserve formulas, time, amplitude, speed and viewing angle. Imported files are validated as data and shown for review before loading paused; save explicitly to retain an imported snapshot.

### Saved contour settings

Complex plots include a Saved contours section for up to 20 named configurations: applied formula, parameters, circle center/radius/direction and sample count. Storage is plaintext and local to this browser. Restore clears the old estimate and requires an explicit new calculation. Export plain or password-encrypted contour JSON files. Imports are validated and staged for review; applying settings redraws the plot without running the integral. Save explicitly to retain an imported configuration in browser history.

Animation and contour browser saves use Web Locks to serialize writes across tabs running this version. Reload older tabs after upgrading. If locks are unavailable or a lock wait times out, saving reports an error and file export remains available. Lists in other tabs do not yet refresh automatically.

### Residue interpretation

After estimating a circular contour integral, the result panel shows its orientation-normalized value, integral / (direction × 2πi), and the normalized two-resolution difference. Under the residue theorem’s hypotheses this estimates the sum of enclosed residues, not the number of poles. The app does not certify meromorphicity, branch-cut avoidance, or error bounds. Cancelling residues can give zero even with poles inside.

### Radius sweeps

Complex plots can compare normalized integrals across 2–12 increasing circle radii, from 0.01 to 100, around the current center. Each circle uses 128/256 samples in a cancellable worker; failures remain visible per radius. Changing the formula, parameters, center, direction or sweep controls clears results. This is sampled evidence, not pole detection or certified error estimation. Results are session-only.

The sweep chart shows real and imaginary components as independent points, marks failed circles, and links each table row to the contour radius. It does not interpolate across possible singularities. Circles larger than the current plot window may be clipped.

### Mathematical learning path

Math explorer provides searchable topics, level filters, prerequisites and links into working tools. Its unit-circle lab links rotation to sine/cosine traces, exact common-angle values, radians and tangent singularities, with keyboard angle controls and bounded playback. Its fraction lab simplifies and adds/multiplies bounded rational inputs exactly, with signed magnitude bars. The probability lab visualizes all 36 ordered outcomes of two independent fair dice, with exact event counts, conditioning, independence and undefined zero-probability conditions. Statistical inference remains planned. Topics without an implemented workspace are explicitly marked Planned; the subject map is not a claim of full curriculum or PhD-level solver coverage.


## Workbench interface and design skills

The observatory interface puts the coordinate plane and equation editor on one connected surface. A compact mathematical dock expands to named tools; phones use a horizontal strip with visible labels. Workspace links support reload, back/forward and opening in another tab through the `workspace` query parameter. Parameters sit beside plots on wide screens and stack on narrow screens. Formula explanations expand below the instrument, and example buttons preview their curves. Keyboard focus, a skip link and reduced-motion support are included. See [interface design](docs/interface-design.md) for the visual system.

Project-local design and engineering skills are indexed in [tools/skills/README.md](tools/skills/README.md), with pinned sources and retained licenses. `AGENTS.md` defines project-specific boundaries and priorities.

## Rust / WebAssembly foundation

Complex domain coloring now uses the 11 KB Rust kernel in `engine/` inside the existing disposable Web Worker. The restricted MathJS parser/evaluator, contour integrals and symbolic Python service retain their existing semantics. The WASM ABI takes two floating-point components and returns a packed RGBA pixel; no pointers or shared mutable buffers cross the boundary. Invalid values remain transparent. Near the zero-colour threshold the reference JavaScript implementation avoids platform rounding disagreement. Each colour channel is checked against the reference with a tolerance of one byte.

The committed `src/engine/numerics.wasm` means normal frontend development does not require Rust. To change the kernel, install Rust through rustup, then use the pinned toolchain:

```sh
npm run build:engine
npm test
npm run benchmark:engine
```

CI rebuilds the kernel from Rust source before checking mathematical parity. Keep the generated binary and source in the same commit. A 1.5-second load timeout, unsupported WebAssembly or a failed asset request falls back to JavaScript; the existing worker cancellation and 20-second job limit still apply. Static hosts must serve the bundled `.wasm` asset. No new server or public API is introduced.

On the development machine, a warmed Node benchmark of complete 256×256 rasters measured JS/WASM medians of 39.17/35.43 ms (`z^2`), 30.56/27.42 ms (`sin(z)`) and 40.31/35.81 ms (`1/z`). These are local measurements, not a cross-device or browser speed guarantee. File read plus instantiation was 7.26 ms in that run and is excluded from warmed medians; cold jobs may gain nothing or be slower. The benchmark script alternates engines, discards warmups and reports medians.

This is a bounded foundation, not a new computer algebra system. The next meaningful Rust investment would be a carefully specified expression IR and batched numerical evaluation, benchmarked with singularities, principal branches and cancellation preserved. A desktop shell can reuse the kernel, but does not itself improve asymptotic complexity, precision or solvability. See [desktop strategy](docs/desktop-strategy.md).

Dimensional workspace coverage and remaining requirements: [delivery tracker](docs/dimensional-engine.md).
