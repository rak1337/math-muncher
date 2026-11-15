// Chance: a Galton board whose balls follow the engine's seeded paths, random walkers, and
// the central limit theorem: draws collapse into their mean and each mean falls into a bell.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { ChanceResult, EngineErrorShape } from '@omd/math-core'
import { ask } from '../lib/engine.ts'
import { along, css } from '../lib/color.ts'
import { fit, reducedMotion, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Line, Problem, Reading, Segmented, Sep, Slider, useInks, World } from '../lib/ui.tsx'
import { fmt } from '../lib/view.ts'
import { clock } from '../lib/clock.ts'

type Mode = 'galton' | 'walk' | 'clt'
const MODES = [
  ['galton', 'Galton'],
  ['walk', 'Walks'],
  ['clt', 'Bell'],
] as const
type Dist = 'uniform' | 'exponential' | 'dice' | 'coin'
const DISTS = [
  ['uniform', 'Uniform'],
  ['exponential', 'Exponential'],
  ['dice', 'Dice'],
  ['coin', 'Coin'],
] as const

type Stage = { w: number; h: number }
type Point = readonly [number, number]

const FONT = '14px ui-sans-serif, system-ui, sans-serif'
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const count = (v: number) => String(Math.round(v))
const percent = (v: number) => `${fmt(v * 100, 3)}%`
// The engine refuses walks over this many coordinates.
const walkLimit = (walkers: number) => Math.min(12000, Math.floor((Math.floor(200000 / (2 * walkers)) - 1) / 100) * 100)

// How many leading trials show their individual draws.
const SHOWN_TRIALS = 40
const HOLD = 0.18
const GATHER = 0.27
const FALL = 0.5

function galtonView(s: Stage, R: number) {
  const phone = s.w < 720
  const top = 26
  const room = s.h - top - (phone ? 76 : 54) - 24
  const boardH = room * 0.58
  const gap = Math.min(44, room * 0.06)
  const dy = boardH / R
  const dx = Math.min((s.w - (phone ? 16 : 48)) / (R + 1), dy * 1.6, 90)
  const binTop = top + boardH + gap
  return { top, dy, dx, cx: s.w / 2, floorY: top + R * dy, binTop, binBottom: s.h - (phone ? 76 : 54) - 24, stackH: room - boardH - gap }
}

function galtonBin(at: Point, v: ReturnType<typeof galtonView>, R: number) {
  if (at[1] < v.binTop - 10 || at[1] > v.binBottom + 26) return null
  const b = Math.round((at[0] - v.cx) / v.dx + R / 2)
  return b >= 0 && b <= R ? b : null
}

function walkView(s: Stage, walks: number[][]) {
  const foot = s.w < 720 ? 84 : 72
  const top = 16
  let ex = 1
  let ey = 1
  for (const w of walks)
    for (let i = 0; i < w.length; i += 2) {
      ex = Math.max(ex, Math.abs(w[i]))
      ey = Math.max(ey, Math.abs(w[i + 1]))
    }
  const half = (s.h - top - foot) / 2
  return { cx: s.w / 2, cy: top + half, S: Math.min(40, (s.w / 2 - 24) / ex, half / ey) }
}

function bellView(s: Stage, r: ChanceResult) {
  const phone = s.w < 720
  const pad = phone ? 20 : Math.max(48, s.w * 0.06)
  const W = s.w - pad * 2
  // On a phone the source sits below the doors, which share its top-right corner.
  const sourceTop = phone ? 84 : 20
  const short = s.h < 420
  const sourceH = phone ? 64 : clamp(s.h * 0.14, short ? 44 : 70, 104)
  const sourceBase = sourceTop + sourceH
  const histTop = sourceBase + clamp(s.h * 0.12, short ? 22 : 44, 96)
  const histBase = s.h - (phone ? 96 : 84) - 26
  const [a, b] = r.axis!
  const [lo, hi] = r.range!
  const bins = r.histogram!.length
  return {
    pad, W, sourceTop, sourceH, sourceBase, histTop, histBase, lo, hi, a, b, bins,
    bw: W / bins,
    width: (hi - lo) / bins,
    XS: (v: number) => pad + ((v - a) / (b - a)) * W,
    XH: (v: number) => pad + ((v - lo) / (hi - lo)) * W,
  }
}

function bellBar(at: Point, v: ReturnType<typeof bellView>) {
  if (at[1] < v.histTop - 8 || at[1] > v.histBase + 26) return null
  const b = Math.floor((at[0] - v.pad) / v.bw)
  return b >= 0 && b < v.bins ? b : null
}

function sourceIndex(at: Point, v: ReturnType<typeof bellView>, r: ChanceResult) {
  if (at[1] < v.sourceTop - 8 || at[1] > v.sourceBase + 8) return null
  const value = v.a + ((at[0] - v.pad) / v.W) * (v.b - v.a)
  if (value < v.a || value > v.b) return null
  const xs = r.parent!.x
  let best = 0
  xs.forEach((x, i) => {
    if (Math.abs(x - value) < Math.abs(xs[best] - value)) best = i
  })
  if (r.discrete && Math.abs(xs[best] - value) > 0.5) return null
  return { value: r.discrete ? xs[best] : value, p: r.parent!.p[r.parent!.x.length === 2 && !r.discrete ? 0 : best] }
}

function niceTicks(lo: number, hi: number, want: number) {
  const rough = (hi - lo) / want
  const mag = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((m) => m * mag).find((m) => m >= rough) ?? mag * 10
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v)
  return out
}

// Pip positions on a die face, in thirds of its half width.
const PIPS: Record<number, Point[]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
}

const scatter = (i: number) => {
  const v = Math.sin(i * 127.1) * 43758.5453
  return v - Math.floor(v)
}

export default function Chance({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<Mode>(() => qstr(query, 'm', 'galton', ['galton', 'walk', 'clt']))
  const [rows, setRows] = useState(() => Math.round(qnum(query, 'rows', 12, 2, 30)))
  const [balls, setBalls] = useState(() => Math.round(qnum(query, 'balls', 800, 10, 5000)))
  const [p, setP] = useState(() => qnum(query, 'p', 0.5, 0.01, 0.99))
  const [walkers, setWalkers] = useState(() => Math.round(qnum(query, 'walkers', 8, 1, 16)))
  const [wantSteps, setSteps] = useState(() => Math.round(qnum(query, 'steps', 4000, 100, 12000)))
  const [dist, setDist] = useState<Dist>(() => qstr(query, 'dist', 'exponential', ['uniform', 'exponential', 'dice', 'coin']))
  const [n, setN] = useState(() => Math.round(qnum(query, 'n', 4, 1, 100)))
  const [playing, setPlaying] = useState(false)
  const [seed, setSeed] = useState(() => Math.round(qnum(query, 'seed', 1, 0, 1e9)))
  const [result, setResult] = useState<ChanceResult | null>(null)
  const [error, setError] = useState<EngineErrorShape | null>(null)
  const [probe, setProbe] = useState<Point | null>(null)
  const [shownCount, setShownCount] = useState(0)
  const lastCount = useRef(-1)
  const pin = useRef<Point | null>(null)
  const born = useRef(0)
  const played = useRef('')
  const fast = useRef(reducedMotion())
  const trail = useRef<{ canvas: HTMLCanvasElement; result: ChanceResult; w: number; h: number; inks: typeof inks; drawn: number } | null>(null)

  const maxSteps = walkLimit(walkers)
  const steps = Math.min(wantSteps, maxSteps)

  useGuide('chance', mode, mode === 'galton' ? { rows, p, balls } : mode === 'walk' ? { walkers } : { dist, n })
  useShare('chance', {
    m: mode,
    rows: mode === 'galton' ? rows : null,
    balls: mode === 'galton' ? balls : null,
    p: mode === 'galton' && p !== 0.5 ? p : null,
    walkers: mode === 'walk' ? walkers : null,
    steps: mode === 'walk' ? steps : null,
    dist: mode === 'clt' ? dist : null,
    n: mode === 'clt' ? n : null,
    seed,
  })

  useEffect(() => {
    let live = true
    // Sliders reshape the finished picture; a new experiment or seed plays from the start.
    const scene = `${mode}|${mode === 'clt' ? dist : ''}|${seed}`
    const req =
      mode === 'galton'
        ? { experiment: 'galton' as const, rows, balls, p, seed }
        : mode === 'walk'
          ? { experiment: 'walk' as const, dims: 2 as const, steps, walkers, seed }
          : { experiment: 'clt' as const, dist, n, trials: Math.min(20000, Math.floor(1e6 / n)), bins: 42, seed }
    const t = setTimeout(() => {
      void ask('chance', req).then((out) => {
        if (!live) return
        if (!out.ok) return setError(out.error)
        setError(null)
        setResult(out.result)
        born.current = played.current === scene ? -1e5 : clock() / 1000
        played.current = scene
      })
    }, 120)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [mode, rows, balls, p, walkers, steps, dist, n, seed])

  useEffect(() => {
    if (!playing || mode !== 'clt') return
    if (n >= 100) return setPlaying(false)
    const t = setTimeout(() => setN(n + 1), 320)
    return () => clearTimeout(t)
  }, [playing, mode, n])

  // Release times are fixed per result: a few balls to watch, then a rush.
  const plan = useMemo(() => {
    if (result?.paths && result.bins) {
      const R = result.bins.length - 1
      const N = result.paths.length
      const T = clamp(2 + N / 250, 3, 9)
      const base = 0.5 + 0.06 * R
      return {
        T,
        start: result.paths.map((_, i) => T * (i / N) ** (1 / 2.2)),
        flight: result.paths.map((_, i) => mix(base, base * 0.5, i / N)),
        bin: result.paths.map((path) => {
          let k = 0
          for (let r = 0; r < R; r++) if (path & (1 << r)) k++
          return k
        }),
      }
    }
    if (result?.means && result.histogram && result.range) {
      const N = result.means.length
      const T = 6
      const [lo, hi] = result.range
      const bins = result.histogram.length
      const start = result.means.map((_, i) => T * (i / N) ** (1 / 2.6))
      return {
        T,
        start,
        flight: [] as number[],
        bin: result.means.map((m) => {
          const b = Math.floor(((m - lo) / (hi - lo)) * bins)
          return b >= 0 && b < bins ? b : -1
        }),
        end: Math.max(...start.map((t, i) => t + (i < SHOWN_TRIALS ? HOLD + GATHER + FALL : FALL))),
      }
    }
    return null
  }, [result])

  useFrame(() => {
    const cv = canvas.current
    if (!cv || !size.w || !result) return
    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    g.font = FONT
    const age = fast.current ? 1e5 : clock() / 1000 - born.current
    let shown = 0
    if (mode === 'galton' && result.paths && result.bins && plan) shown = drawGalton(g, age)
    else if (mode === 'walk' && result.walks) shown = drawWalks(g, age)
    else if (mode === 'clt' && result.histogram && result.axis && plan) shown = drawBell(g, age)
    if (shown !== lastCount.current) {
      lastCount.current = shown
      setShownCount(shown)
    }
  })

  useEffect(() => {
    if (mode === 'galton' && result?.paths && shownCount >= 2000) discover('chance.galton')
    if (mode === 'clt' && result?.histogram && shownCount >= (result.means?.length ?? 0) && n >= 30) discover('chance.clt')
  }, [shownCount, mode, result, n])

  function drawGalton(g: CanvasRenderingContext2D, age: number) {
    const r = result!
    const paths = r.paths!
    const R = r.bins!.length - 1
    const { start, flight, bin } = plan!
    const v = galtonView(size, R)
    const N = paths.length
    const drop = 0.24
    const peg = (row: number, k: number) => v.cx + (k - row / 2) * v.dx
    const counts = new Array<number>(R + 1).fill(0)
    const since = new Array<number>(R + 1).fill(Infinity)
    let landed = 0
    for (let i = 0; i < N && start[i] <= age; i++) {
      const after = age - start[i] - flight[i] - drop
      if (after < 0) continue
      counts[bin[i]]++
      since[bin[i]] = Math.min(since[bin[i]], after)
      landed++
    }
    const top = Math.max(1, ...r.bins!, ...(r.expected ?? [])) * 1.04
    const height = (c: number) => (c / top) * v.stackH
    const bw = v.dx * 0.8
    const hit = probe ? galtonBin(probe, v, R) : null

    g.fillStyle = css(inks.mid, 0.55)
    const pegR = clamp(v.dx * 0.07, 1.2, 3.5)
    for (let row = 0; row < R; row++)
      for (let k = 0; k <= row; k++) {
        g.beginPath()
        g.arc(peg(row, k), v.top + row * v.dy + v.dy * 0.5, pegR, 0, Math.PI * 2)
        g.fill()
      }

    if (v.dx >= 9) {
      g.strokeStyle = css(inks.mid, 0.22)
      g.lineWidth = 1
      g.beginPath()
      for (let b = 0; b <= R + 1; b++) {
        const x = Math.round(v.cx + (b - 0.5 - R / 2) * v.dx) + 0.5
        g.moveTo(x, v.binTop)
        g.lineTo(x, v.binBottom)
      }
      g.stroke()
    }

    for (let b = 0; b <= R; b++) {
      const x = v.cx + (b - R / 2) * v.dx
      const h = height(counts[b])
      g.fillStyle = css(along(inks, b / R), hit === b ? 1 : 0.85)
      g.fillRect(x - bw / 2, v.binBottom - h, bw, h)
      if (since[b] < 0.6 && h > 0) {
        g.fillStyle = css(inks.text, Math.exp(-since[b] * 7) * 0.8)
        g.fillRect(x - bw / 2, v.binBottom - h, bw, 3)
      }
    }

    if (r.expected) {
      g.fillStyle = css(inks.text, 0.8)
      r.expected.forEach((e, b) => {
        const x = v.cx + (b - R / 2) * v.dx
        g.fillRect(x - bw / 2, Math.round(v.binBottom - height(e)) - 1, bw, 2)
      })
    }

    g.fillStyle = css(inks.mid, 0.4)
    g.fillRect(v.cx - ((R + 1) * v.dx) / 2, Math.round(v.binBottom), (R + 1) * v.dx, 1)
    if (v.dx >= 26) {
      g.fillStyle = css(inks.text, 0.7)
      g.textAlign = 'center'
      g.textBaseline = 'top'
      for (let b = 0; b <= R; b++) g.fillText(String(b), v.cx + (b - R / 2) * v.dx, v.binBottom + 6)
    }

    // Pointing at a bin shows routes that ended there.
    if (hit !== null) {
      g.strokeStyle = css(along(inks, hit / R), 0.28)
      g.lineWidth = 1.2
      g.beginPath()
      let routes = 0
      for (let i = 0; i < N && routes < 60; i++) {
        if (bin[i] !== hit) continue
        routes++
        let k = 0
        g.moveTo(peg(0, 0), v.top)
        for (let row = 0; row < R; row++) {
          if (paths[i] & (1 << row)) k++
          g.lineTo(peg(row + 1, k), v.top + (row + 1) * v.dy)
        }
      }
      g.stroke()
    }

    const radius = clamp(v.dx * 0.11, 2, 5.5)
    const skip = Math.ceil(N / 1000)
    for (let i = 0; i < N && start[i] <= age; i++) {
      if (i % skip) continue
      const tb = age - start[i]
      if (tb >= flight[i] + drop) continue
      const path = paths[i]
      let x: number
      let y: number
      let k = bin[i]
      if (tb >= flight[i]) {
        const u = (tb - flight[i]) / drop
        x = peg(R, bin[i])
        y = mix(v.floorY, v.binBottom - height(counts[bin[i]]) - radius, u * u)
      } else {
        const f = (tb / flight[i]) * R
        const row = Math.floor(f)
        k = 0
        for (let q = 0; q < row; q++) if (path & (1 << q)) k++
        const s = f - row
        x = mix(peg(row, k), peg(row + 1, k + (path & (1 << row) ? 1 : 0)), s)
        y = v.top + (row + s) * v.dy - Math.sin(s * Math.PI) * v.dy * 0.3
      }
      g.fillStyle = css(along(inks, k / Math.max(1, R)), 0.95)
      g.beginPath()
      g.arc(x, y, radius, 0, Math.PI * 2)
      g.fill()
    }
    return landed
  }

  function drawWalks(g: CanvasRenderingContext2D, age: number) {
    const r = result!
    const walks = r.walks!
    const last = walks[0].length / 2 - 1
    const upto = Math.min(last, Math.floor(last * (age / 8) ** 2))
    const v = walkView(size, walks)
    const X = (w: number[], i: number) => v.cx + w[i * 2] * v.S
    const Y = (w: number[], i: number) => v.cy - w[i * 2 + 1] * v.S
    const dpr = Math.min(2, window.devicePixelRatio || 1)

    let t = trail.current
    if (!t || t.result !== r || t.w !== size.w || t.h !== size.h || t.inks !== inks) {
      const canvas = t?.canvas ?? document.createElement('canvas')
      canvas.width = Math.ceil(size.w * dpr)
      canvas.height = Math.ceil(size.h * dpr)
      t = trail.current = { canvas, result: r, w: size.w, h: size.h, inks, drawn: 0 }
    }
    if (upto > t.drawn) {
      const tg = t.canvas.getContext('2d')!
      tg.setTransform(dpr, 0, 0, dpr, 0, 0)
      tg.lineWidth = clamp(v.S * 0.6, 0.6, 1.6)
      tg.lineJoin = 'round'
      tg.lineCap = 'round'
      walks.forEach((w, j) => {
        tg.strokeStyle = css(along(inks, j / Math.max(1, walks.length - 1)), 0.5)
        tg.beginPath()
        tg.moveTo(X(w, t!.drawn), Y(w, t!.drawn))
        for (let i = t!.drawn + 1; i <= upto; i++) tg.lineTo(X(w, i), Y(w, i))
        tg.stroke()
      })
      t.drawn = upto
    }
    g.drawImage(t.canvas, 0, 0, size.w, size.h)

    const ring = (radius: number) => {
      g.beginPath()
      g.arc(v.cx, v.cy, radius, 0, Math.PI * 2)
      g.stroke()
    }
    g.lineWidth = 1.5
    g.strokeStyle = css(inks.mid, 0.75)
    g.setLineDash([3, 6])
    ring(Math.sqrt(upto) * v.S)
    g.setLineDash([])
    g.strokeStyle = css(inks.warm, 0.9)
    ring((r.rms?.[upto] ?? 0) * v.S)

    g.fillStyle = css(inks.text, 0.9)
    g.beginPath()
    g.arc(v.cx, v.cy, 3, 0, Math.PI * 2)
    g.fill()

    const near = probe ? nearestWalker(probe, upto) : null
    walks.forEach((w, j) => {
      const c = along(inks, j / Math.max(1, walks.length - 1))
      g.strokeStyle = css(c, 0.95)
      g.lineWidth = 2
      g.beginPath()
      const from = near === j ? 0 : Math.max(0, upto - 60)
      g.moveTo(X(w, from), Y(w, from))
      for (let i = from + 1; i <= upto; i++) g.lineTo(X(w, i), Y(w, i))
      g.stroke()
      const hx = X(w, upto), hy = Y(w, upto)
      g.fillStyle = css(c, 0.25)
      g.beginPath()
      g.arc(hx, hy, near === j ? 13 : 9, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = css(c)
      g.beginPath()
      g.arc(hx, hy, 4, 0, Math.PI * 2)
      g.fill()
    })
    return upto
  }

  function nearestWalker(at: Point, upto: number) {
    const walks = result?.walks
    if (!walks) return null
    const v = walkView(size, walks)
    let best: number | null = null
    let dist2 = 30 * 30
    walks.forEach((w, j) => {
      const i = Math.min(upto, w.length / 2 - 1)
      const d = (v.cx + w[i * 2] * v.S - at[0]) ** 2 + (v.cy - w[i * 2 + 1] * v.S - at[1]) ** 2
      if (d < dist2) {
        dist2 = d
        best = j
      }
    })
    return best
  }

  function drawSource(g: CanvasRenderingContext2D, v: ReturnType<typeof bellView>, r: ChanceResult) {
    const { x: xs, p: ps } = r.parent!
    if (r.discrete && xs.length === 6) {
      const side = Math.min(v.sourceH * 0.82, (v.W / 6) * 0.7)
      const y = v.sourceBase - side / 2 - 4
      xs.forEach((value) => {
        const cx = v.XS(value)
        g.strokeStyle = css(inks.text, 0.55)
        g.lineWidth = 1.5
        g.beginPath()
        g.roundRect(cx - side / 2, y - side / 2, side, side, side * 0.18)
        g.stroke()
        g.fillStyle = css(inks.text, 0.8)
        for (const [px, py] of PIPS[value]) {
          g.beginPath()
          g.arc(cx + (px * side) / 3.6, y + (py * side) / 3.6, Math.max(2, side * 0.075), 0, Math.PI * 2)
          g.fill()
        }
      })
      return
    }
    if (r.discrete) {
      const radius = Math.min(v.sourceH * 0.42, 40)
      const y = v.sourceBase - radius - 4
      g.textBaseline = 'middle'
      xs.forEach((value) => {
        const cx = v.XS(value)
        g.fillStyle = css(value ? inks.warm : inks.cool, 0.3)
        g.strokeStyle = css(value ? inks.warm : inks.cool, 0.95)
        g.lineWidth = 2
        g.beginPath()
        g.arc(cx, y, radius, 0, Math.PI * 2)
        g.fill()
        g.stroke()
        g.fillStyle = css(inks.text, 0.95)
        g.textAlign = 'center'
        g.font = `${Math.round(radius * 0.8)}px ui-sans-serif, system-ui, sans-serif`
        g.fillText(String(value), cx, y + 1)
        g.font = FONT
        g.textAlign = 'left'
        g.fillText(value ? 'heads' : 'tails', cx + radius + 10, y)
      })
      return
    }
    const top = Math.max(...ps)
    const scale = (v.sourceH * 0.88) / top
    g.beginPath()
    g.moveTo(v.XS(xs[0]), v.sourceBase)
    xs.forEach((x, i) => g.lineTo(v.XS(x), v.sourceBase - ps[i] * scale))
    g.lineTo(v.XS(xs[xs.length - 1]), v.sourceBase)
    g.closePath()
    g.fillStyle = css(inks.mid, 0.28)
    g.fill()
    g.strokeStyle = css(inks.text, 0.7)
    g.lineWidth = 1.5
    g.stroke()
    g.fillStyle = css(inks.text, 0.7)
    g.textBaseline = 'top'
    g.textAlign = 'left'
    g.fillText(fmt(v.a, 3), v.pad + 6, v.sourceBase + 5)
    g.textAlign = 'right'
    g.fillText(fmt(v.b, 3), v.pad + v.W - 6, v.sourceBase + 5)
  }

  function drawBell(g: CanvasRenderingContext2D, age: number) {
    const r = result!
    const hist = r.histogram!
    const means = r.means ?? []
    const draws = r.draws ?? []
    const perTrial = r.n ?? 1
    const trials = r.trials ?? 1
    const { start, bin } = plan!
    const end = plan!.end ?? 0
    const v = bellView(size, r)
    const N = means.length
    const mu = r.expectedMean ?? 0
    const sd = Math.sqrt(r.expectedVariance ?? 1)
    const pdf = (x: number) => Math.exp(-((x - mu) ** 2) / (2 * sd * sd)) / (sd * Math.sqrt(2 * Math.PI))
    const life = (i: number) => (i < SHOWN_TRIALS ? HOLD + GATHER + FALL : FALL)

    const live = new Array<number>(v.bins).fill(0)
    let landed = 0
    for (let i = 0; i < N && start[i] <= age; i++) {
      if (age - start[i] < life(i)) continue
      landed++
      if (bin[i] >= 0) live[bin[i]]++
    }
    const raw = clamp((age - end) / 1.2, 0, 1)
    const blend = raw * raw * (3 - 2 * raw)
    const yMax = Math.max(...hist.map((c) => c / trials), pdf(clamp(mu, v.lo, v.hi)) * v.width) * 1.06
    const H = v.histBase - v.histTop
    const barH = (b: number) => (((live[b] / N) * (1 - blend) + (hist[b] / trials) * blend) / yMax) * H

    // The window of the source that the histogram magnifies.
    const left = v.XS(v.lo), right = v.XS(v.hi)
    const fade = g.createLinearGradient(0, v.sourceBase, 0, v.histTop)
    fade.addColorStop(0, css(inks.mid, 0.12))
    fade.addColorStop(1, css(inks.mid, 0))
    g.fillStyle = fade
    g.beginPath()
    g.moveTo(left, v.sourceBase)
    g.lineTo(right, v.sourceBase)
    g.lineTo(v.pad + v.W, v.histTop)
    g.lineTo(v.pad, v.histTop)
    g.closePath()
    g.fill()
    const edge = g.createLinearGradient(0, v.sourceBase, 0, v.histTop)
    edge.addColorStop(0, css(inks.mid, 0.45))
    edge.addColorStop(1, css(inks.mid, 0))
    g.strokeStyle = edge
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(left, v.sourceBase)
    g.lineTo(v.pad, v.histTop)
    g.moveTo(right, v.sourceBase)
    g.lineTo(v.pad + v.W, v.histTop)
    g.stroke()

    drawSource(g, v, r)
    g.fillStyle = css(inks.text, 0.6)
    g.fillRect(left, v.sourceBase - 1, Math.max(2, right - left), 2)

    const hit = probe ? bellBar(probe, v) : null
    const maxBar = Math.min(v.bw - (v.bw > 3 ? 1 : 0), 120)
    for (let b = 0; b < v.bins; b++) {
      const cx = v.pad + (b + 0.5) * v.bw
      const h = barH(b)
      g.fillStyle = css(along(inks, v.bins > 1 ? b / (v.bins - 1) : 0.5), hit === b ? 1 : 0.82)
      g.fillRect(cx - maxBar / 2, v.histBase - h, maxBar, h)
    }

    g.strokeStyle = css(inks.text, mix(0.5, 0.95, blend))
    g.lineWidth = 2
    g.lineJoin = 'round'
    g.beginPath()
    for (let i = 0; i <= 240; i++) {
      const x = v.lo + ((v.hi - v.lo) * i) / 240
      const y = v.histBase - ((pdf(x) * v.width) / yMax) * H
      if (i) g.lineTo(v.XH(x), y)
      else g.moveTo(v.XH(x), y)
    }
    g.stroke()

    g.fillStyle = css(inks.mid, 0.45)
    g.fillRect(v.pad, Math.round(v.histBase), v.W, 1)
    g.fillStyle = css(inks.text, 0.75)
    g.textBaseline = 'top'
    g.textAlign = 'center'
    const eachValue = r.discrete && Math.abs(v.width * perTrial - 1) < 1e-9 && v.bins <= (size.w < 720 ? 7 : 13)
    const ticks = eachValue
      ? Array.from({ length: v.bins }, (_, b) => v.lo + (b + 0.5) * v.width)
      : niceTicks(v.lo, v.hi, size.w < 720 ? 4 : 7)
    for (const x of ticks) {
      g.fillRect(Math.round(v.XH(x)), v.histBase, 1, 5)
      g.fillText(fmt(x, 3), v.XH(x), v.histBase + 7)
    }
    if (r.outside && blend > 0) {
      g.textAlign = 'right'
      g.textBaseline = 'bottom'
      g.fillStyle = css(inks.text, 0.7 * blend)
      g.fillText(`${r.outside} outside`, v.pad + v.W, v.histBase - 34)
    }

    for (let i = 0; i < N && start[i] <= age; i++) {
      const tb = age - start[i]
      if (tb >= life(i)) continue
      const m = means[i]
      const shown = i < SHOWN_TRIALS && draws.length >= (i + 1) * perTrial
      const lead = shown ? HOLD + GATHER : 0
      if (shown && tb < lead) {
        const s = clamp((tb - HOLD) / GATHER, 0, 1)
        const gather = perTrial > 1 ? s * s * (3 - 2 * s) : 0
        const jitter = r.discrete ? (v.W / (v.b - v.a)) * 0.34 : 0
        g.fillStyle = css(inks.cool, clamp(tb / 0.08, 0, 1) * 0.95)
        const dot = perTrial > 30 ? 2 : 3.5
        for (let d = 0; d < perTrial; d++) {
          const draw = draws[i * perTrial + d]
          const seedIndex = i * 101 + d
          const x0 = v.XS(draw) + (scatter(seedIndex) - 0.5) * jitter
          const y0 = v.sourceTop + 8 + scatter(seedIndex + 0.5) * (v.sourceH - 16)
          g.beginPath()
          g.arc(mix(x0, v.XS(m), gather), mix(y0, v.sourceBase, gather), dot, 0, Math.PI * 2)
          g.fill()
        }
        continue
      }
      if (bin[i] < 0) continue
      const u = (tb - lead) / FALL
      const f = u * u
      g.fillStyle = css(inks.warm, 0.95)
      g.beginPath()
      g.arc(mix(v.XS(m), v.XH(m), f), mix(v.sourceBase, v.histBase - barH(bin[i]), f), i < SHOWN_TRIALS ? 5 : 3, 0, Math.PI * 2)
      g.fill()
    }
    return landed
  }

  const here = (e: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const box = e.currentTarget.getBoundingClientRect()
    return [e.clientX - box.left, e.clientY - box.top]
  }

  function reading() {
    const at = probe
    const r = result
    if (!at || !r || !size.w) return null
    const kind = <Evidence kind="sampled" title={`seed ${r.seed}`} />
    if (mode === 'galton' && r.bins) {
      const R = r.bins.length - 1
      const b = galtonBin(at, galtonView(size, R), R)
      if (b === null) return null
      return (
        <Reading at={at} size={size}>
          <Line label="k"><span className="mono">{b}</span></Line>
          <Line label="balls"><span className="mono">{r.bins[b]}</span></Line>
          <Line label="expected"><span className="mono">{fmt(r.expected?.[b] ?? NaN, 4)}</span>{kind}</Line>
        </Reading>
      )
    }
    if (mode === 'walk' && r.walks) {
      const upto = Math.min(shownCount, r.walks[0].length / 2 - 1)
      const j = nearestWalker(at, upto)
      if (j !== null) {
        const w = r.walks[j]
        return (
          <Reading at={at} size={size}>
            <Line label="walker"><span className="mono">{j + 1}</span></Line>
            <Line label="position"><span className="mono">({w[upto * 2]}, {w[upto * 2 + 1]})</span></Line>
            <Line label="distance"><span className="mono">{fmt(Math.hypot(w[upto * 2], w[upto * 2 + 1]), 4)}</span>{kind}</Line>
          </Reading>
        )
      }
      const v = walkView(size, r.walks)
      const x = (at[0] - v.cx) / v.S, y = (v.cy - at[1]) / v.S
      return (
        <Reading at={at} size={size}>
          <Line label="from start"><span className="mono">{fmt(Math.hypot(x, y), 3)}</span></Line>
        </Reading>
      )
    }
    if (mode === 'clt' && r.histogram && r.axis && r.parent) {
      const v = bellView(size, r)
      const source = sourceIndex(at, v, r)
      if (source)
        return (
          <Reading at={at} size={size}>
            <Line label="draw"><span className="mono">{fmt(source.value, 3)}</span></Line>
            <Line label={r.discrete ? 'probability' : 'density'}>
              <span className="mono">{fmt(source.p, 4)}</span>
              <Evidence kind={r.discrete ? 'exact' : 'numerical'} />
            </Line>
          </Reading>
        )
      const b = bellBar(at, v)
      if (b === null) return null
      const single = r.discrete && Math.abs(v.width * (r.n ?? 1) - 1) < 1e-9
      const from = v.lo + b * v.width
      return (
        <Reading at={at} size={size}>
          <Line label="x̄"><span className="mono">{single ? fmt(from + v.width / 2, 4) : `${fmt(from, 3)} to ${fmt(from + v.width, 3)}`}</span></Line>
          <Line label="means"><span className="mono">{r.histogram[b]} of {r.trials}</span></Line>
          <Line label="share"><span className="mono">{percent(r.histogram[b] / (r.trials ?? 1))}</span>{kind}</Line>
          <Line label="normal"><span className="mono">{percent(r.normal?.[b] ?? NaN)}</span></Line>
        </Reading>
      )
    }
    return null
  }

  const upto = result?.walks ? Math.min(shownCount, result.walks[0].length / 2 - 1) : 0

  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          <Segmented value={mode} options={MODES} onChange={(m) => { setResult(null); setProbe(null); pin.current = null; setMode(m) }} label="Experiment" />
          <Sep />
          {mode === 'galton' && (
            <>
              <Slider name="rows" value={rows} min={2} max={30} step={1} onChange={(v) => setRows(Math.round(v))} format={count} />
              <Slider name="balls" value={balls} min={50} max={5000} step={50} onChange={(v) => setBalls(Math.round(v))} format={count} />
              <Slider name="p" value={p} min={0.05} max={0.95} step={0.01} onChange={setP} />
            </>
          )}
          {mode === 'walk' && (
            <>
              <Slider name="walkers" value={walkers} min={1} max={16} step={1} onChange={(v) => setWalkers(Math.round(v))} format={count} />
              <Slider name="steps" value={steps} min={100} max={maxSteps} step={100} onChange={(v) => setSteps(Math.round(v))} format={count} />
            </>
          )}
          {mode === 'clt' && (
            <>
              <Segmented value={dist} options={DISTS} onChange={setDist} label="Distribution" />
              <Slider
                name="n"
                value={n}
                min={1}
                max={100}
                step={1}
                onChange={(v) => { setPlaying(false); setN(Math.round(v)) }}
                format={count}
                playing={playing}
                onPlay={() => {
                  if (!playing && n >= 100) setN(1)
                  setPlaying(!playing)
                }}
              />
            </>
          )}
          <Chip onClick={() => setSeed((s) => (s * 48271 + 11) % 2147483647)} label="Run again with a new seed">
            Again
          </Chip>
        </>
      }
      stage={
        <canvas
          ref={canvas}
          className="plot"
          tabIndex={0}
          aria-label={mode === 'galton' ? 'Galton board' : mode === 'walk' ? 'Random walks' : 'Histogram of sample means'}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse') setProbe(here(e))
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') setProbe(null)
          }}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse') return
            const at = here(e)
            const again = pin.current && Math.hypot(at[0] - pin.current[0], at[1] - pin.current[1]) < 28
            pin.current = again ? null : at
            setProbe(pin.current)
          }}
        />
      }
      reading={reading()}
      readout={
        error ? (
          <Problem error={error} />
        ) : (
          result && (
            <>
              {mode === 'galton' && (
                <Line label="balls" swatch="cool">
                  <span className="mono">
                    {shownCount} of {result.paths?.length ?? balls} · Binomial({rows}, {fmt(p, 3)})
                  </span>
                  <Evidence kind="sampled" title={`seed ${result.seed}`} />
                </Line>
              )}
              {mode === 'walk' && (
                <>
                  <Line label="rms" swatch="warm">
                    <span className="mono">{fmt(result.rms?.[upto] ?? NaN, 4)}</span>
                    <Evidence kind="sampled" title={`seed ${result.seed}`} />
                  </Line>
                  <Line label="√n" swatch="mid">
                    <span className="mono">{fmt(Math.sqrt(upto), 4)}</span>
                  </Line>
                </>
              )}
              {mode === 'clt' && result.mean !== undefined && (
                <>
                  <Line label="mean" swatch="warm">
                    <span className="mono">{fmt(result.mean, 4)} expected {fmt(result.expectedMean ?? NaN, 4)}</span>
                    <Evidence kind="sampled" title={`seed ${result.seed}, ${result.trials} means of ${result.n}`} />
                  </Line>
                  <Line label="variance" swatch="mid">
                    <span className="mono">{fmt(result.variance ?? NaN, 4)} expected {fmt(result.expectedVariance ?? NaN, 4)}</span>
                  </Line>
                </>
              )}
            </>
          )
        )
      }
    />
  )
}
