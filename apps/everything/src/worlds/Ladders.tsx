// Ladders: a function with the functions it is built from and builds. Down one ladder each
// card is the slope of the one above; down another each is the area under the one above;
// in two variables the partial derivatives fan out in a triangle. One cursor runs through
// every card, so the tangent drawn on one card is the value read on the next.
import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { EngineErrorShape, Formatted, LadderRung, Verdict } from '@omd/math-core'
import { channel } from '../lib/engine.ts'
import { along, css, type Inks, mix } from '../lib/color.ts'
import { fit, reducedMotion, useDebounced, useFrame } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Field, Problem, Segmented, Sep, Slider, Tools, useInks } from '../lib/ui.tsx'
import { MathView } from '../lib/Math.tsx'
import { fmt } from '../lib/view.ts'

type Scene = 'derivatives' | 'integrals' | 'partials'
const SCENES = [
  ['derivatives', 'Derivatives'],
  ['integrals', 'Integrals'],
  ['partials', 'Partials'],
] as const

interface Preset {
  expr: string
  label: string
  range: [number, number]
}
const PRESETS: Record<Scene, Preset[]> = {
  derivatives: [
    { expr: '(1 + tanh t)/2', label: 'step', range: [-4, 4] },
    { expr: 'e^(-t^2)', label: 'bump', range: [-3, 3] },
    { expr: 'sin t', label: 'sin t', range: [0, 12.566] },
    { expr: 't^3', label: 't³', range: [-2, 2] },
    { expr: 'atan(2t)', label: 'atan', range: [-3, 3] },
  ],
  integrals: [
    { expr: 'cos t', label: 'cos t', range: [0, 12.566] },
    { expr: 'e^(-t^2)', label: 'bump', range: [-3, 3] },
    { expr: '1', label: '1', range: [0, 2] },
    { expr: 'tanh(6 sin t)', label: 'square', range: [0, 12.566] },
    { expr: 't e^(-t)', label: 'pulse', range: [0, 8] },
  ],
  partials: [
    { expr: 'x^2 - y^2', label: 'saddle', range: [-2, 2] },
    { expr: 'e^(-(x^2 + y^2))', label: 'hill', range: [-2, 2] },
    { expr: 'sin x cos y', label: 'egg box', range: [-3.1416, 3.1416] },
    { expr: 'x^3 - 3x y^2', label: 'monkey', range: [-1.5, 1.5] },
    { expr: 'x y e^(-(x^2 + y^2)/2)', label: 'clover', range: [-3, 3] },
  ],
}
const ORDERS: Record<Scene, [number, number, number]> = { derivatives: [1, 8, 6], integrals: [1, 5, 4], partials: [1, 3, 2] }

const DERIVED = ['Position', 'Velocity', 'Acceleration', 'Jerk', 'Snap', 'Crackle', 'Pop', 'Lock', 'Drop']
const SYMBOL = ['x', 'v', 'a', 'j', 's', 'c', 'p']
const INTEGRATED = ['Position', 'Absement', 'Absity', 'Abseleration', 'Abserk', 'Absounce']

// ---------- notation, as MathML built from fixed pieces and numbers ----------

const mi = (s: string) => `<mi>${s}</mi>`
const mn = (n: number | string) => `<mn>${n}</mn>`
const mo = (s: string) => `<mo>${s}</mo>`
const sup = (b: string, e: string) => `<msup><mrow>${b}</mrow><mrow>${e}</mrow></msup>`
const frac = (a: string, b: string) => `<mfrac><mrow>${a}</mrow><mrow>${b}</mrow></mfrac>`
const sym = (k: number) => (k < SYMBOL.length ? mi(SYMBOL[k]) : sup(mi('x'), `${mo('(')}${mn(k)}${mo(')')}`))
const dpow = (k: number, of: string, v = 't') => frac(`${k > 1 ? sup(mi('d'), mn(k)) : mi('d')}${of}`, `${mi('d')}${k > 1 ? sup(mi(v), mn(k)) : mi(v)}`)

function derivativeChain(k: number): string {
  if (k === 0) return `${mi('x')}${mo('(')}${mi('t')}${mo(')')}`
  const parts = [sym(k)]
  for (let j = 1; j <= k; j++) {
    const base = k - j
    if (base >= SYMBOL.length) continue
    parts.push(dpow(j, sym(base)))
  }
  return parts.join(mo('='))
}

const anti = (k: number) => (k === 0 ? mi('x') : sup(mi('x'), `${mo('(')}${mo('−')}${mn(k)}${mo(')')}`))
const int = (t0: string) => `<msubsup>${mo('∫')}<mrow>${t0}</mrow>${mi('t')}</msubsup>`

function integralChain(k: number, t0: number): string {
  if (k === 0) return `${mi('x')}${mo('(')}${mi('t')}${mo(')')}`
  const a = mn(fmt(t0, 4).replace('-', '−'))
  const once = `${anti(k)}${mo('=')}${int(a)}${anti(k - 1)}${mo('(')}${mi('τ')}${mo(')')}${mi('d')}${mi('τ')}`
  if (k === 1) return once
  // Cauchy's formula for repeated integration: k integrals collapse into one.
  const kernel = k - 1 > 1 ? sup(`${mo('(')}${mi('t')}${mo('−')}${mi('τ')}${mo(')')}`, mn(k - 1)) : `${mo('(')}${mi('t')}${mo('−')}${mi('τ')}${mo(')')}`
  return `${once}${mo('=')}${k > 2 ? frac(mn(1), `${mn(k - 1)}${mo('!')}`) : ''}${int(a)}${kernel}${mi('x')}${mo('(')}${mi('τ')}${mo(')')}${mi('d')}${mi('τ')}`
}

function partialName(i: number, j: number): string {
  const n = i + j
  if (n === 0) return mi('f')
  const d = mo('∂')
  const top = `${n > 1 ? sup(d, mn(n)) : d}${mi('f')}`
  const v = (s: string, p: number) => (p === 0 ? '' : `${d}${p > 1 ? sup(mi(s), mn(p)) : mi(s)}`)
  return frac(top, `${v('y', j)}${v('x', i)}`)
}

function Notation({ mathml, label }: { mathml: string; label: string }) {
  return <span className="math" role="math" aria-label={label} dangerouslySetInnerHTML={{ __html: `<math aria-hidden="true" display="inline">${mathml}</math>` }} />
}

// ---------- samples ----------

/** Samples as a typed array, NaN where the function is undefined. */
const dense = (vs: (number | null)[]) => Float64Array.from(vs, (v) => (v == null ? NaN : v))

/** Linear reading between samples at u in [0, 1]; NaN next to a gap. */
const sampleAt = (vs: ArrayLike<number>, u: number) => {
  const p = Math.max(0, Math.min(1, u)) * (vs.length - 1)
  const i = Math.min(vs.length - 2, Math.floor(p))
  return vs[i] + (vs[i + 1] - vs[i]) * (p - i)
}

/** The vertical window of one card: from zero to the curve's reach, both sides when it crosses. */
function span(r: LadderRung): [number, number] {
  let lo = Math.min(0, r.min ?? 0)
  let hi = Math.max(0, r.max ?? 0)
  if (hi - lo < 1e-9 * (1 + Math.abs(hi))) [lo, hi] = [lo - 1, hi + 1]
  const pad = (hi - lo) * 0.08
  return [lo - (lo < 0 ? pad : 0), hi + (hi > 0 ? pad : 0)]
}

/**
 * Where a sampled curve crosses zero and where it turns, as fractional sample indices.
 * A turn on one card sits over a zero on the next, which is the whole point of the ladder.
 */
function landmarks(vs: Float64Array, lo: number, hi: number): { zeros: number[]; turns: number[] } {
  const zeros: number[] = []
  const turns: number[] = []
  const reach = Math.max(Math.abs(lo), Math.abs(hi))
  if (!(reach > 1e-12)) return { zeros, turns }
  const flat = 1e-9 * (hi - lo || reach)
  for (let i = 0; i + 1 < vs.length; i++) {
    const a = vs[i]
    const b = vs[i + 1]
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue
    if (a * b < 0) zeros.push(i + a / (a - b))
    else if (a === 0 && i > 0 && vs[i - 1] * b < 0) zeros.push(i)
    if (i === 0) continue
    const p = vs[i - 1]
    const d1 = a - p
    const d2 = b - a
    if (d1 * d2 < 0 && Math.abs(d1) > flat && Math.abs(d2) > flat) {
      const k = p - 2 * a + b
      turns.push(i + (k ? Math.max(-0.5, Math.min(0.5, (p - b) / (2 * k))) : 0))
    }
  }
  // A curve that wiggles faster than the samples would only scatter marks.
  return { zeros: zeros.length > 40 ? [] : zeros, turns: turns.length > 40 ? [] : turns }
}

// ---------- reading numbers ----------

const FIG = ' ' // a space as wide as a digit

/**
 * One fixed layout for every value a card can show: the same decimals, a slot for the sign and
 * the same width, so the digits change in place instead of jostling.
 */
function reader(lo: number, hi: number): { width: number; text: (v: number) => string } {
  const m = Math.max(Math.abs(lo), Math.abs(hi))
  let body: (a: number) => string
  if (!(m > 0) || !Number.isFinite(m)) body = (a) => a.toFixed(3)
  else if (m >= 1e5 || m < 1e-3) {
    const e = Math.floor(Math.log10(m))
    const tail = `e${e < 0 ? '−' : ''}${Math.abs(e)}`
    body = (a) => (a / 10 ** e).toFixed(3) + tail
  } else {
    const d = Math.max(0, Math.min(4, 3 - Math.floor(Math.log10(m))))
    body = (a) => a.toFixed(d)
  }
  const width = 1 + body(m || 0).length
  return {
    width,
    text: (v) => {
      if (!Number.isFinite(v)) return '—'.padStart(width, FIG)
      const s = body(Math.abs(v))
      return ((v < 0 && /[1-9]/.test(s) ? '−' : FIG) + s).padStart(width, FIG)
    },
  }
}

// ---------- motion ----------

interface Spring {
  x: number
  v: number
}

/** Moves a spring towards a target, critically damped so it glides in and never overshoots. */
function chase(s: Spring, to: number, dt: number, w: number) {
  if (dt <= 0) return
  const k = w * dt
  const e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k)
  const d = s.x - to
  const tmp = (s.v + w * d) * dt
  s.v = (s.v - w * tmp) * e
  s.x = to + (d + tmp) * e
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const easeOut = (a: number) => 1 - (1 - clamp01(a)) ** 3
const SWEEP = 0.06 // of the range per second
const FADE = 0.02 // of the range spent fading out at the end, and again fading in at the start
const MORPH = 420 // ms for one result to turn into the next
const PAD = 4

type Line = LadderRung & { order: number; expr?: Formatted }
type Cell = LadderRung & { dx: number; dy: number; expr: Formatted }
type Out =
  | { scene: 'derivatives' | 'integrals'; rungs: Line[]; range: [number, number]; stopped?: boolean; errorEstimate?: number }
  | { scene: 'partials'; cells: Cell[]; n: number; range: [number, number]; mixed: Verdict | null }

// ---------- the world ----------

export default function Ladders({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [scene, setSceneRaw] = useState<Scene>(() => qstr(query, 's', 'derivatives', ['derivatives', 'integrals', 'partials']))
  const first = PRESETS[scene][0]
  const [expr, setExpr] = useState(() => qstr(query, 'f', first.expr))
  const [range, setRange] = useState<[number, number]>(() => {
    const a = qnum(query, 'a', first.range[0], -100, 100)
    const b = qnum(query, 'b', first.range[1], -100, 100)
    return a < b ? [a, b] : first.range
  })
  const [order, setOrder] = useState(() => Math.round(qnum(query, 'n', ORDERS[scene][2], ORDERS[scene][0], ORDERS[scene][1])))
  const [out, setOut] = useState<Out | null>(null)
  const [error, setError] = useState<EngineErrorShape | null>(null)

  const setScene = (s: Scene) => {
    const p = PRESETS[s][0]
    setSceneRaw(s)
    setExpr(p.expr)
    setRange(p.range)
    setOrder(ORDERS[s][2])
  }
  const choose = (p: Preset) => {
    setExpr(p.expr)
    setRange(p.range)
  }

  useShare('ladders', { s: scene === 'derivatives' ? null : scene, f: expr, a: range[0], b: range[1], n: order })
  useGuide('ladders', scene, { scene, expr, order, from: range[0], to: range[1], mixed: out?.scene === 'partials' ? (out.mixed?.verdict ?? null) : null })

  const request = useDebounced(JSON.stringify({ scene, expr, range, order }), 140)
  const send = useMemo(
    () =>
      channel('ladder', (o, args) => {
        if (!o.ok) return setError(o.error)
        setError(null)
        const r = o.result
        if (args.kind === 'partials' && 'n' in r) setOut({ scene: 'partials', cells: r.rungs, n: r.n, range: args.x, mixed: r.mixed })
        else if (args.kind !== 'partials' && !('n' in r)) setOut({ scene: args.kind ?? 'derivatives', rungs: r.rungs, range: args.range, stopped: 'stopped' in r ? r.stopped : false, errorEstimate: 'errorEstimate' in r ? r.errorEstimate : undefined })
      }),
    [],
  )
  useEffect(() => {
    const q = JSON.parse(request) as { scene: Scene; expr: string; range: [number, number]; order: number }
    if (!q.expr.trim()) return
    if (q.scene === 'partials') send({ kind: 'partials', expr: q.expr, x: q.range, y: q.range, order: q.order, n: 72 })
    else send({ kind: q.scene, expr: q.expr, var: 't', range: q.range, order: q.order, samples: 320 })
  }, [request, send])

  // Small discoveries: a ladder that runs out, one that comes back, and Clairaut.
  useEffect(() => {
    if (!out) return
    if (out.scene === 'derivatives') {
      const r = out.rungs
      if (r.length > 1 && r[r.length - 1].expr?.text === '0' && r[0].expr?.text !== '0') discover('ladders.end')
      if (r.length > 4 && r[4].expr?.text === r[0].expr?.text && r[0].expr?.text !== '0') discover('ladders.cycle')
    }
    if (out.scene === 'partials' && out.mixed?.verdict === 'identical' && out.cells.some((c) => c.dx === 1 && c.dy === 1 && c.expr.text !== '0')) discover('ladders.clairaut')
  }, [out])

  const [lo, hi, def] = ORDERS[scene]
  const shown = out && out.scene === (scene === 'partials' ? 'partials' : out.scene) && (scene === 'partials') === (out.scene === 'partials') ? out : null

  return (
    <div className="world ladders">
      <Tools>
        <Segmented value={scene} options={SCENES} onChange={setScene} label="Ladder" />
        <Sep />
        <Field label={scene === 'partials' ? 'f(x, y)' : 'x(t)'} name="f" value={expr} onChange={setExpr} invalid={!!error} wide />
        <Slider name="n" value={order} min={lo} max={hi} step={1} onChange={(v) => setOrder(Math.round(v) || def)} format={(v) => String(Math.round(v))} />
        <Sep />
        {PRESETS[scene].map((p) => (
          <Chip key={p.expr} on={expr === p.expr && range[0] === p.range[0] && range[1] === p.range[1]} onClick={() => choose(p)}>
            {p.label}
          </Chip>
        ))}
      </Tools>
      <div className="stage ladder-stage">
        {error && (
          <div className="ladder-problem">
            <Problem source={expr} error={error} />
          </div>
        )}
        {shown?.scene === 'partials' ? <Partials out={shown} inks={inks} /> : shown ? <Rungs out={shown} inks={inks} scene={scene as 'derivatives' | 'integrals'} /> : null}
      </div>
    </div>
  )
}

// ---------- one variable: a column of cards ----------

interface Drawn {
  values: Float64Array
  lo: number
  hi: number
}

function Rungs({ out, inks, scene }: { out: Extract<Out, { rungs: Line[] }>; inks: Inks; scene: 'derivatives' | 'integrals' }) {
  const root = useRef<HTMLDivElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLCanvasElement>(null)
  const canvases = useRef<(HTMLCanvasElement | null)[]>([])
  const values = useRef<(HTMLOutputElement | null)[]>([])
  const meters = useRef<(HTMLElement | null)[]>([])
  const clockOut = useRef<HTMLOutputElement>(null)
  const motion = useRef({ pos: { x: 0.18, v: 0 } as Spring, auto: 0.18, aim: 0.18, held: 0, alpha: 1, last: 0, wrote: 0 })
  const geo = useRef({ left: 0, width: 0 })
  const integrals = scene === 'integrals'
  const [t0, t1] = out.range
  const rungs = out.rungs
  const names = integrals ? INTEGRATED : DERIVED
  const tint = (k: number) => along(inks, rungs.length > 1 ? k / (rungs.length - 1) : 0)
  const still = reducedMotion()

  // Once per result: dense samples, each card's window, its fixed reader and its landmarks.
  const cards = useMemo(
    () =>
      rungs.map((r) => {
        const vs = dense(r.values)
        const [lo, hi] = span(r)
        return { values: vs, lo, hi, read: reader(r.min ?? 0, r.max ?? 0), marks: landmarks(vs, r.min ?? 0, r.max ?? 0) }
      }),
    [rungs],
  )
  const clockRead = useMemo(() => reader(t0, t1), [t0, t1])

  // What was on screen when a new result arrived, so each curve and window morphs into the new one.
  const drawn = useRef<Drawn[]>([])
  const blend = useRef<Float64Array[]>([])
  const morph = useRef<{ from: Drawn[]; start: number }>({ from: [], start: -1e9 })
  useLayoutEffect(() => {
    morph.current = { from: drawn.current.map((d) => ({ values: d.values.slice(), lo: d.lo, hi: d.hi })), start: performance.now() }
  }, [cards])

  // The thread: one line through every plot, laid where the plot column is.
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const place = () => {
      const th = thread.current
      const a = canvases.current[0]
      const b = canvases.current[rungs.length - 1]
      if (!th || !a || !b) return
      const o = el.getBoundingClientRect()
      const ra = a.getBoundingClientRect()
      const rb = b.getBoundingClientRect()
      geo.current = { left: ra.left - o.left + PAD, width: ra.width - 2 * PAD }
      th.style.left = `${geo.current.left}px`
      th.style.top = `${ra.top - o.top}px`
      th.style.height = `${Math.max(0, rb.bottom - ra.top)}px`
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(el)
    return () => ro.disconnect()
  }, [rungs.length])

  const aim = (u: number, hold: number) => {
    const m = motion.current
    m.aim = clamp01(u)
    m.held = performance.now() + hold
  }
  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    aim((e.clientX - r.left - PAD) / (r.width - 2 * PAD), e.type === 'pointerleave' ? 1500 : 1e9)
  }
  const key = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    aim(motion.current.aim + step * (e.shiftKey ? 0.05 : 0.01), 4000)
  }

  useFrame((_, dt) => {
    const m = motion.current
    const now = performance.now()
    const real = m.last ? Math.min(0.1, (now - m.last) / 1000) : 0
    m.last = now
    // The sweep runs on the shared clock, so pause holds it; the pointer works in real time.
    if (now < m.held) {
      m.alpha = Math.min(1, m.alpha + real * 6)
      m.auto = m.pos.x
    } else if (!still) {
      m.auto += dt * SWEEP
      if (m.auto > 1 + FADE) {
        // The end of the range: fade out, start again from the left, fade in.
        m.auto = -FADE
        m.pos = { x: 0, v: 0 }
      }
      m.aim = clamp01(m.auto)
      m.alpha = m.auto > 1 ? 1 - (m.auto - 1) / FADE : m.auto < 0 ? 1 + m.auto / FADE : Math.min(1, m.alpha + real * 6)
    }
    if (still) m.pos = { x: m.aim, v: 0 }
    else chase(m.pos, m.aim, real, now < m.held ? 18 : 40)
    const u = m.pos.x
    const alpha = Math.max(0, Math.min(1, m.alpha))
    const e = still ? 1 : easeOut((now - morph.current.start) / MORPH)
    const write = now - m.wrote > 50
    if (write) m.wrote = now
    if (write && clockOut.current) clockOut.current.textContent = `t = ${clockRead.text(t0 + (t1 - t0) * u)}`
    if (thread.current) {
      thread.current.style.transform = `translate3d(${(u * geo.current.width).toFixed(2)}px,0,0)`
      thread.current.style.opacity = String(0.6 * alpha)
    }
    drawn.current.length = rungs.length

    rungs.forEach((_r, k) => {
      const card = cards[k]
      let vs: Float64Array = card.values
      let lo = card.lo
      let hi = card.hi
      const from = e < 1 ? morph.current.from[k] : undefined
      if (from && from.values.length === vs.length) {
        const buf = blend.current[k]?.length === vs.length ? blend.current[k] : (blend.current[k] = new Float64Array(vs.length))
        for (let i = 0; i < vs.length; i++) {
          const a = from.values[i]
          const b = vs[i]
          buf[i] = Number.isFinite(a) && Number.isFinite(b) ? a + (b - a) * e : b
        }
        vs = buf
        lo = from.lo + (lo - from.lo) * e
        hi = from.hi + (hi - from.hi) * e
      }
      drawn.current[k] = { values: vs, lo, hi }

      const v = sampleAt(card.values, u)
      const o = values.current[k]
      if (write && o) o.textContent = card.read.text(v)
      const meter = meters.current[k]
      if (meter) {
        const z = clamp01((0 - card.lo) / (card.hi - card.lo))
        const p = Number.isFinite(v) ? clamp01((v - card.lo) / (card.hi - card.lo)) : z
        meter.style.transform = `translate3d(${(Math.min(z, p) * 100).toFixed(2)}%,0,0) scaleX(${Math.abs(p - z).toFixed(4)})`
      }

      const cv = canvases.current[k]
      if (!cv) return
      const w = cv.clientWidth
      const h = cv.clientHeight
      if (!w || !h) return
      const g = fit(cv, w, h)
      g.clearRect(0, 0, w, h)
      const N = vs.length
      const X = (i: number) => PAD + ((w - 2 * PAD) * i) / (N - 1)
      const Y = (y: number) => h - PAD - ((h - 2 * PAD) * (y - lo)) / (hi - lo)
      const zero = Y(0)
      const ink = tint(k)
      const cx = PAD + (w - 2 * PAD) * u
      const at = u * (N - 1)

      // Axes: time along zero, the value up the left edge.
      g.strokeStyle = css(inks.text, 0.2)
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(PAD, zero)
      g.lineTo(w - PAD, zero)
      g.moveTo(PAD + 0.5, PAD)
      g.lineTo(PAD + 0.5, h - PAD)
      g.stroke()

      // The area between the curve and zero, deeper towards the curve. On the integral ladder the
      // part up to the cursor is lit: that area is the next card's value.
      const shade = (strong: number) => {
        const top = Y(hi)
        const bottom = Y(lo)
        const grad = g.createLinearGradient(0, top, 0, bottom)
        const z = clamp01((zero - top) / (bottom - top || 1))
        grad.addColorStop(0, css(ink, strong))
        grad.addColorStop(z, css(ink, strong * 0.12))
        grad.addColorStop(1, css(ink, strong))
        return grad
      }
      const area = (a: number, b: number, fill: CanvasGradient) => {
        g.beginPath()
        let open = false
        let last = 0
        const put = (i: number, y: number) => {
          if (!Number.isFinite(y)) return close()
          if (!open) g.moveTo(X(i), zero)
          g.lineTo(X(i), Y(y))
          last = X(i)
          open = true
        }
        const close = () => {
          if (open) g.lineTo(last, zero)
          open = false
        }
        const i0 = Math.ceil(a)
        const i1 = Math.floor(b)
        if (a < i0) put(a, sampleAt(vs, a / (N - 1)))
        for (let i = i0; i <= i1; i++) put(i, vs[i])
        if (b > i1) put(b, sampleAt(vs, b / (N - 1)))
        close()
        g.fillStyle = fill
        g.fill()
      }
      const cut = integrals && k < rungs.length - 1
      if (cut) {
        area(0, at, shade(0.55))
        area(at, N - 1, shade(0.1))
      } else area(0, N - 1, shade(0.26))

      // The curve: a soft glow under a firm line, the stretch ahead of the cursor dimmer.
      const path = new Path2D()
      let pen = false
      for (let i = 0; i < N; i++) {
        const y = vs[i]
        if (!Number.isFinite(y)) {
          pen = false
          continue
        }
        if (pen) path.lineTo(X(i), Y(y))
        else path.moveTo(X(i), Y(y))
        pen = true
      }
      g.lineJoin = 'round'
      g.lineCap = 'round'
      g.strokeStyle = css(ink, 0.16)
      g.lineWidth = 6
      g.stroke(path)
      g.save()
      g.beginPath()
      g.rect(0, 0, cx, h)
      g.clip()
      g.strokeStyle = css(ink)
      g.lineWidth = 2
      g.stroke(path)
      g.restore()
      g.save()
      g.beginPath()
      g.rect(cx, 0, w - cx, h)
      g.clip()
      g.strokeStyle = css(ink, 0.55)
      g.lineWidth = 2
      g.stroke(path)
      g.restore()

      // Landmarks: ticks where the curve crosses zero, rings where it turns. They light as the
      // cursor passes, together with the matching zero on the card below.
      const fresh = e < 1 ? e : 1
      const lit = (x: number) => alpha * Math.max(0, 1 - Math.abs(x - cx) / 14)
      for (const p of card.marks.zeros) {
        const x = X(p)
        const l = lit(x)
        g.strokeStyle = css(mix(inks.text, ink, l), (0.35 + 0.65 * l) * fresh)
        g.lineWidth = 1.5
        g.beginPath()
        g.moveTo(x, zero - 4 - 2 * l)
        g.lineTo(x, zero + 4 + 2 * l)
        g.stroke()
      }
      for (const p of card.marks.turns) {
        const x = X(p)
        const y = sampleAt(vs, p / (N - 1))
        if (!Number.isFinite(y)) continue
        const l = lit(x)
        g.fillStyle = css(inks.base, fresh)
        g.strokeStyle = css(ink, (0.5 + 0.5 * l) * fresh)
        g.lineWidth = 1.5
        g.beginPath()
        g.arc(x, Y(y), 3 + 2.5 * l, 0, Math.PI * 2)
        g.fill()
        g.stroke()
      }

      // The cursor, and where it meets the curve.
      g.globalAlpha = alpha
      g.strokeStyle = css(inks.text, 0.3)
      g.lineWidth = 1
      g.setLineDash([2, 4])
      g.beginPath()
      g.moveTo(cx, PAD)
      g.lineTo(cx, h - PAD)
      g.stroke()
      g.setLineDash([])
      const y = sampleAt(vs, u)
      if (Number.isFinite(y)) {
        const cy = Y(y)
        // On the derivative ladder the tangent here has the next card's value as its slope.
        const next = drawn.current[k + 1] ?? (cards[k + 1] && { values: cards[k + 1].values })
        if (!integrals && next) {
          const s = sampleAt(next.values, u)
          if (Number.isFinite(s)) {
            const sx = (w - 2 * PAD) / (t1 - t0)
            const sy = (h - 2 * PAD) / (hi - lo)
            const dy = -s * (sy / sx)
            const len = Math.min(w * 0.16, 44) / Math.hypot(1, dy)
            g.strokeStyle = css(mix(ink, inks.text, 0.5))
            g.lineWidth = 1.5
            g.beginPath()
            g.moveTo(cx - len, cy - dy * len)
            g.lineTo(cx + len, cy + dy * len)
            g.stroke()
          }
        }
        g.fillStyle = css(ink, 0.22)
        g.beginPath()
        g.arc(cx, cy, 8, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = css(inks.base)
        g.beginPath()
        g.arc(cx, cy, 4.5, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = css(ink)
        g.beginPath()
        g.arc(cx, cy, 3, 0, Math.PI * 2)
        g.fill()
      }
      g.globalAlpha = 1
    })

    // The track: x(t) as a body moving along a line, with a stroboscope trail whose spacing is
    // the speed. On the derivative ladder its velocity and acceleration ride along as arrows.
    const tc = track.current
    const d0 = drawn.current[0]
    if (tc && d0) {
      const w = tc.clientWidth
      const h = tc.clientHeight
      if (!w || !h) return
      const g = fit(tc, w, h)
      g.clearRect(0, 0, w, h)
      const r0 = rungs[0]
      let lo = r0.min ?? -1
      let hi = r0.max ?? 1
      if (hi - lo < 1e-9 * (1 + Math.abs(hi))) [lo, hi] = [lo - 1, hi + 1]
      const side = Math.max(28, w * 0.06)
      const P = (x: number) => side + ((w - 2 * side) * (x - lo)) / (hi - lo)
      const mid = h / 2
      g.strokeStyle = css(inks.text, 0.18)
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(side - 8, mid)
      g.lineTo(w - side + 8, mid)
      for (let j = 0; j <= 8; j++) {
        const x = side + ((w - 2 * side) * j) / 8
        g.moveTo(x, mid - 3)
        g.lineTo(x, mid + 3)
      }
      g.stroke()
      if (lo < 0 && hi > 0) {
        g.strokeStyle = css(inks.text, 0.4)
        g.beginPath()
        g.moveTo(P(0), mid - 7)
        g.lineTo(P(0), mid + 7)
        g.stroke()
      }
      const ink = tint(0)
      const bx = P(sampleAt(d0.values, u))
      if (Number.isFinite(bx)) {
        g.globalAlpha = alpha
        // Absement is displacement piling up: the stretch from zero to the body.
        if (integrals && rungs.length > 1) {
          const zx = P(Math.max(lo, Math.min(hi, 0)))
          g.fillStyle = css(tint(1), 0.3)
          g.fillRect(Math.min(zx, bx), mid - 3, Math.abs(bx - zx), 6)
        }
        for (let j = 12; j >= 1; j--) {
          const uj = u - j * 0.012
          if (uj < 0) continue
          const x = P(sampleAt(d0.values, uj))
          if (!Number.isFinite(x)) continue
          const f = 1 - j / 13
          g.fillStyle = css(ink, 0.5 * f)
          g.beginPath()
          g.arc(x, mid, 2 + 3 * f, 0, Math.PI * 2)
          g.fill()
        }
        const glow = g.createRadialGradient(bx, mid, 0, bx, mid, 20)
        glow.addColorStop(0, css(ink, 0.45))
        glow.addColorStop(1, css(ink, 0))
        g.fillStyle = glow
        g.fillRect(bx - 20, mid - 20, 40, 40)
        g.fillStyle = css(ink)
        g.strokeStyle = css(inks.base)
        g.lineWidth = 2
        g.beginPath()
        g.arc(bx, mid, 7, 0, Math.PI * 2)
        g.fill()
        g.stroke()
        if (!integrals) {
          const arrow = (k: number, y: number, label: string) => {
            const r = rungs[k]
            const d = drawn.current[k]
            if (!r || !d) return
            const reach = Math.max(Math.abs(r.min ?? 0), Math.abs(r.max ?? 0))
            const s = sampleAt(d.values, u)
            if (!(reach > 0) || !Number.isFinite(s)) return
            const len = (s / reach) * Math.min(w * 0.18, 160)
            const c = tint(k)
            const tip = bx + len
            const dir = Math.sign(len)
            g.strokeStyle = css(c)
            g.fillStyle = css(c)
            g.lineWidth = 2
            g.beginPath()
            g.moveTo(bx, y)
            g.lineTo(tip, y)
            g.stroke()
            if (Math.abs(len) > 3) {
              g.beginPath()
              g.moveTo(tip + dir * 2, y)
              g.lineTo(tip - dir * 5, y - 4)
              g.lineTo(tip - dir * 5, y + 4)
              g.closePath()
              g.fill()
            }
            g.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace'
            g.textBaseline = 'middle'
            g.textAlign = dir < 0 ? 'right' : 'left'
            g.fillText(label, tip + (dir < 0 ? -8 : 8), y)
          }
          arrow(1, mid - 16, 'v')
          arrow(2, mid + 16, 'a')
        }
        g.globalAlpha = 1
      }
    }
  })

  const kind = integrals ? 'numerical' : 'exact'
  return (
    <div className="rungs" ref={root}>
      <canvas ref={track} className="ladder-track" role="img" aria-label="x(t) as a body moving along a line" />
      <div className="rung-thread" ref={thread} aria-hidden />
      {rungs.map((r, k) => (
        <div key={k} className="rung-wrap" style={{ '--i': k, '--ink': css(tint(k)) } as CSSProperties}>
          {k > 0 && (
            <div className="rung-step" aria-hidden>
              <svg width="10" height="14" viewBox="0 0 10 14"><path d="M5 1v11M1.5 8.5 5 12l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
              {integrals ? 'area' : 'slope'}
            </div>
          )}
          <section className="rung" aria-label={names[k] ?? `Order ${k}`}>
            <span className="rung-idx">{String(k).padStart(2, '0')}</span>
            <h3 className="rung-name">{names[k] ?? `${k}${integrals ? 'th integral' : 'th derivative'}`}</h3>
            <div className="rung-chain">
              <Notation mathml={integrals ? integralChain(k, t0) : derivativeChain(k)} label={names[k] ?? ''} />
            </div>
            <div className="rung-expr">
              {r.expr && <MathView value={r.expr} />}
              {k > 0 && <Evidence kind={kind} title={integrals && out.errorEstimate !== undefined ? `estimated error ${fmt(out.errorEstimate, 2)}` : undefined} />}
            </div>
            <canvas
              ref={(el) => void (canvases.current[k] = el)}
              className="rung-plot"
              tabIndex={0}
              onPointerMove={point}
              onPointerDown={point}
              onPointerLeave={point}
              onKeyDown={key}
              aria-label={`${names[k] ?? `Order ${k}`} against t from ${fmt(t0, 3)} to ${fmt(t1, 3)}`}
            />
            <div className="rung-value" style={{ '--z': `${(clamp01((0 - cards[k].lo) / (cards[k].hi - cards[k].lo)) * 100).toFixed(2)}%` } as CSSProperties}>
              <span className="rung-meter" aria-hidden>
                <i ref={(el) => void (meters.current[k] = el)} />
              </span>
              <output ref={(el) => void (values.current[k] = el)} style={{ minWidth: `${cards[k].read.width}ch` }} />
            </div>
          </section>
        </div>
      ))}
      {out.stopped && <p className="rung-note muted">The next derivative grew too long to print.</p>}
      <div className="ladder-clock">
        <output ref={clockOut} style={{ minWidth: `${clockRead.width + 4}ch` }} />
        <Evidence kind="sampled" title="the curves are sampled" />
      </div>
    </div>
  )
}

// ---------- two variables: a triangle of maps ----------

const UP = 3 // each sample becomes UP×UP pixels, filled in bilinearly
const LIGHT = (() => {
  const l = [-0.45, 0.55, 0.7]
  const n = Math.hypot(l[0], l[1], l[2])
  return l.map((v) => v / n)
})()

/**
 * One map, painted once per result: negative towards cool, positive towards warm, lit from the
 * upper left by its own slope so it reads as relief, with thin level lines and a firmer zero line.
 */
function paint(c: Cell, n: number, inks: Inks): HTMLCanvasElement {
  const N = (n - 1) * UP + 1
  const img = document.createElement('canvas')
  img.width = img.height = N
  const g = img.getContext('2d')!
  const data = g.createImageData(N, N)
  const px = data.data
  const m = Math.max(Math.abs(c.min ?? 0), Math.abs(c.max ?? 0)) || 1
  const s = Float64Array.from(c.values, (v) => (v == null ? NaN : v / m))
  const levels = 5
  const relief = n * 0.18
  for (let Yp = 0; Yp < N; Yp++) {
    const gy = Yp / UP
    const j = Math.min(n - 2, Math.floor(gy))
    const fy = gy - j
    for (let Xp = 0; Xp < N; Xp++) {
      const gx = Xp / UP
      const i = Math.min(n - 2, Math.floor(gx))
      const fx = gx - i
      const a = s[j * n + i]
      const b = s[j * n + i + 1]
      const cc = s[(j + 1) * n + i]
      const d = s[(j + 1) * n + i + 1]
      const at = ((N - 1 - Yp) * N + Xp) * 4
      if (!(Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(cc) && Number.isFinite(d))) {
        px[at + 3] = 0
        continue
      }
      const v = (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + d * fx) * fy
      const sx = (b - a) * (1 - fy) + (d - cc) * fy
      const sy = (cc - a) * (1 - fx) + (d - b) * fx
      const nx = -sx * relief
      const ny = -sy * relief
      const lit = (nx * LIGHT[0] + ny * LIGHT[1] + LIGHT[2]) / Math.hypot(nx, ny, 1)
      const shine = Math.max(0.55, Math.min(1.35, 1 + 0.9 * (lit - LIGHT[2])))
      let col = mix(inks.base, v < 0 ? inks.cool : inks.warm, Math.min(1, Math.abs(v) ** 0.75))
      col = [Math.min(255, col[0] * shine), Math.min(255, col[1] * shine), Math.min(255, col[2] * shine)]
      // Level lines about a pixel wide wherever they are, fading out where they would crowd.
      const lv = v * levels
      const near = Math.round(lv)
      const step = (levels * Math.hypot(sx, sy)) / UP
      if (step > 1e-9) {
        const cover = Math.max(0, 1 - Math.abs(lv - near) / step)
        const crowd = step < 0.35 ? 1 : Math.max(0, 1 - (step - 0.35) / 0.3)
        const k = (near === 0 ? 0.6 : 0.2) * cover * crowd
        if (k > 0) col = mix(col, inks.text, k)
      }
      px[at] = col[0]
      px[at + 1] = col[1]
      px[at + 2] = col[2]
      px[at + 3] = 255
    }
  }
  g.putImageData(data, 0, 0)
  return img
}

function Partials({ out, inks }: { out: Extract<Out, { cells: Cell[] }>; inks: Inks }) {
  const canvases = useRef<(HTMLCanvasElement | null)[]>([])
  const values = useRef<(HTMLOutputElement | null)[]>([])
  const motion = useRef({ x: { x: 0.62, v: 0 } as Spring, y: { x: 0.4, v: 0 } as Spring, aim: [0.62, 0.4], held: 0, phase: 0, last: 0, wrote: 0 })
  const { cells, n } = out
  const [a, b] = out.range
  const still = reducedMotion()

  const maps = useMemo(() => cells.map((c) => paint(c, n, inks)), [cells, n, inks])
  const grids = useMemo(() => cells.map((c) => dense(c.values)), [cells])
  const readers = useMemo(() => cells.map((c) => reader(c.min ?? 0, c.max ?? 0)), [cells])

  // A new result, or a new palette, cross-fades from the maps that were showing.
  const before = useRef<HTMLCanvasElement[]>([])
  const fade = useRef<{ from: HTMLCanvasElement[]; start: number }>({ from: [], start: -1e9 })
  useLayoutEffect(() => {
    fade.current = { from: before.current, start: performance.now() }
    before.current = maps
  }, [maps])

  const ix = cells.findIndex((c) => c.dx === 1 && c.dy === 0)
  const iy = cells.findIndex((c) => c.dx === 0 && c.dy === 1)
  const gradMax = useMemo(() => {
    if (ix < 0 || iy < 0) return 1
    let m = 0
    grids[ix].forEach((v, i) => {
      const w = grids[iy][i]
      if (Number.isFinite(v) && Number.isFinite(w)) m = Math.max(m, Math.hypot(v, w))
    })
    return m || 1
  }, [grids, ix, iy])

  /** Bilinear reading at (u, w) in the unit square. */
  const at = (vs: Float64Array, u: number, w: number) => {
    const p = clamp01(u) * (n - 1)
    const q = clamp01(w) * (n - 1)
    const i = Math.min(n - 2, Math.floor(p))
    const j = Math.min(n - 2, Math.floor(q))
    const fx = p - i
    const fy = q - j
    return (vs[j * n + i] * (1 - fx) + vs[j * n + i + 1] * fx) * (1 - fy) + (vs[(j + 1) * n + i] * (1 - fx) + vs[(j + 1) * n + i + 1] * fx) * fy
  }

  const aim = (x: number, y: number, hold: number) => {
    const m = motion.current
    m.aim = [clamp01(x), clamp01(y)]
    m.held = performance.now() + hold
  }
  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    aim((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height, e.type === 'pointerleave' ? 1500 : 1e9)
  }
  const key = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const d = e.shiftKey ? 0.08 : 0.02
    const [x, y] = motion.current.aim
    const move: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }
    const step = move[e.key]
    if (!step) return
    e.preventDefault()
    aim(x + step[0], y + step[1], 4000)
  }

  useFrame((_, dt) => {
    const m = motion.current
    const now = performance.now()
    const real = m.last ? Math.min(0.1, (now - m.last) / 1000) : 0
    m.last = now
    const holding = now < m.held
    if (!holding && !still) {
      m.phase += dt * 0.25
      m.aim = [0.5 + 0.38 * Math.sin(m.phase * 1.3), 0.5 + 0.38 * Math.sin(m.phase * 0.9 + 1)]
    }
    if (still) {
      m.x = { x: m.aim[0], v: 0 }
      m.y = { x: m.aim[1], v: 0 }
    } else {
      // Quick under the finger; a slow glide back onto the path after a release.
      chase(m.x, m.aim[0], real, holding ? 18 : 5)
      chase(m.y, m.aim[1], real, holding ? 18 : 5)
    }
    const cx = m.x.x
    const cy = m.y.x
    const e = still ? 1 : easeOut((now - fade.current.start) / MORPH)
    const write = now - m.wrote > 50
    if (write) m.wrote = now

    cells.forEach((cell, k) => {
      const cv = canvases.current[k]
      if (!cv) return
      const s = cv.clientWidth
      if (!s) return
      const g = fit(cv, s, s)
      g.imageSmoothingEnabled = true
      g.imageSmoothingQuality = 'high'
      g.clearRect(0, 0, s, s)
      const old = e < 1 ? fade.current.from[k] : undefined
      if (old) g.drawImage(old, 0, 0, s, s)
      g.globalAlpha = old ? e : 1
      g.drawImage(maps[k], 0, 0, s, s)
      g.globalAlpha = 1
      const px = cx * s
      const py = (1 - cy) * s
      g.strokeStyle = css(inks.text, 0.3)
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(px + 0.5, 0)
      g.lineTo(px + 0.5, s)
      g.moveTo(0, py + 0.5)
      g.lineTo(s, py + 0.5)
      g.stroke()
      // On f itself, the gradient (∂f/∂x, ∂f/∂y): the way uphill, as long as it is steep.
      if (cell.dx === 0 && cell.dy === 0 && ix >= 0 && iy >= 0) {
        const gx = at(grids[ix], cx, cy)
        const gy = at(grids[iy], cx, cy)
        const mg = Math.hypot(gx, gy)
        if (mg > 1e-9 && Number.isFinite(mg)) {
          const len = 6 + (s * 0.22 * mg) / gradMax
          const ux = gx / mg
          const uy = -gy / mg
          const ex = px + ux * len
          const ey = py + uy * len
          g.strokeStyle = css(inks.base, 0.6)
          g.lineWidth = 4
          g.lineCap = 'round'
          g.beginPath()
          g.moveTo(px, py)
          g.lineTo(ex, ey)
          g.stroke()
          g.strokeStyle = css(inks.text)
          g.lineWidth = 2
          g.beginPath()
          g.moveTo(px, py)
          g.lineTo(ex, ey)
          g.moveTo(ex - ux * 7 - uy * 4, ey - uy * 7 + ux * 4)
          g.lineTo(ex, ey)
          g.lineTo(ex - ux * 7 + uy * 4, ey - uy * 7 - ux * 4)
          g.stroke()
        }
      }
      g.fillStyle = css(inks.base)
      g.beginPath()
      g.arc(px, py, 4.5, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = css(inks.text)
      g.beginPath()
      g.arc(px, py, 3, 0, Math.PI * 2)
      g.fill()
      const o = values.current[k]
      if (write && o) o.textContent = readers[k].text(at(grids[k], cx, cy))
    })
  })

  const rows: Cell[][] = []
  cells.forEach((c) => (rows[c.dx + c.dy] ??= []).push(c))
  const mixed = out.mixed
  return (
    <div className="tri" style={{ '--rows': rows.length } as CSSProperties}>
      {rows.map((row, total) => (
        <div className="tri-row" key={total}>
          {row.map((c) => {
            const k = cells.indexOf(c)
            const name = `∂${c.dx + c.dy > 1 ? c.dx + c.dy : ''}f / ${'∂y'.repeat(c.dy)}${'∂x'.repeat(c.dx)}`
            return (
              <section className="cell" key={k} style={{ '--i': k } as CSSProperties} aria-label={c.dx + c.dy ? name : 'f'}>
                <div className="cell-head">
                  <Notation mathml={partialName(c.dx, c.dy)} label={c.dx + c.dy ? name : 'f'} />
                  <output ref={(el) => void (values.current[k] = el)} style={{ minWidth: `${readers[k].width}ch` }} />
                </div>
                <canvas
                  ref={(el) => void (canvases.current[k] = el)}
                  className="cell-map"
                  tabIndex={0}
                  onPointerMove={point}
                  onPointerDown={point}
                  onPointerLeave={point}
                  onKeyDown={key}
                  aria-label={`${c.dx + c.dy ? name : 'f'} over x and y from ${fmt(a, 3)} to ${fmt(b, 3)}`}
                />
                <div className="cell-expr">
                  <MathView value={c.expr} />
                </div>
              </section>
            )
          })}
        </div>
      ))}
      {mixed && (
        <div className={`tri-verdict ${mixed.verdict}`}>
          <Notation mathml={`${partialName(1, 1)}${mo(mixed.verdict === 'different' ? '≠' : '=')}${frac(`${sup(mo('∂'), mn(2))}${mi('f')}`, `${mo('∂')}${mi('x')}${mo('∂')}${mi('y')}`)}`} label="mixed partials" />
          <span>{mixed.verdict === 'identical' ? 'either order' : mixed.verdict === 'different' ? 'order matters here' : 'agree where sampled'}</span>
          <Evidence kind={mixed.evidence} />
        </div>
      )}
    </div>
  )
}
