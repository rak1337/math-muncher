# Axioryn — Maths Formula Visualizer

A local React + TypeScript maths workspace using Vite, MathJS, Canvas/SVG and a Python SymPy service. No account needed.

## Run

From this directory:

```sh
npm install
npm run setup:backend
npm run dev
```

Requires Node.js and Python 3. Open http://127.0.0.1:5177. The app and calculation service listen only on your computer (ports 5177 and 5178). `npm run dev` starts both; Ctrl+C stops both. Run `npm run dev:frontend` for browser-only features when Python is unavailable.

## Explore

- **Functions:** enter a formula and press Enter or Plot function. Parameters receive live sliders; additive components appear as dashed curves.
- **Derivatives:** inspect a symbolic derivative, its curve and a moving tangent.
- **Integrals:** adjust bounds and midpoint rectangles; signed area is estimated using composite Simpson integration.
- **Vectors & matrices:** edit a 2×2 matrix and a 2D vector. See the transformed grid, resulting vector and determinant. Try rotation, identity and shear presets.
- Zoom buttons change the coordinate range. Example cards load formulas and their parameter values.

Examples: `a sin(b x) + c cos(x)`, `a x^2 + b x + c`, `a exp(b x)`, `a sin(b x + c) + d`.

Use `x`, constants `pi` and `e`, and parameters `a`, `b`, `c`, `d`, `k`, `m`, `n`. Supported operations: `+ - * / ^`, parentheses and implicit multiplication. Supported functions: sin, cos, tan, asin, acos, atan, sinh, cosh, tanh, sqrt, abs, exp, log, log10. Trigonometric arguments are in radians; log is natural logarithm. Optional `y =` and `f(x) =` prefixes are accepted.

## Checks

```sh
npm run build
npm test
npm run test:backend
```

The current suite contains 19 frontend maths/scanner/import tests and 25 backend mathematics, parser and request-boundary tests. The production bundle is in `dist/`.

## Scope and limitations

Semantic labels recognize common syntax patterns; this is not a general symbolic explanation engine. Decomposition splits top-level sums and differences. Curves are sampled, so extreme oscillations or narrow features may be missed. Integration is for ordinary finite-interval functions, not reliable evaluation of improper integrals or singularities. Derivatives at nonsmooth points may be undefined. Parameter sliders range from −5 to 5. Ordinary graph changes reset on reload; research calculation records persist in this browser. Fonts optionally load from Google Fonts, with local fallbacks; all formula evaluation runs locally.

Verified in the browser: initial graph, equation submission, parameter slider updates, calculus views, matrix rotation and preset restoration. Build and all six tests passed.

## Comparison, explanations and Reality Lab

The sidebar now includes **Compare formulas** and **Reality lab**.

- Compare up to four expressions with independent parameter sliders, visibility switches, editable formulas, shared axes and an inspection cursor. The table reports values, derivatives and differences from the first expression. Guided packs cover phase/frequency, growth/decay and inverse-distance laws.
- Function views include a pattern-based explanation, physical interpretations, caveats and live value/slope readouts. These are curated mathematical guides, not an AI-generated explanation for arbitrary formulas.
- Reality Lab includes a cinematic black hole illustration, an analytical mass–spring animation with energy bars, and an analytical projectile animation with Earth/Moon gravity presets. Every scene includes equations, units, assumptions, explanatory steps and links to primary educational or research sources.
- The black hole picture is a stylized Canvas illustration, **not** a Kerr renderer, numerical relativity simulation or ray tracer. Horizon radius and held-stationary clock-rate readouts use Schwarzschild equations. The observer-radius slider changes the readout, not the camera.
- Playback starts paused and stops advancing while the Reality Lab is hidden. Comparison edits and scene settings survive navigation between sidebar views, but reset on page reload.

Validation: production build and **nine tests passed**, including spring-energy conservation, projectile landing/complementary angles and Schwarzschild radius/clock scaling. Browser checks cover four-curve limits, independent sliders, invalid-edit preservation, scene playback, gravity presets and desktop/390px layouts.

## Photo scanner and updated interface

**Scan formula** supports PNG/JPEG/WebP uploads, drag/drop or paste, optional camera capture, rotation, crop controls, browser-local OCR, editable review and transfer into Functions. Press **Try a sample**, then **Recognize formula** to test the complete recognition path. The app never sends formula photos to a remote OCR service. Camera functionality depends on browser permission and localhost/HTTPS support.

`npm run dev` and `npm run build` prepare OCR worker/WASM/model assets from installed packages into `public/ocr/`. Those generated assets are ignored by Git and copied into production output during build. The OCR library is loaded on demand.

OCR is basic printed-text recognition. It cannot reliably decode handwriting or complex mathematical structure, and it does not extend the existing parser. Raw text is kept alongside the editable interpretation. See [research direction and engine alternatives](RESEARCH-DIRECTION.md) for a plan for specialist OCR, research kernels and black-hole rendering.

The interface uses charcoal, white and electric-blue accents. Eleven automated tests pass; browser verification includes actual sample-image OCR and successful formula handoff. Real camera hardware was not exercised during automated checking.

## Research workbench: complex analysis and number theory

- Simplify, factor, expand, differentiate, integrate, solve in real or complex domains, and request numerical values at 15–100 decimal digits. Results include mathematical notation, plain text, assumptions, engine version and method. Requested precision is not a certified accuracy bound.
- Examples include exact zeta values, Euler’s identity, complex polynomial roots and domain-sensitive roots. Use explicit multiplication and the supported scalar syntax; general LaTeX input is not supported.
- Complex domain coloring shows phase and magnitude, with a coordinate inspector and parameter studies. Implicit curves include elliptic-curve families. Both are sampled floating-point visualizations: small features, isolated points and tangencies may be missed.
- The last 20 successful calculations are saved in local browser storage. Reopen a record, copy its LaTeX result, or export the inputs, assumptions and output as JSON. These are recorded experiments, not proofs.

The backend uses a restricted mathematical parser and a separate worker for every request, with a five-second timeout and two concurrent jobs. Memory limits are best effort on macOS. This is a local personal tool, not a hardened public execution service; do not expose it to the internet. Formula photos remain in the browser; symbolic expressions go only to the local calculation service.

This milestone is a foundation for exploration, not a PhD research system or a method for solving open problems. Arbitrary precision plot rendering, certified interval arithmetic, theorem proving, large symbolic jobs and advanced arithmetic geometry are not implemented. The black-hole scene has not been replaced with a simulation engine.

## Identity and portable experiments

Axioryn is the current working name. The SVG mark uses two crossing curves and their shared point; `public/axioryn-mark.svg` also serves as the favicon. Name availability and trademark clearance have not been checked.

Use **Import experiment** in the research sidebar to reopen a JSON export. Both Axioryn and legacy Forma exports are accepted, up to 256 KB, with schema validation. Importing never evaluates an expression automatically. Saved results are unverified records; rerun the calculation to check them against the local engine. Existing Forma browser history remains available after the rename.
