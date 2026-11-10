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

/** Request → result map, so `engine.request` is fully typed per operation. */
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
  analyze: [Base & Range & { expr: string }, Features]
  equivalent: [Base & { a: string; b: string }, Verdict]
  study: [Base & Sampling & { expr: string; area?: [number, number] }, Study]
  'muncher.round': [
    { seed: number; tier: MuncherTier; level?: number; count?: number },
    Round,
  ]
}

export type Op = keyof Ops
export type RequestOf<O extends Op> = Ops[O][0]
export type ResultOf<O extends Op> = Ops[O][1]
