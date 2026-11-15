// Five of Ramanujan's discoveries, each drawn from the engine's exact answers: the taxicab
// numbers, partitions and their growth, his 1914 series for π, the −1/12 left by a smoothed
// 1 + 2 + 3 + ⋯, and the nested radical that equals 3.
import type { Big } from '@omd/math-core'
import { ask } from '../../lib/engine.ts'
import { along, css } from '../../lib/color.ts'
import { ml } from '../seventeen/scenes-a.ts'
import { type Box, type Ctx, ease, type Fact, font, frame, lerp, line, poly, type Scene, sci, text } from '../seventeen/kit.ts'

const { mi, mn, mo, sup, frac, row } = ml
const under = (b: string, s: string) => `<munderover>${b}${s}<mrow></mrow></munderover>`
const sqrt = (s: string) => `<msqrt>${s}</msqrt>`

/** 1 234 567, for integers of any length. */
const group = (s: string) => (s.length <= 4 ? s : s.replace(/\B(?=(\d{3})+(?!\d))/g, ' '))
const big = (b: Big) => BigInt(String(b))
/** log10 of a positive integer given exactly. */
function log10(b: Big): number {
  const s = String(b)
  return s.length <= 15 ? Math.log10(Number(s)) : Math.log10(Number(`${s.slice(0, 15)}e${s.length - 15}`))
}
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
/** Appear on a stagger: 0 before `at`, 1 a little after. */
const rise = (t: number, at: number, still: boolean, len = 0.5) => (still ? 1 : ease((t - at) / len))

// ---------------------------------------------------------------- 1729

interface CubeSums {
  n: number
  ways: [number, number][]
}
const TAXI_LIMIT = 100_000_000
let taxi: Promise<CubeSums[]> | null = null
const taxicabs = () =>
  (taxi ??= ask('number', { task: 'taxicab', limit: TAXI_LIMIT }).then((r) => {
    if (!r.ok) {
      taxi = null
      throw new Error(r.error.message)
    }
    return (r.result as unknown as { numbers: CubeSums[] }).numbers
  }))

/** A solid cube of side `s` (in units of `u` pixels) standing at (cx, by), turned by `yaw`. */
function cube(g: CanvasRenderingContext2D, cx: number, by: number, s: number, u: number, yaw: number, k: Ctx['k'], tint: number) {
  const pitch = 0.42
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
  const h = s / 2
  const P3 = (x: number, y: number, z: number): [number, number, number] => {
    const x1 = x * cy - z * sy
    const z1 = x * sy + z * cy
    const y2 = y * cp - z1 * sp
    const z2 = y * sp + z1 * cp
    return [cx + x1 * u, by - y2 * u, z2]
  }
  const v = [
    [-h, 0, -h], [h, 0, -h], [h, 0, h], [-h, 0, h],
    [-h, s, -h], [h, s, -h], [h, s, h], [-h, s, h],
  ].map(([x, y, z]) => P3(x, y, z))
  const faces: [number[], number][] = [
    [[0, 1, 2, 3], 0.25], [[4, 5, 6, 7], 1], [[0, 1, 5, 4], 0.55], [[2, 3, 7, 6], 0.7], [[1, 2, 6, 5], 0.45], [[0, 3, 7, 4], 0.8],
  ]
  const col = along(k, tint)
  faces
    .map(([f, light]) => ({ f, light, z: f.reduce((a, i) => a + v[i][2], 0) / 4 }))
    .sort((a, b) => a.z - b.z)
    .forEach(({ f, light }) => poly(g, f.map((i) => [v[i][0], v[i][1]]), css(col, 0.18 + 0.5 * light), css(col, 0.95), 1.2))
}

function taxicabDraw(c: Ctx) {
  const { g, box, k, p, t, still } = c
  const all = c.data as CubeSums[] | null
  if (!all) return
  const i = Math.min(all.length, Math.max(1, Math.round(p.i))) - 1
  const cur = all[i]
  const lineH = 44
  const top: Box = { x: box.x, y: box.y, w: box.w, h: box.h - lineH }
  // The cubes, two to a way, ways side by side.
  const ways = cur.ways
  const sides = ways.flat()
  const maxSide = Math.max(...sides)
  const plus = 1.1, eqGap = 2.2
  const span = ways.reduce((a, [x, y]) => a + x * 1.45 + y * 1.45 + plus * maxSide * 0.12, 0) + (ways.length - 1) * eqGap * maxSide * 0.12
  const u = Math.min((top.w * 0.9) / span, (top.h * 0.62) / (maxSide * 1.25))
  const by = top.y + top.h * 0.78
  let x = top.x + (top.w - span * u) / 2
  const yaw = still ? 0.6 : 0.6 + t * 0.25
  ways.forEach(([a, b], w) => {
    if (w > 0) {
      const gx = x + eqGap * maxSide * 0.12 * u * 0.5
      text(g, '=', gx, by - maxSide * u * 0.4, css(k.text, 0.8), 26, 'center')
      x += eqGap * maxSide * 0.12 * u
    }
    ;[a, b].forEach((s, j) => {
      if (j === 1) {
        text(g, '+', x + plus * maxSide * 0.06 * u, by - maxSide * u * 0.4, css(k.text, 0.6), 20, 'center')
        x += plus * maxSide * 0.12 * u
      }
      const grow = rise(t, 0.15 + w * 0.5 + j * 0.2, still, 0.7)
      const cx = x + s * 1.45 * u * 0.5
      if (grow > 0) cube(g, cx, by, s * grow, u, yaw + w, k, w / Math.max(1, ways.length - 1))
      const below = by + s * u * 0.3 * grow + 10
      text(g, `${s}³`, cx, below, css(k.text, 0.85 * Math.min(1, grow * 2)), 15, 'center', 'top')
      text(g, group(String(s ** 3)), cx, below + 20, css(k.text, 0.5 * Math.min(1, grow * 2)), 12, 'center', 'top')
      x += s * 1.45 * u
    })
  })
  // Every number below a hundred million that is two cubes in two ways, on a log scale.
  const ly = box.y + box.h - 14
  const L = (n: number) => box.x + 8 + ((Math.log10(n) - 3) / (Math.log10(TAXI_LIMIT) - 3)) * (box.w - 16)
  line(g, [[box.x + 8, ly], [box.x + box.w - 8, ly]], css(k.mid, 0.35), 1)
  g.fillStyle = css(k.text, 0.35)
  for (const q of all) g.fillRect(L(q.n) - 0.5, ly - 5, 1, 10)
  for (const q of all) if (q.ways.length > 2) g.fillRect(L(q.n) - 1, ly - 9, 2, 18)
  const cx = L(cur.n)
  g.fillStyle = css(k.warm)
  g.fillRect(cx - 1.5, ly - 12, 3, 24)
  text(g, group(String(cur.n)), Math.min(box.x + box.w - 8, Math.max(box.x + 8, cx)), ly - 16, css(k.warm), 13, cx < box.x + 60 ? 'left' : cx > box.x + box.w - 60 ? 'right' : 'center', 'bottom')
}

const taxicab: Scene = {
  id: 'taxicab',
  name: 'The taxicab number',
  short: '1729',
  who: 'Srinivasa Ramanujan, to G. H. Hardy',
  year: 1918,
  eq: row(mn('1729'), mo('='), sup(mn('1'), mn('3')), mo('+'), sup(mn('12'), mn('3')), mo('='), sup(mn('9'), mn('3')), mo('+'), sup(mn('10'), mn('3'))),
  media: [{ id: 'cubes', label: 'Cubes', params: [{ key: 'i', label: 'which', min: 1, max: 485, step: 1, def: 1, show: (v) => ordinal(Math.round(v)) }] }],
  load: () => taxicabs(),
  facts: (p, _m, data) => {
    const all = data as CubeSums[] | null
    if (!all) return []
    const i = Math.min(all.length, Math.max(1, Math.round(p.i))) - 1
    const cur = all[i]
    return [
      { label: 'number', value: group(String(cur.n)), kind: 'exact', swatch: 'warm' },
      ...cur.ways.map(([a, b], j): Fact => ({ label: j === 0 ? 'as cubes' : 'and', value: `${a}³ + ${b}³`, kind: 'exact' })),
      { label: 'smaller ones', value: String(i), kind: 'exact' },
    ]
  },
  draw: taxicabDraw,
  again: true,
}

// ---------------------------------------------------------------- partitions

interface Parts {
  counts: Big[]
  estimates: number[]
  list?: number[][]
}

function shapes(c: Ctx) {
  const { g, box, k, t, still } = c
  const d = c.data as Parts | null
  const list = d?.list
  if (!list) return
  const n = Math.round(c.p.n)
  const count = list.length
  let best = { cols: 1, cell: 0 }
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols)
    const cell = Math.min(box.w / (cols * (n + 1)), box.h / (rows * (n + 1)))
    if (cell > best.cell) best = { cols, cell }
  }
  const cell = Math.min(best.cell, 26)
  const cols = best.cols
  const rows = Math.ceil(count / cols)
  const slot = cell * (n + 1)
  const x0 = box.x + (box.w - cols * slot) / 2 + cell * 0.5
  const y0 = box.y + (box.h - rows * slot) / 2 + cell * 0.5
  const step = Math.min(0.06, 2.5 / count)
  list.forEach((parts, j) => {
    const a = rise(t, 0.1 + j * step, still, 0.35)
    if (a <= 0) return
    const ox = x0 + (j % cols) * slot
    const oy = y0 + Math.floor(j / cols) * slot + (1 - a) * cell
    const col = along(k, n > 1 ? (parts.length - 1) / (n - 1) : 0.5)
    g.globalAlpha = a
    parts.forEach((len, r) => {
      for (let q = 0; q < len; q++) {
        g.fillStyle = css(col, 0.55)
        g.fillRect(ox + q * cell + 0.5, oy + r * cell + 0.5, cell - 1, cell - 1)
      }
    })
    g.globalAlpha = 1
  })
}

function growth(c: Ctx) {
  const { g, box, k, t, still } = c
  const d = c.data as Parts | null
  if (!d) return
  const n = d.counts.length - 1
  const top = log10(d.counts[n])
  const plot: Box = { x: box.x + 30, y: box.y + 8, w: box.w - 40, h: box.h - 34 }
  const { X, Y } = frame(plot, 0, n, 0, Math.max(1, top * 1.05))
  line(g, [[plot.x, plot.y], [plot.x, plot.y + plot.h], [plot.x + plot.w, plot.y + plot.h]], css(k.mid, 0.35), 1)
  text(g, 'digits', plot.x + 6, plot.y, css(k.text, 0.55), 13, 'left', 'top', 400, true)
  text(g, 'n', plot.x + plot.w, plot.y + plot.h + 6, css(k.text, 0.55), 13, 'right', 'top', 400, true)
  for (let v = 0; v <= top; v += top > 20 ? 10 : top > 6 ? 2 : 1) {
    line(g, [[plot.x - 4, Y(v)], [plot.x, Y(v)]], css(k.text, 0.4), 1)
    text(g, String(v), plot.x - 7, Y(v), css(k.text, 0.5), 11, 'right')
  }
  const sweep = still ? 1 : ease(t / 2.2)
  const upto = Math.max(1, Math.round(n * sweep))
  const est: [number, number][] = []
  for (let j = 1; j <= upto; j++) est.push([X(j), Y(Math.log10(d.estimates[j]))])
  line(g, est, css(k.warm, 0.9), 2, [6, 5])
  const stride = Math.max(1, Math.floor(n / 220))
  g.fillStyle = css(k.cool)
  for (let j = 1; j <= upto; j += stride) {
    g.beginPath()
    g.arc(X(j), Y(log10(d.counts[j])), 2, 0, Math.PI * 2)
    g.fill()
  }
  if (sweep >= 1) {
    text(g, 'Hardy–Ramanujan', X(n), Y(Math.log10(d.estimates[n])) - 10, css(k.warm), 13, 'right', 'bottom')
    text(g, 'p(n), counted', X(n * 0.62), Y(log10(d.counts[Math.round(n * 0.62)])) + 12, css(k.cool), 13, 'left', 'top')
  }
}

/** Ramanujan's congruences, checked on the exact count. */
const CONGRUENCES: [number, number][] = [
  [5, 4],
  [7, 5],
  [11, 6],
]

const partitions: Scene = {
  id: 'partitions',
  name: 'Partitions',
  who: 'G. H. Hardy and Srinivasa Ramanujan',
  year: 1918,
  eq: row(mi('p'), mo('('), mi('n'), mo(')'), mo('∼'), frac(mn('1'), row(mn('4'), mi('n'), sqrt(mn('3')))), sup(mi('e'), row(mi('π'), sqrt(frac(row(mn('2'), mi('n')), mn('3')))))),
  media: [
    { id: 'shapes', label: 'Every way', params: [{ key: 'n', label: 'n', min: 1, max: 12, step: 1, def: 6 }] },
    { id: 'growth', label: 'Growth', params: [{ key: 'n', label: 'up to n', min: 10, max: 1000, step: 1, def: 200 }] },
  ],
  load: async (p) => {
    const r = await ask('number', { task: 'partitions', n: Math.round(p.n) })
    return r.ok ? r.result : null
  },
  facts: (p, _m, data) => {
    const d = data as Parts | null
    if (!d) return []
    const n = Math.round(p.n)
    const exact = d.counts[n]
    const est = d.estimates[n]
    const out: Fact[] = [
      { label: `p(${n})`, value: group(String(exact)), kind: 'exact', swatch: 'cool' },
      { label: 'estimate', value: sci(est, 6), kind: 'numerical', swatch: 'warm' },
      { label: 'estimate ÷ p', value: (est / Number(String(exact))).toFixed(4), kind: 'numerical' },
    ]
    for (const [q, r] of CONGRUENCES) {
      if (n % q === r) out.push({ label: `p(${n}) mod ${q}`, value: String(big(exact) % BigInt(q)), kind: 'exact' })
    }
    return out
  },
  draw: (c) => (c.m === 'shapes' ? shapes(c) : growth(c)),
  again: true,
}

// ---------------------------------------------------------------- π

interface Partial {
  digits: string
  correct: number
}
const PLACES = 120

function piDraw(c: Ctx) {
  const { g, box, k, t, still } = c
  const parts = (c.data as Partial[] | null) ?? []
  if (!parts.length) return
  const left = 34
  const cw = (box.w - left - 4) / (PLACES + 2)
  const rh = Math.min(30, box.h / parts.length)
  const y0 = box.y + (box.h - rh * parts.length) / 2
  const glyphs = cw >= 7.5
  const size = Math.min(15, cw * 1.45, rh * 0.7)
  parts.forEach((part, r) => {
    const y = y0 + r * rh
    const at = 0.15 + r * 0.35
    const a = rise(t, at, still, 0.3)
    if (a <= 0) return
    text(g, String(r + 1), box.x + left - 10, y + rh / 2, css(k.text, 0.5 * a), 12, 'right')
    const dec = part.digits.split('.')[1] ?? ''
    const lit = still ? PLACES : Math.floor(((t - at) / 0.8) * PLACES)
    g.font = font(size, 400, false, true)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (let q = 0; q < PLACES; q++) {
      const x = box.x + left + (q + 2) * cw
      const good = q < part.correct
      const on = q < lit
      if (glyphs) {
        g.fillStyle = good ? css(on ? k.mid : k.text, on ? 1 : 0.25) : css(k.text, q === part.correct ? 0.6 : 0.16)
        g.fillText(dec[q] ?? '', x + cw / 2, y + rh / 2)
      } else {
        g.fillStyle = good ? css(k.mid, on ? 0.85 : 0.2) : css(k.text, q === part.correct ? 0.4 : 0.08)
        g.fillRect(x + 0.5, y + rh * 0.2, Math.max(0.5, cw - 1), rh * 0.6)
      }
    }
    if (glyphs) {
      g.fillStyle = css(k.mid)
      g.fillText('3.', box.x + left + cw, y + rh / 2)
    }
    if (part.correct < PLACES && lit > part.correct) {
      const x = box.x + left + (part.correct + 2) * cw
      line(g, [[x, y + 3], [x, y + rh - 3]], css(k.warm, 0.9), 1.5)
    }
  })
}

const pi: Scene = {
  id: 'pi',
  name: 'A series for π',
  short: 'π',
  who: 'Srinivasa Ramanujan',
  year: 1914,
  eq: row(frac(mn('1'), mi('π')), mo('='), frac(row(mn('2'), sqrt(mn('2'))), mn('9801')), under(mo('∑'), row(mi('k'), mo('='), mn('0'))), frac(row(mo('('), mn('4'), mi('k'), mo(')!'), mo('('), mn('1103'), mo('+'), mn('26390'), mi('k'), mo(')')), row(sup(row(mo('('), mi('k'), mo('!'), mo(')')), mn('4')), sup(mn('396'), row(mn('4'), mi('k')))))),
  media: [{ id: 'digits', label: 'Digits', params: [{ key: 'n', label: 'terms', min: 1, max: 14, step: 1, def: 8 }] }],
  load: async (p) => {
    const r = await ask('number', { task: 'ramanujan-pi', terms: Math.round(p.n), places: PLACES })
    return r.ok ? (r.result as unknown as { partials: Partial[] }).partials : null
  },
  facts: (p, _m, data) => {
    const parts = data as Partial[] | null
    if (!parts?.length) return []
    const last = parts[parts.length - 1]
    const prev = parts.length > 1 ? parts[parts.length - 2].correct : 0
    return [
      { label: 'terms', value: String(Math.round(p.n)), kind: 'exact' },
      { label: 'correct decimals', value: String(last.correct), kind: 'exact', swatch: 'mid' },
      { label: 'the last term added', value: `${last.correct - prev} decimals`, kind: 'exact' },
      { label: 'π ≈', value: `${last.digits.slice(0, 32)}…`, kind: 'exact' },
    ]
  },
  draw: piDraw,
  again: true,
}

// ---------------------------------------------------------------- −1/12

/** Σ n e^(−n/N), summed in closed form. */
const smoothSum = (N: number) => {
  const q = Math.exp(-1 / N)
  return q / (1 - q) ** 2
}

function twelfth(c: Ctx) {
  const { g, box, k, p, t, still, m } = c
  const N = Math.round(p.N)
  const smooth = m === 'smooth'
  const phone = box.w < 520
  const barsBox: Box = { x: box.x, y: box.y, w: box.w, h: box.h * (phone ? 0.5 : 0.56) }
  const lowBox: Box = { x: box.x + 34, y: box.y + barsBox.h + 34, w: box.w - 44, h: box.h - barsBox.h - 52 }
  // The terms, each weighted.
  const M = smooth ? Math.min(Math.ceil(N * 9), 600) : N
  const w = (n: number) => (smooth ? n * Math.exp(-n / N) : n)
  const peak = smooth ? N / Math.E : N
  const bw = barsBox.w / M
  const grow = still ? M : Math.min(M, (t / 2) * M)
  let total = 0
  for (let n = 1; n <= M; n++) {
    if (n > grow + 1) break
    const a = Math.min(1, grow - n + 1)
    const h = (w(n) / peak) * barsBox.h * 0.8 * a
    total += w(n) * a
    g.fillStyle = css(along(k, n / M), 0.6)
    g.fillRect(barsBox.x + (n - 1) * bw + (bw > 3 ? 0.5 : 0), barsBox.y + barsBox.h - h, Math.max(0.6, bw - (bw > 3 ? 1 : 0)), h)
    if (smooth) {
      // The weight e^(−n/N) that tames the term, faint above the bar.
      const hw = Math.exp(-n / N) * barsBox.h * 0.8
      g.fillStyle = css(k.text, 0.08)
      g.fillRect(barsBox.x + (n - 1) * bw, barsBox.y + barsBox.h - hw, Math.max(0.6, bw), 1.2)
    }
  }
  text(g, `running total ${sci(total, 7)}`, barsBox.x + barsBox.w, barsBox.y + 4, css(k.text, 0.75), 13, 'right', 'top')
  line(g, [[barsBox.x, barsBox.y + barsBox.h], [barsBox.x + barsBox.w, barsBox.y + barsBox.h]], css(k.mid, 0.4), 1)
  // What is left once the growth is taken away, for every cutoff up to 60.
  const rest = (n: number) => (smooth ? smoothSum(n) - n * n : 0)
  const { X, Y } = frame(lowBox, 1, 60, -0.3, 0.12)
  line(g, [[lowBox.x, Y(0)], [lowBox.x + lowBox.w, Y(0)]], css(k.mid, 0.35), 1)
  line(g, [[lowBox.x, Y(-1 / 12)], [lowBox.x + lowBox.w, Y(-1 / 12)]], css(k.warm, 0.8), 1.2, [5, 5])
  text(g, '−1/12', lowBox.x - 6, Y(-1 / 12), css(k.warm), 12, 'right')
  text(g, '0', lowBox.x - 6, Y(0), css(k.text, 0.5), 12, 'right')
  text(g, smooth ? 'total − N²' : 'total − N²/2 − N/2', lowBox.x + 4, lowBox.y - 8, css(k.text, 0.55), 13, 'left', 'bottom', 400, true)
  text(g, 'N', lowBox.x + lowBox.w, lowBox.y + lowBox.h + 6, css(k.text, 0.55), 13, 'right', 'top', 400, true)
  const pts: [number, number][] = []
  for (let n = 1; n <= 60; n++) pts.push([X(n), Y(Math.max(-0.3, rest(n)))])
  line(g, pts, css(k.cool, 0.85), 1.8)
  g.fillStyle = css(k.cool)
  g.beginPath()
  g.arc(X(N), Y(Math.max(-0.3, rest(N))), 4.5, 0, Math.PI * 2)
  g.fill()
}

const zeta: Scene = {
  id: 'twelfth',
  name: '1 + 2 + 3 + ⋯',
  short: '−1/12',
  who: 'Srinivasa Ramanujan, to G. H. Hardy',
  year: 1913,
  eq: row(under(mo('∑'), row(mi('n'), mo('≥'), mn('1'))), mi('n'), sup(mi('e'), row(mo('−'), mi('n'), mo('/'), mi('N'))), mo('='), sup(mi('N'), mn('2')), mo('−'), frac(mn('1'), mn('12')), mo('+'), row(mi('O'), mo('('), sup(mi('N'), mn('−2')), mo(')'))),
  media: [
    { id: 'smooth', label: 'Smooth cutoff', params: [{ key: 'N', label: 'cutoff N', min: 1, max: 60, step: 1, def: 12 }] },
    { id: 'sharp', label: 'Sharp cutoff', params: [{ key: 'N', label: 'cutoff N', min: 1, max: 60, step: 1, def: 12 }] },
  ],
  facts: (p, m) => {
    const env = { N: Math.round(p.N) }
    return m === 'smooth'
      ? [
          { label: 'total', expr: 'e^(-1/N)/(1-e^(-1/N))^2', env, digits: 8, kind: 'numerical', swatch: 'cool' },
          { label: 'total − N²', expr: 'e^(-1/N)/(1-e^(-1/N))^2 - N^2', env, digits: 6, kind: 'numerical', swatch: 'warm' },
          { label: 'ζ(−1)', value: '−1/12 = −0.08333…', kind: 'exact' },
        ]
      : [
          { label: 'total', expr: 'N*(N+1)/2', env, digits: 12, kind: 'exact', swatch: 'cool' },
          { label: 'total − N²/2 − N/2', expr: 'N*(N+1)/2 - N^2/2 - N/2', env, kind: 'exact', swatch: 'warm' },
        ]
  },
  draw: twelfth,
  again: true,
}

// ---------------------------------------------------------------- the nested radical

const MAX_DEPTH = 24
/** √(1 + 2√(1 + 3√(⋯ √(1 + (d+1)·1)))), as the engine reads it. */
function radicalExpr(d: number) {
  let inner = '1'
  for (let j = d + 1; j >= 2; j--) inner = `sqrt(1+${j}*${inner})`
  return inner
}
function radicalValue(d: number) {
  let v = 1
  for (let j = d + 1; j >= 2; j--) v = Math.sqrt(1 + j * v)
  return v
}

function radical(c: Ctx) {
  const { g, box, k, p, t, still } = c
  const d = Math.round(p.d)
  const phone = box.w < 560
  const left: Box = phone ? { x: box.x, y: box.y, w: box.w, h: box.h * 0.42 } : { x: box.x, y: box.y, w: box.w * 0.54, h: box.h }
  const right: Box = phone ? { x: box.x + 30, y: box.y + box.h * 0.5, w: box.w - 40, h: box.h * 0.46 } : { x: box.x + box.w * 0.6 + 30, y: box.y + 20, w: box.w * 0.4 - 40, h: box.h - 50 }
  // The radical itself, each level smaller, drawn as far as the eye can follow.
  const shrink = 0.8
  const levels = Math.min(d, 9)
  g.font = font(100)
  const unitW = (j: number) => 0.62 + g.measureText(`1 + ${j + 1}`).width / 100 + 0.18
  let span = 0
  for (let j = 0; j < levels; j++) span += unitW(j + 1) * shrink ** j
  span += 0.5 * shrink ** levels
  const s0 = Math.min((left.w * 0.94) / span, left.h * 0.42)
  const base = left.y + left.h * 0.62
  const R = left.x + span * s0 + 6
  let x = left.x + 4
  for (let j = 0; j < levels; j++) {
    const s = s0 * shrink ** j
    const a = rise(t, 0.1 + j * 0.3, still, 0.4)
    if (a <= 0) break
    const topY = base - s * 0.92
    g.strokeStyle = css(along(k, j / Math.max(1, levels - 1)), a)
    g.lineWidth = Math.max(1, s * 0.045)
    g.lineJoin = 'round'
    g.beginPath()
    g.moveTo(x, base - s * 0.32)
    g.lineTo(x + s * 0.12, base - s * 0.38)
    g.lineTo(x + s * 0.3, base + s * 0.12)
    g.lineTo(x + s * 0.55, topY)
    g.lineTo(lerp(x + s * 0.55, R, a), topY)
    g.stroke()
    x += s * 0.62
    text(g, `1 + ${j + 2}`, x, base, css(k.text, a), s, 'left', 'alphabetic')
    g.font = font(s)
    x += g.measureText(`1 + ${j + 2}`).width + s * 0.18
  }
  if (rise(t, 0.1 + levels * 0.3, still) > 0) text(g, d > levels ? '⋯' : '1', x, base, css(k.text, 0.7), s0 * shrink ** levels, 'left', 'alphabetic')
  // The values as the radical deepens, closing on 3.
  const { X, Y } = frame(right, 0, MAX_DEPTH + 1, 1.5, 3.1)
  line(g, [[right.x, right.y], [right.x, right.y + right.h], [right.x + right.w, right.y + right.h]], css(k.mid, 0.35), 1)
  line(g, [[right.x, Y(3)], [right.x + right.w, Y(3)]], css(k.warm, 0.85), 1.2, [5, 5])
  text(g, '3', right.x - 6, Y(3), css(k.warm), 13, 'right')
  text(g, '1.5', right.x - 6, Y(1.5), css(k.text, 0.5), 11, 'right')
  text(g, 'depth', right.x + right.w, right.y + right.h + 6, css(k.text, 0.55), 13, 'right', 'top', 400, true)
  const shown = still ? d : Math.min(d, Math.floor(t * 4) + 1)
  for (let j = 1; j <= shown; j++) {
    g.fillStyle = css(j === d ? k.warm : k.cool, j === d ? 1 : 0.8)
    g.beginPath()
    g.arc(X(j), Y(radicalValue(j)), j === d ? 4.5 : 3, 0, Math.PI * 2)
    g.fill()
  }
}

const nested: Scene = {
  id: 'radical',
  name: 'A nested radical',
  short: 'Radical',
  who: 'Srinivasa Ramanujan',
  year: 1911,
  eq: row(mn('3'), mo('='), sqrt(row(mn('1'), mo('+'), mn('2'), sqrt(row(mn('1'), mo('+'), mn('3'), sqrt(row(mn('1'), mo('+'), mn('4'), sqrt(row(mn('1'), mo('+'), mo('⋯')))))))))),
  media: [{ id: 'depth', label: 'Depth', params: [{ key: 'd', label: 'depth', min: 1, max: MAX_DEPTH, step: 1, def: 6 }] }],
  facts: (p) => {
    const e = radicalExpr(Math.round(p.d))
    return [
      { label: 'value', expr: e, digits: 12, kind: 'numerical', swatch: 'warm' },
      { label: 'short of 3 by', expr: `3-${e}`, digits: 4, kind: 'numerical' },
      { label: 'because', value: 'n + 1 = √(1 + n(n + 2))', kind: 'exact' },
    ]
  },
  draw: radical,
  again: true,
}

export const RAMANUJAN: Scene[] = [taxicab, partitions, pi, zeta, nested]
