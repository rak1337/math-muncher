// The shape of what the guide says about a world. Loaded only when the guide opens.
import type { Now } from '../lib/guide.ts'

export type Kind = 'exact' | 'numerical' | 'sampled'

/** One scene of a world. Fields left out are taken from the world's `_` topic. */
export interface Topic {
  name?: string
  /** What is on the screen. */
  see?: string
  /** Why it behaves as it does, one paragraph each. */
  how?: string[]
  /** The rules, in plain text. */
  eq?: string[]
  /** Regions or cases, each with a name and what happens there. */
  cases?: [string, string][]
  try?: string[]
  real?: string[]
}

/** What the guide says about the reader's last touch or the current settings. */
export interface Said {
  title: string
  lines: string[]
  kind?: Kind
}

export interface Entry {
  about: string
  /** What touching the stage does. */
  act: string
  topics: Record<string, Topic>
  read?: (now: Now) => Said | null
}

export const n2 = (v: unknown, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(d)).toString() : '—')
export const num = (v: unknown) => (typeof v === 'number' ? v : NaN)
