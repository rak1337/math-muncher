// Ladders: a function with the functions it is built from and builds. Down one ladder each
// card is the slope of the one above; down another each is the area under the one above;
// in two variables the partial derivatives fan out in a triangle. One cursor runs through
// every card, so the tangent drawn on one card is the value read on the next.
import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import type { EngineErrorShape, Formatted, LadderRung, Verdict } from '@omd/math-core'
import { channel } from '../lib/engine.ts'
import { along, css, type Inks, mix } from '../lib/color.ts'
import { fit, useDebounced, useFrame } from '../lib/hooks.ts'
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

const valueAt = (vs: (number | null)[], u: number) => {
  const p = Math.max(0, Math.min(1, u)) * (vs.length - 1)
  const i = Math.min(vs.length - 2, Math.floor(p))
  const a = vs[i]
  const b = vs[i + 1]
  if (a == null || b == null) return NaN
  return a + (b - a) * (p - i)
}

/** The vertical window of one card: from zero to the curve's reach, both sides when it crosses. */
function span(r: LadderRung): [number, number] {
  let lo = Math.min(0, r.min ?? 0)
  let hi = Math.max(0, r.max ?? 0)
  if (hi - lo < 1e-9 * (1 + Math.abs(hi))) [lo, hi] = [lo - 1, hi + 1]
  const pad = (hi - lo) * 0.08
  return [lo - (lo < 0 ? pad : 0), hi + (hi > 0 ? pad : 0)]
}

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

function Rungs({ out, inks, scene }: { out: Extract<Out, { rungs: Line[] }>; inks: Inks; scene: 'derivatives' | 'integrals' }) {
  const canvases = useRef<(HTMLCanvasElement | null)[]>([])
  const values = useRef<(HTMLOutputElement | null)[]>([])
  const clockOut = useRef<HTMLOutputElement>(null)
  const cursor = useRef({ u: 0.18, held: 0 })
  const integrals = scene === 'integrals'
  const [t0, t1] = out.range
  const rungs = out.rungs
  const names = integrals ? INTEGRATED : DERIVED
  const tint = (k: number) => along(inks, rungs.length > 1 ? k / (rungs.length - 1) : 0)

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    cursor.current.u = Math.max(0, Math.min(1, (e.clientX - r.left - 4) / (r.width - 8)))
    cursor.current.held = performance.now() + (e.type === 'pointerleave' ? 1500 : 1e9)
  }

  useFrame((_, dt) => {
    const c = cursor.current
    if (performance.now() > c.held) c.u = (c.u + dt * 0.06) % 1
    const u = c.u
    const t = t0 + (t1 - t0) * u
    if (clockOut.current) clockOut.current.textContent = `t = ${fmt(t, 3)}`
    rungs.forEach((r, k) => {
      const cv = canvases.current[k]
      if (!cv) return
      const w = cv.clientWidth
      const h = cv.clientHeight
      if (!w || !h) return
      const g = fit(cv, w, h)
      g.clearRect(0, 0, w, h)
      const [ylo, yhi] = span(r)
      const pad = 4
      const X = (i: number) => pad + ((w - 2 * pad) * i) / (r.values.length - 1)
      const Y = (v: number) => h - pad - ((h - 2 * pad) * (v - ylo)) / (yhi - ylo)
      const zero = Y(0)
      const ink = tint(k)
      // Axes: time along zero, the value up the left edge.
      g.strokeStyle = css(inks.text, 0.22)
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(pad, zero)
      g.lineTo(w - pad, zero)
      g.moveTo(pad + 0.5, pad)
      g.lineTo(pad + 0.5, h - pad)
      g.stroke()
      // The area between the curve and zero, brighter up to the cursor on the integral ladder:
      // that shaded area is the next card's value.
      const cut = integrals && k < rungs.length - 1 ? u * (r.values.length - 1) : -1
      const fill = (from: number, to: number, alpha: number) => {
        g.beginPath()
        let open = false
        for (let i = Math.floor(from); i <= Math.ceil(to); i++) {
          const v = r.values[Math.max(0, Math.min(r.values.length - 1, i))]
          const ii = Math.max(from, Math.min(to, i))
          if (v == null) {
            if (open) g.lineTo(X(ii), zero)
            open = false
            continue
          }
          const vv = i === Math.ceil(to) && to !== Math.ceil(to) ? valueAt(r.values, to / (r.values.length - 1)) : v
          if (!open) g.moveTo(X(ii), zero)
          g.lineTo(X(ii), Y(vv))
          open = true
        }
        if (open) g.lineTo(X(to), zero)
        g.fillStyle = css(ink, alpha)
        g.fill()
      }
      if (cut >= 0) {
        fill(0, cut, 0.42)
        fill(cut, r.values.length - 1, 0.08)
      } else fill(0, r.values.length - 1, 0.2)
      g.beginPath()
      let pen = false
      r.values.forEach((v, i) => {
        if (v == null) return void (pen = false)
        if (pen) g.lineTo(X(i), Y(v))
        else g.moveTo(X(i), Y(v))
        pen = true
      })
      g.strokeStyle = css(ink)
      g.lineWidth = 2
      g.lineJoin = 'round'
      g.stroke()
      // The cursor, and where it meets the curve.
      const cx = pad + (w - 2 * pad) * u
      g.strokeStyle = css(inks.text, 0.28)
      g.setLineDash([2, 4])
      g.beginPath()
      g.moveTo(cx, pad)
      g.lineTo(cx, h - pad)
      g.stroke()
      g.setLineDash([])
      const v = valueAt(r.values, u)
      if (Number.isFinite(v)) {
        const cy = Y(v)
        // On the derivative ladder the tangent here has the next card's value as its slope.
        const next = rungs[k + 1]
        if (!integrals && next) {
          const s = valueAt(next.values, u)
          if (Number.isFinite(s)) {
            const sx = (w - 2 * pad) / (t1 - t0)
            const sy = (h - 2 * pad) / (yhi - ylo)
            const dx = 1
            const dy = -s * (sy / sx)
            const len = Math.min(w * 0.16, 44) / Math.hypot(dx, dy)
            g.strokeStyle = css(mix(ink, inks.text, 0.5))
            g.lineWidth = 1.5
            g.beginPath()
            g.moveTo(cx - dx * len, cy - dy * len)
            g.lineTo(cx + dx * len, cy + dy * len)
            g.stroke()
          }
        }
        g.fillStyle = css(inks.base)
        g.beginPath()
        g.arc(cx, cy, 4.5, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = css(ink)
        g.beginPath()
        g.arc(cx, cy, 3, 0, Math.PI * 2)
        g.fill()
      }
      const o = values.current[k]
      if (o) o.textContent = Number.isFinite(v) ? fmt(v, 4) : '—'
    })
  })

  const kind = integrals ? 'numerical' : 'exact'
  return (
    <div className="rungs">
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
              onPointerMove={point}
              onPointerDown={point}
              onPointerLeave={point}
              aria-label={`${names[k] ?? `Order ${k}`} against t from ${fmt(t0, 3)} to ${fmt(t1, 3)}`}
            />
            <output className="rung-value" ref={(el) => void (values.current[k] = el)} />
          </section>
        </div>
      ))}
      {out.stopped && <p className="rung-note muted">The next derivative grew too long to print.</p>}
      <div className="ladder-clock">
        <output ref={clockOut} />
        <Evidence kind="sampled" title="the curves are sampled" />
      </div>
    </div>
  )
}

// ---------- two variables: a triangle of maps ----------

function Partials({ out, inks }: { out: Extract<Out, { cells: Cell[] }>; inks: Inks }) {
  const canvases = useRef<(HTMLCanvasElement | null)[]>([])
  const values = useRef<(HTMLOutputElement | null)[]>([])
  const cursor = useRef({ x: 0.62, y: 0.4, held: 0, phase: 0 })
  const { cells, n } = out
  const [a, b] = out.range

  // Each map is painted once per result: negative towards cool, positive towards warm.
  const maps = useMemo(
    () =>
      cells.map((c) => {
        const img = document.createElement('canvas')
        img.width = img.height = n
        const g = img.getContext('2d')!
        const data = g.createImageData(n, n)
        const m = Math.max(Math.abs(c.min ?? 0), Math.abs(c.max ?? 0)) || 1
        for (let r = 0; r < n; r++)
          for (let q = 0; q < n; q++) {
            const v = c.values[r * n + q]
            const at = ((n - 1 - r) * n + q) * 4
            if (v == null) {
              data.data[at + 3] = 0
              continue
            }
            const s = v / m
            const band = 0.93 + 0.07 * Math.cos(Math.PI * 2 * 5 * s)
            const col = mix(inks.base, s < 0 ? inks.cool : inks.warm, Math.min(1, Math.abs(s) ** 0.75) * band)
            data.data[at] = col[0]
            data.data[at + 1] = col[1]
            data.data[at + 2] = col[2]
            data.data[at + 3] = 255
          }
        g.putImageData(data, 0, 0)
        return img
      }),
    [cells, n, inks],
  )

  const fx = cells.find((c) => c.dx === 1 && c.dy === 0)
  const fy = cells.find((c) => c.dx === 0 && c.dy === 1)
  const gradMax = useMemo(() => {
    if (!fx || !fy) return 1
    let m = 0
    fx.values.forEach((v, i) => {
      const w = fy.values[i]
      if (v != null && w != null) m = Math.max(m, Math.hypot(v, w))
    })
    return m || 1
  }, [fx, fy])

  const at = (vs: (number | null)[], u: number, w: number) => {
    const q = Math.round(u * (n - 1))
    const r = Math.round(w * (n - 1))
    return vs[r * n + q] ?? NaN
  }

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const c = cursor.current
    c.x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
    c.y = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height))
    c.held = performance.now() + (e.type === 'pointerleave' ? 1500 : 1e9)
  }

  useFrame((_, dt) => {
    const c = cursor.current
    if (performance.now() > c.held) {
      c.phase += dt * 0.25
      c.x = 0.5 + 0.38 * Math.sin(c.phase * 1.3)
      c.y = 0.5 + 0.38 * Math.sin(c.phase * 0.9 + 1)
    }
    cells.forEach((cell, k) => {
      const cv = canvases.current[k]
      if (!cv) return
      const s = cv.clientWidth
      if (!s) return
      const g = fit(cv, s, s)
      g.imageSmoothingEnabled = true
      g.drawImage(maps[k], 0, 0, s, s)
      const px = c.x * s
      const py = (1 - c.y) * s
      g.strokeStyle = css(inks.text, 0.35)
      g.lineWidth = 1
      g.setLineDash([2, 4])
      g.beginPath()
      g.moveTo(px, 0)
      g.lineTo(px, s)
      g.moveTo(0, py)
      g.lineTo(s, py)
      g.stroke()
      g.setLineDash([])
      // On f itself, the gradient (∂f/∂x, ∂f/∂y): the way uphill, as long as it is steep.
      if (cell.dx === 0 && cell.dy === 0 && fx && fy) {
        const gx = at(fx.values, c.x, c.y)
        const gy = at(fy.values, c.x, c.y)
        const m = Math.hypot(gx, gy)
        if (m > 1e-9 && Number.isFinite(m)) {
          const len = 6 + (s * 0.22 * m) / gradMax
          const ux = gx / m
          const uy = -gy / m
          const ex = px + ux * len
          const ey = py + uy * len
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
      g.fillStyle = css(inks.text)
      g.beginPath()
      g.arc(px, py, 3, 0, Math.PI * 2)
      g.fill()
      const o = values.current[k]
      if (o) {
        const v = at(cell.values, c.x, c.y)
        o.textContent = Number.isFinite(v) ? fmt(v, 4) : '—'
      }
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
                  <output ref={(el) => void (values.current[k] = el)} />
                </div>
                <canvas
                  ref={(el) => void (canvases.current[k] = el)}
                  className="cell-map"
                  onPointerMove={point}
                  onPointerDown={point}
                  onPointerLeave={point}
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
