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
  - Functions: `sin cos tan sec csc cot asin acos atan sinh cosh tanh exp ln abs sign floor ceil sqrt`.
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
| `analyze` | `expr`, `from`, `to` | `roots`, `extrema` (`kind` is minimum or maximum), `grid` | sampled |
| `equivalent` | `a`, `b` | `verdict`: `identical` (exact), `different` with a witness point (numerical), `agrees` or `inconclusive` (sampled) | varies |
| `study` | `expr`, `from`, `to`, `area?` `[a,b]`, sampling fields | one view: expression, derivative, both curves, features and the optional integral | mixed |
| `muncher.round` | `seed`, `tier`, `level?` (1–5), `count?` | a reproducible round: `rule`, `target`, `tiles[{expr, correct, reveal}]` | exact |

Muncher tiers are `sums`, `products`, `fractions`, `powers` and `derivatives`.

- In the `derivatives` tier the rule is `derivative`: a tile is correct when its derivative equals the target.
- Rounds are a pure function of `(seed, tier, level, count)`.

## Limits

Call `capabilities` to read the current limits:

- 64 KB per request;
- a cap on expression length;
- a sampling evaluation budget;
- 200,000 quadrature evaluations;
- derivative order up to 8.

Improper integrals are out of scope: any non-finite sample is an `undefined` error.

## Versioning

`protocol` rises only on a breaking change. New operations and new result fields are additive.
