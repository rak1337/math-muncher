// The second half of the seventeen: from Fourier to Black and Scholes, and a pointer to
// the Navier–Stokes engine, which lives in its own project.
import type { IterateResult } from '@omd/math-core'
import { ask } from '../../lib/engine.ts'
import { along, css, mix, type RGB } from '../../lib/color.ts'
import { arrow, axes, type Box, type Ctx, dot, type Fact, ease, frame, gauss, glow, keep, lerp, line, type P, poly, rng, type Scene, sci, smooth, TAU, text } from './kit.ts'
import { ml } from './scenes-a.ts'

const { mi, mn, mo, sup, sub, frac, row } = ml
const lg = Math.log10
const side = (key: string, label: string, def: number, min: number, max: number, step: number, unit = '') => ({ key, label, min, max, step, def, show: (v: number) => `${Number(v.toFixed(3))}${unit}` })
const tenTo = (key: string, label: string, def: number, min: number, max: number, unit: string) => ({ key, label, min, max, step: 0.01, def, show: (v: number) => `${sci(10 ** v, 3)} ${unit}` })

// ---------------------------------------------------------------- Fourier

interface Tone {
  base: number
  /** [harmonic number or frequency ratio, amplitude] for the first n partials. */
  parts: (n: number) => [number, number][]
}
const TONES: Record<string, Tone> = {
  square: { base: 110, parts: (n) => Array.from({ length: n }, (_, i) => [2 * i + 1, 4 / (Math.PI * (2 * i + 1))] as [number, number]) },
  saw: { base: 110, parts: (n) => Array.from({ length: n }, (_, i) => [i + 1, ((i % 2 ? -2 : 2) / (Math.PI * (i + 1)))] as [number, number]) },
  chord: { base: 261.63, parts: (n) => ([[1, 0.6], [329.63 / 261.63, 0.5], [392 / 261.63, 0.45], [2, 0.25], [2 * (329.63 / 261.63), 0.18], [3, 0.12]] as [number, number][]).slice(0, Math.max(1, Math.min(6, n))) },
}

function fourier(c: Ctx) {
  const { g, box, k, p, t, m, still } = c
  const T = TONES[m] ?? TONES.square
  const parts = T.parts(Math.round(p.n))
  const portrait = box.h > box.w
  const spec: Box = { x: box.x + 10, y: box.y + box.h * 0.74, w: box.w - 20, h: box.h * 0.24 }
  const top = box.y + 8, bottom = spec.y - 24
  const cy = (top + bottom) / 2
  const A = (bottom - top) / 2 / 1.25
  const R0 = Math.min(A, portrait ? box.w * 0.2 : box.w * 0.14)
  const ex = box.x + R0 * 1.25 + 6
  const w = still ? 0.6 : t * 0.9
  // The epicycles: each partial is a circle turning at its own rate, stacked tip to tail.
  const total = parts.reduce((s, [, a]) => s + Math.abs(a), 0)
  const scale = R0 / Math.max(total, 1.27)
  let x = ex, y = cy
  parts.forEach(([h, a], i) => {
    const r = Math.abs(a) * scale
    g.strokeStyle = css(along(k, i / Math.max(1, parts.length - 1)), 0.35)
    g.lineWidth = 1
    g.beginPath()
    g.arc(x, y, r, 0, TAU)
    g.stroke()
    const ang = h * w * (m === 'chord' ? 1 : 1) + (a < 0 ? Math.PI : 0)
    const nx = x + Math.cos(ang) * r, ny = y - Math.sin(ang) * r
    line(g, [[x, y], [nx, ny]], css(k.text, 0.6), 1.2)
    x = nx
    y = ny
  })
  glow(g, x, y, 12, k.warm, 0.7)
  // The sum as it would be heard, scrolling out to the right.
  const x0 = ex + R0 * 1.3, x1 = box.x + box.w - 8
  const sum = (s: number) => parts.reduce((v, [h, a]) => v + a * Math.sin(h * s), 0)
  const span = TAU * (m === 'chord' ? 2 : 2.2)
  if (parts.length > 1) {
    for (const [h, a] of parts.slice(0, 6)) {
      const pts: [number, number][] = []
      for (let i = 0; i <= 160; i++) {
        const u = i / 160
        pts.push([lerp(x0, x1, u), cy - a * Math.sin(h * (w - u * span)) * scale])
      }
      line(g, pts, css(k.mid, 0.18), 1)
    }
  }
  const pts: [number, number][] = []
  for (let i = 0; i <= 600; i++) {
    const u = i / 600
    pts.push([lerp(x0, x1, u), cy - sum(w - u * span) * scale])
  }
  line(g, pts, css(k.warm), 2.2)
  line(g, [[x, y], [x0, y]], css(k.warm, 0.35), 1, [2, 4])
  // The spectrum: what a tuner or an equaliser shows.
  const fmax = m === 'chord' ? 3.4 : 80
  const { X, Y } = frame(spec, 0, fmax, 0, 1.35)
  axes(g, spec, k, m === 'chord' ? '' : 'harmonic', '')
  for (const [h, a] of parts) {
    const xx = X(h)
    const bw = Math.max(2, Math.min(10, (spec.w / fmax) * (m === 'chord' ? 0.12 : 0.6)))
    g.fillStyle = css(k.cool, 0.85)
    g.fillRect(xx - bw / 2, Y(Math.abs(a)), bw, Y(0) - Y(Math.abs(a)))
  }
  if (m === 'chord')
    (['C', 'E', 'G'] as const).forEach((nm, i) => {
      const h = parts[i]?.[0]
      if (h) text(g, nm, X(h), Y(0) + 6, css(k.text, 0.7), 13, 'center', 'top', 500)
    })
}

const fourier_: Scene = {
  id: 'fourier',
  name: 'The Fourier transform',
  who: 'Joseph Fourier',
  year: 1822,
  eq: row(mi('f̂'), mo('('), mi('ω'), mo(')'), mo('='), `<msubsup><mo>∫</mo><mrow><mo>−</mo><mi>∞</mi></mrow><mi>∞</mi></msubsup>`, mi('f'), mo('('), mi('x'), mo(')'), sup(mi('e'), row(mo('−'), mn('2'), mi('π'), mi('i'), mi('x'), mi('ω'))), mi('d'), mi('x')),
  media: [
    { id: 'square', label: 'Square wave', params: [{ key: 'n', label: 'harmonics', min: 1, max: 40, step: 1, def: 5 }] },
    { id: 'saw', label: 'Violin', params: [{ key: 'n', label: 'harmonics', min: 1, max: 40, step: 1, def: 8 }] },
    { id: 'chord', label: 'Piano chord', params: [{ key: 'n', label: 'partials', min: 1, max: 6, step: 1, def: 3 }] },
  ],
  sound: (p, m) => {
    const T = TONES[m] ?? TONES.square
    return T.parts(Math.round(p.n)).filter(([h]) => h * T.base < 8000).map(([h, a]) => [h * T.base, Math.abs(a)])
  },
  facts: (p, m) => {
    const n = Math.round(p.n)
    if (m === 'chord')
      return [
        { label: 'notes', value: 'C₄ 261.63, E₄ 329.63, G₄ 392.00 Hz', swatch: 'cool' },
        { label: 'E ÷ C', expr: 'a/b', env: { a: 329.63, b: 261.63 }, digits: 4, swatch: 'mid' },
        { label: 'G ÷ C', expr: 'a/b', env: { a: 392, b: 261.63 }, digits: 4, swatch: 'mid' },
      ]
    const top = m === 'square' ? 2 * n - 1 : n
    return [
      { label: 'fundamental', value: '110 Hz', swatch: 'cool' },
      { label: 'highest partial', expr: '110*k', env: { k: top }, unit: 'Hz', swatch: 'warm' },
      { label: m === 'square' ? 'amplitude kᵗʰ' : 'amplitude kᵗʰ', expr: m === 'square' ? '4/(pi*k)' : '2/(pi*k)', env: { k: top }, digits: 4, swatch: 'warm' },
    ]
  },
  draw: fourier,
}

// ---------------------------------------------------------------- Maxwell

/** Approximate colour of light of a wavelength in nanometres. */
function spectral(nm: number): RGB {
  let r = 0, g = 0, b = 0
  if (nm < 440) [r, g, b] = [(440 - nm) / 60, 0, 1]
  else if (nm < 490) [r, g, b] = [0, (nm - 440) / 50, 1]
  else if (nm < 510) [r, g, b] = [0, 1, (510 - nm) / 20]
  else if (nm < 580) [r, g, b] = [(nm - 510) / 70, 1, 0]
  else if (nm < 645) [r, g, b] = [1, (645 - nm) / 65, 0]
  else [r, g, b] = [1, 0, 0]
  const f = nm < 420 ? 0.3 + (0.7 * (nm - 380)) / 40 : nm > 700 ? 0.3 + (0.7 * (780 - nm)) / 80 : 1
  return [255 * Math.max(0, r * f), 255 * Math.max(0, g * f), 255 * Math.max(0, b * f)]
}

const BANDS: [number, number, string][] = [
  [3, 9, 'radio'],
  [9, 11.5, 'microwave'],
  [11.5, 14.6, 'infrared'],
  [14.6, 14.9, 'light'],
  [14.9, 16.5, 'ultraviolet'],
  [16.5, 19, 'X-ray'],
  [19, 21, 'gamma'],
]

function maxwell(c: Ctx) {
  const { g, box, k, p, t, m, still } = c
  const f = 10 ** p.f
  const nm = 299792458 / f * 1e9
  const visible = nm >= 380 && nm <= 780
  const Ecol: RGB = visible ? spectral(nm) : k.warm
  const portrait = box.h > box.w
  const bar: Box = { x: box.x + 10, y: box.y + box.h - 40, w: box.w - 20, h: 14 }
  const ox = box.x + (portrait ? 20 : 50), oy = box.y + (box.h - 60) * 0.5
  const len = box.w - (portrait ? 40 : 100)
  const A = Math.min((box.h - 60) * 0.32, 120)
  // Depth runs up and to the right, so the magnetic wave reads as across the electric one.
  const dx = 0.55, dy = -0.38
  const ph = still ? 0 : t * 3
  const waves = 3.2
  line(g, [[ox, oy], [ox + len, oy]], css(k.text, 0.35), 1)
  const E: [number, number][] = [], B: [number, number][] = []
  for (let i = 0; i <= 300; i++) {
    const u = i / 300
    const s = Math.sin(u * waves * TAU - ph)
    const x = ox + u * len
    E.push([x, oy - s * A])
    B.push([x + s * A * dx * 0.8, oy + s * A * dy * 0.8 * -1 * -1])
    if (i % 6 === 0) {
      line(g, [[x, oy], [x, oy - s * A]], css(Ecol, 0.25), 1)
      line(g, [[x, oy], [x + s * A * dx * 0.8, oy + s * A * dy * 0.8]], css(k.cool, 0.2), 1)
    }
  }
  line(g, B, css(k.cool, 0.9), 2)
  line(g, E, css(Ecol), 2.4)
  arrow(g, ox + len - 30, oy, ox + len + 6, oy, css(k.text, 0.6), 1.5)
  text(g, 'E', ox + 8, oy - A - 8, css(Ecol), 16, 'left', 'bottom', 600, true)
  text(g, 'B', ox + A * dx * 0.8 + 10, oy + A * dy * 0.8, css(k.cool), 16, 'left', 'middle', 600, true)
  text(g, `λ = ${nm >= 1e9 ? `${sci(nm / 1e9, 3)} m` : nm >= 1e6 ? `${sci(nm / 1e6, 3)} mm` : nm >= 1e3 ? `${sci(nm / 1e3, 3)} μm` : `${sci(nm, 3)} nm`}`, ox + len, oy + A + 14, css(k.text, 0.75), 14, 'right', 'top')
  // The whole spectrum, one equation for all of it.
  const X = (e: number) => bar.x + ((e - 3) / 18) * bar.w
  for (const [a, b, name] of BANDS) {
    const vis = name === 'light'
    if (vis) {
      const grad = g.createLinearGradient(X(a), 0, X(b), 0)
      for (let i = 0; i <= 6; i++) grad.addColorStop(i / 6, css(spectral(780 - (i / 6) * 400)))
      g.fillStyle = grad
    } else g.fillStyle = css(mix(k.cool, k.warm, (a - 3) / 18), 0.35)
    g.fillRect(X(a), bar.y, X(b) - X(a) - 1, bar.h)
    if (!portrait || ['radio', 'light', 'X-ray'].includes(name)) text(g, name, (X(a) + X(b)) / 2, bar.y + bar.h + 4, css(k.text, 0.6), 12, 'center', 'top')
  }
  const mx = X(p.f)
  poly(g, [[mx, bar.y - 2], [mx - 6, bar.y - 12], [mx + 6, bar.y - 12]], css(k.text))
  void m
}

const MAXWELL_ENV = { c: 299792458, h: 6.62607015e-34, q: 1.602176634e-19 }
const maxwell_: Scene = {
  id: 'maxwell',
  name: 'Maxwell’s equations',
  who: 'James Clerk Maxwell',
  year: 1865,
  eq: `<mtable columnalign="left"><mtr><mtd>${row(mo('∇'), mo('·'), mi('E'), mo('='), mn('0'))}</mtd><mtd>${row(mo('∇'), mo('×'), mi('E'), mo('='), mo('−'), frac(mo('∂') + mi('B'), mo('∂') + mi('t')))}</mtd></mtr><mtr><mtd>${row(mo('∇'), mo('·'), mi('B'), mo('='), mn('0'))}</mtd><mtd>${row(mo('∇'), mo('×'), mi('B'), mo('='), frac(mn('1'), sup(mi('c'), mn('2'))), frac(mo('∂') + mi('E'), mo('∂') + mi('t')))}</mtd></mtr></mtable>`,
  media: [
    { id: 'radio', label: 'FM radio', params: [tenTo('f', 'frequency', 8, 7.5, 8.5, 'Hz')] },
    { id: 'oven', label: 'Microwave oven', params: [tenTo('f', 'frequency', Math.log10(2.45e9), 9, 10.5, 'Hz')] },
    { id: 'light', label: 'Light', params: [tenTo('f', 'frequency', Math.log10(5.45e14), 14.58, 14.88, 'Hz')] },
    { id: 'xray', label: 'X-ray', params: [tenTo('f', 'frequency', 18.5, 16.5, 19, 'Hz')] },
  ],
  facts: (p) => {
    const env = { ...MAXWELL_ENV, f: 10 ** p.f }
    return [
      { label: 'wavelength', expr: 'c/f', env, unit: 'm', digits: 4, swatch: 'warm' },
      { label: 'photon energy', expr: 'h*f/q', env, unit: 'eV', digits: 3, swatch: 'cool' },
      { label: 'c = 1/√(μ₀ε₀)', expr: '1/sqrt(u*v)', env: { u: 1.25663706212e-6, v: 8.8541878128e-12 }, unit: 'm/s', digits: 9, swatch: 'mid' },
    ]
  },
  draw: maxwell,
}

// ---------------------------------------------------------------- Thermodynamics

interface Gas {
  x: Float32Array
  y: Float32Array
  vx: Float32Array
  vy: Float32Array
  n: number
}

function gas(n: number, m: string): Gas {
  const r = rng(n * 7 + m.length)
  const s: Gas = { x: new Float32Array(n), y: new Float32Array(n), vx: new Float32Array(n), vy: new Float32Array(n), n }
  for (let i = 0; i < n; i++) {
    if (m === 'ink') {
      const a = r() * TAU, d = Math.sqrt(r()) * 0.05
      s.x[i] = 0.5 + Math.cos(a) * d
      s.y[i] = 0.25 + Math.sin(a) * d
    } else {
      s.x[i] = m === 'heat' ? r() : r() * 0.5
      s.y[i] = r()
    }
    const hot = m === 'heat' ? s.x[i] < 0.5 : true
    const sp = (hot ? 0.45 : 0.12) * Math.sqrt(-2 * Math.log(Math.max(1e-9, r())))
    const a = r() * TAU
    s.vx[i] = Math.cos(a) * sp
    s.vy[i] = Math.sin(a) * sp
  }
  return s
}

function thermo(c: Ctx) {
  const { g, box, k, p, m, mem, dt, still } = c
  const n = Math.round(p.n)
  let S = keep(mem, 'gas', () => gas(n, m))
  if (S.n !== n) {
    mem.gas = S = gas(n, m)
    mem.hist = []
  }
  const r = keep(mem, 'r', () => rng(99))
  const portrait = box.h > box.w
  const side_ = Math.min(box.w * (portrait ? 0.94 : 0.62), box.h * (portrait ? 0.62 : 0.94))
  const bx = box.x + (portrait ? (box.w - side_) / 2 : 10), by = box.y + (portrait ? 0 : (box.h - side_) / 2)
  const W = side_, H = side_ * (m === 'ink' ? 1 : 0.8)
  const h = still ? 0 : dt
  // Heat flows only through collisions; a pair swapping velocities is enough to share energy.
  for (let i = 0; i < S.n; i++) {
    if (m === 'ink') {
      S.x[i] += gauss(r) * Math.sqrt(h) * 0.03
      S.y[i] += gauss(r) * Math.sqrt(h) * 0.03
    } else {
      S.x[i] += S.vx[i] * h
      S.y[i] += S.vy[i] * h
    }
    if (S.x[i] < 0) { S.x[i] = -S.x[i]; S.vx[i] = Math.abs(S.vx[i]) }
    if (S.x[i] > 1) { S.x[i] = 2 - S.x[i]; S.vx[i] = -Math.abs(S.vx[i]) }
    if (S.y[i] < 0) { S.y[i] = -S.y[i]; S.vy[i] = Math.abs(S.vy[i]) }
    if (S.y[i] > 1) { S.y[i] = 2 - S.y[i]; S.vy[i] = -Math.abs(S.vy[i]) }
  }
  if (m === 'heat' && h > 0)
    for (let q = 0; q < S.n / 10; q++) {
      const i = Math.floor(r() * S.n), j = Math.floor(r() * S.n)
      if (Math.abs(S.x[i] - S.x[j]) < 0.04 && Math.abs(S.y[i] - S.y[j]) < 0.04) {
        const ax = S.vx[i], ay = S.vy[i]
        S.vx[i] = S.vx[j]
        S.vy[i] = S.vy[j]
        S.vx[j] = ax
        S.vy[j] = ay
      }
    }
  g.fillStyle = css(m === 'ink' ? k.cool : k.text, m === 'ink' ? 0.08 : 0.04)
  g.fillRect(bx, by, W, H)
  g.strokeStyle = css(k.text, 0.5)
  g.lineWidth = 1.5
  g.strokeRect(bx, by, W, H)
  line(g, [[bx + W / 2, by], [bx + W / 2, by + H]], css(k.mid, 0.25), 1, [4, 6])
  let left = 0, keL = 0, keR = 0, nL = 0
  const rad = Math.max(1.2, Math.min(3, 90 / Math.sqrt(S.n)))
  for (let i = 0; i < S.n; i++) {
    const v2 = S.vx[i] ** 2 + S.vy[i] ** 2
    if (S.x[i] < 0.5) {
      left++
      keL += v2
      nL++
    } else keR += v2
    const col = m === 'heat' ? along(k, Math.min(1, Math.sqrt(v2) / 0.6)) : m === 'ink' ? k.cool : k.warm
    dot(g, bx + S.x[i] * W, by + S.y[i] * H, rad, css(col, m === 'ink' ? 0.55 : 0.85))
  }
  const share = left / S.n
  const ent = share <= 0 || share >= 1 ? 0 : -(share * Math.log(share) + (1 - share) * Math.log(1 - share)) / Math.LN2
  const hist = keep<number[]>(mem, 'hist', () => [])
  const tL = nL ? keL / nL : 0, tR = S.n - nL ? keR / (S.n - nL) : 0
  if (!still && h > 0) {
    hist.push(m === 'heat' ? Math.abs(tL - tR) / 0.2 : ent)
    if (hist.length > 900) hist.shift()
  }
  mem.share = share
  mem.ent = ent
  mem.tL = tL
  mem.tR = tR
  // The arrow of time: the running record of how mixed the box is.
  const gb: Box = portrait ? { x: box.x + 30, y: by + H + 26, w: box.w - 50, h: Math.max(40, box.y + box.h - (by + H + 40)) } : { x: bx + W + 40, y: box.y + box.h * 0.2, w: box.x + box.w - bx - W - 50, h: box.h * 0.6 }
  if (gb.w > 60 && gb.h > 30) {
    const { X, Y } = frame(gb, 0, 900, 0, m === 'heat' ? 1.2 : 1.05)
    axes(g, gb, k, 'time', m === 'heat' ? 'temperature gap' : 'entropy')
    if (m !== 'heat') line(g, [[X(0), Y(1)], [X(900), Y(1)]], css(k.warm, 0.4), 1, [4, 4])
    line(g, hist.map((v, i) => [X(i), Y(Math.min(1.2, v))] as [number, number]), css(m === 'heat' ? k.warm : k.cool), 2)
  }
}

const KB = 1.380649e-23
const thermo_: Scene = {
  id: 'thermo',
  name: 'The second law of thermodynamics',
  who: 'Ludwig Boltzmann',
  year: 1874,
  eq: row(mi('d'), mi('S'), mo('≥'), mn('0')),
  again: true,
  media: [
    { id: 'gas', label: 'Gas', params: [{ key: 'n', label: 'molecules', min: 20, max: 1500, step: 10, def: 400 }] },
    { id: 'ink', label: 'Ink drop', params: [{ key: 'n', label: 'dye specks', min: 100, max: 3000, step: 50, def: 1200 }] },
    { id: 'heat', label: 'Hot and cold', params: [{ key: 'n', label: 'molecules', min: 100, max: 1500, step: 10, def: 600 }] },
  ],
  facts: (p, m): Fact[] => {
    const n = Math.round(p.n)
    if (m === 'heat') return [{ label: 'energy', value: 'flows from hot to cold, never back', swatch: 'warm' }]
    return [
      { label: 'ΔS when all spread', expr: 'n*k*ln(2)', env: { n, k: KB }, unit: 'J/K', digits: 4, swatch: 'warm' },
      { label: 'chance all go back', expr: '2^(-n)', env: { n }, digits: 3, swatch: 'cool' },
    ]
  },
  live: (mem, _p, m) => {
    if (typeof mem.share !== 'number') return []
    if (m === 'heat')
      return [
        { label: 'left, right', value: `${(mem.tL as number).toFixed(3)}, ${(mem.tR as number).toFixed(3)}`, kind: 'sampled', swatch: 'warm' },
      ]
    return [
      { label: 'in the left half', value: `${((mem.share as number) * 100).toFixed(1)} %`, kind: 'sampled', swatch: 'cool' },
      { label: 'mixing entropy', value: `${(mem.ent as number).toFixed(3)} of 1 bit each`, kind: 'sampled', swatch: 'warm' },
    ]
  },
  draw: thermo,
}

// ---------------------------------------------------------------- Relativity

const C = 299792458
const LADDER: [number, string][] = [
  [1e4, 'AA battery'],
  [3.6e6, 'one kilowatt-hour'],
  [5e9, 'lightning bolt'],
  [6.3e13, 'Hiroshima'],
  [2.1e17, 'largest H-bomb'],
  [6e20, 'world, one year'],
  [3.8e26, 'Sun, one second'],
]

function relativity(c: Ctx) {
  const { g, box, k, p, t, m, still } = c
  const mass = m === 'sun' ? 4.26e9 * p.s : m === 'fission' ? (10 ** p.x / 1000) * 0.0009 : 10 ** p.x / 1000
  const E = mass * C * C
  const portrait = box.h > box.w
  const scene: Box = { x: box.x, y: box.y, w: box.w, h: box.h * 0.55 }
  const cx = scene.x + scene.w / 2, cy = scene.y + scene.h / 2
  const R = Math.min(scene.w, scene.h) * 0.28
  const cyc = still ? 0.7 : (t % 5) / 5
  if (m === 'sun') {
    glow(g, cx, cy, R * 2.4, k.warm, 0.35)
    dot(g, cx, cy, R, css(k.warm))
    const r = rng(5)
    for (let i = 0; i < 80; i++) {
      const a = r() * TAU, sp = 0.6 + r()
      const d = R + (((t * sp * 0.4 + r()) % 1) * Math.min(scene.w, scene.h) * 0.5)
      dot(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.6, css(k.text, 0.7))
    }
  } else if (m === 'fission') {
    // A neutron hits, the nucleus splits, and the pieces weigh 0.09 % less than the whole.
    const f = ease(Math.max(0, (cyc - 0.25) / 0.4))
    const nx = lerp(scene.x + 20, cx - R, Math.min(1, cyc / 0.25))
    if (cyc < 0.25) dot(g, nx, cy, 5, css(k.cool))
    const parts = [[-1, -0.4], [1, 0.5]]
    for (const [sx, sy] of parts) dot(g, cx + sx * f * R * 1.4, cy + sy * f * R * 1.2, R * (f > 0 ? 0.72 : 1) * (f > 0 ? 1 : 1), css(k.warm, 0.85))
    if (f === 0) dot(g, cx, cy, R, css(k.warm, 0.85))
    if (f > 0) {
      glow(g, cx, cy, R * 2 * f, k.text, 0.6 * (1 - f))
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.6
        dot(g, cx + Math.cos(a) * f * R * 2.2, cy + Math.sin(a) * f * R * 2.2, 4, css(k.cool))
      }
    }
  } else {
    // A gram of mass, turned wholly into light.
    const f = smooth((cyc - 0.2) / 0.5)
    const s = R * 0.7 * (1 - f)
    g.fillStyle = css(k.mid, 0.9)
    g.fillRect(cx - s / 2, cy - s / 2, s, s)
    if (f > 0)
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU
        const d0 = R * 0.2 + f * R * 1.6
        line(g, [[cx + Math.cos(a) * d0 * 0.6, cy + Math.sin(a) * d0 * 0.6], [cx + Math.cos(a) * d0, cy + Math.sin(a) * d0]], css(k.warm, 1 - f * 0.7), 2)
      }
  }
  // The energy ladder, ten orders of magnitude to the inch.
  const ly = scene.y + scene.h + (box.h - scene.h) * 0.45
  const X = (e: number) => box.x + 20 + ((lg(e) - 3) / 24) * (box.w - 40)
  line(g, [[X(1e3), ly], [X(1e27), ly]], css(k.mid, 0.4), 2)
  LADDER.forEach(([e, name], i) => {
    dot(g, X(e), ly, 3, css(k.mid))
    if (!portrait || i % 2 === 0 || i === LADDER.length - 1) text(g, name, X(e), ly + (i % 2 ? -12 : 12), css(k.text, 0.6), 12, 'center', i % 2 ? 'bottom' : 'top')
  })
  const ex = X(Math.max(1e3, Math.min(1e27, E)))
  glow(g, ex, ly, 24, k.warm, 0.7)
  dot(g, ex, ly, 6, css(k.warm))
  text(g, `${sci(E, 3)} J`, ex, ly - 34, css(k.warm), 16, 'center', 'bottom', 600)
}

const relativity_: Scene = {
  id: 'relativity',
  name: 'Relativity',
  who: 'Albert Einstein',
  year: 1905,
  eq: row(mi('E'), mo('='), mi('m'), sup(mi('c'), mn('2'))),
  media: [
    { id: 'clip', label: 'Paperclip', params: [{ key: 'x', label: 'mass', min: -3, max: 3, step: 0.01, def: 0, show: (v) => `${sci(10 ** v, 3)} g` }] },
    { id: 'sun', label: 'The Sun', params: [side('s', 'for', 1, 1, 60, 1, ' s')] },
    { id: 'fission', label: 'Uranium', params: [{ key: 'x', label: 'uranium', min: 0, max: 6, step: 0.01, def: 3, show: (v) => `${sci(10 ** v, 3)} g` }] },
  ],
  facts: (p, m): Fact[] => {
    if (m === 'sun')
      return [
        { label: 'mass turned to light', expr: '4.26*10^9*s', env: { s: p.s }, unit: 'kg', digits: 3, swatch: 'cool' },
        { label: 'energy', expr: '4.26*10^9*s*c^2', env: { s: p.s, c: C }, unit: 'J', digits: 3, swatch: 'warm' },
        { label: 'power', expr: '4.26*10^9*c^2', env: { c: C }, unit: 'W', digits: 3, swatch: 'warm' },
      ]
    const lost = m === 'fission' ? 0.0009 : 1
    const env = { g: 10 ** p.x, c: C, f: lost }
    return [
      { label: m === 'fission' ? 'mass lost' : 'mass', expr: 'g*f', env, unit: 'g', digits: 3, swatch: 'cool' },
      { label: 'energy', expr: 'g/1000*f*c^2', env, unit: 'J', digits: 3, swatch: 'warm' },
      { label: 'Hiroshimas', expr: 'g/1000*f*c^2/(6.3*10^13)', env, digits: 3, swatch: 'mid' },
    ]
  },
  draw: relativity,
}

// ---------------------------------------------------------------- Schrödinger

const HBAR = 1.054571817e-34
const ME = 9.1093837015e-31
const QE = 1.602176634e-19
const HP = 6.62607015e-34

interface Box1 {
  /** The level the hits were drawn for. */
  n: number
  hits: number[]
  r: () => number
  last: number
}

function schrodinger(c: Ctx) {
  const { g, box, k, p, t, m, mem, dt, still } = c
  const n2 = Math.round(p.n)
  const mass = m === 'dot' ? 0.13 * ME : ME
  const L = p.L * 1e-9
  const E1 = (HP * HP) / (8 * mass * L * L)
  const nm = (HP * C) / (E1 * (n2 * n2 - 1)) * 1e9
  // The superposition beats at (E₂ − E₁)/ħ; shown slowed by a factor fixed per scene.
  const w = still ? 0 : t * 1.6
  const psi = (x: number) => {
    const a = Math.SQRT2 * Math.sin(Math.PI * x), b = Math.SQRT2 * Math.sin(n2 * Math.PI * x)
    const re = (a + b * Math.cos((n2 * n2 - 1) * w * 0.25)) / Math.SQRT2
    const im = (b * -Math.sin((n2 * n2 - 1) * w * 0.25)) / Math.SQRT2
    return [re, im]
  }
  const NB = 60
  const st = keep<Box1>(mem, 'b', () => ({ n: n2, hits: new Array(NB).fill(0), r: rng(12), last: 0 }))
  if (st.n !== n2) Object.assign(st, { n: n2, hits: new Array(NB).fill(0) })
  const gb: Box = { x: box.x + 30, y: box.y + 10, w: box.w - 60, h: box.h * 0.6 }
  const { X, Y } = frame(gb, 0, 1, -2.4, 4.2)
  // Walls.
  g.fillStyle = css(k.mid, 0.25)
  g.fillRect(gb.x - 14, gb.y, 14, gb.h)
  g.fillRect(gb.x + gb.w, gb.y, 14, gb.h)
  line(g, [[X(0), Y(0)], [X(1), Y(0)]], css(k.text, 0.25), 1)
  const dens: [number, number][] = [[X(0), Y(0)]], re: [number, number][] = []
  let peak = 0
  const prob: number[] = []
  for (let i = 0; i <= 200; i++) {
    const x = i / 200
    const [a, b] = psi(x)
    const d = a * a + b * b
    prob.push(d)
    peak = Math.max(peak, d)
    dens.push([X(x), Y(d)])
    re.push([X(x), Y(a)])
  }
  dens.push([X(1), Y(0)])
  poly(g, dens, css(k.warm, 0.3), css(k.warm), 2)
  line(g, re, css(k.cool, 0.8), 1.5)
  text(g, '|ψ|²', X(0.02), Y(peak) - 6, css(k.warm), 14, 'left', 'bottom', 500, true)
  // Detections, drawn from |ψ|² at the moment they happen.
  if (!still && dt > 0) {
    st.last += dt * 40
    while (st.last >= 1) {
      st.last -= 1
      for (let tries = 0; tries < 20; tries++) {
        const x = st.r()
        if (st.r() * peak < prob[Math.round(x * 200)]) {
          st.hits[Math.min(NB - 1, Math.floor(x * NB))]++
          break
        }
      }
    }
  }
  const hb: Box = { x: gb.x, y: gb.y + gb.h + 24, w: gb.w, h: box.y + box.h - (gb.y + gb.h + 30) }
  const top = Math.max(1, ...st.hits)
  for (let i = 0; i < NB; i++) {
    const h = (st.hits[i] / top) * hb.h
    g.fillStyle = css(k.mid, 0.6)
    g.fillRect(hb.x + (i * hb.w) / NB + 1, hb.y + hb.h - h, hb.w / NB - 2, h)
  }
  mem.count = st.hits.reduce((s, v) => s + v, 0)
  if (m === 'dot' && nm >= 380 && nm <= 780) glow(g, box.x + box.w - 30, box.y + 24, 26, spectral(nm), 0.9)
}

const schrodinger_: Scene = {
  id: 'schrodinger',
  name: 'Schrödinger’s equation',
  who: 'Erwin Schrödinger',
  year: 1927,
  eq: row(mi('i'), mi('ℏ'), frac(mo('∂') + mi('Ψ'), mo('∂') + mi('t')), mo('='), mi('Ĥ'), mi('Ψ')),
  again: true,
  media: [
    { id: 'box', label: 'Electron in a box', params: [side('L', 'width', 1, 0.3, 3, 0.01, ' nm'), { key: 'n', label: 'mixed with level', min: 2, max: 5, step: 1, def: 2 }] },
    { id: 'dot', label: 'Quantum dot', params: [side('L', 'size', 6.5, 3, 10, 0.05, ' nm'), { key: 'n', label: 'falls from level', min: 2, max: 3, step: 1, def: 2 }] },
  ],
  facts: (p, m) => {
    const env = { h: HP, m: m === 'dot' ? 0.13 * ME : ME, L: p.L * 1e-9, q: QE, c: C, n: Math.round(p.n) }
    return [
      { label: 'E₁', expr: 'h^2/(8*m*L^2)/q', env, unit: 'eV', digits: 4, swatch: 'cool' },
      { label: 'Eₙ − E₁', expr: '(n^2-1)*h^2/(8*m*L^2)/q', env, unit: 'eV', digits: 4, swatch: 'warm' },
      { label: 'light given off', expr: 'h*c/((n^2-1)*h^2/(8*m*L^2))*10^9', env, unit: 'nm', digits: 4, swatch: 'mid' },
    ]
  },
  live: (mem) => (typeof mem.count === 'number' && mem.count > 0 ? [{ label: 'detections', value: String(mem.count), kind: 'sampled' }] : []),
  draw: schrodinger,
}
void HBAR

// ---------------------------------------------------------------- Information

const ENGLISH: Record<string, number> = { e: 12.7, t: 9.06, a: 8.17, o: 7.51, i: 6.97, n: 6.75, s: 6.33, h: 6.09, r: 5.99, d: 4.25, l: 4.03, c: 2.78, u: 2.76, m: 2.41, w: 2.36, f: 2.23, g: 2.02, y: 1.97, p: 1.93, b: 1.29, v: 0.98, k: 0.77, j: 0.15, x: 0.15, q: 0.095, z: 0.074 }
const SUM = Object.values(ENGLISH).reduce((s, v) => s + v, 0)
const english = (ch: string) => (ENGLISH[ch] ?? 0.05) / SUM
export const LETTER_BITS = Object.values(ENGLISH).reduce((s, v) => s - (v / SUM) * Math.log2(v / SUM), 0)
const LINE = 'the quick brown fox jumps over the lazy dog while a zebra quietly vexes a jumping wizard'

function information(c: Ctx) {
  const { g, box, k, p, t, m, mem, still } = c
  const portrait = box.h > box.w
  if (m === 'text') {
    const shown = still ? LINE.length : Math.floor((t * 7) % (LINE.length + 14))
    const s = LINE.slice(0, Math.min(LINE.length, shown))
    const per = portrait ? 22 : 44
    const cw = Math.min(22, (box.w - 20) / per)
    const lines = Math.ceil(LINE.length / per)
    const rowH = Math.min((box.h - 10) / lines, 120)
    for (let i = 0; i < s.length; i++) {
      const ch = s[i]
      const x = box.x + 10 + (i % per) * cw, base = box.y + rowH * (Math.floor(i / per) + 1) - 24
      text(g, ch, x + cw / 2, base + 4, css(k.text), Math.min(20, cw * 1.1), 'center', 'top', 500, false)
      if (ch === ' ') continue
      const bits = -Math.log2(english(ch))
      const h = (bits / 12) * (rowH - 40)
      g.fillStyle = css(along(k, Math.min(1, (bits - 2) / 8)), 0.8)
      g.fillRect(x + 2, base - h, cw - 4, h)
    }
    mem.bits = [...s].filter((ch) => ch !== ' ').reduce((v, ch) => v - Math.log2(english(ch)), 0)
    mem.letters = [...s].filter((ch) => ch !== ' ').length
    return
  }
  const probs = m === 'dice' ? [...Array(5).fill((1 - p.w) / 5), p.w] : [p.p, 1 - p.p]
  const H = probs.reduce((s, q) => (q > 0 ? s - q * Math.log2(q) : s), 0)
  const r = keep(mem, 'r', () => rng(31))
  const hist = keep<number[]>(mem, 'h', () => [])
  const lastT = (mem.t as number | undefined) ?? 0
  if (!still && t - lastT > (m === 'dice' ? 0.35 : 0.18)) {
    mem.t = t
    let u = r(), i = 0
    while (i < probs.length - 1 && u > probs[i]) u -= probs[i++]
    hist.push(i)
    if (hist.length > 64) hist.shift()
  }
  // The stream of outcomes; rarer ones carry more bits and are drawn taller.
  const sb: Box = { x: box.x + 10, y: box.y + 10, w: box.w - 20, h: box.h * 0.34 }
  const cw = sb.w / 64
  hist.forEach((o, i) => {
    const bits = -Math.log2(probs[o])
    const h = Math.min(1, bits / 7) * sb.h
    const col = m === 'dice' ? (o === 5 ? k.warm : k.cool) : o === 0 ? k.warm : k.cool
    g.fillStyle = css(col, 0.75)
    g.fillRect(sb.x + i * cw + 1, sb.y + sb.h - h, cw - 2, h)
    if (cw > 9) text(g, m === 'dice' ? String(o + 1) : o === 0 ? 'H' : 'T', sb.x + i * cw + cw / 2, sb.y + sb.h + 4, css(k.text, 0.6), Math.min(12, cw), 'center', 'top')
  })
  // H against the odds: highest when every outcome is equally likely.
  const gb: Box = { x: box.x + 40, y: sb.y + sb.h + 36, w: box.w - 60, h: box.y + box.h - (sb.y + sb.h + 50) }
  const { X, Y } = frame(gb, 0, 1, 0, m === 'dice' ? 2.8 : 1.1)
  axes(g, gb, k, m === 'dice' ? 'chance of a six' : 'chance of heads', 'bits')
  const curve: [number, number][] = []
  for (let i = 1; i < 200; i++) {
    const q = i / 200
    const ps = m === 'dice' ? [...Array(5).fill((1 - q) / 5), q] : [q, 1 - q]
    curve.push([X(q), Y(ps.reduce((s, v) => (v > 0 ? s - v * Math.log2(v) : s), 0))])
  }
  line(g, curve, css(k.cool), 2)
  const at = m === 'dice' ? p.w : p.p
  glow(g, X(at), Y(H), 18, k.warm, 0.6)
  dot(g, X(at), Y(H), 5, css(k.warm))
}

const information_: Scene = {
  id: 'information',
  name: 'Information theory',
  who: 'Claude Shannon',
  year: 1949,
  eq: row(mi('H'), mo('='), mo('−'), `<munder><mo>∑</mo><mi>x</mi></munder>`, mi('p'), mo('('), mi('x'), mo(')'), sub(mi('log'), mn('2')), mo('&#8289;'), mi('p'), mo('('), mi('x'), mo(')')),
  media: [
    { id: 'coin', label: 'Coin', params: [side('p', 'chance of heads', 0.5, 0.01, 0.99, 0.01)] },
    { id: 'dice', label: 'Loaded die', params: [side('w', 'chance of a six', 1 / 6, 0.01, 0.99, 0.01)] },
    { id: 'text', label: 'English' },
  ],
  facts: (p, m) => {
    if (m === 'text')
      return [
        { label: 'per letter', value: `${LETTER_BITS.toFixed(3)} bits`, kind: 'numerical', swatch: 'warm' },
        { label: 'if letters were even', expr: 'ln(26)/ln(2)', unit: 'bits', digits: 4, swatch: 'cool' },
      ]
    if (m === 'dice')
      return [
        { label: 'H', expr: '-(w*ln(w)+(1-w)*ln((1-w)/5))/ln(2)', env: { w: p.w }, unit: 'bits a roll', digits: 4, swatch: 'warm' },
        { label: 'fair die', expr: 'ln(6)/ln(2)', unit: 'bits', digits: 4, swatch: 'cool' },
      ]
    return [
      { label: 'H', expr: '-(p*ln(p)+(1-p)*ln(1-p))/ln(2)', env: { p: p.p }, unit: 'bits a toss', digits: 4, swatch: 'warm' },
      { label: '1000 tosses', expr: '-1000*(p*ln(p)+(1-p)*ln(1-p))/ln(2)', env: { p: p.p }, unit: 'bits, compressed', digits: 4, swatch: 'cool' },
    ]
  },
  live: (mem, _p, m) => (m === 'text' && typeof mem.bits === 'number' && (mem.letters as number) > 0 ? [{ label: 'this line', value: `${(mem.bits as number).toFixed(1)} bits in ${mem.letters} letters`, kind: 'numerical' }] : []),
  draw: information,
}

// ---------------------------------------------------------------- Chaos

interface Orbit {
  r: IterateResult | null
  sweep: IterateResult | null
}

function chaos(c: Ctx) {
  const { g, box, k, p, t, m, data, still } = c
  const d = data as Orbit | null
  const kk = p.k
  if (m === 'fig') {
    const s = d?.sweep?.sweep
    const gb: Box = { x: box.x + 36, y: box.y + 10, w: box.w - 50, h: box.h - 40 }
    const { X, Y } = frame(gb, 2.5, 4, 0, 1)
    axes(g, gb, k, 'k', 'x')
    if (s) {
      g.fillStyle = css(k.cool, 0.55)
      for (let i = 0; i < s.params.length; i++) {
        const x = X(s.params[i])
        for (let j = 0; j < s.keep; j++) {
          const v = s.points[i * s.keep + j]
          if (v !== null) g.fillRect(x, Y(v), 1, 1)
        }
      }
      // The Lyapunov exponent beneath: above zero, nearby starts fly apart.
      const lb = { y0: gb.y + gb.h, h: 28 }
      void lb
    }
    line(g, [[X(kk), gb.y], [X(kk), gb.y + gb.h]], css(k.warm, 0.8), 1.5)
    text(g, `k = ${kk.toFixed(3)}`, X(kk) + 6, gb.y + 4, css(k.warm), 13, 'left', 'top', 500)
    return
  }
  const o = d?.r?.orbits
  if (!o || o.length < 2) return
  const a = o[0], b = o[1]
  const steps = a.length - 1
  const shown = still ? steps : Math.min(steps, Math.floor(((t * 6) % (steps + 18))))
  const portrait = box.h > box.w
  if (m === 'cobweb') {
    const sz = Math.min(portrait ? box.w : box.w * 0.48, portrait ? box.h * 0.55 : box.h) - 20
    const cb: Box = { x: box.x + 24, y: box.y + 6, w: sz, h: sz }
    const { X, Y } = frame(cb, 0, 1, 0, 1)
    axes(g, cb, k, 'xₙ', 'xₙ₊₁')
    line(g, [[X(0), Y(0)], [X(1), Y(1)]], css(k.text, 0.3), 1)
    const par: [number, number][] = []
    for (let i = 0; i <= 100; i++) par.push([X(i / 100), Y(kk * (i / 100) * (1 - i / 100))])
    line(g, par, css(k.cool), 2)
    const web: [number, number][] = [[X(a[0] ?? 0), Y(0)]]
    for (let i = 0; i < shown; i++) {
      const x0 = a[i], x1 = a[i + 1]
      if (x0 === null || x1 === null) break
      web.push([X(x0), Y(x1)], [X(x1), Y(x1)])
    }
    line(g, web, css(k.warm, 0.85), 1.2)
    const tb: Box = portrait ? { x: box.x + 24, y: cb.y + cb.h + 30, w: box.w - 40, h: box.y + box.h - (cb.y + cb.h + 40) } : { x: cb.x + cb.w + 40, y: box.y + 10, w: box.x + box.w - (cb.x + cb.w + 50), h: box.h - 40 }
    series(g, tb, k, a, b, shown, 'n')
  } else {
    // Insects in a field, year by year: the same rule, read as a population.
    const tb: Box = { x: box.x + 30, y: box.y + box.h * 0.42, w: box.w - 40, h: box.h * 0.5 }
    series(g, tb, k, a, b, shown, 'year')
    const v = a[Math.min(shown, steps)] ?? 0
    const r = rng(9)
    const n = Math.round(v * 300)
    const field: Box = { x: box.x + 30, y: box.y + 6, w: box.w - 40, h: box.h * 0.32 }
    g.fillStyle = css(k.mid, 0.08)
    g.fillRect(field.x, field.y, field.w, field.h)
    for (let i = 0; i < n; i++) dot(g, field.x + r() * field.w, field.y + r() * field.h, 2, css(k.warm, 0.8))
    text(g, `${Math.round(v * 10000).toLocaleString('en-US').replace(/,/g, ' ')} beetles`, field.x + field.w - 6, field.y + field.h + 6, css(k.text), 14, 'right', 'top', 600)
  }
}

function series(g: CanvasRenderingContext2D, b: Box, k: Ctx['k'], a: (number | null)[], c: (number | null)[], shown: number, xl: string) {
  const n = a.length - 1
  const { X, Y } = frame(b, 0, n, 0, 1)
  axes(g, b, k, xl, '')
  const pa: [number, number][] = [], pc: [number, number][] = []
  for (let i = 0; i <= shown; i++) {
    if (a[i] !== null) pa.push([X(i), Y(a[i] as number)])
    if (c[i] !== null) pc.push([X(i), Y(c[i] as number)])
  }
  line(g, pc, css(k.cool, 0.8), 1.5)
  line(g, pa, css(k.warm), 1.8)
  // Where the two starts, a millionth apart, part company.
  for (let i = 0; i <= shown; i++) {
    const u = a[i], v = c[i]
    if (u !== null && v !== null && Math.abs(u - v) > 0.1) {
      line(g, [[X(i), b.y], [X(i), b.y + b.h]], css(k.mid, 0.5), 1, [3, 4])
      text(g, `apart by step ${i}`, X(i) + 4, b.y + 2, css(k.mid), 12, 'left', 'top')
      break
    }
  }
}

const chaos_: Scene = {
  id: 'chaos',
  name: 'Chaos theory',
  who: 'Robert May',
  year: 1975,
  eq: row(sub(mi('x'), row(mi('t'), mo('+'), mn('1'))), mo('='), mi('k'), sub(mi('x'), mi('t')), mo('('), mn('1'), mo('−'), sub(mi('x'), mi('t')), mo(')')),
  params: [side('k', 'k', 3.9, 2.5, 4, 0.001), side('x', 'x₀', 0.2, 0.01, 0.99, 0.01)],
  media: [
    { id: 'cobweb', label: 'Cobweb' },
    { id: 'fig', label: 'Period doubling' },
    { id: 'pop', label: 'Beetles' },
  ],
  load: async (p: P, m: string) => {
    const r = await ask('iterate', { expr: 'k*x*(1-x)', var: 'x', env: { k: p.k }, starts: [p.x, p.x + 1e-6], steps: 60 })
    const out: Orbit = { r: r.ok ? r.result : null, sweep: null }
    if (m === 'fig') {
      const s = await ask('iterate', { expr: 'k*x*(1-x)', var: 'x', env: { k: p.k }, sweep: { param: 'k', from: 2.5, to: 4, count: 600, skip: 300, keep: 64, start: 0.3 } })
      if (s.ok) out.sweep = s.result
    }
    return out
  },
  facts: (p, _m, data) => {
    const d = data as Orbit | null
    const out: ReturnType<Scene['facts']> = [{ label: 'k', value: p.k.toFixed(3), swatch: 'warm' }]
    const s = d?.sweep?.sweep
    if (s) {
      let best = 0
      for (let i = 0; i < s.params.length; i++) if (Math.abs(s.params[i] - p.k) < Math.abs(s.params[best] - p.k)) best = i
      const l = s.lyapunov[best]
      if (l !== null) out.push({ label: 'Lyapunov exponent', value: `${l.toFixed(3)}${l > 0 ? ', chaotic' : ', settles'}`, kind: 'numerical', swatch: 'cool' })
    }
    const o = d?.r?.orbits
    if (o && o[0]) {
      const last = o[0][o[0].length - 1]
      if (last !== null) out.push({ label: 'x after 60 steps', value: last.toFixed(6), kind: 'numerical', swatch: 'mid' })
    }
    return out
  },
  draw: chaos,
}

// ---------------------------------------------------------------- Black–Scholes

interface Paths {
  r: () => number
  ends: number
  payoff: number
  lines: [number, number][][]
  key: string
}

function blackscholes(c: Ctx) {
  const { g, box, k, p, m, mem, dt, still } = c
  const { S, K, s, T } = p
  const rate = 0.04
  const key = `${S},${K},${s},${T},${m}`
  const st = keep<Paths>(mem, 'paths', () => ({ r: rng(77), ends: 0, payoff: 0, lines: [], key }))
  if (st.key !== key) Object.assign(st, { ends: 0, payoff: 0, lines: [], key })
  const gb: Box = { x: box.x + 40, y: box.y + 10, w: box.w * 0.78 - 40, h: box.h - 40 }
  const lo = S * Math.exp(-3 * s * Math.sqrt(T)), hi = S * Math.exp(3 * s * Math.sqrt(T))
  const { X, Y } = frame(gb, 0, T, Math.log(lo), Math.log(hi))
  axes(g, gb, k, 'time', 'price')
  // Each path is geometric Brownian motion under the risk-neutral drift r.
  if (!still) {
    const add = Math.max(1, Math.round(dt * 60))
    for (let q = 0; q < add && st.ends < 20000; q++) {
      const steps = 80
      const h = T / steps
      let x = Math.log(S)
      const pts: [number, number][] = [[X(0), Y(x)]]
      for (let i = 1; i <= steps; i++) {
        x += (rate - (s * s) / 2) * h + s * Math.sqrt(h) * gauss(st.r)
        pts.push([X(i * h), Y(Math.max(Math.log(lo), Math.min(Math.log(hi), x)))])
      }
      const end = Math.exp(x)
      st.payoff += m === 'put' ? Math.max(0, K - end) : Math.max(0, end - K)
      st.ends++
      st.lines.push(pts)
      if (st.lines.length > 60) st.lines.shift()
    }
  }
  st.lines.forEach((pts, i) => {
    const end = pts[pts.length - 1][1]
    const itm = m === 'put' ? end > Y(Math.log(K)) : end < Y(Math.log(K))
    line(g, pts, css(itm ? k.warm : k.cool, 0.12 + 0.5 * (i / st.lines.length)), 1)
  })
  line(g, [[X(0), Y(Math.log(K))], [X(T), Y(Math.log(K))]], css(k.text, 0.7), 1.5, [6, 4])
  text(g, `strike ${K.toFixed(0)}`, X(T) - 4, Y(Math.log(K)) - 6, css(k.text, 0.8), 13, 'right', 'bottom')
  dot(g, X(0), Y(Math.log(S)), 5, css(k.text))
  // Where the paths end: a lognormal bell, the payoff drawn over it.
  const hx = gb.x + gb.w + 16, hw = box.x + box.w - hx - 8
  if (hw > 30) {
    const z = (v: number) => (Math.log(v / S) - (rate - (s * s) / 2) * T) / (s * Math.sqrt(T))
    const pts: [number, number][] = []
    for (let i = 0; i <= 120; i++) {
      const y = lerp(Math.log(lo), Math.log(hi), i / 120)
      const d = Math.exp(-(z(Math.exp(y)) ** 2) / 2)
      pts.push([hx + d * hw, Y(y)])
    }
    line(g, pts, css(k.mid, 0.8), 1.5)
  }
}

const bs: Scene = {
  id: 'blackscholes',
  name: 'The Black–Scholes equation',
  who: 'Fischer Black and Myron Scholes',
  year: 1990,
  eq: row(frac(mo('∂') + mi('V'), mo('∂') + mi('t')), mo('+'), frac(mn('1'), mn('2')), sup(mi('σ'), mn('2')), sup(mi('S'), mn('2')), frac(sup(mo('∂'), mn('2')) + mi('V'), mo('∂') + sup(mi('S'), mn('2'))), mo('+'), mi('r'), mi('S'), frac(mo('∂') + mi('V'), mo('∂') + mi('S')), mo('−'), mi('r'), mi('V'), mo('='), mn('0')),
  params: [side('S', 'share price', 100, 50, 150, 1), side('K', 'strike', 100, 50, 150, 1), side('s', 'volatility', 0.25, 0.05, 0.8, 0.01), side('T', 'years', 1, 0.1, 3, 0.05)],
  media: [
    { id: 'call', label: 'Call option' },
    { id: 'put', label: 'Put option' },
  ],
  facts: (p, m) => {
    const env = { S: p.S, K: p.K, s: p.s, T: p.T, r: 0.04 }
    const d1 = '(ln(S/K)+(r+s^2/2)*T)/(s*sqrt(T))'
    const d2 = `(${d1}-s*sqrt(T))`
    const N = (x: string) => `(1+erf((${x})/sqrt(2)))/2`
    const call = `S*${N(d1)}-K*exp(-r*T)*${N(d2)}`
    const put = `K*exp(-r*T)*${N(`-${d2}`)}-S*${N(`-(${d1})`)}`
    return [
      { label: 'formula price', expr: m === 'put' ? put : call, env, digits: 4, kind: 'numerical', swatch: 'warm' },
      { label: 'hedge ratio Δ', expr: m === 'put' ? `${N(d1)}-1` : N(d1), env, digits: 3, kind: 'numerical', swatch: 'cool' },
    ]
  },
  live: (mem, _p) => {
    const st = mem.paths as Paths | undefined
    if (!st || st.ends < 20) return []
    const price = (st.payoff / st.ends) * Math.exp(-0.04 * _p.T)
    return [{ label: 'average of paths', value: `${price.toFixed(3)} from ${st.ends.toLocaleString('en-US').replace(/,/g, ' ')}`, kind: 'sampled', swatch: 'mid' }]
  },
  draw: blackscholes,
}

// ---------------------------------------------------------------- Navier–Stokes

const navier: Scene = {
  id: 'navier',
  name: 'The Navier–Stokes equation',
  who: 'Claude-Louis Navier and George Stokes',
  year: 1845,
  eq: row(mi('ρ'), row(mo('('), frac(mo('∂') + mi('v'), mo('∂') + mi('t')), mo('+'), mi('v'), mo('·'), mo('∇'), mi('v'), mo(')')), mo('='), mo('−'), mo('∇'), mi('p'), mo('+'), mo('∇'), mo('·'), mi('T'), mo('+'), mi('f')),
  away: {
    note: 'The fluid solver is its own project, a lattice Boltzmann engine in Rust.',
    link: 'github.com/rak1337/navier-stokes',
    run: ['nsim run cylinder --live', 'nsim validate --full'],
  },
  media: [{ id: 'away', label: 'Elsewhere' }],
  facts: () => [],
  draw: () => {},
}

void poly
export const SCENES_B: Scene[] = [fourier_, navier, maxwell_, thermo_, relativity_, schrodinger_, information_, chaos_, bs]
