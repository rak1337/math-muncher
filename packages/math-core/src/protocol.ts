// Types for the engine's JSON protocol (version 1). The Rust source of truth is
// crates/omd-core/src/protocol.rs; PROTOCOL.md documents every operation.

export type Evidence = 'exact' | 'numerical' | 'sampled'

export interface Formatted {
  text: string
  latex: string
  mathml: string
}

export interface EngineErrorShape {
  kind: 'parse' | 'unsupported' | 'invalid' | 'budget' | 'undefined'
  message: string
  /** Unicode scalar offsets into the input, end-exclusive. */
  span: [number, number] | null
}

export type Env = Record<string, number>

interface Base {
  /** Variable of the function; defaults to "x". */
  var?: string
  env?: Env
}

interface Range {
  from: number
  to: number
}

interface Sampling extends Range {
  yRange?: [number, number]
  samples?: number
  budget?: number
}

export interface Curve {
  /** Each segment is a flat [x0, y0, x1, y1, …] polyline; gaps are breaks. */
  segments: number[][]
  evaluations: number
  breaks: number
  truncated: boolean
  evidence: 'sampled'
}

export interface Integral {
  value: number
  errorEstimate: number
  evaluations: number
  subintervals: number
  converged: boolean
  from: number
  to: number
  evidence: 'numerical'
}

export interface Point {
  x: number
  y: number
}

export interface Features {
  roots: Point[]
  extrema: (Point & { kind: 'minimum' | 'maximum' })[]
  grid: number
  evaluations: number
  evidence: 'sampled'
}

export interface Tile {
  expr: Formatted
  correct: boolean
  /** What this tile actually equals (or its actual derivative). */
  reveal: Formatted
}

export type MuncherTier = 'sums' | 'products' | 'fractions' | 'powers' | 'derivatives'

export interface Round {
  tier: MuncherTier
  level: number
  seed: number
  rule: 'equals' | 'derivative'
  target: Formatted
  correctCount: number
  tiles: Tile[]
  evidence: 'exact'
}

export type Verdict =
  | { verdict: 'identical'; evidence: 'exact' }
  | { verdict: 'different'; evidence: 'numerical'; at: Env; a: number; b: number }
  | { verdict: 'agrees'; evidence: 'sampled'; points: number }
  | { verdict: 'inconclusive'; evidence: 'sampled' }

export interface Study {
  expr: Formatted
  derivative: Formatted
  derivativeNote: string | null
  parameters: string[]
  curve: Curve
  derivativeCurve: Curve
  features: Features
  integral?: Integral | { error: EngineErrorShape }
}

export interface Capabilities {
  engine: string
  protocol: number
  ops: string[]
  functions: string[]
  constants: string[]
  muncherTiers: MuncherTier[]
  limits: Record<string, number>
}


// ---------- exploration ops ----------

export interface Field {
  /** Row-major, row 0 at y.from; NaN where undefined. */
  values: number[]
  min: number | null
  max: number | null
}

export interface OdeRun {
  times: number[]
  /** Flat: one record of `vars.length` values per recorded time. */
  states: number[]
  steps: number
  stop: 'done' | 'undefined' | 'blowup'
}

export interface TaylorResult {
  coefficients: { value: number; exact: string | null }[]
  polynomial: Formatted
  order: number
  truncated: boolean
  evidence: 'exact' | 'numerical'
  /** Partial sums of order 0…n on [from, to] when a range was given. */
  partials?: number[][]
  samples?: number
  partialsEvidence?: 'sampled'
}

export interface FourierSeries {
  a0: number
  a: number[]
  b: number[]
  evaluations: number
  evidence: 'numerical'
  sums?: number[][]
  view?: [number, number]
  samples?: number
}

export interface Epicycles {
  /** Flat triples [frequency, re, im], largest amplitude first. */
  epicycles: number[]
  points: number
  evidence: 'numerical'
}

export interface ComplexMark {
  re: number
  im: number
  order: number
}

export interface ComplexGrid {
  /** Row-major, row 0 at the top of the window. */
  re: number[]
  im: number[]
  width: number
  height: number
  zeros: ComplexMark[]
  poles: ComplexMark[]
  expr: Formatted
  evidence: 'sampled'
}

export interface Fractal {
  /** Smooth escape count per pixel, row 0 at the top; −1 inside the set. */
  counts: number[]
  width: number
  height: number
  inside: number
  iterations: number
  orbit?: number[]
  evidence: 'sampled'
}

export interface Polytope {
  dim: number
  /** Flat, `dim` coordinates per vertex. */
  vertices: number[]
  /** Flat vertex index pairs. */
  edges: number[]
  fVector: number[]
  euler: number
  /** Flat segments in the slicing hyperplane: 2·(dim) coordinates each. */
  slice?: number[]
  evidence: 'exact'
}

export interface WaveDrop {
  x?: number
  y?: number
  /** The step at which it is released from rest. */
  at?: number
  amp?: number
  width?: number
  /** Cells; above 0 the drop is a ring packet that leaves as a train of ripples. */
  wavelength?: number
}

export interface WaveTone {
  from: [number, number]
  to: [number, number]
  at?: number
  amp?: number
  period?: number
}

export interface WaveScene {
  width?: number
  height?: number
  c?: number
  dt?: number
  damping?: number
  open?: boolean
  /** `[x0, y0, x1, y1)` in whole cells. */
  walls?: [number, number, number, number][]
  lenses?: { x?: number; y?: number; r?: number; n?: number }[]
  drops?: WaveDrop[]
  tones?: WaveTone[]
}

export interface WaveTake {
  width: number
  height: number
  from: number
  every: number
  /** The step the run started from rest (later than 0 once damping has erased the past). */
  start: number
  /** Two symbols per cell, row 0 first; see `unpackWave`. */
  frames: string[]
  energy: number[]
  range: number
  clamped: number
  courant: number
  evidence: 'numerical'
}

export type MorseSurface =
  | 'sphere'
  | 'torus'
  | 'double-torus'
  | 'triple-torus'
  | 'boy'
  | 'cross-cap'
  | 'klein'
  | 'figure-8-klein'
  | 'mobius'

export interface MorseCritical {
  vertex: number
  kind: 'minimum' | 'saddle' | 'maximum'
  /** +1 at an extremum, −k at a k-fold saddle. */
  index: number
}

export interface MorseMesh {
  surface: MorseSurface
  /** Flat x y z; z is the height being swept, all within [−1, 1]. */
  positions: number[]
  /** Flat vertex index triples. */
  triangles: number[]
  /** Sorted by height. */
  criticals: MorseCritical[]
  counts: { minima: number; saddles: number; maxima: number }
  vertices: number
  edges: number
  faces: number
  euler: number
  orientable: boolean
  boundaries: number
  genus?: number
  crosscaps?: number
  evidence: 'exact'
  positionEvidence: 'numerical'
}

export interface ExactNumber {
  value: number
  text: string
}

export interface MatrixFacts {
  det: ExactNumber
  trace: ExactNumber
  rank: number
  inverse: ExactNumber[][] | null
  charpoly: ExactNumber[]
  eigen: { re: number; im: number; vectors: number[][] | null }[]
  evidence: 'exact'
  eigenEvidence: 'numerical'
}

/** Integers beyond 2^53 come back as decimal strings. */
export type Big = number | string

export type NumberTask =
  | [{ task: 'gcd'; a: Big; b: Big }, { gcd: Big; lcm: Big; bezout: [Big, Big]; steps: [Big, Big, Big, Big][] }]
  | [{ task: 'modinv'; a: Big; m: Big }, { inverse: Big | null }]
  | [{ task: 'modpow'; base: Big; exp: Big; m: Big }, { value: Big; steps: [0 | 1, Big][] }]
  | [{ task: 'crt'; residues: Big[]; moduli: Big[] }, { solution: Big | null; modulus: Big | null }]
  | [{ task: 'factor'; n: Big }, { factors: [Big, number][]; prime: boolean }]
  | [{ task: 'primes'; limit: number }, { count: number; primes: number[] }]
  | [
      { task: 'partitions'; n: number },
      { counts: Big[]; estimates: number[]; estimateEvidence: 'numerical'; list?: number[][] },
    ]
  | [{ task: 'taxicab'; limit: number }, { total: number; numbers: { n: number; ways: [number, number][] }[] }]
  | [{ task: 'ramanujan-pi'; terms?: number; places?: number }, { partials: { digits: string; correct: number }[] }]

export type ChanceRequest =
  | { experiment: 'galton'; rows?: number; balls?: number; p?: number; seed?: number }
  | { experiment: 'walk'; dims?: 1 | 2; steps?: number; walkers?: number; seed?: number }
  | {
      experiment: 'clt'
      dist?: 'uniform' | 'exponential' | 'dice' | 'coin'
      n?: number
      trials?: number
      bins?: number
      seed?: number
    }

export interface ChanceResult {
  seed: number
  evidence: 'sampled'
  paths?: number[]
  bins?: number[]
  expected?: number[]
  walks?: number[][]
  /** Root-mean-square distance from the start after each step. */
  rms?: number[]
  /** Draws per trial and number of trials in a `clt` run. */
  n?: number
  trials?: number
  histogram?: number[]
  /** Exact extent of `histogram`; discrete bars are centred on values the mean can take. */
  range?: [number, number]
  /** Means that fell outside `range`. */
  outside?: number
  /** The normal limit's probability per bin. */
  normal?: number[]
  /** The stretch of the number line one draw is shown on. */
  axis?: [number, number]
  discrete?: boolean
  /** The law of one draw: probabilities when `discrete`, density samples otherwise. */
  parent?: { x: number[]; p: number[] }
  /** Draws of the first 40 trials, `n` per trial. */
  draws?: number[]
  means?: number[]
  mean?: number
  variance?: number
  expectedMean?: number
  expectedVariance?: number
}

type Window2 = { x: [number, number]; y: [number, number]; vars?: [string, string]; env?: Env }

/** Request → result map, so `engine.request` is fully typed per operation. */
export interface LadderRung {
  /** Samples: uniform over the range, or a row-major n×n grid for partials. NaN (null) where undefined. */
  values: number[]
  min: number | null
  max: number | null
}

export type LadderRequest =
  | { kind?: 'derivatives' | 'integrals'; expr: string; var?: string; env?: Env; range: [number, number]; order?: number; samples?: number }
  | { kind: 'partials'; expr: string; vars?: [string, string]; env?: Env; x: [number, number]; y: [number, number]; order?: number; n?: number }

export type LadderResult =
  | { rungs: (LadderRung & { order: number; expr: Formatted })[]; stopped: boolean; evidence: 'exact'; valuesEvidence: 'sampled' }
  | { rungs: (LadderRung & { order: number; expr?: Formatted })[]; errorEstimate: number; evidence: 'numerical' }
  | { rungs: (LadderRung & { dx: number; dy: number; expr: Formatted })[]; n: number; mixed: Verdict | null; evidence: 'exact'; valuesEvidence: 'sampled' }

export interface IterateRequest {
  expr: string
  var?: string
  env?: Record<string, number>
  starts?: number[]
  steps?: number
  sweep?: { param: string; from: number; to: number; count?: number; skip?: number; keep?: number; start?: number }
}

export interface IterateResult {
  /** One per start: x0, f(x0), f(f(x0)), …; null once an orbit escapes. */
  orbits: (number | null)[][]
  map: Formatted
  slope: Formatted
  /** `points` holds `keep` long-run values per parameter, row-major. */
  sweep?: { param: string; params: number[]; keep: number; points: (number | null)[]; lyapunov: (number | null)[] }
  evidence: 'numerical'
}

/** A value at a point, with its exact form when the engine could keep one. */
export interface ZoomValue {
  value: number
  exact: Formatted | null
}

interface ZoomBase {
  var?: string
  env?: Env
  at?: number
  /** Widest window half-width; windows shrink geometrically from it. */
  span?: number
  levels?: number
  samples?: number
}

export type ZoomRequest =
  | (ZoomBase & { kind?: 'ratio'; f: string; g: string })
  | (ZoomBase & { kind: 'straight'; f: string })
  | (ZoomBase & { kind: 'squeeze'; lower: string; f: string; upper: string })
  | (ZoomBase & { kind: 'chain'; f: string; g: string; inner?: string })
  | { kind: 'newton'; f: string; var?: string; env?: Env; start: number; steps?: number; range: [number, number]; samples?: number }

/** Window k spans at ± scales[k]; its samples sit at the midpoints u of `samples` cells in −1…1. */
interface ZoomWindows {
  scales: number[]
  samples: number
}

export interface ZoomRatio extends ZoomWindows {
  form: 'direct' | 'pole' | 'indeterminate'
  /** L'Hôpital rounds taken: 0 when f/g is read directly. */
  order: number
  steps: { round: number; f: Formatted; g: Formatted; fAt: ZoomValue; gAt: ZoomValue }[]
  limit:
    | { kind: 'finite'; value: number; exact: Formatted | null; evidence: Evidence }
    | { kind: 'infinite'; left: -1 | 0 | 1; right: -1 | 0 | 1; evidence: 'sampled' }
  /** f⁽ᵏ⁾(a)/k! and g⁽ᵏ⁾(a)/k! at the order reached: the models f ≈ c·s^k. */
  lead: [number, number]
  /** f and g at a + s·u, divided by s^order; row-major by window. */
  f: (number | null)[]
  g: (number | null)[]
  /** f/g at a − s and a + s, per window. */
  left: (number | null)[]
  right: (number | null)[]
  evidence: Evidence
  valuesEvidence: 'sampled'
}

export interface ZoomStraight extends ZoomWindows {
  fAt: number
  derivative: Formatted
  verdict: 'smooth' | 'corner' | 'vertical' | 'jump' | 'unsettled'
  slope: number | null
  /** The formula's slope, only when the samples agree with it. */
  exact: Formatted | null
  /** (f(a + s·u) − f(a))/s, row-major by window. */
  y: (number | null)[]
  /** Secant slopes to a − s and a + s, per window. */
  left: (number | null)[]
  right: (number | null)[]
  evidence: 'sampled'
}

export interface ZoomSqueeze extends ZoomWindows {
  lowerAt: ZoomValue
  upperAt: ZoomValue
  limit: (ZoomValue & { evidence: Evidence }) | null
  centre: number
  /** Samples of f found outside the bounds. */
  outside: number
  /** Values are (v − centre)/heights[k]; gaps[k] is upper − lower at the window's edge. */
  heights: number[]
  gaps: number[]
  lower: (number | null)[]
  f: (number | null)[]
  upper: (number | null)[]
  evidence: 'sampled'
}

export interface ZoomChain extends ZoomWindows {
  inner: string
  b: ZoomValue
  fAtB: ZoomValue
  gPrime: ZoomValue
  fPrime: ZoomValue
  product: ZoomValue
  composite: { expr: Formatted; derivative: Formatted; at: ZoomValue }
  /** [g′, f′] as formulas. */
  formulas: [Formatted, Formatted]
  agree: boolean
  /** (g(x) − b)/s and (f(g(x)) − f(b))/s on a grid including both ends, row-major. */
  g: (number | null)[]
  h: (number | null)[]
  evidence: Evidence
  valuesEvidence: 'sampled'
}

export interface ZoomNewton {
  derivative: Formatted
  x: number[]
  fx: number[]
  dfx: number[]
  status: 'converged' | 'flat' | 'escaped' | 'cycle' | 'undefined' | 'steps'
  root: number | null
  curve: (number | null)[]
  evidence: 'numerical'
}

export type ZoomResult = ZoomRatio | ZoomStraight | ZoomSqueeze | ZoomChain | ZoomNewton

export type LimitValue =
  | { kind: 'finite'; value: Formatted; approx: number }
  | { kind: 'infinite'; sign: 1 | -1 }

export interface Limit {
  /** null when the one-sided limits differ. */
  limit: LimitValue | null
  /** Present for a two-sided limit at a finite point. */
  left?: LimitValue
  right?: LimitValue
  evidence: 'exact'
  check: 'numerical' | 'none'
}

export interface Ops {
  capabilities: [{}, Capabilities]
  parse: [{ expr: string }, { expr: Formatted; variables: string[] }]
  simplify: [{ expr: string }, { expr: Formatted; evidence: 'exact' }]
  expand: [{ expr: string }, { expr: Formatted; evidence: 'exact' }]
  derive: [
    Base & { expr: string; order?: number },
    { derivative: Formatted; evidence: 'exact'; note: string | null },
  ]
  evaluate: [
    Base & { expr: string },
    { value: number; evidence: 'numerical' } | { value: number; exact: Formatted; evidence: 'exact' },
  ]
  sample: [Base & Sampling & { expr: string }, Curve]
  integrate: [Base & Range & { expr: string; tolerance?: number }, Integral]
  antiderivative: [
    Base & { expr: string },
    { antiderivative: Formatted; evidence: 'exact'; check: 'symbolic' | 'numerical'; note: string },
  ]
  limit: [
    Base & { expr: string; at: number | string; side?: 'both' | 'left' | 'right' },
    Limit,
  ]
  analyze: [Base & Range & { expr: string }, Features]
  equivalent: [Base & { a: string; b: string }, Verdict]
  study: [Base & Sampling & { expr: string; area?: [number, number] }, Study]
  'muncher.round': [
    { seed: number; tier: MuncherTier; level?: number; count?: number },
    Round,
  ]
  grid: [
    Window2 & ({ expr: string } | { exprs: string[] }) & { nx?: number; ny?: number },
    { fields: Field[]; nx: number; ny: number; evidence: 'sampled' },
  ]
  contour: [
    Window2 & { expr: string; levels?: number[]; nx?: number; ny?: number },
    { levels: { level: number; segments: number[] }[]; segments: number; expr: Formatted; evidence: 'sampled' },
  ]
  parametric: [
    ({ expr: string } | { exprs: string[] }) & Range & { var?: string; env?: Env; samples?: number },
    { values: number[][]; samples: number; evidence: 'sampled' },
  ]
  ode: [
    {
      vars: string[]
      rates: string[]
      initial: number[] | number[][]
      dt: number
      steps?: number
      every?: number
      t0?: number
      time?: string
      env?: Env
    },
    { runs: OdeRun[]; method: 'rk4'; evidence: 'numerical' },
  ]
  taylor: [Base & { expr: string; at?: number; order?: number; from?: number; to?: number; samples?: number }, TaylorResult]
  fourier: [
    | (Base & Range & { mode?: 'series'; expr: string; terms?: number; points?: number; orders?: number[]; view?: [number, number]; samples?: number })
    | { mode: 'curve'; points?: number[]; exprs?: [string, string]; var?: string; env?: Env; from?: number; to?: number; samples?: number; keep?: number },
    FourierSeries | Epicycles,
  ]
  riemann: [
    Base & Range & { expr: string; n?: number; rule?: 'left' | 'right' | 'mid' | 'trapezoid' },
    { pieces: number[]; sum: number; integral: Integral | null; evidence: 'numerical' },
  ]
  'complex.grid': [
    { expr: string; var?: string; env?: Env; center?: [number, number]; span?: number; width?: number; height?: number },
    ComplexGrid,
  ]
  'complex.contour': [
    { expr: string; var?: string; env?: Env; center?: [number, number]; radius: number; points?: number },
    {
      integral: { re: number; im: number }
      residueSum: { re: number; im: number }
      winding: number
      evaluations: number
      evidence: 'numerical'
    },
  ]
  fractal: [
    {
      kind?: 'mandelbrot' | 'julia'
      c?: [number, number]
      power?: number
      center?: [number, number]
      span?: number
      width?: number
      height?: number
      iterations?: number
      orbit?: [number, number]
    },
    Fractal,
  ]
  polytope: [
    { family?: 'cube' | 'simplex' | 'cross'; dim?: number; rotation?: [number, number, number][]; slice?: number },
    Polytope,
  ]
  matrix: [{ entries: (number | string)[][] }, MatrixFacts]
  number: [NumberTask[0], NumberTask[1] & { evidence: 'exact' }]
  chance: [ChanceRequest, ChanceResult]
  wave: [WaveScene & { from?: number; frames?: number; every?: number; range?: number }, WaveTake]
  morse: [{ surface?: MorseSurface; detail?: 1 | 2 | 3 }, MorseMesh]
  ladder: [LadderRequest, LadderResult]
  iterate: [IterateRequest, IterateResult]
  zoom: [ZoomRequest, ZoomResult]
  zeta: [ZetaRequest, ZetaResult]
}


/** Zeros ½ + iγ of ζ on the critical line, and ψ(x) rebuilt from them. */
export interface ZetaRequest {
  zeros?: number
  psi?: { to?: number; samples?: number; orders?: number[] }
}
export interface ZetaResult {
  zeros: number[]
  psi?: { x: number[]; exact: number[]; orders: number[]; waves: number[][] }
  evidence: 'numerical'
}

export type Op = keyof Ops
export type RequestOf<O extends Op> = Ops[O][0]
export type ResultOf<O extends Op> = Ops[O][1]
