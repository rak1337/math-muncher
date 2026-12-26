// The first eight of the seventeen: from Pythagoras to the wave equation.
import { ask } from '../../lib/engine.ts'
import { along, css } from '../../lib/color.ts'
import {
  arrow, axes, type Box, type Ctx, dot, type Fact, ease, fitSquare, frame, gauss, glow, keep, lerp, line, type P, poly, rng, type Scene, sci, smooth, TAU, text,
} from './kit.ts'

const mi = (s: string) => `<mi>${s}</mi>`
const mn = (s: string) => `<mn>${s}</mn>`
const mo = (s: string) => `<mo>${s}</mo>`
const sup = (b: string, e: string) => `<msup>${b}${e}</msup>`
const sub = (b: string, e: string) => `<msub>${b}${e}</msub>`
const frac = (a: string, b: string) => `<mfrac><mrow>${a}</mrow><mrow>${b}</mrow></mfrac>`
const row = (...s: string[]) => `<mrow>${s.join('')}</mrow>`
export const ml = { mi, mn, mo, sup, sub, frac, row }

// ---------------------------------------------------------------- Pythagoras

/** The four-triangle proof: the same triangles leave c² uncovered, then a² and b². */
function proof(c: Ctx) {
  const { g, box, k, p, t, still } = c
  const a = p.a, b = p.b, s = a + b
  const sq = fitSquare(box, 0.05)
  const u = sq.s / s
  const X = (x: number) => sq.x + x * u
  const Y = (y: number) => sq.y + sq.s - y * u
  const cyc = still ? 0.5 : (t % 10) / 10
  // Hold, move, hold, move back: each move takes a fifth of the cycle.
  const lin = cyc < 0.3 ? 0 : cyc < 0.5 ? (cyc - 0.3) / 0.2 : cyc < 0.8 ? 1 : 1 - (cyc - 0.8) / 0.2
  const ph = ease(lin)
  const P = (pts: [number, number][]) => pts.map(([x, y]) => [X(x), Y(y)] as [number, number])

  // What the triangles leave uncovered.
  poly(g, P([[a, 0], [s, a], [b, s], [0, b]]), css(k.warm, 0.22 * (1 - ph)), css(k.warm, 0.9 * (1 - ph)), 2)
  poly(g, P([[0, 0], [a, 0], [a, a], [0, a]]), css(k.cool, 0.22 * ph), css(k.cool, 0.9 * ph), 2)
  poly(g, P([[a, a], [s, a], [s, s], [a, s]]), css(k.mid, 0.22 * ph), css(k.mid, 0.9 * ph), 2)

  const rot = (q: number, [x, y]: [number, number]): [number, number] => (q === 0 ? [x, y] : q === 1 ? [-y, x] : q === 2 ? [-x, -y] : [y, -x])
  const from: [number, number][] = [[0, 0], [s, 0], [s, s], [0, s]]
  const to: [number, number][] = [[0, a], [s, 0], [a, s], [a, a]]
  const order = [0, -1, 1, 2]
  for (let q = 0; q < 4; q++) {
    const d = order[q] < 0 ? 0 : ease(lin * 1.6 - order[q] * 0.3)
    const ox = lerp(from[q][0], to[q][0], d)
    const oy = lerp(from[q][1], to[q][1], d)
    const tri = ([[0, 0], [a, 0], [0, b]] as [number, number][]).map((v) => {
      const [x, y] = rot(q, v)
      return [X(x + ox), Y(y + oy)] as [number, number]
    })
    poly(g, tri, css(k.text, 0.1), css(k.text, 0.75), 1.5)
  }
  g.strokeStyle = css(k.text, 0.35)
  g.lineWidth = 1
  g.strokeRect(sq.x, sq.y, sq.s, sq.s)

  const big = Math.max(14, Math.min(26, sq.s / 12))
  const n = (v: number) => sci(v, 4)
  if (ph < 0.5) text(g, `c² = ${n(a * a + b * b)}`, X(s / 2), Y(s / 2), css(k.warm, 1 - ph * 2), big, 'center', 'middle', 500, true)
  if (ph > 0.5) {
    text(g, `a² = ${n(a * a)}`, X(a / 2), Y(a / 2), css(k.cool, ph * 2 - 1), Math.min(big, a * u * 0.22), 'center', 'middle', 500, true)
    text(g, `b² = ${n(b * b)}`, X(a + b / 2), Y(a + b / 2), css(k.mid, ph * 2 - 1), Math.min(big, b * u * 0.22), 'center', 'middle', 500, true)
  }
  text(g, 'a', X(a / 2), Y(0) + 14, css(k.text, 0.7), 15, 'center', 'top', 400, true)
  text(g, 'b', X(a + b / 2), Y(0) + 14, css(k.text, 0.7), 15, 'center', 'top', 400, true)
}

/** A loop of rope with evenly spaced knots, pulled taut over three stakes. */
function rope(c: Ctx) {
  const { g, box, k, p, t, still } = c
  const a = Math.round(p.a), b = Math.round(p.b)
  const hyp = Math.hypot(a, b)
  const per = a + b + hyp
  const scale = Math.min((box.w * 0.8) / a, (box.h * 0.8) / b)
  const ox = box.x + (box.w - a * scale) / 2
  const oy = box.y + box.h - (box.h - b * scale) / 2
  const T = (x: number, y: number): [number, number] => [ox + x * scale, oy - y * scale]
  const onTri = (d: number): [number, number] => {
    d = ((d % per) + per) % per
    if (d < a) return T(d, 0)
    if (d < a + hyp) {
      const f = (d - a) / hyp
      return T(a * (1 - f), b * f)
    }
    return T(0, b - (d - a - hyp))
  }
  const cx = ox + (a * scale) / 3, cy = oy - (b * scale) / 3
  const R = (per * scale) / TAU
  const onLoop = (d: number): [number, number] => {
    const th = (d / per) * TAU - Math.PI * 0.75
    return [cx + Math.cos(th) * R * 0.62, cy + Math.sin(th) * R * 0.62]
  }
  const cyc = still ? 1 : (t % 7) / 7
  const f = cyc < 0.15 ? 0 : cyc < 0.55 ? ease((cyc - 0.15) / 0.4) : 1
  const at = (d: number): [number, number] => {
    const [x0, y0] = onLoop(d)
    const [x1, y1] = onTri(d)
    return [lerp(x0, x1, f), lerp(y0, y1, f)]
  }
  const pts: [number, number][] = []
  for (let i = 0; i <= 240; i++) pts.push(at((i / 240) * per))
  line(g, pts, css(k.warm, 0.9), 2.5)
  for (let d = 0; d < per - 1e-9; d += 1) {
    const [x, y] = at(d)
    dot(g, x, y, 4.5, css(k.text))
  }
  if (f > 0.98) {
    const corner = T(0, 0)
    const m = Math.min(18, scale * 0.4)
    line(g, [[corner[0] + m, corner[1]], [corner[0] + m, corner[1] - m], [corner[0], corner[1] - m]], css(k.cool), 2)
    for (const [x, y] of [T(0, 0), T(a, 0), T(0, b)]) {
      line(g, [[x, y + 4], [x, y + 18]], css(k.mid), 3)
    }
    text(g, `${a}`, ...T(a / 2, 0), css(k.text, 0.8), 16, 'center', 'top', 500)
    text(g, `${b}`, T(0, b / 2)[0] - 12, T(0, b / 2)[1], css(k.text, 0.8), 16, 'right', 'middle', 500)
    const [hx, hy] = T(a / 2, b / 2)
    text(g, Number.isInteger(hyp) ? `${hyp}` : hyp.toFixed(3), hx + 12, hy - 12, css(k.warm), 16, 'left', 'bottom', 500)
  }
}

/** A screen of a given width and height and its diagonal, the number on the box. */
function screen(c: Ctx) {
  const { g, box, k, p, t, still } = c
  const a = p.a, b = p.b
  const sc = Math.min((box.w * 0.82) / a, (box.h * 0.74) / b)
  const w = a * sc, h = b * sc
  const x = box.x + (box.w - w) / 2, y = box.y + (box.h - h) / 2
  g.fillStyle = css(k.text, 0.08)
  g.beginPath()
  g.roundRect(x - 8, y - 8, w + 16, h + 16, 10)
  g.fill()
  const sky = g.createLinearGradient(0, y, 0, y + h)
  sky.addColorStop(0, css(k.cool, 0.5))
  sky.addColorStop(0.6, css(k.mid, 0.4))
  sky.addColorStop(1, css(k.warm, 0.6))
  g.fillStyle = sky
  g.fillRect(x, y, w, h)
  glow(g, x + w * 0.68, y + h * 0.62, h * 0.4, k.warm, 0.8)
  g.fillStyle = css(k.base, 0.85)
  g.beginPath()
  g.moveTo(x, y + h)
  for (let i = 0; i <= 40; i++) g.lineTo(x + (w * i) / 40, y + h * (0.78 - 0.08 * Math.sin(i * 0.5) - 0.05 * Math.sin(i * 1.3)))
  g.lineTo(x + w, y + h)
  g.fill()
  line(g, [[x + w / 2 - 30, y + h + 8], [x + w / 2 - 40, y + h + 26], [x + w / 2 + 40, y + h + 26], [x + w / 2 + 30, y + h + 8]], css(k.text, 0.2), 2)
  const f = still ? 1 : smooth(((t % 6) - 0.5) / 2)
  line(g, [[x, y + h], [x + w * f, y + h - h * f]], css(k.text), 2.5, [8, 6])
  text(g, `${a.toFixed(1)} in`, x + w / 2, y + h + 34, css(k.text, 0.7), 15, 'center', 'top')
  text(g, `${b.toFixed(1)} in`, x - 18, y + h / 2, css(k.text, 0.7), 15, 'right', 'middle')
  if (f > 0.95) text(g, `${Math.hypot(a, b).toFixed(1)} in`, x + w / 2 + 12, y + h / 2 - 10, css(k.text), 20, 'left', 'bottom', 600)
}

/** Walking the streets east then north, against flying straight there. */
function map(c: Ctx) {
  const { g, box, k, p, t, still } = c
  const a = p.a, b = p.b
  const span = Math.max(a, b) * 1.15
  const sc = Math.min(box.w, box.h) / span
  const ox = box.x + (box.w - a * sc) / 2, oy = box.y + box.h - (box.h - b * sc) / 2
  const T = (x: number, y: number): [number, number] => [ox + x * sc, oy - y * sc]
  // Streets every 250 m.
  g.strokeStyle = css(k.mid, 0.12)
  g.lineWidth = 1
  for (let x = Math.floor((box.x - ox) / sc / 0.25) * 0.25; ox + x * sc <= box.x + box.w; x += 0.25) {
    g.beginPath()
    g.moveTo(ox + x * sc, box.y)
    g.lineTo(ox + x * sc, box.y + box.h)
    g.stroke()
  }
  for (let y = Math.floor((oy - box.y - box.h) / sc / 0.25) * 0.25; oy - y * sc >= box.y; y += 0.25) {
    g.beginPath()
    g.moveTo(box.x, oy - y * sc)
    g.lineTo(box.x + box.w, oy - y * sc)
    g.stroke()
  }
  const hyp = Math.hypot(a, b)
  const walk = a + b
  const dur = 6
  const tt = still ? dur : Math.min(dur, t % (dur + 2))
  const d = (tt / dur) * walk
  const wp: [number, number] = d < a ? [d, 0] : [a, Math.min(b, d - a)]
  const fp: [number, number] = [(a * Math.min(d, hyp)) / hyp, (b * Math.min(d, hyp)) / hyp]
  line(g, [T(0, 0), T(a, 0), T(a, b)], css(k.cool, 0.5), 3)
  line(g, [T(0, 0), T(a, b)], css(k.warm, 0.5), 2, [6, 6])
  dot(g, ...T(0, 0), 5, css(k.text, 0.7))
  dot(g, ...T(a, b), 7, css(k.text))
  glow(g, ...T(...wp), 16, k.cool, 0.6)
  dot(g, ...T(...wp), 5, css(k.cool))
  glow(g, ...T(...fp), 16, k.warm, 0.6)
  dot(g, ...T(...fp), 5, css(k.warm))
  text(g, `${a.toFixed(1)} km east`, T(a / 2, 0)[0], T(0, 0)[1] + 14, css(k.cool), 14, 'center', 'top')
  text(g, `${b.toFixed(1)} km north`, T(a, 0)[0] + 12, T(0, b / 2)[1], css(k.cool), 14, 'left', 'middle')
}

const side = (key: string, label: string, def: number, min = 0.5, max = 12, step = 0.1, unit = '') => ({ key, label, min, max, step, def, show: (v: number) => `${Number(v.toFixed(2))}${unit}` })

const pythagoras: Scene = {
  id: 'pythagoras',
  name: 'Pythagoras’s theorem',
  who: 'Pythagoras',
  year: -530,
  eq: row(sup(mi('a'), mn('2')), mo('+'), sup(mi('b'), mn('2')), mo('='), sup(mi('c'), mn('2'))),
  media: [
    { id: 'proof', label: 'Proof', params: [side('a', 'a', 3), side('b', 'b', 4)] },
    { id: 'rope', label: 'Rope', params: [side('a', 'a', 3, 1, 12, 1), side('b', 'b', 4, 1, 12, 1)] },
    { id: 'screen', label: 'Screen', params: [side('a', 'width', 47.9, 10, 90, 0.1, ' in'), side('b', 'height', 27, 5, 60, 0.1, ' in')] },
    { id: 'map', label: 'Map', params: [side('a', 'east', 3, 0.5, 10, 0.1, ' km'), side('b', 'north', 4, 0.5, 10, 0.1, ' km')] },
  ],
  facts: (p, m) => {
    const env = m === 'rope' ? { a: Math.round(p.a), b: Math.round(p.b) } : { a: p.a, b: p.b }
    if (m === 'screen') return [{ label: 'diagonal', expr: 'sqrt(a^2+b^2)', env, unit: 'in', swatch: 'warm' }]
    if (m === 'map')
      return [
        { label: 'flying', expr: 'sqrt(a^2+b^2)', env, unit: 'km', swatch: 'warm' },
        { label: 'walking', expr: 'a+b', env, unit: 'km', swatch: 'cool' },
      ]
    return [
      { label: 'c²', expr: 'a^2+b^2', env, swatch: 'warm' },
      { label: 'c', expr: 'sqrt(a^2+b^2)', env, swatch: 'warm' },
    ]
  },
  draw: (c) => (c.m === 'rope' ? rope(c) : c.m === 'screen' ? screen(c) : c.m === 'map' ? map(c) : proof(c)),
}

// ---------------------------------------------------------------- Logarithms

const lg = Math.log10

function sliderule(c: Ctx) {
  const { g, box, k, p, dt, mem } = c
  const x = p.x, y = p.y
  const L = Math.min(box.w * 0.86, 900)
  const x0 = box.x + (box.w - L) / 2
  const midY = box.y + box.h / 2
  const H = Math.min(56, box.h * 0.16)
  const wrap = x * y > 10
  const target = (wrap ? lg(x) - 1 : lg(x)) * L
  const off = (mem.off as number | undefined) ?? 0
  const next = off + (target - off) * Math.min(1, dt * 3.5)
  mem.off = c.still ? target : next
  const scale = (ox: number, yy: number, up: boolean, col: string, from: number, to: number) => {
    for (let v = from; v <= to + 1e-9; v += v < 5 ? 0.1 : 0.5) {
      const r = Math.round(v * 10) / 10
      const X = ox + lg(r) * L
      const major = Math.abs(r - Math.round(r)) < 1e-9
      const len = major ? 14 : Math.abs(r * 2 - Math.round(r * 2)) < 1e-9 ? 9 : 5
      line(g, [[X, yy], [X, yy + (up ? -len : len)]], col, major ? 1.4 : 0.8)
      if (major) text(g, String(Math.round(r)), X, yy + (up ? -len - 4 : len + 4), col, 13, 'center', up ? 'bottom' : 'top')
    }
  }
  // The fixed rule below, the slide above.
  g.fillStyle = css(k.text, 0.06)
  g.fillRect(x0 - 10, midY, L + 20, H)
  g.fillStyle = css(k.mid, 0.12)
  g.fillRect(x0 + next - 10, midY - H, L + 20, H)
  scale(x0, midY, false, css(k.text, 0.8), 1, 10)
  scale(x0 + next, midY, true, css(k.mid), 1, 10)
  // The two lengths, laid end to end.
  const ax = x0 + Math.max(0, next) + (wrap ? L + next - Math.max(0, next) - L : 0)
  const start = wrap ? x0 + next + L : x0
  const product = wrap ? (x * y) / 10 : x * y
  const yb = midY + H + 26
  line(g, [[x0, yb], [x0 + lg(x) * L, yb]], css(k.cool), 4)
  line(g, [[x0 + next + lg(y) * L - (wrap ? 0 : 0), yb + 10], [x0 + next + (wrap ? L : 0) - (wrap ? L : 0), yb + 10]], css(k.warm), 4)
  void ax
  void start
  text(g, 'log x', x0 + (lg(x) * L) / 2, yb + 6, css(k.cool), 13, 'center', 'top', 400, true)
  const cur = x0 + lg(product) * L
  line(g, [[cur, midY - H - 18], [cur, midY + H + 8]], css(k.warm), 2)
  glow(g, cur, midY, 26, k.warm, 0.35)
  text(g, wrap ? `${sci(product, 4)} × 10` : sci(product, 4), cur, midY - H - 22, css(k.warm), 17, 'center', 'bottom', 600)
}

function decibels(c: Ctx) {
  const { g, box, k, p, t, still } = c
  const n = Math.round(p.n)
  const level = 60 + 10 * lg(n)
  const portrait = box.h > box.w
  const grid: Box = portrait ? { x: box.x, y: box.y, w: box.w, h: box.h * 0.55 } : { x: box.x, y: box.y, w: box.w * 0.62, h: box.h }
  const cols = Math.ceil(Math.sqrt(n * (grid.w / grid.h)))
  const rows = Math.ceil(n / cols)
  const cell = Math.min(grid.w / cols, grid.h / rows, 60)
  const gx = grid.x + (grid.w - cols * cell) / 2, gy = grid.y + (grid.h - rows * cell) / 2
  for (let i = 0; i < n; i++) {
    const X = gx + (i % cols + 0.5) * cell, Y = gy + (Math.floor(i / cols) + 0.5) * cell
    const ph = still ? 0.5 : (t * 1.4 + i * 0.137) % 1
    g.strokeStyle = css(k.cool, 0.5 * (1 - ph))
    g.lineWidth = 1.2
    g.beginPath()
    g.arc(X, Y, cell * 0.18 + ph * cell * 0.3, 0, TAU)
    g.stroke()
    dot(g, X, Y, Math.max(1.5, cell * 0.14), css(k.cool))
  }
  // The meter: decibels are a ruler for powers of ten.
  const bar: Box = portrait ? { x: box.x + 40, y: box.y + box.h * 0.62, w: box.w - 80, h: 0 } : { x: box.x + box.w * 0.74, y: box.y + 10, w: 0, h: box.h - 20 }
  const pos = (db: number) => (portrait ? [bar.x + (db / 140) * bar.w, bar.y + 20] : [bar.x, bar.y + bar.h - (db / 140) * bar.h]) as [number, number]
  line(g, [pos(0), pos(140)], css(k.mid, 0.4), 2)
  const marks: [number, string][] = [[0, 'hearing threshold'], [30, 'whisper'], [60, 'conversation'], [85, 'busy street'], [110, 'concert'], [140, 'jet at 30 m']]
  for (const [db, name] of marks) {
    const [X, Y] = pos(db)
    dot(g, X, Y, 3, css(k.mid))
    if (portrait) {
      if (db % 60 === 0 || db === 110) text(g, name, X, Y + 12, css(k.text, 0.6), 12, 'center', 'top')
    } else text(g, `${db}  ${name}`, X + 12, Y, css(k.text, 0.6), 13, 'left', 'middle')
  }
  const [X, Y] = pos(level)
  glow(g, X, Y, 22, k.warm, 0.6)
  dot(g, X, Y, 6, css(k.warm))
  text(g, `${level.toFixed(1)} dB`, portrait ? X : X - 14, portrait ? Y - 14 : Y, css(k.warm), 17, portrait ? 'center' : 'right', portrait ? 'bottom' : 'middle', 600)
}

function richter(c: Ctx) {
  const { g, box, k, p, t, mem, still } = c
  const M = p.M
  const portrait = box.h > box.w
  const trace: Box = { x: box.x, y: box.y, w: box.w, h: box.h * (portrait ? 0.5 : 0.56) }
  // The seismograph: a magnitude is the log of the swing, so its pen moves by M, not 10^M.
  const hist = (mem.h as number[] | undefined) ?? []
  const r = keep(mem, 'r', () => rng(7))
  if (!still) {
    const shake = (Math.sin(t * 1.7) * 0.5 + 0.5) ** 4
    hist.push((r() * 2 - 1) * (0.15 + 0.85 * shake))
    if (hist.length > 360) hist.shift()
  }
  mem.h = hist
  const mid = trace.y + trace.h / 2
  const amp = (trace.h / 2) * (M / 10)
  const pts = hist.map((v, i) => [trace.x + (i / 360) * trace.w, mid - v * amp] as [number, number])
  line(g, [[trace.x, mid], [trace.x + trace.w, mid]], css(k.mid, 0.2), 1)
  line(g, pts, css(k.cool), 1.4)
  // The ladder of quakes.
  const y = trace.y + trace.h + Math.min(60, box.h * 0.18)
  const X = (m: number) => box.x + 20 + ((m - 2) / 8) * (box.w - 40)
  line(g, [[X(2), y], [X(10), y]], css(k.mid, 0.4), 2)
  for (let m = 2; m <= 10; m++) {
    line(g, [[X(m), y - 5], [X(m), y + 5]], css(k.mid, 0.6), 1)
    text(g, String(m), X(m), y + 10, css(k.text, 0.6), 12, 'center', 'top')
  }
  const known: [number, string][] = portrait ? [[4, 'felt'], [7, 'Haiti 2010'], [9.1, 'Tōhoku 2011']] : [[3, 'barely felt'], [5, 'rattles windows'], [7, 'Haiti 2010'], [7.9, 'San Francisco 1906'], [9.1, 'Tōhoku 2011']]
  known.forEach(([m, name], i) => text(g, name, X(m), y - 12 - (i % 2) * 16, css(k.text, 0.55), 12, 'center', 'bottom'))
  glow(g, X(M), y, 22, k.warm, 0.6)
  dot(g, X(M), y, 6, css(k.warm))
  // Each step: ten times the swing, about thirty-two times the energy.
  const by = y + 44
  const unit = Math.min(26, (box.y + box.h - by) * 0.5)
  if (unit > 8) {
    const steps = Math.floor(M) - 2
    for (let i = 0; i <= Math.min(steps, 7); i++) {
      const s = unit * Math.min(1, 0.3 + i * 0.1)
      g.fillStyle = css(along(k, i / 7), 0.7)
      g.fillRect(X(2 + i) - s / 2, by, s, s)
    }
  }
}

function acidity(c: Ctx) {
  const { g, box, k, p, t, still } = c
  const ph = p.pH
  const portrait = box.h > box.w
  const bw = Math.min(box.w * (portrait ? 0.5 : 0.28), 220), bh = Math.min(box.h * (portrait ? 0.48 : 0.7), 260)
  const bx = box.x + (portrait ? (box.w - bw) / 2 : box.w * 0.12), by = box.y + (portrait ? 0 : (box.h - bh) / 2)
  // pH 0 is warm (acid), 14 cool (base).
  const col = along(k, 1 - ph / 14)
  const level = by + bh * 0.22
  g.fillStyle = css(col, 0.45)
  g.fillRect(bx, level, bw, by + bh - level)
  line(g, [[bx, by], [bx, by + bh], [bx + bw, by + bh], [bx + bw, by]], css(k.text, 0.6), 2)
  // Bubbles: how many hydrogen ions per million water molecules, drawn as a density that
  // doubles about every third of a pH unit.
  const r = rng(11)
  const count = Math.round(Math.min(220, 2 * 10 ** ((14 - ph) / 7)))
  for (let i = 0; i < count; i++) {
    const X = bx + 6 + r() * (bw - 12)
    const yy = level + 6 + ((r() * (by + bh - level - 12) - (still ? 0 : t * 14 * (0.5 + r()))) % (by + bh - level - 12) + (by + bh - level - 12)) % (by + bh - level - 12)
    dot(g, X, yy, 1.8, css(k.text, 0.7))
  }
  const sx0 = portrait ? box.x + 16 : bx + bw + 60, sx1 = box.x + box.w - 16
  const sy = portrait ? by + bh + 50 : box.y + box.h / 2
  const X = (v: number) => sx0 + (v / 14) * (sx1 - sx0)
  for (let v = 0; v < 14; v++) {
    g.fillStyle = css(along(k, 1 - (v + 0.5) / 14), 0.8)
    g.fillRect(X(v) + 1, sy - 6, X(1) - X(0) - 2, 12)
  }
  const known: [number, string][] = portrait ? [[2, 'lemon'], [7, 'water'], [13, 'bleach']] : [[1, 'stomach acid'], [2.4, 'lemon'], [5, 'coffee'], [7, 'pure water'], [8.1, 'sea'], [10, 'soap'], [13, 'bleach']]
  known.forEach(([v, name], i) => text(g, name, X(v), sy + 14 + (i % 2) * 16, css(k.text, 0.6), 12, 'center', 'top'))
  dot(g, X(ph), sy, 8, css(k.text))
  text(g, `pH ${ph.toFixed(1)}`, X(ph), sy - 14, css(k.text), 16, 'center', 'bottom', 600)
}

const logarithms: Scene = {
  id: 'logarithms',
  name: 'Logarithms',
  who: 'John Napier',
  year: 1614,
  eq: row(mi('log'), mo('&#8289;'), mi('x'), mi('y'), mo('='), mi('log'), mo('&#8289;'), mi('x'), mo('+'), mi('log'), mo('&#8289;'), mi('y')),
  media: [
    { id: 'rule', label: 'Slide rule', params: [side('x', 'x', 2, 1, 10, 0.01), side('y', 'y', 3, 1, 10, 0.01)] },
    { id: 'sound', label: 'Sound', params: [{ key: 'n', label: 'speakers', min: 1, max: 100, step: 1, def: 10 }] },
    { id: 'quake', label: 'Earthquake', params: [{ key: 'M', label: 'magnitude', min: 2, max: 9.5, step: 0.1, def: 6 }] },
    { id: 'acid', label: 'Acidity', params: [{ key: 'pH', label: 'pH', min: 0, max: 14, step: 0.1, def: 3 }] },
  ],
  facts: (p, m) => {
    if (m === 'sound')
      return [
        { label: 'level', expr: '60+10*ln(n)/ln(10)', env: { n: Math.round(p.n) }, unit: 'dB', digits: 4, swatch: 'warm' },
        { label: 'power', expr: 'n', env: { n: Math.round(p.n) }, unit: '× one speaker', swatch: 'cool' },
      ]
    if (m === 'quake')
      return [
        { label: 'swing', expr: '10^(M-5)', env: { M: p.M }, unit: '× a magnitude 5', swatch: 'cool' },
        { label: 'energy', expr: '10^(1.5*M+4.8)', env: { M: p.M }, unit: 'J', digits: 3, swatch: 'warm' },
      ]
    if (m === 'acid')
      return [
        { label: '[H⁺]', expr: '10^(-x)', env: { x: p.pH }, unit: 'mol/L', digits: 3, swatch: 'warm' },
        { label: 'vs water', expr: '10^(7-x)', env: { x: p.pH }, unit: '×', digits: 3, swatch: 'cool' },
      ]
    return [
      { label: 'log₁₀ x + log₁₀ y', expr: '(ln(x)+ln(y))/ln(10)', env: { x: p.x, y: p.y }, digits: 6, swatch: 'cool' },
      { label: 'log₁₀ xy', expr: 'ln(x*y)/ln(10)', env: { x: p.x, y: p.y }, digits: 6, swatch: 'mid' },
      { label: 'xy', expr: 'x*y', env: { x: p.x, y: p.y }, swatch: 'warm' },
    ]
  },
  draw: (c) => (c.m === 'sound' ? decibels(c) : c.m === 'quake' ? richter(c) : c.m === 'acid' ? acidity(c) : sliderule(c)),
}

// ---------------------------------------------------------------- Calculus

interface Growth {
  f: string
  fn: (t: number) => number
  tmax: number
  unit: string
  rate: string
}
const GROWTH: Record<string, Growth> = {
  car: { f: '5*t^2', fn: (t) => 5 * t * t, tmax: 6, unit: 'm', rate: 'm/s' },
  coffee: { f: '20+70*exp(-t/8)', fn: (t) => 20 + 70 * Math.exp(-t / 8), tmax: 30, unit: '°C', rate: '°C/min' },
  cells: { f: '100*2^t', fn: (t) => 100 * 2 ** t, tmax: 8, unit: 'cells', rate: 'cells/h' },
}

function calculus(c: Ctx) {
  const { g, box, k, p, t, m, still } = c
  const G = GROWTH[m] ?? GROWTH.car
  const portrait = box.h > box.w * 0.9
  const pic: Box = portrait ? { x: box.x, y: box.y, w: box.w, h: box.h * 0.3 } : { x: box.x, y: box.y, w: box.w * 0.3, h: box.h }
  const gb: Box = portrait ? { x: box.x + 36, y: box.y + box.h * 0.36, w: box.w - 52, h: box.h * 0.6 } : { x: box.x + box.w * 0.36, y: box.y + 16, w: box.w * 0.6, h: box.h - 48 }
  const T0 = Math.min(p.t, G.tmax * 0.98)
  let lo = Infinity, hi = -Infinity
  for (let i = 0; i <= 100; i++) {
    const v = G.fn((i / 100) * G.tmax)
    lo = Math.min(lo, v)
    hi = Math.max(hi, v)
  }
  if (m === 'coffee') lo = 15
  else lo = 0
  const { X, Y } = frame(gb, 0, G.tmax, lo, hi * 1.05)
  axes(g, gb, k, 't', G.unit)
  const pts: [number, number][] = []
  for (let i = 0; i <= 200; i++) {
    const s = (i / 200) * G.tmax
    pts.push([X(s), Y(G.fn(s))])
  }
  line(g, pts, css(k.cool), 2.5)
  // h shrinks towards zero, over and over: the secant turns into the tangent.
  const hmax = G.tmax * 0.4
  const cyc = still ? 1 : (t % 6) / 4.5
  const h = Math.max(hmax * 0.004, hmax * (1 - ease(Math.min(1, cyc))))
  const f0 = G.fn(T0), f1 = G.fn(T0 + h)
  const slope = (f1 - f0) / h
  const ext = G.tmax * 0.5
  line(g, [[X(T0 - ext), Y(f0 - slope * ext)], [X(T0 + ext), Y(f0 + slope * ext)]], css(k.warm, 0.85), 1.8)
  line(g, [[X(T0), Y(f0)], [X(T0 + h), Y(f0)], [X(T0 + h), Y(f1)]], css(k.mid, 0.7), 1.2, [3, 4])
  dot(g, X(T0 + h), Y(f1), 4, css(k.mid))
  glow(g, X(T0), Y(f0), 18, k.warm, 0.5)
  dot(g, X(T0), Y(f0), 5, css(k.text))
  text(g, `h = ${h.toFixed(h < 0.1 ? 4 : 2)}`, X(T0 + h) + 8, Y(f0) + 6, css(k.mid), 13, 'left', 'top')
  text(g, `slope ${sci(slope, 4)} ${G.rate}`, gb.x + 10, gb.y + 4, css(k.warm), 14, 'left', 'top', 500)

  // The thing itself.
  if (m === 'coffee') {
    const cx = pic.x + pic.w / 2, cy = pic.y + pic.h * 0.62
    const s = Math.min(pic.w, pic.h) * 0.3
    poly(g, [[cx - s, cy - s * 0.6], [cx + s, cy - s * 0.6], [cx + s * 0.8, cy + s], [cx - s * 0.8, cy + s]], css(along(k, (f0 - 20) / 70), 0.5), css(k.text, 0.7), 2)
    g.strokeStyle = css(k.text, 0.7)
    g.beginPath()
    g.arc(cx + s * 1.05, cy, s * 0.35, -1.2, 1.2)
    g.stroke()
    const steam = (f0 - 20) / 70
    for (let i = 0; i < 3; i++) {
      const pts2: [number, number][] = []
      for (let j = 0; j <= 20; j++) {
        const u = j / 20
        pts2.push([cx + (i - 1) * s * 0.5 + Math.sin(u * 6 + t * 2 + i) * 6, cy - s * 0.7 - u * s * 1.4])
      }
      line(g, pts2, css(k.text, 0.5 * steam), 2)
    }
    text(g, `${f0.toFixed(1)} °C`, cx, cy + s + 14, css(k.text), 16, 'center', 'top', 600)
  } else if (m === 'cells') {
    const cx = pic.x + pic.w / 2, cy = pic.y + pic.h / 2
    const R = Math.min(pic.w, pic.h) * 0.4
    g.strokeStyle = css(k.text, 0.5)
    g.lineWidth = 2
    g.beginPath()
    g.arc(cx, cy, R, 0, TAU)
    g.stroke()
    const r = rng(3)
    const n = Math.round(f0 / 43)
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * R * 0.92
      dot(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2.2, css(k.cool, 0.8))
    }
    text(g, `${Math.round(f0).toLocaleString('en-US').replace(/,/g, ' ')} cells`, cx, cy + R + 12, css(k.text), 15, 'center', 'top', 600)
  } else {
    const road = portrait ? { x0: pic.x + 10, x1: pic.x + pic.w - 10, y: pic.y + pic.h * 0.6 } : { x0: pic.x + pic.w * 0.5, x1: pic.x + pic.w * 0.5, y: 0 }
    const smax = G.fn(G.tmax)
    const car = (s: number, a: number) => {
      if (portrait) {
        const X2 = road.x0 + (s / smax) * (road.x1 - road.x0 - 30)
        g.fillStyle = css(k.warm, a)
        g.beginPath()
        g.roundRect(X2, road.y - 14, 30, 12, 4)
        g.fill()
        dot(g, X2 + 7, road.y, 3.5, css(k.text, a))
        dot(g, X2 + 23, road.y, 3.5, css(k.text, a))
      } else {
        const Y2 = pic.y + pic.h - 20 - (s / smax) * (pic.h - 60)
        g.fillStyle = css(k.warm, a)
        g.beginPath()
        g.roundRect(road.x0 - 7, Y2 - 30, 14, 30, 4)
        g.fill()
      }
    }
    if (portrait) line(g, [[road.x0, road.y + 4], [road.x1, road.y + 4]], css(k.text, 0.4), 2)
    else line(g, [[road.x0, pic.y + 20], [road.x0, pic.y + pic.h - 20]], css(k.text, 0.15), 30)
    car(f1, 0.3)
    car(f0, 1)
    text(g, `${f0.toFixed(1)} m`, portrait ? pic.x + 10 : road.x0, portrait ? pic.y + 8 : pic.y + pic.h - 4, css(k.text), 15, portrait ? 'left' : 'center', portrait ? 'top' : 'bottom', 600)
  }
}

const calculus_: Scene = {
  id: 'calculus',
  name: 'Calculus',
  who: 'Isaac Newton',
  year: 1668,
  eq: row(frac(mi('d') + mi('f'), mi('d') + mi('t')), mo('='), `<munder><mi>lim</mi><mrow><mi>h</mi><mo>→</mo><mn>0</mn></mrow></munder>`, frac(row(mi('f'), mo('('), mi('t'), mo('+'), mi('h'), mo(')'), mo('−'), mi('f'), mo('('), mi('t'), mo(')')), mi('h'))),
  media: [
    { id: 'car', label: 'Car', params: [side('t', 't', 3, 0, 6, 0.01, ' s')] },
    { id: 'coffee', label: 'Coffee', params: [side('t', 't', 5, 0, 30, 0.1, ' min')] },
    { id: 'cells', label: 'Bacteria', params: [side('t', 't', 4, 0, 8, 0.01, ' h')] },
  ],
  load: async (_p, m) => {
    const G = GROWTH[m] ?? GROWTH.car
    const o = await ask('derive', { expr: G.f, var: 't' })
    return o.ok ? o.result.derivative : null
  },
  facts: (p, m, data) => {
    const G = GROWTH[m] ?? GROWTH.car
    const d = data as { text: string; latex: string; mathml: string } | null
    const out = [{ label: 'f(t)', expr: G.f, env: { t: p.t }, unit: G.unit, swatch: 'cool' as const }]
    if (!d) return out
    return [
      ...out,
      { label: 'f′(t)', math: d, kind: 'exact' as const, swatch: 'warm' as const },
      { label: 'f′', expr: d.text, env: { t: p.t }, unit: G.rate, swatch: 'warm' as const },
    ]
  },
  draw: calculus,
}

// ---------------------------------------------------------------- Gravity

/** Position along a Kepler orbit after a fraction `u` of a period, the focus at the origin. */
function kepler(a: number, e: number, u: number): [number, number] {
  const M = u * TAU
  let E = e > 0.8 ? Math.PI : M
  for (let i = 0; i < 30; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E))
  return [a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E)]
}

interface Body {
  centre: string
  body: string
  env: P
  v: number
}
const BODIES: Record<string, Body> = {
  moon: { centre: 'Earth', body: 'Moon', env: { M: 5.972e24, m: 7.342e22, d: 3.844e8 }, v: 1 },
  iss: { centre: 'Earth', body: 'ISS', env: { M: 5.972e24, m: 4.2e5, d: 6.791e6 }, v: 1 },
  comet: { centre: 'Sun', body: 'Halley', env: { M: 1.989e30, m: 2.2e14, d: 8.77e10, a: 2.668e12 }, v: 1.4 },
}

function gravity(c: Ctx) {
  const { g, box, k, p, t, m, mem, still } = c
  const v = p.v
  const B = BODIES[m] ?? BODIES.moon
  const e = Math.abs(v * v - 1)
  const a = 1 / (2 - v * v)
  const flip = v < 1 ? -1 : 1
  const xmin = flip > 0 ? -a * (1 + e) : -a * (1 - e)
  const xmax = flip > 0 ? a * (1 - e) : a * (1 + e)
  const bb = a * Math.sqrt(1 - e * e)
  const sc = Math.min((box.w * 0.86) / (xmax - xmin), (box.h * 0.86) / (2 * bb))
  const cx = box.x + box.w / 2 - ((xmin + xmax) / 2) * sc
  const cy = box.y + box.h / 2
  const S = ([x, y]: [number, number]): [number, number] => [cx + flip * x * sc, cy - y * sc]
  const period = Math.min(24, 7 * a ** 1.5)
  const clock = (mem.clock as number | undefined) ?? 0
  const now = still ? 0.12 : clock + c.dt / period
  mem.clock = now
  const orbit: [number, number][] = []
  for (let i = 0; i <= 360; i++) orbit.push(S(kepler(a, e, i / 360)))
  line(g, orbit, css(k.mid, 0.25), 1, [3, 5])
  // Equal areas in equal times: wedges swept over equal slices of the period.
  for (let i = 0; i < 6; i++) {
    const u0 = now - (i + 1) * 0.04, u1 = now - i * 0.04
    const wedge: [number, number][] = [[cx, cy]]
    for (let j = 0; j <= 12; j++) wedge.push(S(kepler(a, e, lerp(u0, u1, j / 12))))
    poly(g, wedge, css(i % 2 ? k.cool : k.mid, 0.16 * (1 - i / 6)))
  }
  const sunR = m === 'comet' ? 12 : 16
  glow(g, cx, cy, sunR * 4, m === 'comet' ? k.warm : k.cool, 0.5)
  dot(g, cx, cy, sunR, css(m === 'comet' ? k.warm : k.cool))
  const pos = kepler(a, e, now)
  const [px, py] = S(pos)
  const r = Math.hypot(pos[0], pos[1])
  // The pull: always at the centre, four times as strong at half the distance.
  const pull = Math.min(90, 46 / (r * r))
  arrow(g, px, py, px + ((cx - px) / (r * sc)) * pull, py + ((cy - py) / (r * sc)) * pull, css(k.warm), 2)
  glow(g, px, py, 16, k.text, 0.5)
  dot(g, px, py, 5, css(k.text))
  text(g, B.body, px + 10, py - 10, css(k.text, 0.8), 14, 'left', 'bottom', 500)
  text(g, B.centre, cx, cy + sunR + 8, css(k.text, 0.6), 13, 'center', 'top')
  void B
}

const G_ = 6.674e-11
const gravity_: Scene = {
  id: 'gravity',
  name: 'Newton’s law of gravity',
  who: 'Isaac Newton',
  year: 1687,
  eq: row(mi('F'), mo('='), mi('G'), frac(sub(mi('m'), mn('1')) + sub(mi('m'), mn('2')), sup(mi('d'), mn('2')))),
  media: [
    { id: 'moon', label: 'Moon', params: [side('v', 'launch speed', 1, 0.6, 1.38, 0.01, '×')] },
    { id: 'iss', label: 'Space station', params: [side('v', 'launch speed', 1, 0.6, 1.38, 0.01, '×')] },
    { id: 'comet', label: 'Comet', params: [side('v', 'launch speed', 1.4, 0.6, 1.4, 0.01, '×')] },
  ],
  facts: (p, m) => {
    const B = BODIES[m] ?? BODIES.moon
    // A launch at v times the circular speed gives an orbit of semi-major axis d/(2 − v²).
    const env = { G: G_, M: B.env.M, m: B.env.m, d: B.env.d, v: p.v }
    const ecc = { label: 'eccentricity', expr: 'abs(v^2-1)', env: { v: p.v }, digits: 3, swatch: 'mid' as const }
    if (m === 'comet')
      return [
        { label: p.v < 1 ? 'pull at aphelion' : 'pull at perihelion', expr: 'G*M*m/d^2', env, unit: 'N', digits: 3, swatch: 'warm' },
        { label: 'Halley’s period', expr: '2*pi*sqrt(a^3/(G*M))/31557600', env: { G: G_, M: B.env.M, a: B.env.a }, unit: 'years', digits: 3, swatch: 'cool' },
        ecc,
      ]
    return [
      { label: 'pull', expr: 'G*M*m/d^2', env, unit: 'N', digits: 3, swatch: 'warm' },
      m === 'iss'
        ? { label: 'period', expr: '2*pi*sqrt((d/(2-v^2))^3/(G*M))/60', env, unit: 'minutes', digits: 3, swatch: 'cool' }
        : { label: 'period', expr: '2*pi*sqrt((d/(2-v^2))^3/(G*(M+m)))/86400', env, unit: 'days', digits: 3, swatch: 'cool' },
      { label: 'speed at launch', expr: 'v*sqrt(G*M/d)/1000', env, unit: 'km/s', digits: 3, swatch: 'cool' },
      ecc,
    ]
  },
  draw: gravity,
}

// ---------------------------------------------------------------- i

function plane(c: Ctx) {
  const { g, box, k, t, still } = c
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2
  const R = Math.min(box.w, box.h) * 0.36
  line(g, [[cx - R * 1.3, cy], [cx + R * 1.3, cy]], css(k.mid, 0.35), 1)
  line(g, [[cx, cy - R * 1.3], [cx, cy + R * 1.3]], css(k.mid, 0.35), 1)
  g.strokeStyle = css(k.mid, 0.3)
  g.beginPath()
  g.arc(cx, cy, R, 0, TAU)
  g.stroke()
  const names = ['1', 'i', '−1', '−i']
  for (let q = 0; q < 4; q++) {
    const a = (q * Math.PI) / 2
    const lx = cx + Math.cos(a) * (R + 22), ly = cy - Math.sin(a) * (R + 22)
    text(g, names[q], lx, ly, css(k.text, 0.75), 18, 'center', 'middle', 500, true)
  }
  // Multiplying by i is a quarter turn; doing it twice is the half turn that is −1.
  const step = still ? 1.5 : t / 1.6
  const q = Math.floor(step)
  const f = ease(Math.min(1, (step - q) * 1.6))
  const ang = ((q + f) * Math.PI) / 2
  const trail = Math.max(0, ang - Math.PI)
  g.strokeStyle = css(k.warm, 0.5)
  g.lineWidth = 3
  g.beginPath()
  g.arc(cx, cy, R * 0.32, -trail, -ang, true)
  g.stroke()
  const px = cx + Math.cos(ang) * R, py = cy - Math.sin(ang) * R
  arrow(g, cx, cy, px, py, css(k.cool), 3, 12)
  glow(g, px, py, 18, k.cool, 0.5)
  const n = ((q % 4) + 4) % 4
  text(g, `${names[n]} × i = ${names[(n + 1) % 4]}`, box.x + box.w / 2, box.y + box.h - 4, css(k.text), 18, 'center', 'bottom', 500, true)
}

function current(c: Ctx) {
  const { g, box, k, t, still, p } = c
  const portrait = box.h > box.w
  const R = Math.min(portrait ? box.w * 0.3 : box.h * 0.32, box.w * 0.18)
  const cx = box.x + R + 20, cy = portrait ? box.y + R + 10 : box.y + box.h / 2
  const w = still ? 0 : t * 1.3
  line(g, [[cx - R * 1.2, cy], [cx + R * 1.2, cy]], css(k.mid, 0.3), 1)
  line(g, [[cx, cy - R * 1.2], [cx, cy + R * 1.2]], css(k.mid, 0.3), 1)
  g.strokeStyle = css(k.mid, 0.3)
  g.beginPath()
  g.arc(cx, cy, R, 0, TAU)
  g.stroke()
  // Voltage is a turning arrow; the current through a capacitor is the same arrow times i.
  const V: [number, number] = [Math.cos(w), Math.sin(w)]
  const I: [number, number] = [-V[1] * 0.7, V[0] * 0.7]
  arrow(g, cx, cy, cx + V[0] * R, cy - V[1] * R, css(k.warm), 3, 11)
  arrow(g, cx, cy, cx + I[0] * R, cy - I[1] * R, css(k.cool), 3, 11)
  const x0 = cx + R * 1.5, x1 = box.x + box.w - 10
  if (!portrait || true) {
    const wave = (amp: number, ph: number, col: string) => {
      const pts: [number, number][] = []
      for (let i = 0; i <= 200; i++) {
        const u = i / 200
        pts.push([x0 + u * (x1 - x0), cy - amp * R * Math.sin(w + ph - u * TAU * 1.5)])
      }
      line(g, pts, col, 2)
    }
    wave(1, 0, css(k.warm))
    wave(0.7, Math.PI / 2, css(k.cool))
    line(g, [[cx + V[0] * R, cy - V[1] * R], [x0, cy - V[1] * R]], css(k.warm, 0.3), 1, [2, 4])
    line(g, [[cx + I[0] * R, cy - I[1] * R], [x0, cy - I[1] * R]], css(k.cool, 0.3), 1, [2, 4])
  }
  text(g, 'voltage', x1, cy - R - 10, css(k.warm), 14, 'right', 'bottom')
  text(g, 'current', x1, cy + R + 10, css(k.cool), 14, 'right', 'top')
  void p
}

function turning(c: Ctx) {
  const { g, box, k, p, t, still } = c
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2
  const R = Math.min(box.w, box.h) * 0.34
  const th = (p.a * Math.PI) / 180
  // The heading is one complex number; turning is multiplying it, again and again.
  const n = still ? 6 : Math.floor((t * 2) % 14)
  for (let j = 0; j <= n; j++) {
    const a = j * th
    const x = cx + Math.cos(a) * R, y = cy - Math.sin(a) * R
    dot(g, x, y, 3, css(along(k, j / 14), 0.8))
    if (j) line(g, [[cx + Math.cos(a - th) * R, cy - Math.sin(a - th) * R], [x, y]], css(k.mid, 0.3), 1)
  }
  const a = n * th
  const hx = Math.cos(a), hy = Math.sin(a)
  g.save()
  g.translate(cx + hx * R, cy - hy * R)
  g.rotate(-a)
  poly(g, [[18, 0], [-10, 9], [-5, 0], [-10, -9]], css(k.warm), css(k.text, 0.6), 1)
  g.restore()
  arrow(g, cx, cy, cx + hx * R * 0.6, cy - hy * R * 0.6, css(k.cool), 2)
  text(g, `(cos θ + i sin θ)${n === 1 ? '' : supText(n)}`, cx, box.y + box.h - 4, css(k.text), 17, 'center', 'bottom', 500, true)
}
const supText = (n: number) => String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)])

const imaginary: Scene = {
  id: 'i',
  name: 'The square root of minus one',
  who: 'Leonhard Euler',
  year: 1750,
  eq: row(sup(mi('i'), mn('2')), mo('='), mo('−'), mn('1')),
  media: [
    { id: 'plane', label: 'Quarter turns' },
    { id: 'current', label: 'Alternating current', params: [{ key: 'f', label: 'mains', min: 50, max: 60, step: 10, def: 50, show: (v) => `${v} Hz` }] },
    { id: 'turn', label: 'Steering', params: [side('a', 'θ', 30, 5, 90, 1, '°')] },
  ],
  facts: (p, m) => {
    if (m === 'current')
      return [
        { label: 'ω', expr: '2*pi*f', env: { f: p.f }, unit: 'rad/s', digits: 5, swatch: 'warm' },
        { label: 'period', expr: '1000/f', env: { f: p.f }, unit: 'ms', swatch: 'warm' },
        { label: 'current', value: 'leads the voltage by a quarter turn', swatch: 'cool' },
      ]
    if (m === 'turn')
      return [
        { label: 'cos θ', expr: 'cos(a*pi/180)', env: { a: p.a }, digits: 5, swatch: 'cool' },
        { label: 'sin θ', expr: 'sin(a*pi/180)', env: { a: p.a }, digits: 5, swatch: 'cool' },
        { label: 'turns home', expr: '360/a', env: { a: p.a }, unit: 'steps', digits: 4, swatch: 'warm' },
      ]
    return [
      { label: 'i × i', value: '−1', kind: 'exact', swatch: 'warm' },
      { label: 'i⁴', value: '1', kind: 'exact', swatch: 'cool' },
    ]
  },
  draw: (c) => (c.m === 'current' ? current(c) : c.m === 'turn' ? turning(c) : plane(c)),
}

// ---------------------------------------------------------------- Euler's polyhedra

type V3 = [number, number, number]
interface Mesh {
  v: V3[]
  faces: number[][]
  edges: [number, number][]
}

/** Faces of the convex hull of points that are all its corners: every plane with all points on one side. */
function hull(v: V3[]): Mesh {
  const faces: number[][] = []
  const seen = new Set<string>()
  const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const n = v.length
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      for (let l = j + 1; l < n; l++) {
        let nn = cross(sub3(v[j], v[i]), sub3(v[l], v[i]))
        const len = Math.hypot(...nn)
        if (len < 1e-9) continue
        nn = [nn[0] / len, nn[1] / len, nn[2] / len]
        const d = dot3(nn, v[i])
        let above = 0, below = 0
        const on: number[] = []
        for (let q = 0; q < n; q++) {
          const s = dot3(nn, v[q]) - d
          if (s > 1e-6) above++
          else if (s < -1e-6) below++
          else on.push(q)
        }
        if (above && below) continue
        const key = on.join(',')
        if (seen.has(key)) continue
        seen.add(key)
        if (above) nn = [-nn[0], -nn[1], -nn[2]]
        const c0 = on.reduce<V3>((s, q) => [s[0] + v[q][0] / on.length, s[1] + v[q][1] / on.length, s[2] + v[q][2] / on.length], [0, 0, 0])
        const u = sub3(v[on[0]], c0)
        const w = cross(nn, u)
        on.sort((p, q) => {
          const dp = sub3(v[p], c0), dq = sub3(v[q], c0)
          return Math.atan2(dot3(dp, w), dot3(dp, u)) - Math.atan2(dot3(dq, w), dot3(dq, u))
        })
        faces.push(on)
      }
  return withEdges(v, faces)
}

function withEdges(v: V3[], faces: number[][]): Mesh {
  const es = new Map<string, [number, number]>()
  for (const f of faces)
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length]
      es.set(a < b ? `${a},${b}` : `${b},${a}`, a < b ? [a, b] : [b, a])
    }
  return { v, faces, edges: [...es.values()] }
}

const PHI = (1 + Math.sqrt(5)) / 2
function signs(p: V3): V3[] {
  const out: V3[] = []
  for (const sx of p[0] ? [1, -1] : [1]) for (const sy of p[1] ? [1, -1] : [1]) for (const sz of p[2] ? [1, -1] : [1]) out.push([p[0] * sx, p[1] * sy, p[2] * sz])
  return out
}
const cyclic = (p: V3): V3[] => [p, [p[1], p[2], p[0]], [p[2], p[0], p[1]]]
const norm = (vs: V3[]) => {
  const r = Math.max(...vs.map((p) => Math.hypot(...p)))
  return vs.map((p) => [p[0] / r, p[1] / r, p[2] / r] as V3)
}

const SOLIDS: [string, () => V3[]][] = [
  ['tetrahedron', () => [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]],
  ['cube', () => signs([1, 1, 1])],
  ['octahedron', () => cyclic([1, 0, 0]).flatMap(signs)],
  ['dodecahedron', () => [...signs([1, 1, 1]), ...cyclic([0, 1 / PHI, PHI]).flatMap(signs)]],
  ['icosahedron', () => cyclic([0, 1, PHI]).flatMap(signs)],
  ['football', () => [...cyclic([0, 1, 3 * PHI]), ...cyclic([1, 2 + PHI, 2 * PHI]), ...cyclic([PHI, 2, PHI ** 3])].flatMap(signs)],
]
const meshes = new Map<string, Mesh>()
function solid(name: string): Mesh {
  let m = meshes.get(name)
  if (!m) {
    const make = SOLIDS.find((s) => s[0] === name)![1]
    m = hull(norm(make()))
    meshes.set(name, m)
  }
  return m
}

function torus(n: number, m: number): Mesh {
  const v: V3[] = []
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const a = (i / n) * TAU, b = (j / m) * TAU
      const r = 0.62 + 0.3 * Math.cos(b)
      v.push([r * Math.cos(a), 0.3 * Math.sin(b), r * Math.sin(a)])
    }
  const faces: number[][] = []
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const i2 = (i + 1) % n, j2 = (j + 1) % m
      faces.push([i * m + j, i2 * m + j, i2 * m + j2, i * m + j2])
    }
  return withEdges(v, faces)
}

export function meshOf(m: string, p: P): Mesh {
  if (m === 'torus') return torus(Math.round(p.n), Math.round(p.r))
  if (m === 'ball') return solid('football')
  return solid(SOLIDS[Math.round(p.s)][0])
}

function polyhedra(c: Ctx) {
  const { g, box, k, p, t, m, still } = c
  const mesh = meshOf(m, p)
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2
  const R = Math.min(box.w, box.h) * (m === 'torus' ? 0.48 : 0.36)
  const a = still ? 0.6 : t * 0.4, b = m === 'torus' ? 0.7 : 0.35 + Math.sin(t * 0.23) * 0.2
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b)
  const P3 = mesh.v.map(([x, y, z]) => {
    const x1 = x * ca + z * sa, z1 = -x * sa + z * ca
    const y2 = y * cb - z1 * sb, z2 = y * sb + z1 * cb
    const s = 3 / (3 + z2)
    return [cx + x1 * R * s, cy - y2 * R * s, z2] as V3
  })
  // Count: corners, then edges, then faces, each lit in turn.
  const cyc = still ? 1 : (t % 11) / 9
  const nv = Math.floor(smooth(cyc / 0.3) * mesh.v.length)
  const ne = Math.floor(smooth((cyc - 0.3) / 0.3) * mesh.edges.length)
  const nf = Math.floor(smooth((cyc - 0.6) / 0.3) * mesh.faces.length)
  const order = mesh.faces.map((f, i) => ({ i, z: f.reduce((s, q) => s + P3[q][2], 0) / f.length })).sort((x, y) => y.z - x.z)
  for (const { i } of order) {
    const f = mesh.faces[i]
    const lit = i < nf
    const pts = f.map((q) => [P3[q][0], P3[q][1]] as [number, number])
    const front = (pts[1][0] - pts[0][0]) * (pts[2][1] - pts[0][1]) - (pts[1][1] - pts[0][1]) * (pts[2][0] - pts[0][0]) < 0
    poly(g, pts, css(lit ? along(k, (i % 12) / 11) : k.mid, lit ? (front ? 0.34 : 0.12) : 0.04))
  }
  mesh.edges.forEach(([i, j], q) => {
    const z = (P3[i][2] + P3[j][2]) / 2
    const lit = q < ne
    line(g, [[P3[i][0], P3[i][1]], [P3[j][0], P3[j][1]]], css(lit ? k.mid : k.text, (lit ? 0.9 : 0.35) * (z < 0.1 ? 1 : 0.45)), lit ? 1.8 : 1)
  })
  P3.forEach(([x, y, z], i) => {
    if (i < nv) dot(g, x, y, z < 0 ? 4 : 2.6, css(k.cool, z < 0 ? 1 : 0.5))
  })
  const V = mesh.v.length, E = mesh.edges.length, F = mesh.faces.length
  const done = nf === F
  const tally = `${nv} − ${ne} + ${nf}${done ? ` = ${V - E + F}` : ''}`
  text(g, tally, cx, box.y + box.h - 2, css(k.text), 20, 'center', 'bottom', 500)
}

const euler: Scene = {
  id: 'polyhedra',
  name: 'Euler’s formula for polyhedra',
  who: 'Leonhard Euler',
  year: 1751,
  eq: row(mi('V'), mo('−'), mi('E'), mo('+'), mi('F'), mo('='), mn('2')),
  media: [
    { id: 'solids', label: 'Platonic solids', params: [{ key: 's', label: 'solid', min: 0, max: 4, step: 1, def: 1, show: (v) => SOLIDS[Math.round(v)][0] }] },
    { id: 'ball', label: 'Football' },
    { id: 'torus', label: 'Doughnut', params: [{ key: 'n', label: 'around', min: 3, max: 24, step: 1, def: 12 }, { key: 'r', label: 'through', min: 3, max: 16, step: 1, def: 8 }] },
  ],
  facts: (p, m) => {
    const mesh = meshOf(m, p)
    const V = mesh.v.length, E = mesh.edges.length, F = mesh.faces.length
    return [
      { label: 'V', value: String(V), kind: 'exact', swatch: 'cool' },
      { label: 'E', value: String(E), kind: 'exact', swatch: 'mid' },
      { label: 'F', value: String(F), kind: 'exact', swatch: 'warm' },
      { label: 'V − E + F', value: String(V - E + F), kind: 'exact' },
    ]
  },
  draw: polyhedra,
}

// ---------------------------------------------------------------- Normal distribution

interface Spread {
  mu: number
  sd: number
  unit: string
  lo: number
  hi: number
  two?: boolean
}
const SPREADS: Record<string, Spread> = {
  height: { mu: 175, sd: 7.4, unit: 'cm', lo: 145, hi: 205 },
  scores: { mu: 65, sd: 12, unit: 'marks', lo: 20, hi: 110 },
  bolts: { mu: 10, sd: 0.02, unit: 'mm', lo: 9.92, hi: 10.08, two: true },
}

interface Galton {
  bins: number[]
  seen: number[]
  /** The line `over` was counted against. */
  x: number
  over: number
  fall: { v: number; y: number; x: number }[]
  r: () => number
}

function normal(c: Ctx) {
  const { g, box, k, p, m, mem, dt, still } = c
  const S = SPREADS[m] ?? SPREADS.height
  const NB = 48
  const st = keep<Galton>(mem, 'g', () => ({ bins: new Array(NB).fill(0), seen: [], x: p.x, over: 0, fall: [], r: rng(42) }))
  const x = p.x
  const outside = (v: number) => (S.two ? Math.abs(v - S.mu) > x : v > x)
  if (st.x !== x) Object.assign(st, { x, over: st.seen.filter(outside).length })
  const gb: Box = { x: box.x + 16, y: box.y + box.h * 0.12, w: box.w - 32, h: box.h * 0.86 }
  const { X, Y } = frame(gb, S.lo, S.hi, 0, 1)
  const binW = (S.hi - S.lo) / NB
  // New samples, falling into place.
  if (!still) {
    const n = st.seen.length
    const rate = n < 200 ? 30 : n < 2000 ? 90 : 160
    let add = rate * dt + ((mem.carry as number) ?? 0)
    while (add >= 1 && n + st.fall.length < 20000) {
      const v = S.mu + S.sd * gauss(st.r)
      st.fall.push({ v, y: gb.y - 10, x: X(v) })
      add -= 1
    }
    mem.carry = add
  }
  for (const f of st.fall) f.y += dt * gb.h * 1.6
  st.fall = st.fall.filter((f) => {
    if (f.y < gb.y + gb.h * 0.6) return true
    const b = Math.floor((f.v - S.lo) / binW)
    if (b >= 0 && b < NB) st.bins[b]++
    st.seen.push(f.v)
    if (outside(f.v)) st.over++
    return false
  })
  // Tail region.
  const pdf = (v: number) => Math.exp(-(((v - S.mu) / S.sd) ** 2) / 2)
  const shade = (from: number, to: number) => {
    const pts: [number, number][] = [[X(from), Y(0)]]
    for (let i = 0; i <= 60; i++) {
      const v = lerp(from, to, i / 60)
      pts.push([X(v), Y(pdf(v) * 0.92)])
    }
    pts.push([X(to), Y(0)])
    poly(g, pts, css(k.warm, 0.25))
  }
  if (S.two) {
    shade(S.lo, S.mu - x)
    shade(S.mu + x, S.hi)
  } else shade(x, S.hi)
  // Histogram as a density, so the bars rise to meet the bell. Below 150 samples the scale is held
  // at 150's, and the first few bars start short instead of towering.
  const unit = 0.92 / ((Math.max(st.seen.length, 150) * binW) / (S.sd * Math.sqrt(TAU)))
  for (let b = 0; b < NB; b++) {
    const v = S.lo + (b + 0.5) * binW
    const h = Math.min(1.05, st.bins[b] * unit)
    g.fillStyle = css(outside(v) ? k.warm : k.cool, 0.55)
    g.fillRect(X(S.lo + b * binW) + 1, Y(h), X(binW) - X(0) - 2, Y(0) - Y(h))
  }
  const curve: [number, number][] = []
  for (let i = 0; i <= 200; i++) {
    const v = lerp(S.lo, S.hi, i / 200)
    curve.push([X(v), Y(pdf(v) * 0.92)])
  }
  line(g, curve, css(k.text, 0.9), 2)
  for (const f of st.fall) dot(g, f.x, f.y, 2, css(k.text, 0.8))
  line(g, [[gb.x, Y(0)], [gb.x + gb.w, Y(0)]], css(k.mid, 0.4), 1)
  const mark = (v: number) => {
    line(g, [[X(v), Y(0)], [X(v), Y(1.02)]], css(k.warm), 1.5, [4, 4])
    text(g, `${sci(v, 4)} ${S.unit}`, X(v), Y(1.02) - 4, css(k.warm), 13, 'center', 'bottom')
  }
  if (S.two) {
    mark(S.mu - x)
    mark(S.mu + x)
  } else mark(x)
  for (let s = -3; s <= 3; s++) {
    const v = S.mu + s * S.sd
    if (v < S.lo || v > S.hi) continue
    line(g, [[X(v), Y(0)], [X(v), Y(0) + 5]], css(k.text, 0.5), 1)
    text(g, s === 0 ? 'μ' : `${s > 0 ? '+' : '−'}${Math.abs(s)}σ`, X(v), Y(0) + 8, css(k.text, 0.6), 12, 'center', 'top', 400, true)
  }
}

const normal_: Scene = {
  id: 'normal',
  name: 'The normal distribution',
  who: 'Carl Friedrich Gauss',
  year: 1810,
  eq: row(mi('Φ'), mo('('), mi('x'), mo(')'), mo('='), frac(mn('1'), `<mi>σ</mi><msqrt><mn>2</mn><mi>π</mi></msqrt>`), sup(mi('e'), row(mo('−'), frac(sup(row(mo('('), mi('x'), mo('−'), mi('μ'), mo(')')), mn('2')), row(mn('2'), sup(mi('σ'), mn('2'))))))),
  media: [
    { id: 'height', label: 'Heights', params: [side('x', 'taller than', 190, 150, 200, 0.5, ' cm')] },
    { id: 'scores', label: 'Exam scores', params: [side('x', 'above', 90, 30, 100, 1)] },
    { id: 'bolts', label: 'Factory bolts', params: [side('x', 'tolerance ±', 0.05, 0.01, 0.07, 0.001, ' mm')] },
  ],
  facts: (p, m) => {
    const S = SPREADS[m] ?? SPREADS.height
    const env = { x: p.x, u: S.mu, s: S.sd }
    return [
      S.two
        ? { label: 'rejected', expr: '100*(1-erf(x/(s*sqrt(2))))', env, unit: '%', digits: 4, swatch: 'warm', kind: 'numerical' }
        : { label: 'beyond', expr: '100*(1-erf((x-u)/(s*sqrt(2))))/2', env, unit: '%', digits: 4, swatch: 'warm', kind: 'numerical' },
      { label: 'μ, σ', value: `${S.mu}, ${S.sd} ${S.unit}`, swatch: 'cool' },
    ]
  },
  live: (mem) => {
    const st = mem.g as Galton | undefined
    const n = st?.seen.length
    if (!st || !n) return []
    return [{ label: 'measured', value: `${((100 * st.over) / n).toFixed(2)} % of ${n.toLocaleString('en-US').replace(/,/g, ' ')}`, kind: 'sampled', swatch: 'warm' }]
  },
  draw: normal,
}

// ---------------------------------------------------------------- Wave equation

/** A plucked string as d'Alembert saw it: two copies of the pluck running apart and reflecting. */
function string(c: Ctx) {
  const { g, box, k, p, t, still } = c
  const L = 1
  const q = p.q
  const pluck = (x: number) => (x < q ? x / q : (1 - x) / (1 - q))
  // Odd, period-2 extension, so the ends stay fixed.
  const F = (x: number) => {
    const y = ((x % 2) + 2) % 2
    return y <= 1 ? pluck(y) : -pluck(2 - y)
  }
  const T = still ? 0.15 : (t * 0.35) % 2
  const x0 = box.x + 20, x1 = box.x + box.w - 20
  const cy = box.y + box.h * 0.45
  const A = Math.min(box.h * 0.28, 120)
  const at = (u: number) => x0 + u * (x1 - x0)
  const curve = (f: (x: number) => number, col: string, w: number) => {
    const pts: [number, number][] = []
    for (let i = 0; i <= 240; i++) {
      const u = i / 240
      pts.push([at(u), cy - f(u) * A])
    }
    line(g, pts, col, w)
  }
  curve((x) => F(x - T) / 2, css(k.cool, 0.5), 1.5)
  curve((x) => F(x + T) / 2, css(k.warm, 0.5), 1.5)
  curve((x) => (F(x - T) + F(x + T)) / 2, css(k.text), 2.5)
  for (const u of [0, L]) {
    dot(g, at(u), cy, 5, css(k.mid))
  }
  // The fundamental and its overtones, as the ear hears them: amplitudes from the pluck point.
  const by = box.y + box.h * 0.82
  const bw = Math.min(28, (box.w - 40) / 16)
  for (let n = 1; n <= 12; n++) {
    const amp = Math.abs(Math.sin(n * Math.PI * q)) / (n * n)
    const h = amp * (box.h * 0.14) / 0.7
    g.fillStyle = css(along(k, n / 12), 0.8)
    g.fillRect(box.x + 20 + (n - 1) * (bw + 4), by - h, bw, h)
  }
  text(g, 'overtones', box.x + 20, by + 6, css(k.text, 0.55), 12, 'left', 'top')
}

function crowd(c: Ctx) {
  const { g, box, k, p, t, still } = c
  const rows = 6
  const cols = Math.floor(box.w / 14)
  const speed = p.c
  const lap = cols * 2.5
  const head = still ? cols * 0.4 : ((t * speed) % lap) - cols * 0.25
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < cols; i++) {
      const d = i - head - r * 0.6
      const u = Math.exp(-(d * d) / 8)
      const x = box.x + (i + 0.5) * (box.w / cols)
      const base = box.y + box.h * 0.3 + r * (box.h * 0.1)
      const y = base - u * box.h * 0.08
      line(g, [[x, base + box.h * 0.04], [x, y]], css(k.mid, 0.3 + 0.5 * u), 2)
      dot(g, x, y - 4, 3.2, css(along(k, u), 0.5 + 0.5 * u))
      if (u > 0.5) {
        line(g, [[x - 4, y + 2], [x - 6, y - 8]], css(k.warm, u), 1.5)
        line(g, [[x + 4, y + 2], [x + 6, y - 8]], css(k.warm, u), 1.5)
      }
    }
  }
}

function tsunami(c: Ctx) {
  const { g, box, k, p, t, still } = c
  const deep = p.d
  const x0 = box.x, x1 = box.x + box.w
  const seaY = box.y + box.h * 0.32
  const depth = (u: number) => (u < 0.62 ? deep : u < 0.95 ? lerp(deep, 10, smooth((u - 0.62) / 0.33)) : 10)
  const floorY = (u: number) => seaY + (Math.sqrt(depth(u)) / Math.sqrt(6000)) * box.h * 0.6
  // The pulse travels at √(g·depth) and grows as the water shoals.
  const dur = 9
  const tt = still ? 3 : t % dur
  const front = smooth(tt / dur) * 1.05
  const amp = (u: number) => 7 * (deep / Math.max(10, depth(u))) ** 0.25
  const pts: [number, number][] = []
  for (let i = 0; i <= 300; i++) {
    const u = i / 300
    const d = (u - front) * 26
    pts.push([lerp(x0, x1, u), seaY - amp(front) * Math.exp(-d * d)])
  }
  const fl: [number, number][] = []
  for (let i = 0; i <= 120; i++) fl.push([lerp(x0, x1, i / 120), floorY(i / 120)])
  poly(g, [...pts, ...fl.reverse()], css(k.cool, 0.18))
  line(g, pts, css(k.cool), 2)
  line(g, [...fl].reverse(), css(k.warm, 0.6), 2)
  const v = Math.sqrt(9.81 * depth(front)) * 3.6
  text(g, `${Math.round(v)} km/h`, lerp(x0, x1, Math.min(0.92, front)), seaY - amp(front) - 16, css(k.text), 15, 'center', 'bottom', 600)
  text(g, 'coast', x1 - 8, floorY(1) - 8, css(k.text, 0.6), 13, 'right', 'bottom')
}

const wave: Scene = {
  id: 'wave',
  name: 'The wave equation',
  who: 'Jean d’Alembert',
  year: 1746,
  eq: row(frac(sup(mo('∂'), mn('2')) + mi('u'), mo('∂') + sup(mi('t'), mn('2'))), mo('='), sup(mi('c'), mn('2')), frac(sup(mo('∂'), mn('2')) + mi('u'), mo('∂') + sup(mi('x'), mn('2')))),
  media: [
    { id: 'string', label: 'Guitar string', params: [side('T', 'tension', 72, 30, 120, 0.5, ' N'), side('q', 'pluck at', 0.3, 0.05, 0.5, 0.01)] },
    { id: 'crowd', label: 'Stadium wave', params: [side('c', 'speed', 20, 5, 40, 0.5, ' seats/s')] },
    { id: 'sea', label: 'Tsunami', params: [side('d', 'ocean depth', 4000, 200, 6000, 10, ' m')] },
  ],
  facts: (p, m): Fact[] => {
    if (m === 'crowd')
      return [
        { label: 'speed', expr: 'c*0.5', env: { c: p.c }, unit: 'm/s at 0.5 m a seat', swatch: 'warm' },
        { label: 'one lap', expr: '80000/c', env: { c: p.c }, unit: 's for 80 000 seats', digits: 3, swatch: 'cool' },
      ]
    if (m === 'sea')
      return [
        { label: 'speed offshore', expr: 'sqrt(g*d)*3.6', env: { g: 9.81, d: p.d }, unit: 'km/h', digits: 3, swatch: 'cool' },
        { label: 'at 10 m deep', expr: 'sqrt(g*10)*3.6', env: { g: 9.81 }, unit: 'km/h', digits: 3, swatch: 'warm' },
        { label: '1000 km in', expr: '1000/(sqrt(g*d)*3.6)', env: { g: 9.81, d: p.d }, unit: 'hours', digits: 3, swatch: 'mid' },
      ]
    // High E string: 648 mm scale, 0.40 g per metre.
    const env = { T: p.T, u: 0.000401, L: 0.648 }
    return [
      { label: 'c', expr: 'sqrt(T/u)', env, unit: 'm/s', digits: 4, swatch: 'cool' },
      { label: 'pitch', expr: 'sqrt(T/u)/(2*L)', env, unit: 'Hz', digits: 4, swatch: 'warm' },
      { label: 'tuned E₄', value: '329.6 Hz', swatch: 'mid' },
    ]
  },
  draw: (c) => (c.m === 'crowd' ? crowd(c) : c.m === 'sea' ? tsunami(c) : string(c)),
}

export const SCENES_A: Scene[] = [pythagoras, logarithms, calculus_, gravity_, wave, imaginary, euler, normal_]
