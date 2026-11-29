// Zoom: every limit is a zoom. Magnify a point until 0/0 turns into two straight lines and
// their slopes give the limit; until a smooth curve turns into its tangent and a corner
// refuses to; until two bounds pinch a function shut; until a composite's stretch is the
// product of two stretches; until Newton's tangent lands on the root. The engine samples
// every window, so the picture at each depth is computed there, not drawn by hand.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EngineErrorShape, Formatted, Limit, LimitValue, ZoomChain, ZoomNewton, ZoomRatio, ZoomRequest, ZoomSqueeze, ZoomStraight, ZoomValue } from '@omd/math-core'
import { ask, channel } from '../lib/engine.ts'
import { css, type Inks } from '../lib/color.ts'
import { fit, useDebounced, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Field, Line, Problem, Segmented, Sep, Slider, Tools, useInks } from '../lib/ui.tsx'
import { MathView } from '../lib/Math.tsx'
import { fmt } from '../lib/view.ts'

type Scene = 'ratio' | 'straight' | 'squeeze' | 'chain' | 'newton'
const SCENES = [
  ['ratio', 'L’Hôpital'],
  ['straight', 'Straight'],
  ['squeeze', 'Squeeze'],
  ['chain', 'Chain'],
  ['newton', 'Newton'],
] as const
const SCENE_IDS = SCENES.map((s) => s[0])

interface Inputs {
  f: string
  g: string
  lower: string
  upper: string
  at: string
  range: [number, number]
}
interface Preset extends Partial<Inputs> {
  label: string
}

const WIGGLE = 'cos(pi x) + cos(3pi x)/2 + cos(9pi x)/4 + cos(27pi x)/8 + cos(81pi x)/16'
const PRESETS: Record<Scene, Preset[]> = {
  ratio: [
    { label: 'sin πx / ln x', f: 'sin(pi(x - 1))', g: 'ln x', at: '1' },
    { label: 'eˣ − 1', f: 'e^x - 1', g: 'x', at: '0' },
    { label: '1 − cos', f: '1 - cos x', g: 'x^2', at: '0' },
    { label: 'x³ − 8', f: 'x^3 - 8', g: 'x - 2', at: '2' },
    { label: 'tan − x', f: 'tan x - x', g: 'x^3', at: '0' },
    { label: 'cos x / x', f: 'cos x', g: 'x', at: '0' },
  ],
  straight: [
    { label: 'eˣ', f: 'e^x', at: '0' },
    { label: '|x|', f: 'abs(x)', at: '0' },
    { label: '√|x|', f: 'sqrt(abs(x))', at: '0' },
    { label: '⌊x⌋', f: 'floor(x)', at: '0' },
    { label: 'wiggle', f: WIGGLE, at: '0.1' },
  ],
  squeeze: [
    { label: 'sin x / x', lower: 'cos x', f: 'sin(x)/x', upper: '1', at: '0' },
    { label: 'x sin(1/x)', lower: '-abs(x)', f: 'x sin(1/x)', upper: 'abs(x)', at: '0' },
    { label: 'x² sin²(1/x)', lower: '0', f: 'x^2 sin(1/x)^2', upper: 'x^2', at: '0' },
  ],
  chain: [
    { label: 'sin(x²)', f: 'sin u', g: 'x^2', at: '1' },
    { label: 'e^(sin x)', f: 'e^u', g: 'sin x', at: '0' },
    { label: 'ln(x² + 1)', f: 'ln u', g: 'x^2 + 1', at: '1' },
    { label: 'cos³x', f: 'u^3', g: 'cos x', at: '0.5' },
  ],
  newton: [
    { label: '√2', f: 'x^2 - 2', at: '1', range: [0, 2.5] },
    { label: 'cos x = x', f: 'cos x - x', at: '1', range: [-1, 2] },
    { label: 'ln 3', f: 'e^x - 3', at: '0', range: [-1, 2.5] },
    { label: 'cycle', f: 'x^3 - 2x + 2', at: '0', range: [-2.5, 2] },
    { label: 'escape', f: 'atan x', at: '1.5', range: [-6, 6] },
  ],
}
const BLANK: Inputs = { f: '', g: '', lower: '', upper: '', at: '0', range: [-2, 2] }
const load = (p: Preset): Inputs => ({ ...BLANK, ...p })

type Result =
  | { scene: 'ratio'; r: ZoomRatio; at: number }
  | { scene: 'straight'; r: ZoomStraight; at: number }
  | { scene: 'squeeze'; r: ZoomSqueeze; at: number }
  | { scene: 'chain'; r: ZoomChain; at: number }
  | { scene: 'newton'; r: ZoomNewton; at: number }

function request(scene: Scene, i: Inputs): ZoomRequest | null {
  const at = Number(i.at)
  if (!Number.isFinite(at)) return null
  switch (scene) {
    case 'ratio':
      return { kind: 'ratio', f: i.f, g: i.g, at }
    case 'straight':
      return { kind: 'straight', f: i.f, at }
    case 'squeeze':
      return { kind: 'squeeze', lower: i.lower, f: i.f, upper: i.upper, at }
    case 'chain':
      return { kind: 'chain', f: i.f, g: i.g, at, samples: 25 }
    case 'newton':
      return { kind: 'newton', f: i.f, start: at, range: i.range, steps: 24 }
  }
}

// ---------- reading the windows ----------

const val = (v: number | null | undefined) => (v == null ? NaN : v)

/** Where depth z (0…1) falls among the levels: the level below and how far past it. */
function place(scales: number[], z: number) {
  const p = Math.max(0, Math.min(1, z)) * (scales.length - 1)
  const k = Math.min(scales.length - 2, Math.floor(p))
  const t = p - k
  const s = scales[k] * (scales[k + 1] / scales[k]) ** t
  return { k, t, s, p }
}

/** One window's samples, blended between two neighbouring levels. */
function row(vs: (number | null)[], n: number, k: number, t: number): Float64Array {
  const out = new Float64Array(n)
  for (let j = 0; j < n; j++) {
    const a = val(vs[k * n + j])
    // At t = 0 the next level may not exist, and NaN·0 is still NaN.
    out[j] = t === 0 ? a : a + (val(vs[(k + 1) * n + j]) - a) * t
  }
  return out
}

const reach = (...rows: ArrayLike<number>[]) => {
  let m = 0
  for (const r of rows) for (let i = 0; i < r.length; i++) if (Number.isFinite(r[i])) m = Math.max(m, Math.abs(r[i]))
  return m
}

/** A level's vertical reach, blended in log so a growing range grows smoothly. */
function reachAt(arrs: (number | null)[][], n: number, k: number, t: number) {
  const at = (j: number) => Math.max(1e-300, reach(...arrs.map((a) => row(a, n, j, 0))))
  return Math.exp(Math.log(at(k)) * (1 - t) + Math.log(at(k + 1)) * t)
}

const cellU = (n: number, j: number) => -1 + (2 * j + 1) / n

// ---------- drawing ----------

interface Frame {
  g: CanvasRenderingContext2D
  w: number
  h: number
  k: Inks
}

function polyline(fr: Frame, n: number, x: (j: number) => number, y: (j: number) => number) {
  const { g } = fr
  g.beginPath()
  let pen = false
  for (let j = 0; j < n; j++) {
    const px = x(j)
    const py = y(j)
    if (!Number.isFinite(py) || Math.abs(py) > 1e5) {
      pen = false
      continue
    }
    if (pen) g.lineTo(px, py)
    else g.moveTo(px, py)
    pen = true
  }
  g.stroke()
}

function label(fr: Frame, text: string, x: number, y: number, align: CanvasTextAlign = 'left', alpha = 0.6) {
  fr.g.fillStyle = css(fr.k.text, alpha)
  fr.g.font = '13px ui-sans-serif, system-ui, sans-serif'
  fr.g.textAlign = align
  fr.g.textBaseline = 'middle'
  fr.g.fillText(text, x, y)
}

/** The microscope's frame: the axis, the point, and how wide the window is. */
function axes(fr: Frame, X: (u: number) => number, cy: number, a: number, s: number) {
  const { g, k } = fr
  g.strokeStyle = css(k.text, 0.18)
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(X(-1), cy)
  g.lineTo(X(1), cy)
  g.stroke()
  g.setLineDash([2, 5])
  g.beginPath()
  g.moveTo(X(0), 50)
  g.lineTo(X(0), fr.h - 20)
  g.stroke()
  g.setLineDash([])
  for (const u of [-1, 1]) {
    g.beginPath()
    g.moveTo(X(u), cy - 5)
    g.lineTo(X(u), cy + 5)
    g.stroke()
  }
  label(fr, `${fmt(a, 8)} ± ${fmt(s, 3)}`, X(1), cy + 18, 'right', 0.5)
}

/**
 * The overview: the widest window in a small round lens, with a box for where the
 * microscope is looking. `box` is the current window's half-height in level-0 units.
 */
function loupe(fr: Frame, curves: [Float64Array, ReturnType<typeof css>][], n: number, r0: number, sRatio: number, box: number, fill?: [Float64Array, Float64Array]) {
  const { g, k, w } = fr
  const R = Math.max(34, Math.min(66, w * 0.12))
  // Clear of the neighbour links that run down the stage's right edge.
  const cx = w - R - 64
  const cy = 40 + R
  g.save()
  g.beginPath()
  g.arc(cx, cy, R, 0, Math.PI * 2)
  g.fillStyle = css(k.base, 0.88)
  g.fill()
  g.clip()
  const X = (u: number) => cx + u * R * 0.86
  const Y = (v: number) => cy - (v / r0) * R * 0.6
  if (fill) {
    g.fillStyle = css(k.mid, 0.16)
    g.beginPath()
    for (let j = 0; j < n; j++) g.lineTo(X(cellU(n, j)), Y(fill[1][j]))
    for (let j = n - 1; j >= 0; j--) g.lineTo(X(cellU(n, j)), Y(fill[0][j]))
    g.fill()
  }
  g.lineWidth = 1.2
  for (const [c, ink] of curves) {
    g.strokeStyle = ink
    polyline(fr, n, (j) => X(cellU(n, j)), (j) => Y(c[j]))
  }
  const bw = Math.max(2, sRatio * R * 0.86)
  const bh = Math.max(2, (box / r0) * R * 0.6)
  g.strokeStyle = css(k.warm, 0.95)
  g.lineWidth = 1.2
  g.strokeRect(cx - bw, cy - bh, bw * 2, bh * 2)
  g.restore()
  g.strokeStyle = css(k.text, 0.28)
  g.lineWidth = 1
  g.beginPath()
  g.arc(cx, cy, R, 0, Math.PI * 2)
  g.stroke()
}

function drawRatio(fr: Frame, r: ZoomRatio, a: number, z: number) {
  const { g, k, w, h } = fr
  const n = r.samples
  const { k: lv, t, s } = place(r.scales, z)
  const F = row(r.f, n, lv, t)
  const G = row(r.g, n, lv, t)
  const R = reachAt([r.f, r.g], n, lv, t) * 1.15
  const hw = Math.min(w * 0.42, 560)
  const cx = w / 2
  const cy = h * 0.48
  const hh = h * 0.3
  const X = (u: number) => cx + u * hw
  const Y = (v: number) => cy - (v / R) * hh
  axes(fr, X, cy, a, s)
  // The straight-line models the curves turn into: f ≈ c·sᵖ, g ≈ d·sᵖ.
  const p = r.order
  g.setLineDash([5, 6])
  g.lineWidth = 1.2
  for (const [c, ink] of [[r.lead[0], k.cool], [r.lead[1], k.warm]] as const) {
    g.strokeStyle = css(ink, 0.45)
    polyline(fr, 41, (j) => X(-1 + j / 20), (j) => Y(c * (-1 + j / 20) ** p))
  }
  g.setLineDash([])
  g.lineWidth = 2
  g.strokeStyle = css(k.cool)
  polyline(fr, n, (j) => X(cellU(n, j)), (j) => Y(F[j]))
  g.strokeStyle = css(k.warm)
  polyline(fr, n, (j) => X(cellU(n, j)), (j) => Y(G[j]))
  // Rise bars at one place in the window: their ratio is f/g there.
  const j = Math.round(0.8 * n) - 1
  const u = cellU(n, j)
  g.lineWidth = 4
  g.lineCap = 'round'
  for (const [v, ink, dx] of [[F[j], k.cool, -4], [G[j], k.warm, 4]] as const) {
    if (!Number.isFinite(v)) continue
    g.strokeStyle = css(ink, 0.8)
    g.beginPath()
    g.moveTo(X(u) + dx, cy)
    g.lineTo(X(u) + dx, Math.max(40, Math.min(h - 10, Y(v))))
    g.stroke()
  }
  g.lineCap = 'butt'
  const q = F[j] / G[j]
  if (Number.isFinite(q)) label(fr, `f/g = ${fmt(q, 7)}`, X(u) + 12, Math.max(56, Math.min(h - 40, Y(Math.max(F[j], G[j])) - 12)), 'left', 0.85)

  // Depth strip: f/g at a + s for every level, with the limit it is heading for.
  if (r.limit.kind === 'finite') {
    const L = r.scales.length
    const lim = r.limit.value
    let dev = 0
    for (const v of [...r.left, ...r.right]) if (v != null && Number.isFinite(v)) dev = Math.max(dev, Math.abs(v - lim))
    dev = Math.max(dev, 1e-9 * (1 + Math.abs(lim)))
    const W = Math.min(200, w * 0.3)
    const H = 46
    const x0 = 18
    const y0 = 58
    const Yd = (v: number) => y0 + H / 2 - ((v - lim) / dev) * (H / 2)
    g.strokeStyle = css(k.text, 0.2)
    g.lineWidth = 1
    g.setLineDash([3, 4])
    g.beginPath()
    g.moveTo(x0, y0 + H / 2)
    g.lineTo(x0 + W, y0 + H / 2)
    g.stroke()
    g.setLineDash([])
    for (const [vs, ink] of [[r.left, k.mid], [r.right, k.text]] as const) {
      g.strokeStyle = css(ink, 0.8)
      g.lineWidth = 1.3
      polyline(fr, L, (i) => x0 + (i / (L - 1)) * W, (i) => Yd(val(vs[i])))
    }
    const xm = x0 + z * W
    g.strokeStyle = css(k.warm)
    g.beginPath()
    g.moveTo(xm, y0 - 2)
    g.lineTo(xm, y0 + H + 2)
    g.stroke()
    label(fr, fmt(lim, 7), x0 + W + 8, y0 + H / 2, 'left', 0.55)
  }
  const s0 = r.scales[0]
  loupe(fr, [[row(r.f, n, 0, 0), css(k.cool)], [row(r.g, n, 0, 0), css(k.warm)]], n, reach(row(r.f, n, 0, 0), row(r.g, n, 0, 0)) * 1.15 || 1, s / s0, R * (s / s0) ** p)
}

function drawStraight(fr: Frame, r: ZoomStraight, a: number, z: number) {
  const { g, k, w, h } = fr
  const n = r.samples
  const L = r.scales.length
  const { k: lv, t, s } = place(r.scales, z)
  const Yv = row(r.y, n, lv, t)
  const hw = Math.min(w * 0.42, h * 0.4, 520)
  const cx = w / 2
  const cy = h * 0.48
  const X = (u: number) => cx + u * hw
  // One unit is the same length both ways, so slope 1 looks like slope 1.
  const Y = (v: number) => cy - v * hw
  axes(fr, X, cy, a, s)
  const lerp = (vs: (number | null)[]) => val(vs[lv]) + (val(vs[lv + 1]) - val(vs[lv])) * t
  const sl = lerp(r.left)
  const sr = lerp(r.right)
  if (r.verdict === 'smooth' && r.slope != null) {
    g.strokeStyle = css(k.text, 0.3)
    g.setLineDash([5, 6])
    g.lineWidth = 1.2
    g.beginPath()
    g.moveTo(X(-1.1), Y(-1.1 * r.slope))
    g.lineTo(X(1.1), Y(1.1 * r.slope))
    g.stroke()
    g.setLineDash([])
  }
  g.lineWidth = 1.4
  for (const [m, side, ink] of [[sl, -1, k.mid], [sr, 1, k.warm]] as const) {
    if (!Number.isFinite(m)) continue
    g.strokeStyle = css(ink, 0.85)
    g.beginPath()
    g.moveTo(X(0), Y(0))
    g.lineTo(X(side), Y(side * m))
    g.stroke()
    g.fillStyle = css(ink)
    g.beginPath()
    g.arc(X(side), Y(side * m), 3, 0, Math.PI * 2)
    g.fill()
  }
  g.lineWidth = 2
  g.strokeStyle = css(k.cool)
  polyline(fr, n, (j) => X(cellU(n, j)), (j) => Y(Yv[j]))
  g.fillStyle = css(k.text)
  g.beginPath()
  g.arc(X(0), Y(0), 3, 0, Math.PI * 2)
  g.fill()
  const s0 = r.scales[0]
  const y0 = row(r.y, n, 0, 0)
  const r0 = Math.max(1, reach(y0)) * 1.1
  loupe(fr, [[y0, css(k.cool)]], n, r0, s / s0, (h * 0.5 / hw) * (s / s0))
  void L
}

function drawSqueeze(fr: Frame, r: ZoomSqueeze, a: number, z: number) {
  const { g, k, w, h } = fr
  const n = r.samples
  const { k: lv, t, s } = place(r.scales, z)
  const lo = row(r.lower, n, lv, t)
  const fv = row(r.f, n, lv, t)
  const hi = row(r.upper, n, lv, t)
  const R = Math.max(1, reach(lo, hi)) * 1.25
  const hw = Math.min(w * 0.42, 560)
  const cx = w / 2
  const cy = h * 0.48
  const hh = h * 0.3
  const X = (u: number) => cx + u * hw
  const Y = (v: number) => cy - (v / R) * hh
  axes(fr, X, cy, a, s)
  g.fillStyle = css(k.mid, 0.14)
  g.beginPath()
  for (let j = 0; j < n; j++) if (Number.isFinite(hi[j])) g.lineTo(X(cellU(n, j)), Y(hi[j]))
  for (let j = n - 1; j >= 0; j--) if (Number.isFinite(lo[j])) g.lineTo(X(cellU(n, j)), Y(lo[j]))
  g.fill()
  g.lineWidth = 1.4
  g.strokeStyle = css(k.mid, 0.9)
  polyline(fr, n, (j) => X(cellU(n, j)), (j) => Y(lo[j]))
  polyline(fr, n, (j) => X(cellU(n, j)), (j) => Y(hi[j]))
  g.lineWidth = 2
  g.strokeStyle = css(k.cool)
  polyline(fr, n, (j) => X(cellU(n, j)), (j) => Y(fv[j]))
  if (r.limit) {
    g.fillStyle = css(k.warm)
    g.beginPath()
    g.arc(X(0), cy, 4, 0, Math.PI * 2)
    g.fill()
  }
  const height = Math.exp(Math.log(Math.max(1e-300, r.heights[lv])) * (1 - t) + Math.log(Math.max(1e-300, r.heights[lv + 1])) * t)
  const s0 = r.scales[0]
  const [l0, f0, u0] = [row(r.lower, n, 0, 0), row(r.f, n, 0, 0), row(r.upper, n, 0, 0)]
  loupe(fr, [[l0, css(k.mid)], [u0, css(k.mid)], [f0, css(k.cool)]], n, Math.max(1, reach(l0, u0)) * 1.25, s / s0, (R * height) / r.heights[0], [l0, u0])
  const gap = r.gaps[lv] * (r.gaps[lv + 1] / r.gaps[lv]) ** t
  if (Number.isFinite(gap)) label(fr, `gap ${fmt(gap, 3)}`, X(-1), cy + 18, 'left', 0.5)
}

function drawChain(fr: Frame, r: ZoomChain, a: number, z: number) {
  const { g, k, w, h } = fr
  const n = r.samples
  const { k: lv, t, s } = place(r.scales, z)
  const G = row(r.g, n, lv, t)
  const H = row(r.h, n, lv, t)
  const T = Float64Array.from({ length: n }, (_, i) => -1 + (2 * i) / (n - 1))
  const R = Math.max(1, reach(G, H)) * 1.08
  const hw = Math.min(w * 0.4, 520)
  const cx = w / 2
  const X = (v: number) => cx + (v / R) * hw
  const rows: [Float64Array, number, Inks['cool'], string, string][] = [
    [T, h * 0.26, k.text, 'x', `${fmt(a, 8)} ± ${fmt(s, 3)}`],
    [G, h * 0.47, k.warm, `u = g(x)`, `stretch ${fmt((G[n - 1] - G[0]) / 2, 4)}`],
    [H, h * 0.68, k.cool, `f(u)`, `stretch ${fmt((H[n - 1] - H[0]) / 2, 4)}`],
  ]
  // Threads from each mark down through its images.
  g.lineWidth = 1
  for (let i = 0; i < n; i++) {
    const mid = i === (n - 1) / 2
    g.strokeStyle = css(k.text, mid ? 0.4 : 0.12)
    g.beginPath()
    for (const [vs, y] of rows) {
      const x = X(vs[i])
      if (!Number.isFinite(x)) continue
      g.lineTo(x, y)
    }
    g.stroke()
  }
  for (const [vs, y, ink, name, note] of rows) {
    g.strokeStyle = css(k.text, 0.22)
    g.beginPath()
    g.moveTo(Math.max(12, X(-R)), y)
    g.lineTo(Math.min(w - 12, X(R)), y)
    g.stroke()
    g.strokeStyle = css(ink)
    g.lineWidth = 1.6
    for (let i = 0; i < n; i++) {
      const x = X(vs[i])
      if (!Number.isFinite(x)) continue
      const tall = i === 0 || i === n - 1 || i === (n - 1) / 2
      g.beginPath()
      g.moveTo(x, y - (tall ? 9 : 5))
      g.lineTo(x, y + (tall ? 9 : 5))
      g.stroke()
    }
    g.lineWidth = 1
    label(fr, name, Math.max(14, X(-R)), y - 20, 'left', 0.7)
    label(fr, note, Math.min(w - 14, X(R)), y - 20, 'right', 0.5)
  }
}

interface Cam {
  cx: number
  lw: number
  ly: number
}

function drawNewton(fr: Frame, r: ZoomNewton, range: [number, number], step: number, cam: Cam, local: number[][] | null) {
  const { g, k, w, h } = fr
  const hw = w * 0.44
  const hh = h * 0.3
  const cy = h * 0.5
  const half = Math.exp(cam.lw)
  const yh = Math.exp(cam.ly)
  const X = (x: number) => w / 2 + ((x - cam.cx) / half) * hw
  const Y = (y: number) => cy - (y / yh) * hh
  g.strokeStyle = css(k.text, 0.18)
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(0, cy)
  g.lineTo(w, cy)
  g.stroke()
  const n = r.curve.length
  const [a, b] = range
  g.strokeStyle = css(k.cool)
  g.lineWidth = 2
  polyline(fr, n, (i) => X(a + ((b - a) * i) / (n - 1)), (i) => Y(val(r.curve[i])))
  if (local) {
    for (const seg of local) polyline(fr, seg.length / 2, (i) => X(seg[i * 2]), (i) => Y(seg[i * 2 + 1]))
  }
  const last = Math.min(step, r.x.length - 1)
  for (let i = 0; i <= last; i++) {
    const x = r.x[i]
    const fx = r.fx[i]
    const now = i === last
    g.strokeStyle = css(k.text, now ? 0.5 : 0.18)
    g.setLineDash([2, 4])
    g.beginPath()
    g.moveTo(X(x), cy)
    g.lineTo(X(x), Y(fx))
    g.stroke()
    g.setLineDash([])
    if (i + 1 < r.x.length && i < last + 1) {
      // The tangent at xᵢ, drawn through its crossing at xᵢ₊₁ and a little past.
      const d = r.dfx[i]
      if (Number.isFinite(d) && d !== 0 && i < last) {
        const x1 = r.x[i + 1]
        const over = (x1 - x) * 0.25
        g.strokeStyle = css(k.warm, i === last - 1 ? 0.95 : 0.35)
        g.lineWidth = i === last - 1 ? 1.6 : 1
        g.beginPath()
        g.moveTo(X(x - over), Y(fx - d * over))
        g.lineTo(X(x1 + over), Y(-d * over))
        g.stroke()
      }
    }
    g.fillStyle = css(now ? k.warm : k.text, now ? 1 : 0.5)
    g.beginPath()
    g.arc(X(x), cy, now ? 4 : 2.5, 0, Math.PI * 2)
    g.fill()
  }
  label(fr, `${fmt(cam.cx, 10)} ± ${fmt(half, 3)}`, w - 16, cy + 18, 'right', 0.5)
}

// ---------- readouts ----------

/** The symbolic answers beside the zoom: a direct limit, or the antiderivative that undoes the chain rule. */
type Exact =
  | { kind: 'limit'; ok: true; result: Limit }
  | { kind: 'antiderivative'; ok: true; result: Formatted }
  | { kind: 'limit' | 'antiderivative'; ok: false; message: string }

function exactFor(scene: Scene, i: Inputs, r: Result | null): [string, () => Promise<Exact>] | null {
  if (!r || r.scene !== scene) return null
  const at = Number(i.at)
  const limit = (expr: string): Promise<Exact> =>
    ask('limit', { expr, at }).then((o) => (o.ok ? { kind: 'limit', ok: true, result: o.result } : { kind: 'limit', ok: false, message: o.error.message }))
  if (r.scene === 'ratio') return [`ratio ${i.f} ${i.g} ${at}`, () => limit(`(${i.f})/(${i.g})`)]
  if (r.scene === 'squeeze') return [`squeeze ${i.f} ${at}`, () => limit(i.f)]
  if (r.scene === 'chain') {
    const expr = r.r.composite.derivative.text
    return [
      `chain ${expr}`,
      () =>
        ask('antiderivative', { expr }).then((o) =>
          o.ok ? { kind: 'antiderivative', ok: true, result: o.result.antiderivative } : { kind: 'antiderivative', ok: false, message: o.error.message },
        ),
    ]
  }
  return null
}

const One = ({ v }: { v: LimitValue }) => (v.kind === 'finite' ? <MathView value={v.value} /> : <span className="mono">{v.sign > 0 ? '+∞' : '−∞'}</span>)

function DirectLine({ x }: { x: Exact | null }) {
  if (!x || x.kind !== 'limit') return null
  return (
    <Line label="direct">
      {!x.ok ? (
        <span className="mono">{x.message}</span>
      ) : x.result.limit ? (
        <>
          <One v={x.result.limit} />
          <Evidence kind="exact" />
        </>
      ) : x.result.left && x.result.right ? (
        <>
          <One v={x.result.left} /> <span className="zoom-over">from the left,</span> <One v={x.result.right} /> <span className="zoom-over">from the right</span>
          <Evidence kind="exact" />
        </>
      ) : null}
    </Line>
  )
}

function UndoLine({ x }: { x: Exact | null }) {
  if (!x || x.kind !== 'antiderivative') return null
  return (
    <Line label="∫ (f∘g)′">
      {x.ok ? (
        <>
          <MathView value={x.result} /> <span className="zoom-over">+ C</span>
          <Evidence kind="exact" />
        </>
      ) : (
        <span className="mono">{x.message}</span>
      )}
    </Line>
  )
}

function V({ v, sig = 10 }: { v: ZoomValue; sig?: number }) {
  return v.exact ? <MathView value={v.exact} /> : <span className="mono">{fmt(v.value, sig)}</span>
}

const PRIMES = ['', '′', '″', '‴', '⁽⁴⁾', '⁽⁵⁾', '⁽⁶⁾']

function RatioReadout({ r, x }: { r: ZoomRatio; x: Exact | null }) {
  const last = r.steps[r.steps.length - 1]
  return (
    <>
      {r.steps.map((st) => (
        <Line key={st.round} label={st.round === 0 ? 'f, g' : `f${PRIMES[st.round]}, g${PRIMES[st.round]}`} swatch={st === last ? 'warm' : 'none'}>
          <span className="zoom-pair">
            <V v={st.fAt} /> <span className="zoom-over">over</span> <V v={st.gAt} />
          </span>
        </Line>
      ))}
      <Line label="lim" swatch="cool">
        {r.limit.kind === 'finite' ? (
          <span className="zoom-limit">
            {r.limit.exact ? <MathView value={r.limit.exact} /> : <strong className="mono">{fmt(r.limit.value, 12)}</strong>}
            {r.limit.exact && <span className="mono"> ≈ {fmt(r.limit.value, 10)}</span>}
          </span>
        ) : (
          <span className="mono">
            {side(r.limit.left)} from the left, {side(r.limit.right)} from the right
          </span>
        )}
        <Evidence kind={r.limit.evidence} title={r.order ? `${r.order} round${r.order > 1 ? 's' : ''} of L’Hôpital` : undefined} />
      </Line>
      <DirectLine x={x} />
    </>
  )
}
const side = (s: number) => (s > 0 ? '+∞' : s < 0 ? '−∞' : '0')

function StraightReadout({ r }: { r: ZoomStraight }) {
  const L = r.scales.length
  const sl = val(r.left[L - 1])
  const sr = val(r.right[L - 1])
  const say: Record<ZoomStraight['verdict'], string> = {
    smooth: 'straight',
    corner: `corner: ${fmt(sl, 6)} on the left, ${fmt(sr, 6)} on the right`,
    vertical: 'standing up: the slope grows without bound',
    jump: 'a jump: no line fits',
    unsettled: 'still moving at the deepest zoom',
  }
  return (
    <>
      <Line label="looks" swatch="cool">
        <span className="mono">{say[r.verdict]}</span>
        <Evidence kind="sampled" title={`${L} windows down to ±${fmt(r.scales[L - 1], 2)}`} />
      </Line>
      {r.verdict === 'smooth' && (
        <Line label="slope" swatch="warm">
          {r.exact && r.exact.text.length <= 32 ? <MathView value={r.exact} /> : <span className="mono">{fmt(val(r.slope), 10)}</span>}
          {r.exact && <Evidence kind="exact" title={r.exact.text.length > 32 ? r.exact.text : undefined} />}
        </Line>
      )}
      <Line label="f′">
        <MathView value={r.derivative} />
      </Line>
    </>
  )
}

function SqueezeReadout({ r, x }: { r: ZoomSqueeze; x: Exact | null }) {
  return (
    <>
      <Line label="bounds" swatch="mid">
        <span className="zoom-pair">
          <V v={r.lowerAt} /> <span className="zoom-over">and</span> <V v={r.upperAt} />
        </span>
      </Line>
      <Line label="lim" swatch="cool">
        {r.limit ? (
          <>
            <V v={r.limit} />
            <Evidence kind={r.limit.evidence} />
          </>
        ) : (
          <span className="mono">the bounds do not meet, so they settle nothing</span>
        )}
      </Line>
      {r.outside > 0 && (
        <Line label="!" swatch="warm">
          <span className="bad">f left the bounds at {r.outside} samples</span>
        </Line>
      )}
      <DirectLine x={x} />
    </>
  )
}

function ChainReadout({ r, x }: { r: ZoomChain; x: Exact | null }) {
  return (
    <>
      <Line label="g′(x)" swatch="warm">
        <MathView value={r.formulas[0]} /> <span className="zoom-over">is</span> <V v={r.gPrime} />
      </Line>
      <Line label={`f′(${r.inner})`} swatch="cool">
        <MathView value={r.formulas[1]} /> <span className="zoom-over">at</span> <V v={r.b} /> <span className="zoom-over">is</span> <V v={r.fPrime} />
      </Line>
      <Line label="(f∘g)′">
        <V v={r.product} />
        <Evidence kind={r.evidence} title={r.agree ? 'Matches the derivative of the composite' : 'Does not match the composite'} />
      </Line>
      <UndoLine x={x} />
    </>
  )
}

/** The digits an iterate shares with the root, in bold. */
function Digits({ x, root }: { x: number; root: number | null }) {
  const s = x.toPrecision(16)
  if (root == null) return <span className="mono">{s}</span>
  const t = root.toPrecision(16)
  let i = 0
  while (i < s.length && s[i] === t[i]) i++
  return (
    <span className="mono zoom-digits">
      <strong>{s.slice(0, i)}</strong>
      {s.slice(i)}
    </span>
  )
}

function NewtonReadout({ r, step }: { r: ZoomNewton; step: number }) {
  const last = Math.min(step, r.x.length - 1)
  const first = Math.max(0, last - 4)
  const say: Record<ZoomNewton['status'], string> = {
    converged: 'converged',
    flat: 'a flat tangent never meets the axis',
    escaped: 'escaped',
    cycle: 'caught in a cycle',
    undefined: 'stepped off the domain',
    steps: 'still going',
  }
  return (
    <>
      {r.x.slice(first, last + 1).map((x, i) => (
        <Line key={first + i} label={`x${sub(first + i)}`} swatch={first + i === last ? 'warm' : 'none'}>
          <Digits x={x} root={r.root} />
        </Line>
      ))}
      <Line label="f′">
        <MathView value={r.derivative} />
        <span className="mono"> · {last === r.x.length - 1 ? say[r.status] : `step ${last} of ${r.x.length - 1}`}</span>
        <Evidence kind="numerical" />
      </Line>
    </>
  )
}
const sub = (n: number) => String(n).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)])

// ---------- the world ----------

export default function Zoom({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [scene, setScene] = useState<Scene>(() => qstr(query, 'scene', 'ratio', SCENE_IDS))
  const [inputs, setInputs] = useState<Inputs>(() => {
    const p = load(PRESETS[scene][0])
    if (!query.get('f')) return p
    return {
      f: qstr(query, 'f', p.f),
      g: qstr(query, 'g', p.g),
      lower: qstr(query, 'lo', p.lower),
      upper: qstr(query, 'hi', p.upper),
      at: qstr(query, 'at', p.at),
      range: [qnum(query, 'from', p.range[0]), qnum(query, 'to', p.range[1])],
    }
  })
  const [z, setZ] = useState(() => qnum(query, 'z', 0, 0, 1))
  const [playing, setPlaying] = useState(false)
  const [step, setStep] = useState(0)
  const [follow, setFollow] = useState(true)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<EngineErrorShape | null>(null)
  const local = useRef<{ key: string; segs: number[][] } | null>(null)
  const cam = useRef<Cam | null>(null)

  const debounced = useDebounced(inputs, 260)
  const req = useMemo(() => request(scene, debounced), [scene, debounced])

  const zoomChannel = useMemo(
    () =>
      channel('zoom', (out, args) => {
        if (!out.ok) {
          setError(out.error)
          return
        }
        setError(null)
        const kind = ('kind' in args && args.kind) || 'ratio'
        const at = 'at' in args && typeof args.at === 'number' ? args.at : 'start' in args ? args.start : 0
        setResult({ scene: kind, r: out.result, at } as Result)
      }),
    [],
  )
  const sampleChannel = useMemo(
    () =>
      channel('sample', (out, args) => {
        if (out.ok) local.current = { key: `${args.expr} ${args.from} ${args.to}`, segs: out.result.segments }
      }, 1),
    [],
  )

  useEffect(() => {
    if (!req) {
      setError({ kind: 'invalid', message: 'The point must be a number', span: null })
      return
    }
    zoomChannel(req)
  }, [req, zoomChannel])

  const pick = (s: Scene) => {
    setScene(s)
    setInputs(load(PRESETS[s][0]))
    setResult(null)
    setZ(0)
    setStep(0)
    setPlaying(false)
    cam.current = null
  }
  const choose = (p: Preset) => {
    setInputs(load(p))
    setZ(0)
    setStep(0)
    setPlaying(s => s && scene !== 'newton' ? false : s)
    cam.current = null
  }
  const edit = (patch: Partial<Inputs>) => setInputs((i) => ({ ...i, ...patch }))

  const live = result && result.scene === scene ? result : null

  // Ask for the symbolic answer once the zoom has answered, and drop it the moment the inputs move on.
  const [exact, setExact] = useState<{ key: string; x: Exact } | null>(null)
  const job = useMemo(() => exactFor(scene, debounced, live), [scene, debounced, live])
  useEffect(() => {
    if (!job) return
    let stale = false
    job[1]().then((x) => !stale && setExact({ key: job[0], x }))
    return () => {
      stale = true
    }
  }, [job])
  const x = job && exact?.key === job[0] ? exact.x : null
  const newton = live?.scene === 'newton' ? live.r : null
  const steps = newton ? newton.x.length - 1 : 0

  // Play: dive in over seven seconds, or walk Newton one step a second.
  const acc = useRef(0)
  useFrame((_t, dt) => {
    if (scene === 'newton') {
      acc.current += dt
      if (acc.current > 1.1) {
        acc.current = 0
        setStep((s) => {
          if (s >= steps) {
            setPlaying(false)
            return s
          }
          return s + 1
        })
      }
      return
    }
    setZ((v) => {
      const next = Math.min(1, v + dt / 7)
      if (next >= 1) setPlaying(false)
      return next
    })
  }, playing)
  const play = () => {
    if (playing) return setPlaying(false)
    if (scene === 'newton' && step >= steps) setStep(0)
    if (scene !== 'newton' && z >= 1) setZ(0)
    acc.current = 0
    setPlaying(true)
  }

  // Newton's camera target: the latest tangent, from xₖ to where it lands.
  const target = useMemo((): Cam | null => {
    if (!newton) return null
    const [a, b] = inputs.range
    const k = Math.min(step, newton.x.length - 1)
    let ymax = 0
    for (const v of newton.curve) if (v != null && Number.isFinite(v)) ymax = Math.max(ymax, Math.abs(v))
    const wide = { cx: (a + b) / 2, lw: Math.log((b - a) / 2), ly: Math.log(Math.max(1e-9, Math.min(ymax, 40)) * 1.1) }
    if (!follow || k === 0) return wide
    const x = newton.x[k]
    const prev = newton.x[k - 1]
    const half = Math.max(Math.abs(x - prev) * 1.6, 2e-11 * (1 + Math.abs(x)))
    const fx = Math.abs(newton.fx[k - 1])
    const tall = Math.max(fx * 1.3, Math.abs(newton.dfx[k - 1]) * half * 0.5, 1e-300)
    if (half >= (b - a) / 2) return wide
    return { cx: (x + prev) / 2, lw: Math.log(half), ly: Math.log(tall) }
  }, [newton, step, follow, inputs.range])

  useEffect(() => {
    if (!target || !newton || scene !== 'newton') return
    const half = Math.exp(target.lw)
    const [a, b] = inputs.range
    if (half >= (b - a) / 2) {
      local.current = null
      return
    }
    sampleChannel({ expr: inputs.f, from: target.cx - half * 2.4, to: target.cx + half * 2.4, samples: 400 })
  }, [target, newton, scene, inputs.f, inputs.range, sampleChannel])

  useFrame((_t, dt) => {
    const cv = canvas.current
    if (!cv || !size.w) return
    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    if (!live) return
    const fr: Frame = { g, w: size.w, h: size.h, k: inks }
    switch (live.scene) {
      case 'ratio':
        return drawRatio(fr, live.r, live.at, z)
      case 'straight':
        return drawStraight(fr, live.r, live.at, z)
      case 'squeeze':
        return drawSqueeze(fr, live.r, live.at, z)
      case 'chain':
        return drawChain(fr, live.r, live.at, z)
      case 'newton': {
        if (!target) return
        const c = (cam.current ??= { ...target })
        const e = 1 - Math.exp(-dt * 4)
        c.cx += (target.cx - c.cx) * e
        c.lw += (target.lw - c.lw) * e
        c.ly += (target.ly - c.ly) * e
        return drawNewton(fr, live.r, inputs.range, step, c, local.current?.segs ?? null)
      }
    }
  })

  // Discoveries, once the reader has gone all the way down.
  useEffect(() => {
    if (!live) return
    const deep = z >= 0.98
    if (live.scene === 'ratio' && deep && live.r.limit.kind === 'finite' && live.r.limit.exact?.text === 'pi') discover('zoom.pi')
    if (live.scene === 'straight' && deep && live.r.verdict === 'corner') discover('zoom.corner')
    if (live.scene === 'straight' && deep && live.r.verdict === 'smooth' && inputs.f === WIGGLE) discover('zoom.wiggle')
    if (live.scene === 'squeeze' && deep && live.r.limit && live.r.outside === 0) discover('zoom.squeeze')
    if (live.scene === 'newton' && step >= live.r.x.length - 1) {
      if (live.r.status === 'cycle') discover('zoom.cycle')
      if (live.r.status === 'converged' && live.r.x.length >= 5) discover('zoom.digits')
    }
  }, [live, z, step, inputs.f])

  const magnification = live && live.scene !== 'newton' ? live.r.scales[0] / place(live.r.scales, z).s : 1
  useShare('zoom', {
    scene: scene === 'ratio' ? null : scene,
    f: inputs.f,
    g: scene === 'ratio' || scene === 'chain' ? inputs.g : null,
    lo: scene === 'squeeze' ? inputs.lower : null,
    hi: scene === 'squeeze' ? inputs.upper : null,
    at: inputs.at,
    from: scene === 'newton' ? inputs.range[0] : null,
    to: scene === 'newton' ? inputs.range[1] : null,
    z: z > 0 ? z : null,
  })
  useGuide('zoom', scene === 'ratio' ? '_' : scene, {
    f: inputs.f,
    g: inputs.g,
    at: inputs.at,
    zoom: Math.round(magnification),
    limit: live?.scene === 'ratio' && live.r.limit.kind === 'finite' ? (live.r.limit.exact?.text ?? live.r.limit.value) : null,
    order: live?.scene === 'ratio' ? live.r.order : null,
    verdict: live?.scene === 'straight' ? live.r.verdict : null,
    status: live?.scene === 'newton' ? live.r.status : null,
  })

  const presets = PRESETS[scene]
  const same = (p: Preset) => (Object.keys(p) as (keyof Preset)[]).every((key) => key === 'label' || key === 'range' || p[key] === inputs[key as keyof Inputs])
  const bad = error ? error.message : ''
  const mag = (v: number) => {
    if (!live || live.scene === 'newton') return '×1'
    const m = live.r.scales[0] / place(live.r.scales, v).s
    return m < 1e4 ? `×${fmt(m, 3)}` : `×10${sup(Math.log10(m))}`
  }

  return (
    <div className="world zoom">
      <Tools>
        <Segmented value={scene} options={SCENES} onChange={pick} label="Scene" />
        <Sep />
        {presets.map((p) => (
          <Chip key={p.label} on={same(p)} onClick={() => choose(p)}>
            {p.label}
          </Chip>
        ))}
      </Tools>
      <Tools>
        {scene === 'newton' ? (
          <>
            <Slider key={`${inputs.f} ${inputs.at}`} name="step" value={Math.min(step, steps)} min={0} max={Math.max(1, steps)} step={1} onChange={(v) => setStep(Math.round(v))} playing={playing} onPlay={play} format={(v) => String(Math.round(v))} />
            <Chip on={follow} onClick={() => setFollow(!follow)}>Follow</Chip>
          </>
        ) : (
          <Slider name="zoom" value={z} min={0} max={1} step={0.001} onChange={(v) => { setPlaying(false); setZ(v) }} playing={playing} onPlay={play} format={mag} wide />
        )}
        <Sep />
        {scene === 'squeeze' && <Field label="below" name="lower" value={inputs.lower} onChange={(v) => edit({ lower: v })} invalid={!!bad} />}
        {scene === 'chain' ? (
          <>
            <Field label="f(u)" name="f" value={inputs.f} onChange={(v) => edit({ f: v })} invalid={!!bad} />
            <Field label="u = g(x)" name="g" value={inputs.g} onChange={(v) => edit({ g: v })} invalid={!!bad} />
          </>
        ) : (
          <Field label={scene === 'ratio' ? 'f' : 'f(x)'} name="f" value={inputs.f} onChange={(v) => edit({ f: v })} invalid={!!bad} wide={scene === 'straight' || scene === 'newton'} />
        )}
        {scene === 'ratio' && <Field label="g" name="g" value={inputs.g} onChange={(v) => edit({ g: v })} invalid={!!bad} />}
        {scene === 'squeeze' && <Field label="above" name="upper" value={inputs.upper} onChange={(v) => edit({ upper: v })} invalid={!!bad} />}
        <label className="field zoom-at">
          <span className="fx">{scene === 'newton' ? 'x₀' : 'x →'}</span>
          <input value={inputs.at} onChange={(e) => edit({ at: e.target.value })} inputMode="decimal" spellCheck={false} autoComplete="off" name="at" aria-label={scene === 'newton' ? 'Starting guess' : 'Point'} aria-invalid={!Number.isFinite(Number(inputs.at))} maxLength={24} />
        </label>
      </Tools>
      <div className="stage" ref={stageRef}>
        <canvas ref={canvas} className="plot" aria-label={`Zoom, ${SCENES.find((s) => s[0] === scene)![1]}: magnified ${fmt(magnification, 3)} times`} />
        <div className="readout">
          {error ? (
            <Problem error={error} />
          ) : (
            live &&
            (live.scene === 'ratio' ? (
              <RatioReadout r={live.r} x={x} />
            ) : live.scene === 'straight' ? (
              <StraightReadout r={live.r} />
            ) : live.scene === 'squeeze' ? (
              <SqueezeReadout r={live.r} x={x} />
            ) : live.scene === 'chain' ? (
              <ChainReadout r={live.r} x={x} />
            ) : (
              <NewtonReadout r={live.r} step={step} />
            ))
          )}
        </div>
      </div>
    </div>
  )
}

const sup = (v: number) =>
  v
    .toFixed(1)
    .replace(/\.0$/, '')
    .replace(/[-\d.]/g, (c) => ({ '-': '⁻', '.': '·' })[c as '-' | '.'] ?? '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])

