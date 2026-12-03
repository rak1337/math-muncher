# Engine protocol, version 1

The engine has one entry point: `handle(request: string) -> string`.

- The Rust function is `omd_core::protocol::handle`.
- `omd_request` in WebAssembly and each stdin line of `omd` both wrap it.
- `engine.request(op, args)` in `@omd/math-core` wraps it with types; see [`protocol.ts`](packages/math-core/src/protocol.ts).

```json
→ {"op":"derive","expr":"x^2 sin x"}
← {"ok":true,"result":{"derivative":{"text":"x^2*cos(x) + 2x*sin(x)","latex":"…","mathml":"…"},"evidence":"exact","note":null}}
← {"ok":false,"error":{"kind":"parse","message":"Expression ended early","span":[4,4]}}
```

`handle` never panics on input. Every failure comes back as an error envelope.

## Error kinds

| Kind | Meaning |
| --- | --- |
| `parse` | The text is not a supported expression. `span` is `[start, end)` in Unicode scalar values. |
| `invalid` | A field is missing or malformed, for example a parameter with no value. |
| `unsupported` | The request is valid but outside the supported domain. |
| `budget` | An input, request, sample or evaluation limit was hit. |
| `undefined` | The mathematics is undefined there, for example a non-finite integrand. |

## Shared fields

- **`expr`**: everyday notation. Multiplication can be implicit (`2x`, `x sin x`), `^` is a power, `|x|` is absolute value, and calls like `sin x` may drop their parentheses.
  - Functions: `sin cos tan sec csc cot asin acos atan sinh cosh tanh exp ln abs sign floor ceil sqrt erf`.
  - Aliases: `arcsin arccos arctan` for `asin acos atan`, `log` for `ln` (natural log), and `sgn` for `sign`. Results print the main names.
  - Constants: `pi e tau`.
- **`var`**: the variable, `"x"` by default.
- **`env`**: values for the other variables (parameters), for example `{"a": 2}`.
- **Formatted**: `{text, latex, mathml}`. The MathML is the inner content of a `<math>` element, with every identifier escaped.

## Operations

| op | Request | Result | Evidence |
| --- | --- | --- | --- |
| `capabilities` | none | engine version, protocol, ops, functions, constants, muncher tiers, limits | none |
| `parse` | `expr` | `expr` Formatted, `variables` | none |
| `simplify` / `expand` | `expr` | `expr` Formatted | exact |
| `derive` | `expr`, `var?`, `order?` (1–8) | `derivative` Formatted, `note` (for example about kinks of `abs`) | exact |
| `evaluate` | `expr`, `var?`, `env?` | `value`, plus `exact` when rational | exact or numerical |
| `sample` | `expr`, `from`, `to`, `samples?`, `budget?`, `yRange?` | `segments` (flat `[x0,y0,x1,y1,…]` polylines), `breaks`, `truncated` | sampled |
| `integrate` | `expr`, `from`, `to`, `tolerance?` | `value`, `errorEstimate`, `converged`, `subintervals` | numerical |
| `antiderivative` | `expr`, `var?` | `antiderivative` Formatted, `check` (`symbolic` or `numerical`: how differentiating the answer back was confirmed), `note` | exact |
| `limit` | `expr`, `var?`, `at` (a number, a constant such as `"pi/2"`, or `"inf"` / `"-inf"`), `side?` (`both`, `left`, `right`) | `limit` Value or `null` when the sides differ; `left` and `right` for a two-sided limit at a finite point; `check` (`numerical` when samples near the point agree, `none` when they overflowed). A Value is `{kind: "finite", value, approx}` or `{kind: "infinite", sign}` | exact |
| `analyze` | `expr`, `from`, `to` | `roots`, `extrema` (`kind` is minimum or maximum), `grid` | sampled |
| `equivalent` | `a`, `b` | `verdict`: `identical` (exact), `different` with a witness point (numerical), `agrees` or `inconclusive` (sampled) | varies |
| `study` | `expr`, `from`, `to`, `area?` `[a,b]`, sampling fields | one view: expression, derivative, both curves, features and the optional integral | mixed |
| `muncher.round` | `seed`, `tier`, `level?` (1–5), `count?` | a reproducible round: `rule`, `target`, `tiles[{expr, correct, reveal}]` | exact |

Muncher tiers are `sums`, `products`, `fractions`, `powers` and `derivatives`.

- In the `derivatives` tier the rule is `derivative`: a tile is correct when its derivative equals the target.
- Rounds are a pure function of `(seed, tier, level, count)`.

### Exploration operations

These feed the Everything app's views. Every list of numbers is flat and rounded to the shown significant digits, so a response stays small. Grids are row-major.

| op | request | result | evidence |
| --- | --- | --- | --- |
| `grid` | `expr` or `exprs` (≤ 3), `x`, `y`, `vars?` (default `x`, `y`), `nx?`, `ny?` (≤ 400; ≤ 120,000 values in all) | `fields[{values, min, max}]`, with row 0 at `y[0]` and NaN where undefined | sampled |
| `contour` | `expr` (`f` or `lhs = rhs`), `x`, `y`, `levels?` (≤ 32, default `[0]`), `nx?`, `ny?` | `levels[{level, segments}]`, where segments are flat `x0 y0 x1 y1` | sampled |
| `parametric` | `expr` or `exprs` (≤ 8) in `var?` (default `t`), `from`, `to`, `samples?` (≤ 4000) | `values[]`, one array per expression | sampled |
| `ode` | `vars` (≤ 8), `rates`, `initial` (one state or ≤ 256), `dt`, `steps?` (≤ 50,000), `every?`, `t0?`, `time?` | `runs[{times, states, steps, stop}]`, where `stop` is `done`, `undefined` or `blowup` | numerical (RK4) |
| `taylor` | `expr`, `at?`, `order?` (≤ 12), `from?`, `to?`, `samples?` | `coefficients[{value, exact}]`, `polynomial`, `truncated`, and `partials[]` (one per order) when a range is given | exact when every coefficient is rational, else numerical |
| `fourier` | `mode: "series"`: `expr`, `from`, `to` (one period), `terms?` (≤ 64), `points?`, `orders?`, `view?` | `a0`, `a[]`, `b[]`, and `sums[]` (one per order) | numerical |
| `fourier` | `mode: "curve"`: `points` (flat x y pairs) or `exprs: [x(t), y(t)]`, `keep?` | `epicycles`, as flat `freq re im` triples with the largest first | numerical |
| `riemann` | `expr`, `from`, `to`, `n?` (≤ 2000), `rule?` (`left`, `right`, `mid` or `trapezoid`) | `pieces` (flat `x0 x1 left right`), `sum`, and the adaptive `integral` | numerical |
| `complex.grid` | `expr` in `z` (`i` is the imaginary unit), `center?`, `span?`, `width?`, `height?` (≤ 400; ≤ 90,000 points) | `re[]` and `im[]` with row 0 at the top, plus `zeros[]` and `poles[]` with their orders (by winding) | sampled |
| `complex.contour` | `expr`, `center?`, `radius`, `points?` (≤ 16,384) | `integral` (∮ f dz), `residueSum` (the integral ÷ 2πi), and `winding` (zeros − poles inside) | numerical |
| `fractal` | `kind?` (`mandelbrot` or `julia`, which needs `c`), `power?` (2–8), `center?`, `span?`, `width?` and `height?` (≤ 65,536 pixels), `iterations?` (≤ 5000), `orbit?` | `counts[]` (smooth escape count, −1 inside), `inside`, and `orbit[]` | sampled |
| `polytope` | `family?` (`cube`, `simplex` or `cross`), `dim?` (2–8), `rotation?` (≤ 64 `[i, j, angle]`), `slice?` (an offset along the last axis) | `vertices`, `edges`, `fVector`, `euler`, and `slice` segments | exact counts; numerical coordinates |
| `matrix` | `entries`: 2×2 or 3×3, as numbers or strings such as `"3/4"` | `det`, `trace`, `rank`, `inverse`, `charpoly` (each `{value, text}`), and `eigen[{re, im, vectors}]` | exact; eigen numerical |
| `number` | `task`: `gcd`, `modinv`, `modpow`, `crt`, `factor`, `primes`, `partitions` (`n` ≤ 1000: `counts` p(0)…p(n), Hardy–Ramanujan `estimates` labelled numerical, and `list` of every partition when n ≤ 12), `taxicab` (`limit` ≤ 10⁸: numbers that are a sum of two cubes in two or more ways, up to 600 of them, with `total`) or `ramanujan-pi` (`terms` ≤ 14, `places` 8–120: π after each term of Ramanujan's 1/π series, with the count of `correct` decimals), with its fields; integers may be decimal strings | the answer and its steps; integers above 2⁵³ come back as strings | exact |
| `chance` | `experiment`: `galton`, `walk` or `clt`, plus `seed?` and the experiment's sizes | the samples together with the exact expectation they approach. `clt` takes `dist`: `dice` (default, 1 to 6), `coin` (0 or 1), `uniform` (on [0, 1]) or `exponential` (rate 1), each with its exact mean and variance. It bins discrete means on their lattice and also returns the law of one draw, the first 40 trials' draws and the normal limit per bin; `walk` returns root-mean-square distance per step | sampled |
| `wave` | a tank: `width?`, `height?` (≤ 640; ≤ 100,000 cells), `c?`, `dt?` (`c·dt` ≤ 1/√2), `damping?`, `open?`, `walls?` (≤ 64 cell rectangles), `lenses?` (≤ 8, index `n` from 1 to 4), `drops?` (≤ 64; each `x`, `y`, `at`, `amp`, `width` and `wavelength?`, which above 0 makes a ring packet that leaves as a train of ripples), `tones?` (≤ 8 segments); and a stretch: `from?`, `frames?` (≤ 240; ≤ 4,000,000 cells in all), `every?`, `range?` | `frames[]` packed two symbols per cell over `[−range, range]`, `energy[]`, `start`, `clamped` and `courant`. A run is a pure function of the scene; with damping it starts from rest once older history has decayed by 10⁴. The engine keeps a few recent states of the same tank and resumes from one when the scene before it is unchanged; the result is bit-identical to a run from rest | numerical (leapfrog) |
| `morse` | `surface` (`sphere`, `torus`, `double-torus`, `triple-torus`, `boy`, `cross-cap`, `klein`, `figure-8-klein` or `mobius`), `detail?` (1–3) | the mesh (`positions`, `triangles`), the critical points of the height `z` with their Banchoff index, `counts`, `vertices`, `edges`, `faces`, `euler`, `orientable`, `boundaries`, and `genus` or `crosscaps` | exact counts of the mesh; numerical coordinates |
| `ladder` | `kind`: `derivatives` (default) or `integrals`, with `expr`, `var?`, `range` `[from, to]`, `order?` (1–8; default 6 for derivatives, 4 for integrals), `samples?` (≤ 1000); or `partials`, with `expr` in `vars?` (default `x`, `y`), `x`, `y`, `order?` (1–3, default 2), `n?` (≤ 160 a side; ≤ 120,000 values in all) | `rungs[]`, each with `values`, `min`, `max`. Derivatives: rungs 0…order with `order` and `expr`, and `stopped` when a derivative grew too long to print. Integrals: rung 0 is f with its `expr`, rung k is f integrated k times from `from` (two trapezoid chains combined by Richardson), with `errorEstimate`; a non-finite sample, or a run too steep for the two grids to agree, is an `undefined` error. Partials: one rung per `dx`, `dy` with `dx + dy ≤ order`, row 0 at `y[0]`, and `mixed`, the verdict on ∂y∂x f against ∂x∂y f | expressions exact, values sampled; integrals numerical |
| `iterate` | `expr` in `var?` (default `x`), `env?`, `starts?` (≤ 16), `steps?` (≤ 2000); `sweep?` `{param, from, to, count? ≤ 1200, skip? ≤ 2000, keep? ≤ 200, start?}` with count × (skip + keep) ≤ 1,200,000 | `orbits` (x₀, f(x₀), …; null after escape past 10¹²), `map` and `slope` (f′, exact); with `sweep`, `params`, `points` (`keep` long-run values per parameter) and the `lyapunov` exponent, the mean of ln|f′| along the kept orbit | numerical |
| `zoom` | `kind`: `ratio` (default), with `f`, `g`; `straight`, with `f`; `squeeze`, with `lower`, `f`, `upper`; `chain`, with `f` in `inner?` (default `u`) and `g`; all with `var?`, `env?`, `at?` (\|at\| ≤ 10⁶), `span?` (10⁻⁶…10⁶, default 1), `levels?` (≤ 96), `samples?` (≤ 240; levels × samples × curves ≤ 40,000). Or `newton`, with `f`, `start`, `steps?` (≤ 40), `range` `[from, to]`, `samples?` (≤ 2000) | Windows a ± s shrinking geometrically, sampled at cell midpoints so the point itself is never evaluated. Ratio: L'Hôpital `steps` (≤ 6 rounds) with `fAt`, `gAt`; `form` (`direct`, `pole`, `indeterminate`); `limit` (finite, exact when both values are, or infinite with one-sided signs); `lead`; f and g divided by s^order. Straight: `verdict` (`smooth`, `corner`, `vertical`, `jump`, `unsettled`), `slope`, the formula's `exact` slope only when the samples agree, normalised rise `y` and secant slopes. Squeeze: the bounds' values, `limit` when they meet, `outside` (samples of f beyond them), normalised curves. Chain: `b = g(a)`, `gPrime`, `fPrime`, `product` and the composite's derivative, `agree`, stretched lines `g`, `h`. Newton: iterates `x`, `fx`, `dfx`, `status` (`converged`, `flat`, `escaped`, `cycle`, `undefined`, `steps`), `root`, `curve` | values at the point exact where possible; windows sampled; Newton numerical |
| `zeta` | `zeros?` (1–200, default 30); `psi?` `{to? (3–500), samples? (≤ 1000), orders? (≤ 8 counts, each ≤ zeros)}` | `zeros` γ₁, γ₂, … of the zeros ½ + iγ of ζ, found by sign changes of Hardy's Z (Euler–Maclaurin) and bisection; with `psi`, the samples `x` from 1.5, the staircase `exact` ψ(x) = Σ ln p over prime powers ≤ x, and `waves`: ψ rebuilt by the explicit formula from the first k zeros for each of `orders` | numerical |

A rewrite that divides by zero, such as `0/0`, is an `undefined` error rather than a number.

## Limits

Call `capabilities` to read the current limits:

- 64 KB per request;
- a cap on expression length;
- a sampling evaluation budget;
- 200,000 quadrature evaluations;
- derivative order up to 8.

Improper integrals are out of scope: any non-finite sample is an `undefined` error.

`antiderivative` uses linearity, a table of elementary forms, substitution, integration by parts and rational functions with denominators of degree at most 2, within 4,000 steps. Other rational functions with rational coefficients and a denominator of degree at most 12 use Hermite reduction, partial fractions and Rothstein–Trager. They are `unsupported` when no answer is found with rational numbers and square roots (such as `1/(x^3 - 2)`), and `budget` when the degree or 128-bit exact arithmetic runs out. Every answer is differentiated back and compared with the integrand; an answer that fails, or a form outside the rules (such as `e^(x^2)`), is an `unsupported` error.

`limit` reduces every limit to a one-sided limit at 0⁺ and uses continuity, L'Hôpital's rule (8 rounds), and rewrites of 0·∞, ∞ − ∞ and 1^∞, within 3,000 steps. What those leave unsettled goes to Gruntz's algorithm. A side where the expression is undefined is an `undefined` error, and an oscillating form such as `sin(1/x)` is `unsupported`. The exact answer is withheld if samples near the point contradict it.

## Versioning

`protocol` rises only on a breaking change. New operations and new result fields are additive.
