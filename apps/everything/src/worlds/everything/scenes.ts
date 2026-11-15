// What each chapter draws on the 2D layer, above the sky. Every scene is a pure function of
// its chapter's local time, so scrubbing backwards and forwards always shows the same frame.
// The only numbers drawn here that claim to be results come from the engine: the primes,
// the digits of π, the Riemann zeros and the staircase rebuilt from them.
import { css, type Inks, mix, type RGB } from '../../lib/color.ts'

export interface Data {
  /** isPrime[n] for n ≤ 250 000, from the engine's sieve. */
  isPrime: Uint8Array | null
  primes: number[]
  pi: string | null
  zeros: number[] | null
  psi: { x: number[]; exact: number[]; orders: number[]; waves: number[][] } | null
}

export interface Frame {
  g: CanvasRenderingContext2D
  w: number
  h: number
  /** Seconds since the chapter began. */
  t: number
  /** The chapter's length in seconds. */
  len: number
  /** Overall opacity: chapters fade in and out at their edges. */
  a: number
  k: Inks
  d: Data
  reduce: boolean
  /** Phone-sized: narrower type and margins. */
  small: boolean
}

/** A reading the shell shows in its corner, with the evidence behind it. */
export interface Reading {
  text: string
  kind: 'exact' | 'numerical' | 'sampled'
}

export type Scene = (f: Frame) => Reading | null

export const SERIF = '"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif'
const TAU = Math.PI * 2

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
/** Smoothstep from a to b. */
export const smooth = (a: number, b: number, x: number) => {
  const u = clamp((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}
/** Rises over [a, a + f], holds, and falls over [b − f, b]. */
export const env = (t: number, a: number, b: number, f = 1.2) => smooth(a, a + f, t) * (1 - smooth(b - f, b, t))
const lerp = (a: number, b: number, u: number) => a + (b - a) * u
/** A repeatable pseudo-random number in [0, 1) for an index and a salt. */
export const rnd = (i: number, s = 0) => {
  const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453
  return x - Math.floor(x)
}

// Mathematics set in type: runs at three levels, so 10^(10^100) and e^(iπ) read properly.
export type Run = [string, -1 | 0 | 1 | 2]
export function mathWidth(g: CanvasRenderingContext2D, runs: Run[], size: number, italic = false) {
  let w = 0
  for (const [s, l] of runs) {
    g.font = `${italic ? 'italic ' : ''}${size * (l === 0 ? 1 : l === 2 ? 0.42 : 0.6)}px ${SERIF}`
    w += g.measureText(s).width + (l !== 0 ? size * 0.04 : 0)
  }
  return w
}
export function drawMath(g: CanvasRenderingContext2D, runs: Run[], x: number, y: number, size: number, italic = false) {
  let cx = x - mathWidth(g, runs, size, italic) / 2
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  for (const [s, l] of runs) {
    const sz = size * (l === 0 ? 1 : l === 2 ? 0.42 : 0.6)
    g.font = `${italic ? 'italic ' : ''}${sz}px ${SERIF}`
    const dy = l === 1 ? -size * 0.42 : l === 2 ? -size * 0.72 : l === -1 ? size * 0.18 : 0
    g.fillText(s, cx, y + dy)
    cx += g.measureText(s).width + (l !== 0 ? size * 0.04 : 0)
  }
}

/** The empty set: a ring and the stroke through it, drawn up to `p` and `q` of the way. */
export function emptySet(g: CanvasRenderingContext2D, x: number, y: number, r: number, ink: RGB, alpha: number, p = 1, q = 1, glow = 0) {
  if (alpha <= 0.002) return
  g.save()
  g.strokeStyle = css(ink, alpha)
  g.lineWidth = Math.max(1, r * 0.06)
  g.lineCap = 'round'
  if (glow > 0) {
    g.shadowColor = css(ink, 0.8 * alpha)
    g.shadowBlur = glow
  }
  if (p > 0) {
    g.beginPath()
    g.ellipse(x, y, r * 0.8, r, 0, -Math.PI / 2, -Math.PI / 2 + TAU * p)
    g.stroke()
  }
  if (q > 0) {
    const ax = x - r * 0.78, ay = y + r * 1.08
    g.beginPath()
    g.moveTo(ax, ay)
    g.lineTo(lerp(ax, x + r * 0.78, q), lerp(ay, y - r * 1.08, q))
    g.stroke()
  }
  g.restore()
}

function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, ink: RGB, alpha: number, align: CanvasTextAlign = 'center', italic = false) {
  if (alpha <= 0.002) return
  g.font = `${italic ? 'italic ' : ''}${size}px ${SERIF}`
  g.textAlign = align
  g.textBaseline = 'middle'
  g.fillStyle = css(ink, alpha)
  g.fillText(s, x, y)
}

// ——— Nothing ———————————————————————————————————————————————————————————————————————

function dust(f: Frame, n: number, alpha: number) {
  const { g, w, h, t, k } = f
  const drift = f.reduce ? 0.2 : 1
  for (let i = 0; i < n; i++) {
    const x = (rnd(i, 1) * w + Math.sin(t * 0.05 * drift + i) * 30 * drift + t * 2 * drift * (rnd(i, 4) - 0.5)) % w
    const y = (rnd(i, 2) * h + Math.cos(t * 0.04 * drift + i * 1.3) * 24 * drift) % h
    const tw = 0.5 + 0.5 * Math.sin(t * (0.3 + rnd(i, 3)) + i)
    g.fillStyle = css(mix(k.mid, k.text, rnd(i, 5)), alpha * (0.15 + 0.45 * tw) * rnd(i, 6))
    const s = 0.6 + rnd(i, 7) * 1.4
    g.fillRect((x + w) % w, (y + h) % h, s, s)
  }
}

export const unit = (f: Frame) => Math.min(f.w, f.h)

const nothing: Scene = (f) => {
  const { g, w, h, t, k, a } = f
  dust(f, f.small ? 160 : 280, a * smooth(0, 6, t) * (1 - 0.6 * smooth(26, 34, t)))
  const r = unit(f) * 0.07
  emptySet(g, w / 2, h / 2, r, k.text, a * smooth(15, 17, t) * (1 - smooth(f.len - 1, f.len, t) * 0), smooth(15.5, 20.5, t), smooth(21, 22.4, t), 24 * smooth(21, 26, t))
  return null
}

// ——— One ———————————————————————————————————————————————————————————————————————————

/** Times at which each of the first seven numbers is built. */
export const BUILD = [6, 11, 16, 21, 26, 31, 36]

function ordinal(g: CanvasRenderingContext2D, m: number, x: number, y: number, r: number, k: Inks, alpha: number, depth: number) {
  if (r < 0.8 || alpha < 0.01) return
  if (m === 0) {
    emptySet(g, x, y, r * 0.7, k.text, alpha)
    return
  }
  g.strokeStyle = css(depth === 0 ? k.text : mix(k.cool, k.warm, (m - 1) / 6), alpha * (depth === 0 ? 0.9 : 0.75))
  g.lineWidth = Math.max(0.6, r * 0.035)
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.stroke()
  if (m === 1) {
    ordinal(g, 0, x, y, r * 0.5, k, alpha, depth + 1)
    return
  }
  const s = Math.sin(Math.PI / m)
  const rc = r * 0.86 * s / (1 + s)
  const d = r - rc * 1.12
  for (let j = 0; j < m; j++) {
    const ang = -Math.PI / 2 + (j / m) * TAU + depth * 0.4
    ordinal(g, j, x + Math.cos(ang) * d, y + Math.sin(ang) * d, rc, k, alpha, depth + 1)
  }
}

const NAMES = ['{∅}', '{∅, {∅}}', '{0, 1, 2}', '{0, 1, 2, 3}', '{0, 1, 2, 3, 4}', '{0, 1, …, 5}', '{0, 1, …, 6}']

const one: Scene = (f) => {
  const { g, w, h, t, k, a } = f
  const R = unit(f) * 0.2
  const cx = w / 2
  const cy = h * 0.4
  let n = 0
  while (n < 7 && t >= BUILD[n]) n++
  const leave = smooth(38, 46, t)
  // Before 1 exists, the empty set waits where Nothing left it.
  if (n === 0) emptySet(g, cx, h / 2, unit(f) * 0.07, k.text, a * (1 - smooth(4, 6, t)), 1, 1, 24)
  if (n > 0) {
    const p = smooth(BUILD[n - 1], BUILD[n - 1] + 2.2, t)
    const prev = n > 1 ? n - 1 : 0
    const r = R * lerp(0.92, 1, p) * (1 - 0.55 * leave)
    if (n > 1) ordinal(g, prev, cx, cy, r, k, a * (1 - p) * (1 - leave), 0)
    ordinal(g, n, cx, cy, r, k, a * p * (1 - leave * 0.85), 0)
    const label = cy + R + unit(f) * 0.075
    text(g, String(n), cx, label, unit(f) * 0.06, k.text, a * p * (1 - leave), 'center')
    text(g, NAMES[n - 1], cx, label + unit(f) * 0.055, Math.max(13, unit(f) * 0.028), k.mid, a * p * 0.8 * (1 - leave), 'center', true)
  }
  // Then counting goes on: the next numbers, faster and faster, out along a spiral.
  if (t > 37) {
    const reach = Math.min(4000, Math.floor(7 + Math.expm1((t - 37) * 0.55) * 6))
    const s = unit(f) * 0.42 / Math.sqrt(Math.max(reach, 50))
    for (let m = 8; m <= reach; m++) {
      const rr = s * Math.sqrt(m) * 1.4
      const th = m * 2.39996323
      const x = cx + Math.cos(th) * rr
      const y = cy + Math.sin(th) * rr
      if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue
      const fresh = clamp((reach - m) / 40)
      const al = a * (1 - smooth(f.len - 5, f.len, t)) * (0.25 + 0.6 * (1 - fresh))
      if (m < 120 && s > 9) text(g, String(m), x, y, Math.min(16, s * 0.9), k.text, al * 0.8)
      else {
        g.fillStyle = css(mix(k.cool, k.text, rnd(m)), al)
        g.fillRect(x - 0.8, y - 0.8, 1.6, 1.6)
      }
    }
  }
  return null
}

// ——— Primes ————————————————————————————————————————————————————————————————————————

export const primeReach = (t: number) => Math.floor(Math.exp(lerp(Math.log(2), Math.log(250000), smooth(4, 46, t) ** 1.3)))

/** How many primes are at most n, by binary search in the engine's list. */
export function primePi(primes: number[], n: number) {
  let lo = 0, hi = primes.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (primes[m] <= n) lo = m + 1
    else hi = m
  }
  return lo
}

const primes: Scene = (f) => {
  const { g, w, h, t, k, a, d } = f
  if (!d.isPrime) return null
  const N = primeReach(t)
  const R = unit(f) * 0.47
  const s = R / Math.sqrt(N)
  const cx = w / 2
  const cy = h * 0.47
  const turn = t * 0.012
  const fade = a * (1 - smooth(f.len - 4, f.len, t))
  const dot = clamp(s * 0.55, 0.9, 5)
  const warm = css(mix(k.warm, k.text, 0.25), fade)
  g.fillStyle = warm
  for (let i = 0; i < d.primes.length; i++) {
    const p = d.primes[i]
    if (p > N) break
    const r = s * Math.sqrt(p)
    const th = TAU * Math.sqrt(p) + turn
    g.fillRect(cx + Math.cos(th) * r - dot / 2, cy + Math.sin(th) * r - dot / 2, dot, dot)
  }
  if (N < 6000) {
    g.fillStyle = css(k.cool, fade * 0.35 * (1 - smooth(1500, 6000, N)))
    const cd = dot * 0.6
    for (let n = 1; n <= N; n++) {
      if (d.isPrime[n]) continue
      const r = s * Math.sqrt(n)
      const th = TAU * Math.sqrt(n) + turn
      g.fillRect(cx + Math.cos(th) * r - cd / 2, cy + Math.sin(th) * r - cd / 2, cd, cd)
    }
  }
  if (s > 11) {
    const size = Math.min(18, s * 0.42)
    for (let n = 1; n <= Math.min(N, 200); n++) {
      const r = s * Math.sqrt(n)
      const th = TAU * Math.sqrt(n) + turn
      text(g, String(n), cx + Math.cos(th) * r, cy + Math.sin(th) * r - size, size, d.isPrime[n] ? k.warm : k.cool, fade * (d.isPrime[n] ? 0.9 : 0.4) * smooth(11, 18, s))
    }
  }
  return { text: `${primePi(d.primes, N).toLocaleString('en')} primes up to ${N.toLocaleString('en')}`, kind: 'exact' }
}

// ——— Continuum ——————————————————————————————————————————————————————————————————————

/** The convergents of √2, which close in on it from both sides and never arrive. */
const CONVERGENTS: [number, number][] = [[1, 1], [3, 2], [7, 5], [17, 12], [41, 29], [99, 70], [239, 169], [577, 408], [1393, 985], [3363, 2378], [8119, 5741], [19601, 13860], [47321, 33461]]

export const lineWidthAt = (t: number) => 3.2 * Math.exp(-0.38 * Math.max(0, t - 4))

const continuum: Scene = (f) => {
  const { g, w, h, t, k, a, d, small } = f
  const out0 = a * (1 - smooth(f.len - 2, f.len, t))
  // Cantor's table takes the middle of the screen at the end, so the line steps back.
  const ca = out0 * env(t, 41, f.len, 1.5)
  const fade = out0 * (1 - 0.92 * smooth(40, 42.5, t))
  const span = lineWidthAt(t)
  const c = Math.SQRT2 - (1 - smooth(4, 14, t)) * 0.2
  const lo = c - span / 2
  const hi = c + span / 2
  const y0 = h * 0.5
  const X = (v: number) => ((v - lo) / span) * w
  g.strokeStyle = css(k.cool, fade * 0.85)
  g.lineWidth = 1.2
  g.beginPath()
  g.moveTo(0, y0)
  g.lineTo(w, y0)
  g.stroke()
  // Every fraction p/q in view, with taller marks for smaller q.
  const Q = Math.min(160000, Math.sqrt(1100 / span))
  let drawn = 0
  g.strokeStyle = css(k.mid, fade * 0.75)
  g.lineWidth = 1
  g.beginPath()
  for (let q = 1; q <= Q && drawn < 2400; q++) {
    const ht = 70 * Math.min(1, 14 / (q * q * span))
    if (ht < 1.4) break
    for (let p = Math.ceil(lo * q); p <= hi * q && drawn < 2400; p++) {
      if (q > 1 && gcd(p, q) !== 1) continue
      const x = X(p / q)
      g.moveTo(x, y0 - ht)
      g.lineTo(x, y0)
      drawn++
    }
  }
  g.stroke()
  const label = small ? 13 : 15
  for (const [p, q] of CONVERGENTS) {
    const v = p / q
    if (v < lo || v > hi) continue
    const ht = 70 * Math.min(1, 14 / (q * q * span))
    if (ht < 12) continue
    text(g, `${p}/${q}`, X(v), y0 - ht - 12, label, k.mid, fade * smooth(12, 30, ht))
  }
  if (span > 0.6) for (let n = Math.ceil(lo); n <= hi; n++) text(g, String(n), X(n), y0 + 22, label + 2, k.text, fade * 0.8)
  // √2 itself: no mark ever lands on it.
  const sx = X(Math.SQRT2)
  g.strokeStyle = css(k.warm, fade)
  g.lineWidth = 1.6
  g.shadowColor = css(k.warm, fade)
  g.shadowBlur = 12
  g.beginPath()
  g.moveTo(sx, y0 - 110)
  g.lineTo(sx, y0 + 10)
  g.stroke()
  g.shadowBlur = 0
  text(g, '√2', sx, y0 - 128, small ? 22 : 26, k.warm, fade * smooth(6, 9, t), 'center', true)
  let out: Reading | null = { text: `window ${sci(span)} wide`, kind: 'exact' }
  // The digits of π, from the engine, never repeating.
  if (d.pi) {
    const show = Math.floor(clamp((t - 27) * 9, 0, d.pi.length))
    const pa = fade * env(t, 27, 41, 1.5)
    if (pa > 0.01) {
      const size = small ? 14 : 18
      g.font = `${size}px ${SERIF}`
      const cw = g.measureText('0').width
      const per = Math.max(20, Math.floor((Math.min(w, 900) - 48) / cw))
      const top = h * 0.66
      const left = (w - per * cw) / 2
      g.textAlign = 'left'
      g.textBaseline = 'middle'
      const s = d.pi.slice(0, show)
      for (let i = 0; i < s.length; i++) {
        const age = show - i
        g.fillStyle = css(age < 3 ? k.warm : k.text, pa * (age < 3 ? 1 : 0.7))
        g.fillText(s[i], left + (i % per) * cw, top + Math.floor(i / per) * size * 1.6)
      }
      out = { text: `π to ${Math.max(0, show - 2)} decimal places`, kind: 'exact' }
    }
  }
  // Cantor's diagonal: any list of decimals misses the one built to differ from each row.
  if (ca > 0.01) {
    const rows = small ? 6 : 7
    const size = small ? 14 : 18
    g.font = `${size}px ${SERIF}`
    const cw = g.measureText('0').width * 1.25
    const left = w / 2 - (rows + 3) * cw * 0.5
    const lh = size * 1.45
    const top = Math.max(h * 0.16, h * 0.47 - ((rows + 1.6) * lh) / 2)
    const shown = Math.floor(clamp((t - 41) * 1.6, 0, rows))
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (let r = 0; r < shown; r++) {
      g.fillStyle = css(k.text, ca * 0.65)
      g.fillText('0.', left, top + r * lh)
      for (let j = 0; j < rows + 2; j++) {
        const dgt = Math.floor(rnd(r * 17 + j, 9) * 10)
        g.fillStyle = css(j === r ? k.warm : k.text, ca * (j === r ? 1 : 0.5))
        g.fillText(String(dgt), left + (j + 1.4) * cw, top + r * lh)
      }
    }
    const built = Math.floor(clamp((t - 46) * 1.4, 0, rows))
    if (built > 0) {
      const y = top + rows * lh + lh * 0.6
      g.fillStyle = css(k.warm, ca)
      g.fillText('0.', left, y)
      for (let j = 0; j < built; j++) {
        const dgt = (Math.floor(rnd(j * 17 + j, 9) * 10) + 1) % 10
        g.fillText(String(dgt), left + (j + 1.4) * cw, y)
      }
      g.fillText('…', left + (built + 1.4) * cw, y)
    }
  }
  return out
}

function gcd(a: number, b: number) {
  a = Math.abs(a)
  while (b) [a, b] = [b, a % b]
  return a
}

export function sci(v: number) {
  if (v >= 0.01) return String(Number(v.toPrecision(2)))
  const e = Math.floor(Math.log10(v))
  return `${(v / 10 ** e).toFixed(1)} × 10${sup(e)}`
}
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' }
export const sup = (n: number) => String(n).split('').map((c) => SUP[c] ?? c).join('')

// ——— Circle ————————————————————————————————————————————————————————————————————————

const circle: Scene = (f) => {
  const { g, w, h, t, k, a, small } = f
  const fade = a * (1 - smooth(f.len - 3, f.len, t))
  // The circle rises and steps back to leave room for the identity beneath it.
  const lift = smooth(36, 40, t)
  const R = unit(f) * (small ? 0.3 : 0.26) * (1 - 0.18 * lift)
  const cx = w / 2
  const cy = h * (0.44 - 0.09 * lift)
  const P = (x: number, y: number): [number, number] => [cx + x * R, cy - y * R]
  // The complex plane: a grid that appears once the second direction does.
  const ga = fade * smooth(10, 16, t)
  if (ga > 0.01) {
    g.strokeStyle = css(k.mid, ga * 0.14)
    g.lineWidth = 1
    g.beginPath()
    for (let i = -6; i <= 6; i++) {
      const [x] = P(i * 0.5, 0)
      const [, y] = P(0, i * 0.5)
      g.moveTo(x, 0)
      g.lineTo(x, h)
      g.moveTo(0, y)
      g.lineTo(w, y)
    }
    g.stroke()
    g.strokeStyle = css(k.mid, ga * 0.5)
    g.beginPath()
    g.moveTo(0, cy)
    g.lineTo(w, cy)
    g.moveTo(cx, 0)
    g.lineTo(cx, h)
    g.stroke()
    const ls = small ? 15 : 18
    text(g, '1', ...P(1.12, -0.1), ls, k.text, ga * 0.8, 'left', true)
    text(g, '−1', ...P(-1.12, -0.1), ls, k.text, ga * 0.8, 'right', true)
    text(g, 'i', ...P(0.08, 1.14), ls + 2, k.text, ga * 0.9, 'left', true)
    text(g, '−i', ...P(0.08, -1.14), ls, k.text, ga * 0.8, 'left', true)
  }
  // The line bends until it closes: arc length s lands at angle s, which is x ↦ e^{ix}.
  const b = smooth(2, 9, t)
  const rot = smooth(8.5, 12, t) * (Math.PI / 2)
  g.strokeStyle = css(k.cool, fade * 0.95)
  g.lineWidth = 1.6
  g.beginPath()
  const ext = 1 + (1 - b) * 2.2
  for (let i = 0; i <= 240; i++) {
    const s = (-Math.PI + (TAU * i) / 240) * ext
    let x: number, y: number
    if (b < 1e-4) [x, y] = [s, 0]
    else [x, y] = [Math.sin(b * s) / b, (1 - Math.cos(b * s)) / b - b]
    const X = x * Math.cos(rot) - y * Math.sin(rot)
    const Y = x * Math.sin(rot) + y * Math.cos(rot)
    const [px, py] = P(X, Y)
    if (i === 0) g.moveTo(px, py)
    else g.lineTo(px, py)
  }
  g.stroke()
  // Multiplying by i is a quarter turn: 1, then i, then −1.
  let ang = 0
  if (t > 19) ang = smooth(20, 22, t) * (Math.PI / 2) + smooth(24, 26, t) * (Math.PI / 2)
  const qa = fade * env(t, 19, 29.5, 0.8)
  if (qa > 0.01) arrow(g, cx, cy, ...P(Math.cos(ang), Math.sin(ang)), k.text, qa)
  // Euler: walk the circle for a distance θ and you are at e^{iθ}.
  const ea = fade * smooth(29, 30, t)
  if (ea > 0.01) {
    const th = smooth(30, 37, t) * Math.PI
    g.strokeStyle = css(k.warm, ea)
    g.lineWidth = 3.2
    g.shadowColor = css(k.warm, ea)
    g.shadowBlur = 16
    g.beginPath()
    g.arc(cx, cy, R, 0, -th, true)
    g.stroke()
    g.shadowBlur = 0
    arrow(g, cx, cy, ...P(Math.cos(th), Math.sin(th)), k.warm, ea)
    const [lx, ly] = P(Math.cos(th) * 1.32, Math.sin(th) * 1.32)
    text(g, `θ = ${th.toFixed(3)}`, lx, ly, small ? 14 : 17, k.warm, ea * (1 - smooth(37.5, 39, t)), 'center', true)
  }
  const qa2 = fade * smooth(38, 40, t)
  if (qa2 > 0.01) {
    g.fillStyle = css(k.text, qa2)
    const size = unit(f) * (small ? 0.1 : 0.085)
    const y = Math.min(cy + R + unit(f) * (small ? 0.22 : 0.18), h - 150 - size)
    drawMath(g, [['e', 0], ['iπ', 1], [' + 1 = 0', 0]], cx, y, size, true)
  }
  // Spirals, e^{(a + i)θ}: the circle let loose, which leads on to the next chapter.
  const sa = fade * smooth(44, 49, t)
  if (sa > 0.01) {
    for (let arm = 0; arm < 6; arm++) {
      g.strokeStyle = css(mix(k.cool, k.warm, arm / 5), sa * 0.5)
      g.lineWidth = 1.1
      g.beginPath()
      for (let i = 0; i <= 200; i++) {
        const th = i * 0.06
        const r = 0.05 * Math.exp(0.16 * th) * R
        const ph = th + (arm / 6) * TAU + t * 0.25
        const x = cx + Math.cos(ph) * r
        const y = cy + Math.sin(ph) * r
        if (i === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.stroke()
    }
  }
  return ea > 0.01 ? { text: `e^iθ, θ = ${(smooth(30, 37, t) * Math.PI).toFixed(4)}`, kind: 'exact' } : null
}

function arrow(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, ink: RGB, alpha: number) {
  g.strokeStyle = css(ink, alpha)
  g.fillStyle = css(ink, alpha)
  g.lineWidth = 1.6
  g.beginPath()
  g.moveTo(x0, y0)
  g.lineTo(x1, y1)
  g.stroke()
  const an = Math.atan2(y1 - y0, x1 - x0)
  g.beginPath()
  g.moveTo(x1, y1)
  g.lineTo(x1 - Math.cos(an - 0.4) * 11, y1 - Math.sin(an - 0.4) * 11)
  g.lineTo(x1 - Math.cos(an + 0.4) * 11, y1 - Math.sin(an + 0.4) * 11)
  g.fill()
  g.beginPath()
  g.arc(x1, y1, 3, 0, TAU)
  g.fill()
}

// ——— Detail ————————————————————————————————————————————————————————————————————————

/** Where the zoom dives: deep in the valley between the main cardioid and the first bulb. */
export const TARGET: [number, number] = [-0.743643887037158704752191506114774, 0.131825904205311970493132056385139]
const START: [number, number] = [-0.6, 0]
const SCALE0 = 1.35
/** Magnification at chapter time t: exponential from t = 6, held at 10¹¹. */
export const magnification = (t: number) => Math.min(1e11, Math.exp(0.39 * Math.max(0, t - 6)))

export function mandelView(t: number) {
  const m = magnification(t)
  const scale = SCALE0 / m
  const u = 1 / m
  return {
    scale,
    offset: [(START[0] - TARGET[0]) * u, (START[1] - TARGET[1]) * u] as [number, number],
    angle: 0.035 * t,
    // Escape counts near the target climb past a thousand by 10⁸; measured, then rounded up.
    iterations: Math.min(4000, 260 * Math.pow(1.4, Math.log10(m))),
    m,
  }
}

const detail: Scene = (f) => {
  const { g, t, k, a, small } = f
  const fa = a * env(t, 6, 22, 1.5)
  if (fa > 0.01) {
    g.fillStyle = css(k.text, fa)
    drawMath(g, [['z ↦ z', 0], ['2', 1], [' + c', 0]], f.w / 2, Math.max(f.h * 0.16, 96), small ? 26 : 34, true)
  }
  const m = magnification(t)
  return { text: m < 10 ? 'the whole set' : `magnified 10${sup(Math.floor(Math.log10(m)))} times`, kind: 'sampled' }
}

// ——— Scale ——————————————————————————————————————————————————————————————————————————

export interface Rung {
  at: number
  runs: Run[]
  name: string
  infinite?: boolean
}

export const RUNGS: Rung[] = [
  { at: 5, runs: [['1', 0]], name: 'one' },
  { at: 8, runs: [['10', 0]], name: 'ten' },
  { at: 10.6, runs: [['10', 0], ['3', 1]], name: 'a thousand' },
  { at: 13.2, runs: [['10', 0], ['6', 1]], name: 'a million' },
  { at: 15.8, runs: [['10', 0], ['12', 1]], name: 'a trillion' },
  { at: 18.6, runs: [['10', 0], ['100', 1]], name: 'a googol' },
  { at: 21.6, runs: [['10', 0], ['10', 1], ['100', 2]], name: 'a googolplex' },
  { at: 24.6, runs: [['10↑↑100', 0]], name: 'a tower of a hundred tens' },
  { at: 27.6, runs: [['3↑↑↑3', 0]], name: 'a tower of threes 7.6 trillion high' },
  { at: 30.6, runs: [['g₁ = 3↑↑↑↑3', 0]], name: 'the first step towards Graham’s number' },
  { at: 33.6, runs: [['g₆₄', 0]], name: 'Graham’s number' },
  { at: 37, runs: [['TREE(3)', 0]], name: 'beside it, Graham’s number is nothing' },
  { at: 46, runs: [['ω', 0]], name: 'after every counting number', infinite: true },
  { at: 49, runs: [['ω + 1', 0]], name: 'and one more', infinite: true },
  { at: 51.5, runs: [['ω · 2', 0]], name: '', infinite: true },
  { at: 53.8, runs: [['ω', 0], ['2', 1]], name: '', infinite: true },
  { at: 56, runs: [['ω', 0], ['ω', 1]], name: '', infinite: true },
  { at: 58.4, runs: [['ε₀', 0]], name: 'ω to the ω to the ω, for ever', infinite: true },
  { at: 61.4, runs: [['ℵ₀', 0]], name: 'how many counting numbers there are', infinite: true },
  { at: 64.8, runs: [['2', 0], ['ℵ₀', 1]], name: 'how many points there are on a line', infinite: true },
]

const LIFE = 6.5

const scale: Scene = (f) => {
  const { g, w, h, t, k, a, small } = f
  const base = unit(f) * (small ? 0.12 : 0.1)
  for (let i = 0; i < RUNGS.length; i++) {
    const r = RUNGS[i]
    const age = t - r.at
    if (age < 0 || age > LIFE) continue
    // Each rung comes up out of the distance, passes, and goes on behind you.
    const z = Math.exp((age - LIFE * 0.45) * 0.62)
    const alpha = a * smooth(0, 1.3, age) * (1 - smooth(LIFE * 0.62, LIFE, age))
    const drift = (age - LIFE * 0.45) * 0.08
    const x = w / 2 + Math.cos(i * 2.4) * w * drift
    const y = h * 0.46 + Math.sin(i * 2.4) * h * drift * 0.6
    g.fillStyle = css(r.infinite ? mix(k.warm, k.text, 0.3) : k.text, alpha)
    g.shadowColor = css(r.infinite ? k.warm : k.cool, alpha * 0.8)
    g.shadowBlur = 18 * z
    drawMath(g, r.runs, x, y, base * z, r.infinite)
    g.shadowBlur = 0
    if (r.name) text(g, r.name, x, y + base * z * 0.55, Math.max(12, base * z * 0.2), k.mid, alpha * 0.85 * (1 - smooth(1.1, 1.8, z)), 'center', true)
  }
  const end = a * smooth(68, 71, t) * (1 - smooth(f.len - 2, f.len, t))
  if (end > 0.01) {
    g.fillStyle = css(k.text, end * 0.9)
    drawMath(g, [['…', 0]], w / 2, h * 0.47, base * 0.9)
  }
  return null
}

/** The Shepard tone climbs faster as the numbers do. */
export const scaleClimb = (t: number) => 0.04 + 0.16 * smooth(30, 60, t)

// ——— Unknown ———————————————————————————————————————————————————————————————————————

/** How many zeros have risen by chapter time t. */
export const zerosShown = (t: number, total: number) => (t < 17 ? 0 : Math.min(total, Math.floor(1 + (total - 1) * clamp((t - 17) / 15) ** 2.4)))

export const ORDER_AT = (t: number, n: number) => smooth(34, 66, t) * (n - 1)

const unknown: Scene = (f) => {
  const { g, w, h, t, k, a, d, small } = f
  const fade = a * (1 - smooth(f.len - 4, f.len, t))
  if (!d.zeros || !d.psi) return null
  const zs = d.zeros
  // The critical line, Re(s) = ½: it starts in the middle and moves aside for the staircase.
  const side = smooth(30, 35, t)
  const lx = lerp(w / 2, small ? w * 0.09 : w * 0.16, side)
  const top = h * 0.12
  const bot = Math.min(h * 0.86, h - 190)
  const la = fade * smooth(5, 10, t)
  g.strokeStyle = css(k.text, la * 0.45)
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(lx, top - 20)
  g.lineTo(lx, bot + 10)
  g.stroke()
  text(g, 'Re(s) = ½', lx, bot + 28, small ? 13 : 15, k.mid, la * 0.9, 'center', true)
  const n = zerosShown(t, zs.length)
  const span = Math.max(40, (zs[Math.max(0, n - 1)] ?? 40) * 1.08)
  const Y = (gm: number) => bot - (gm / span) * (bot - top)
  for (let i = 0; i < n; i++) {
    const y = Y(zs[i])
    const fresh = 1 - clamp((n - i) / 6)
    g.fillStyle = css(mix(k.warm, k.text, fresh * 0.6), fade)
    g.shadowColor = css(k.warm, fade)
    g.shadowBlur = 10 + fresh * 14
    g.beginPath()
    g.arc(lx, y, (small ? 2.2 : 2.8) * (1 + fresh * 0.8) * (n > 60 ? 0.7 : 1), 0, TAU)
    g.fill()
  }
  g.shadowBlur = 0
  if (n > 0 && n <= 12) {
    for (let i = 0; i < Math.min(n, 5); i++) text(g, `½ + ${zs[i].toFixed(4)}i`, lx + 14, Y(zs[i]), small ? 12 : 14, k.text, fade * 0.75 * (1 - side), 'left', true)
  }
  // The staircase ψ(x), and the explicit formula built from more and more zeros.
  const pa = fade * smooth(32, 36, t)
  let out: Reading | null = n > 0 ? { text: `${n} zeros of ζ`, kind: 'numerical' } : null
  if (pa > 0.01) {
    const { x, exact, waves, orders } = d.psi
    const x0 = small ? w * 0.2 : w * 0.28
    const x1 = w * (small ? 0.95 : 0.9)
    const y0 = h * 0.2
    const y1 = Math.min(h * 0.78, h - 200)
    const xmax = x[x.length - 1]
    const ymax = Math.max(...exact) * 1.08
    const PX = (v: number) => x0 + ((v - 0) / xmax) * (x1 - x0)
    const PY = (v: number) => y1 - (v / ymax) * (y1 - y0)
    g.strokeStyle = css(k.mid, pa * 0.35)
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(x0, y0)
    g.lineTo(x0, y1)
    g.lineTo(x1, y1)
    g.stroke()
    // Prime powers, where the true staircase steps.
    g.fillStyle = css(k.cool, pa * 0.7)
    for (let p = 2; p <= xmax; p++) if (d.isPrime?.[p]) g.fillRect(PX(p) - 0.5, y1 + 4, 1, 6)
    g.strokeStyle = css(k.text, pa * 0.4)
    g.lineWidth = 1.2
    g.beginPath()
    for (let i = 0; i < x.length; i++) {
      const X = PX(x[i])
      if (i === 0) g.moveTo(X, PY(exact[i]))
      else {
        g.lineTo(X, PY(exact[i - 1]))
        g.lineTo(X, PY(exact[i]))
      }
    }
    g.stroke()
    const o = ORDER_AT(t, orders.length)
    const i0 = Math.floor(o)
    const i1 = Math.min(orders.length - 1, i0 + 1)
    const u = smooth(0, 1, o - i0)
    g.strokeStyle = css(k.warm, pa)
    g.lineWidth = 1.8
    g.shadowColor = css(k.warm, pa * 0.8)
    g.shadowBlur = 10
    g.beginPath()
    for (let i = 0; i < x.length; i++) {
      const v = lerp(waves[i0][i], waves[i1][i], u)
      const X = PX(x[i])
      const Yv = PY(clamp(v, -ymax * 0.1, ymax * 1.1))
      if (i === 0) g.moveTo(X, Yv)
      else g.lineTo(X, Yv)
    }
    g.stroke()
    g.shadowBlur = 0
    text(g, 'ψ(x)', x0 + 10, y0 - 6, small ? 15 : 18, k.text, pa * 0.8, 'left', true)
    const shown = orders[u < 0.5 ? i0 : i1]
    text(g, shown === 0 ? 'no zeros' : `${shown} zero${shown === 1 ? '' : 's'}`, x1, y0 - 6, small ? 15 : 18, k.warm, pa, 'right', true)
    out = { text: `ψ(x) from ${shown} zero${shown === 1 ? '' : 's'}`, kind: 'numerical' }
  }
  return out
}

// ——— Return ————————————————————————————————————————————————————————————————————————

const ret: Scene = (f) => {
  const { g, w, h, t, k, a } = f
  const R = unit(f) * 0.07
  const n = f.small ? 240 : 420
  const gather = smooth(1, 16, t)
  for (let i = 0; i < n; i++) {
    const sx = rnd(i, 11) * w
    const sy = rnd(i, 12) * h
    const an = rnd(i, 13) * TAU
    const tx = w / 2 + Math.cos(an) * R * 0.8
    const ty = h / 2 + Math.sin(an) * R
    const u = gather ** (0.6 + rnd(i, 14))
    const x = lerp(sx, tx, u)
    const y = lerp(sy, ty, u)
    g.fillStyle = css(mix(k.cool, k.warm, rnd(i, 15)), a * (0.35 + 0.5 * rnd(i, 16)) * (1 - smooth(16, 20, t)))
    g.fillRect(x, y, 1.6, 1.6)
  }
  emptySet(g, w / 2, h / 2, R, k.text, a * smooth(15, 18, t), 1, smooth(18, 20, t), 30)
  return null
}

export const SCENES = { nothing, one, primes, continuum, circle, detail, scale, unknown, return: ret }
