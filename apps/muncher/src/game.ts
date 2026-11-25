// Pure game rules: no DOM, no engine. The engine supplies rounds; this decides what a
// munch is worth and when the game ends.
import type { MuncherTier, Round } from '@omd/math-core'

export type Mode = MuncherTier | 'mixed'
export const MODES: { id: Mode; name: string }[] = [
  { id: 'sums', name: 'Sums' },
  { id: 'products', name: 'Products' },
  { id: 'fractions', name: 'Fractions' },
  { id: 'powers', name: 'Powers' },
  { id: 'derivatives', name: 'Derivatives' },
  { id: 'mixed', name: 'Mixed' },
]
const TIERS: MuncherTier[] = ['sums', 'products', 'fractions', 'powers', 'derivatives']

export const LIVES = 3

export interface Game {
  phase: 'playing' | 'cleared' | 'timeout' | 'over'
  mode: Mode
  seed: number
  /** The UTC date of a daily game, which everyone plays with the same seed. */
  daily: string | null
  index: number
  round: Round
  eaten: number[]
  wrong: number[]
  score: number
  lives: number
  streak: number
  /** Seconds allowed for this round. */
  limit: number
  last: { tile: number; good: boolean; points: number } | null
}

/** Level rises every two cleared rounds, up to 5. */
export const levelOf = (index: number) => Math.min(5, 1 + Math.floor(index / 2))
export const tierOf = (mode: Mode, index: number): MuncherTier => (mode === 'mixed' ? TIERS[index % TIERS.length] : mode)
export const countOf = (level: number) => (level <= 2 ? 16 : level <= 4 ? 20 : 24)
export const limitOf = (level: number, tier: MuncherTier) => (tier === 'derivatives' ? 75 : 60) - 5 * (level - 1)
export const multiplier = (streak: number) => 1 + Math.min(3, Math.floor(streak / 3))

/** Today's date in UTC, as YYYY-MM-DD. */
export const today = (now = new Date()) => now.toISOString().slice(0, 10)

/** The shared seed for a day: FNV-1a over the date, so every device agrees without a server. */
export function dailySeed(day: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < day.length; i++) h = Math.imul(h ^ day.charCodeAt(i), 0x01000193) >>> 0
  return h
}

export function start(mode: Mode, seed: number, index: number, round: Round, carry?: Partial<Pick<Game, 'score' | 'lives' | 'streak' | 'daily'>>): Game {
  return {
    phase: 'playing',
    mode,
    seed,
    daily: carry?.daily ?? null,
    index,
    round,
    eaten: [],
    wrong: [],
    score: carry?.score ?? 0,
    lives: carry?.lives ?? LIVES,
    streak: carry?.streak ?? 0,
    limit: limitOf(round.level, round.tier),
    last: null,
  }
}

export function munch(g: Game, tile: number, secondsLeft: number): Game {
  if (g.phase !== 'playing' || g.eaten.includes(tile) || g.wrong.includes(tile)) return g
  const t = g.round.tiles[tile]
  if (!t) return g
  if (!t.correct) {
    const lives = g.lives - 1
    return { ...g, wrong: [...g.wrong, tile], lives, streak: 0, phase: lives <= 0 ? 'over' : 'playing', last: { tile, good: false, points: 0 } }
  }
  const streak = g.streak + 1
  const points = 10 * g.round.level * multiplier(streak)
  const eaten = [...g.eaten, tile]
  const done = eaten.length === g.round.correctCount
  const bonus = done ? Math.ceil(secondsLeft) * g.round.level : 0
  return { ...g, eaten, streak, score: g.score + points + bonus, phase: done ? 'cleared' : 'playing', last: { tile, good: true, points: points + bonus } }
}

export function timeout(g: Game): Game {
  if (g.phase !== 'playing') return g
  const lives = g.lives - 1
  return { ...g, lives, streak: 0, phase: lives <= 0 ? 'over' : 'timeout', last: null }
}

/** Moves a grid cursor with arrow keys, wrapping within rows and columns. */
export function move(cursor: number, key: string, cols: number, total: number): number {
  const rows = Math.ceil(total / cols)
  let r = Math.floor(cursor / cols)
  let c = cursor % cols
  if (key === 'ArrowLeft') c = (c - 1 + cols) % cols
  else if (key === 'ArrowRight') c = (c + 1) % cols
  else if (key === 'ArrowUp') r = (r - 1 + rows) % rows
  else if (key === 'ArrowDown') r = (r + 1) % rows
  else if (key === 'Home') c = 0
  else if (key === 'End') c = cols - 1
  return Math.min(total - 1, r * cols + c)
}
