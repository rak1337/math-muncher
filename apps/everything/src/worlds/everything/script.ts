// The film's script: nine chapters, what is said in each and when, what sounds where, and how
// the sky behind them changes. Times are seconds. The scenes themselves are in scenes.ts.
import { type Data, BUILD, primePi, primeReach, magnification, zerosShown } from './scenes.ts'
import { type Mood, PENTATONIC, type Score } from './score.ts'
import { clamp, smooth } from './scenes.ts'

export type Era = 'was' | 'is' | 'will be'

export interface Line {
  at: number
  text: string | ((d: Data) => string)
}

export interface Chapter {
  id: Mood
  name: string
  era: Era
  start: number
  end: number
  lines: Line[]
  /** Sounds that belong to moments, played when local time passes from `a` to `b`. */
  cue?: (s: Score, a: number, b: number, d: Data) => void
  /** Octaves per second for the Shepard climb. */
  climb?: (t: number) => number
}

const crossed = (a: number, b: number, at: number) => a < at && at <= b

export const CHAPTERS: Chapter[] = [
  {
    id: 'nothing',
    name: 'Nothing',
    era: 'was',
    start: 0,
    end: 34,
    lines: [
      { at: 3, text: 'Before anything, there was nothing.' },
      { at: 9, text: 'No space. No time. No one to count.' },
      { at: 16, text: 'But nothing can be written down.' },
      { at: 24, text: 'The empty set. A collection with nothing in it.' },
      { at: 29.5, text: 'It is enough to build everything else.' },
    ],
    cue: (s, a, b) => {
      if (crossed(a, b, 15.5)) s.swell(0.12, 7)
      if (crossed(a, b, 21)) s.bell(110, 0.12)
    },
  },
  {
    id: 'one',
    name: 'One',
    era: 'was',
    start: 34,
    end: 84,
    lines: [
      { at: 1.5, text: 'Put the empty set inside a set, and you have one thing.' },
      { at: 11, text: 'Put both inside another, and you have two.' },
      { at: 19, text: 'Each number is every number before it.' },
      { at: 28, text: 'Nothing was added. Only nothing, held again and again.' },
      { at: 38, text: 'And the counting never has to stop.' },
      { at: 44.5, text: 'There is no last number. There never was.' },
    ],
    cue: (s, a, b) => {
      BUILD.forEach((at, i) => {
        if (crossed(a, b, at)) s.harmonic(i + 1)
      })
    },
  },
  {
    id: 'primes',
    name: 'Primes',
    era: 'was',
    start: 84,
    end: 140,
    lines: [
      { at: 2, text: 'Some numbers cannot be split. They are the primes.' },
      { at: 10, text: 'Every other number is built from them, in exactly one way.' },
      { at: 19, text: 'Euclid proved they never run out.' },
      { at: 28, text: 'Laid on a spiral, they fall into lines no one can fully explain.' },
      { at: 39, text: (d) => (d.primes.length ? `Below 250,000 there are ${d.primes.length.toLocaleString('en')} of them.` : 'Below 250,000 there are thousands of them.') },
      { at: 47, text: 'Where the next one is, nobody can say without looking.' },
    ],
    cue: (s, a, b, d) => {
      if (!d.isPrime || b <= a) return
      const lo = primeReach(a)
      const hi = Math.min(primeReach(b), 400)
      let played = 0
      for (let i = primePi(d.primes, lo); i < d.primes.length && d.primes[i] <= hi && played < 3; i++) {
        s.pluck(PENTATONIC[i % PENTATONIC.length], 0.1, Math.sin(i * 2.1) * 0.6, 2.2)
        played++
      }
    },
  },
  {
    id: 'continuum',
    name: 'The continuum',
    era: 'is',
    start: 140,
    end: 196,
    lines: [
      { at: 2, text: 'Between any two numbers there is another. Always.' },
      { at: 9, text: 'Zoom in on the line and fractions are everywhere,' },
      { at: 15, text: 'and still they miss almost every point.' },
      { at: 21, text: 'The square root of two is no fraction at all.' },
      { at: 28, text: 'Nor is π. Its digits go on and never repeat.' },
      { at: 41.5, text: 'Cantor showed these points cannot even be listed.' },
      { at: 48, text: 'Change one digit in every row, and the list misses a number.' },
    ],
    cue: (s, a, b) => {
      if (crossed(a, b, 8)) s.bell(220 * Math.SQRT2, 0.06, 0.3)
      if (crossed(a, b, 41)) s.swell(0.1, 6)
    },
  },
  {
    id: 'circle',
    name: 'The circle',
    era: 'is',
    start: 196,
    end: 248,
    lines: [
      { at: 2, text: 'Bend the line, and it closes into a circle.' },
      { at: 11, text: 'A second direction opens. Call it i.' },
      { at: 19.5, text: 'Multiplying by i is a quarter turn.' },
      { at: 29.5, text: 'Walk along the circle for π, and you arrive at −1.' },
      { at: 39.5, text: 'Five numbers from five different stories, in one line.' },
      { at: 45, text: 'Every turning thing in the world speaks this language.' },
    ],
    cue: (s, a, b) => {
      if (crossed(a, b, 21)) s.pluck(PENTATONIC[4], 0.08, -0.4)
      if (crossed(a, b, 25)) s.pluck(PENTATONIC[2], 0.08, 0.4)
      if (crossed(a, b, 37)) {
        s.bell(220, 0.12)
        s.swell(0.18, 6)
      }
    },
  },
  {
    id: 'detail',
    name: 'Detail',
    era: 'is',
    start: 248,
    end: 326,
    lines: [
      { at: 2, text: 'Take a number. Square it. Add where you started.' },
      { at: 9, text: 'Do it again, for ever. Either it flies away or it stays.' },
      { at: 17, text: 'The ones that stay make this shape.' },
      { at: 26, text: 'Look closer.' },
      { at: 36, text: 'Closer.' },
      { at: 46, text: 'It never gets simpler. It never quite repeats.' },
      { at: 58, text: 'One line of mathematics, and no bottom.' },
    ],
    cue: (s, a, b) => {
      for (let m = 2; m <= 11; m++) {
        const at = 6 + (m * Math.LN10) / 0.39
        if (crossed(a, b, at)) s.bell(PENTATONIC[(m * 3) % PENTATONIC.length] / 2, 0.05, Math.sin(m) * 0.5)
      }
    },
  },
  {
    id: 'scale',
    name: 'Scale',
    era: 'will be',
    start: 326,
    end: 404,
    lines: [
      { at: 1.5, text: 'How far does it go?' },
      { at: 20.5, text: 'Already more than there are atoms to write it with.' },
      { at: 34, text: 'Numbers so large that no universe could hold their digits,' },
      { at: 40, text: 'and every one of them is closer to zero than to the end.' },
      { at: 46.5, text: 'So mathematics went past the end.' },
      { at: 60, text: 'There is more than one size of infinity.' },
      { at: 67, text: 'Cantor proved there is no largest one.' },
    ],
    cue: (s, a, b) => {
      if (crossed(a, b, 46)) {
        s.bell(110, 0.12)
        s.swell(0.16, 8)
      }
    },
    climb: (t) => 0.04 + 0.16 * smooth(30, 60, t),
  },
  {
    id: 'unknown',
    name: 'The unknown',
    era: 'will be',
    start: 404,
    end: 486,
    lines: [
      { at: 3, text: 'Not everything is known. Not everything can be.' },
      { at: 10, text: 'In 1859 Riemann wrote down a function, ζ.' },
      { at: 18, text: 'Its zeros, as far as anyone has looked, sit on one line.' },
      { at: 26, text: 'No one has proved they all do.' },
      { at: 36, text: 'Add their waves together, and the primes appear.' },
      { at: 52, text: 'The zeros are the music of the primes.' },
      { at: 62, text: 'Gödel showed mathematics will always hold truths it cannot prove.' },
      { at: 71, text: 'There will always be something left to find.' },
    ],
    cue: (s, a, b, d) => {
      if (!d.zeros || b <= a) return
      const from = zerosShown(a, d.zeros.length)
      const to = Math.min(zerosShown(b, d.zeros.length), 12)
      for (let i = from; i < to; i++) s.bell(220 * Math.sqrt(d.zeros[i] / d.zeros[0]), 0.07, Math.sin(i * 1.7) * 0.6)
    },
  },
  {
    id: 'return',
    name: 'Everything',
    era: 'will be',
    start: 486,
    end: 524,
    lines: [
      { at: 2, text: 'All of it was here before anyone counted.' },
      { at: 9, text: 'It will be here after the last star goes out.' },
      { at: 17, text: 'Everything, from nothing.' },
      { at: 25, text: 'For a moment, you saw some of it.' },
    ],
    cue: (s, a, b) => {
      if (crossed(a, b, 18)) {
        s.bell(110, 0.14)
        s.bell(220 * 1.5, 0.06, 0.3)
        s.swell(0.22, 10)
      }
    },
  },
]

export const END = CHAPTERS[CHAPTERS.length - 1].end

export const chapterAt = (T: number) => {
  for (let i = CHAPTERS.length - 1; i >= 0; i--) if (T >= CHAPTERS[i].start) return i
  return 0
}

/** The line being spoken at local time t, and how visible it is. */
export function lineAt(c: Chapter, t: number): { line: Line; alpha: number } | null {
  const ls = c.lines
  for (let i = ls.length - 1; i >= 0; i--) {
    if (t < ls[i].at) continue
    const next = i + 1 < ls.length ? ls[i + 1].at : c.end - c.start
    const stop = Math.min(next - 0.4, ls[i].at + 9)
    const alpha = smooth(ls[i].at, ls[i].at + 1.3, t) * (1 - smooth(stop - 1.1, stop, t))
    return alpha > 0.001 ? { line: ls[i], alpha } : null
  }
  return null
}

// The sky: nebula, stars, warp and the fractal, keyed on overall time.
type Key = [number, number, number, number, number]
const SKY: Key[] = [
  // T, nebula, stars, warp, mandel
  [0, 0, 0, 0, 0],
  [20, 0.12, 0.02, 0, 0],
  [34, 0.2, 0.06, 0, 0],
  [60, 0.35, 0.35, 0, 0],
  [84, 0.4, 0.55, 0, 0],
  [140, 0.3, 0.3, 0, 0],
  [196, 0.5, 0.25, 0, 0],
  [246, 0.45, 0.25, 0, 0],
  [253, 0.15, 0.1, 0, 1],
  [321, 0.15, 0.1, 0, 1],
  [328, 0.2, 0.6, 0, 0],
  [334, 0.2, 0.6, 0.6, 0],
  [374, 0.25, 0.7, 1, 0],
  [398, 0.25, 0.6, 0.3, 0],
  [406, 0.3, 0.5, 0, 0],
  [480, 0.25, 0.35, 0, 0],
  [500, 0.15, 0.2, 0, 0],
  [524, 0, 0, 0, 0],
]

export function skyAt(T: number) {
  let i = 0
  while (i < SKY.length - 2 && SKY[i + 1][0] <= T) i++
  const [t0, ...a] = SKY[i]
  const [t1, ...b] = SKY[i + 1]
  const u = smooth(0, 1, clamp((T - t0) / (t1 - t0)))
  const v = a.map((x, j) => x + (b[j] - x) * u)
  return { nebula: v[0], stars: v[1], warp: v[2], mandel: v[3] }
}

/** Chapter-local time of the fractal, held at its ends so it can fade in and out. */
export const detailTime = (T: number) => clamp(T - 248, 0, 78)

export const DEEP = (T: number) => magnification(detailTime(T)) > 1e10
