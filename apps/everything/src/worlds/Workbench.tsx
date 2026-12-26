// The workbench: an expression taken apart by the engine. Every card is a different
// question about the same expression, answered as you type. A second expression is
// compared against it; when the engine proves them equal, the two curves fuse.
import { type CSSProperties, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react'
import type { Curve, EngineErrorShape, Features, Formatted, Integral, Limit, LimitValue, Verdict } from '@omd/math-core'
import { ask } from '../lib/engine.ts'
import { css } from '../lib/color.ts'
import { fit, useDebounced, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { drawGrid, fitView, strokeWorld, usePlane } from '../lib/plane.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Field, Problem, Sep, Slider, Tools, useInks } from '../lib/ui.tsx'
import { MathView } from '../lib/Math.tsx'
import { bounds, fmt, toPx, type Size, type View } from '../lib/view.ts'

type Box = [number, number, number, number]

// Each example with the window that puts its curve in the middle of the plot.
const EXAMPLES: { a: string; b: string; frame: Box }[] = [
  { a: '(x + 1)^2', b: 'x^2 + 2x + 1', frame: [-4, 2, -1, 7] },
  { a: 'sin(x)^2 + cos(x)^2', b: '1', frame: [-6, 6, -2, 4] },
  { a: '(x^2 - 1)/(x - 1)', b: 'x + 1', frame: [-3, 5, -2, 6] },
  { a: 'exp(2x)', b: 'exp(x)^2', frame: [-2.5, 1.5, -1, 8] },
  { a: 'sqrt(x^2)', b: 'x', frame: [-5, 5, -5, 5] },
  { a: 'ln(x^3)', b: '3 ln(x)', frame: [0, 6, -6, 6] },
  { a: '(x + 2)^3', b: 'x^3 + 6x^2 + 12x + 8', frame: [-5, 1, -9, 9] },
  { a: 'sin(2x)', b: '2 sin(x) cos(x)', frame: [-5, 5, -3, 3] },
]

type Rect = [number, number, number, number]

/**
 * Writes `text` beside its curve, at the visible sample nearest `tx` across the plot, on a
 * plate so the grid doesn't run through it. Skips spots that would cover `avoid`.
 * Returns where it went, or null when no part of the curve is on screen.
 */
function labelCurve(g: CanvasRenderingContext2D, view: View, size: Size, segs: number[][], text: string, ink: string, plate: string, tx: number, avoid: Rect | null, edge: number): Rect | null {
  const label = text.length > 32 ? `${text.slice(0, 31)}…` : text
  g.font = '500 15px ui-sans-serif, system-ui, sans-serif'
  const w = g.measureText(label).width + 14
  const h = 24
  let best: Rect | null = null
  let gap = Infinity
  for (const s of segs) {
    for (let i = 0; i + 1 < s.length; i += 2) {
      const [x, y] = toPx(view, size, s[i], s[i + 1])
      // Clear of the axis labels on the left and whatever covers the right.
      if (x < 40 || x + 10 + w > size.w - edge) continue
      const top = y - h - 10 >= 8 ? y - h - 10 : y + 10
      if (top < 8 || top + h > size.h - 30) continue
      const r: Rect = [x + 10, top, w, h]
      if (avoid && r[0] < avoid[0] + avoid[2] && avoid[0] < r[0] + w && r[1] < avoid[1] + avoid[3] && avoid[1] < r[1] + h) continue
      const d = Math.abs(x - tx)
      if (d < gap) [gap, best] = [d, r]
    }
  }
  if (!best) return null
  const [x, y] = best
  g.fillStyle = plate
  g.beginPath()
  g.roundRect(x, y, w, h, 6)
  g.fill()
  g.fillStyle = ink
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.fillText(label, x + 7, y + h / 2 + 1)
  return best
}

/**
 * How much of the plot's right side is covered: by the world crossings, and on a wide screen by
 * the open guide. The origin is centred in what is left.
 */
function useCover(plot: RefObject<HTMLCanvasElement | null>) {
  const [cover, setCover] = useState(0)
  useEffect(() => {
    const measure = () => {
      const c = plot.current?.getBoundingClientRect()
      if (!c?.width) return
      let left = c.right
      for (const el of document.querySelectorAll('.doors, .guide')) {
        const r = el.getBoundingClientRect()
        // A panel over most of the plot hides it anyway, as on a phone.
        if (!r.width || r.top >= c.bottom || r.bottom <= c.top || r.width > c.width * 0.6) continue
        left = Math.min(left, r.left - 8)
      }
      setCover(Math.max(0, Math.round(c.right - left)))
    }
    measure()
    const watch = new MutationObserver(measure)
    watch.observe(document.body, { childList: true, subtree: true })
    addEventListener('resize', measure)
    // The guide scales in, so its box is only final once its transition ends.
    addEventListener('transitionend', measure)
    return () => {
      watch.disconnect()
      removeEventListener('resize', measure)
      removeEventListener('transitionend', measure)
    }
  }, [plot])
  return cover
}

/**
 * A window around a curve's roots and turning points. The plot keeps one scale on both axes,
 * so the height comes from the values just around those points, not the whole width.
 */
async function frameFor(exprs: string[]): Promise<Box | null> {
  if (!exprs.length) return null
  const found = await Promise.all(exprs.map((expr) => ask('analyze', { expr, from: -10, to: 10 })))
  if (!found.some((f) => f.ok)) return null
  const points = found.flatMap((f) => (f.ok ? [...f.result.roots, ...f.result.extrema] : []))
  const xs = points.map((p) => p.x)
  const lo = xs.length ? Math.min(...xs) : -3
  const hi = xs.length ? Math.max(...xs) : 3
  const mid = (lo + hi) / 2
  const reach = Math.min(10, Math.max(3, (hi - lo) / 2 + 2))
  const near = Math.max(0.5, (hi - lo) / 8)
  const curves = await Promise.all(exprs.map((expr) => ask('sample', { expr, from: lo - near, to: hi + near, samples: 400 })))
  // The sampler crowds points near poles, so keep one per x-bucket before trimming.
  const [from, width] = [lo - near, (hi - lo + 2 * near) / 200]
  const bucket = new Map<string, number>()
  for (const [n, c] of curves.entries()) {
    if (!c.ok) continue
    for (const s of c.result.segments) {
      for (let i = 0; i + 1 < s.length; i += 2) {
        const key = `${n}:${Math.floor((s[i] - from) / width)}`
        if (Number.isFinite(s[i + 1]) && !bucket.has(key)) bucket.set(key, s[i + 1])
      }
    }
  }
  const ys = [...points.map((p) => p.y), ...bucket.values()].filter(Number.isFinite)
  if (!ys.length) return [mid - reach, mid + reach, -6, 6]
  ys.sort((p, q) => p - q)
  // Ignore the tallest few percent, so a pole doesn't flatten everything else,
  let y0 = ys[Math.floor(ys.length * 0.03)]
  let y1 = ys[Math.ceil(ys.length * 0.97) - 1]
  // but never the roots and turning points themselves.
  for (const p of points) if (Number.isFinite(p.y)) [y0, y1] = [Math.min(y0, p.y), Math.max(y1, p.y)]
  if (y1 - y0 < reach) [y0, y1] = [(y0 + y1 - reach) / 2, (y0 + y1 + reach) / 2]
  // The axes share one scale, so a window much taller than it is wide squeezes everything
  // into a line. Past that, centre on the roots and turning points and let steep sides leave.
  const tall = 4 * reach
  if (y1 - y0 > tall) {
    const fy = points.map((p) => p.y).filter(Number.isFinite)
    const c = fy.length ? (Math.min(...fy) + Math.max(...fy)) / 2 : ys[Math.floor(ys.length / 2)]
    const span = Math.max(tall, fy.length ? Math.max(...fy) - Math.min(...fy) : 0)
    ;[y0, y1] = [c - span / 2, c + span / 2]
  }
  // Keep the x-axis in sight when it is close.
  if (y0 > 0 && y0 < y1 - y0) y0 = 0
  if (y1 < 0 && -y1 < y1 - y0) y1 = 0
  const pad = (y1 - y0) * 0.1
  return [mid - reach, mid + reach, y0 - pad, y1 + pad]
}

// The limit slider's two ends stand for −∞ and ∞.
const EDGE = 11
const toward = (l: number) => (l >= EDGE ? 'inf' : l <= -EDGE ? '-inf' : l)
const pointText = (l: number) => (l >= EDGE ? '∞' : l <= -EDGE ? '−∞' : fmt(l, 3))
const limitText = (v: LimitValue) => (v.kind === 'infinite' ? (v.sign > 0 ? '∞' : '−∞') : v.value.text)

type Answer<T> = { ok: true; result: T } | { ok: false; message: string }
const answer = <T,>(r: { ok: true; result: T } | { ok: false; error: EngineErrorShape }): Answer<T> => (r.ok ? r : { ok: false, message: r.error.message })

interface Cards {
  pretty: Formatted | null
  simplified: Formatted | null
  expanded: Formatted | null
  derivative: { expr: Formatted; note: string | null } | null
  value: { value: number; exact?: Formatted; evidence: string } | null
  verdict: Verdict | null
  integral: Answer<Formatted> | null
  limit: Answer<Limit> | null
  area: Answer<Integral> | null
  taylor: Answer<{ polynomial: Formatted; evidence: 'exact' | 'numerical' }> | null
  /** The point x on A, with the slope there. */
  tangent: { x: number; y: number; m: number } | null
  prettyB: Formatted | null
  error: { source: 'a' | 'b'; error: EngineErrorShape } | null
}

const EMPTY: Cards = { pretty: null, simplified: null, expanded: null, derivative: null, value: null, verdict: null, integral: null, limit: null, area: null, taylor: null, tangent: null, prettyB: null, error: null }

export default function Workbench({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [a, setA] = useState<string>(() => qstr(query, 'a', EXAMPLES[0].a))
  const [b, setB] = useState<string>(() => qstr(query, 'b', EXAMPLES[0].b))
  const [order, setOrder] = useState(() => Math.round(qnum(query, 'd', 1, 1, 6)))
  const [x, setX] = useState(() => qnum(query, 'x', 2, -20, 20))
  const [at, setAt] = useState(() => qnum(query, 'l', 0, -EDGE, EDGE))
  const [n, setN] = useState(() => Math.round(qnum(query, 'n', 3, 1, 8)))
  const [cards, setCards] = useState<Cards>(EMPTY)
  const [curves, setCurves] = useState<{ a: Curve | null; b: Curve | null; t: Curve | null; marks: Features | null }>({ a: null, b: null, t: null, marks: null })
  const [view, setView] = useState<View>({ cx: 0, cy: 0, scale: 0 })
  const fuse = useRef(0)

  useShare('workbench', { a, b, d: order === 1 ? null : order, x: x === 2 ? null : x, l: at === 0 ? null : at, n: n === 3 ? null : n })
  useGuide('workbench', '_', { a, b, verdict: cards.verdict?.verdict ?? null })

  const half = useMemo(() => ({ w: size.w, h: Math.round(size.h * 0.5) }), [size.w, size.h])
  const da = useDebounced(a, 140)
  const db = useDebounced(b, 140)

  // Frame every new pair of curves: the examples have hand-made windows, anything typed is
  // framed around its roots and turning points. A longer pause than the cards, so typing
  // doesn't make the plot jump.
  const fa = useDebounced(a, 500)
  const fb = useDebounced(b, 500)
  const box = useRef<Box | null>(null)
  const fitted = useRef<View | null>(null)
  const plot = useRef(half)
  plot.current = half
  const cover = useCover(canvas)
  const covered = useRef(cover)
  covered.current = cover
  // Reads the size through a ref: a frame can arrive after the size it was asked at.
  const centre = () => {
    const b = box.current
    const s = plot.current
    if (!b || !s.w || !s.h) return
    // The origin sits in the middle, and the window grows to keep the whole frame in sight.
    const [x, y] = [Math.max(Math.abs(b[0]), Math.abs(b[1])), Math.max(Math.abs(b[2]), Math.abs(b[3]))]
    const fit = fitView({ w: Math.max(1, s.w - covered.current), h: s.h }, -x, x, -y, y)
    // The canvas runs on under the covered strip, so move the origin to the middle of what shows.
    fitted.current = { ...fit, cx: (covered.current * fit.scale) / 2 }
    setView(fitted.current)
  }
  useEffect(() => {
    const example = EXAMPLES.find((e) => e.a === fa && e.b === fb)
    if (example) {
      box.current = example.frame
      return centre()
    }
    let live = true
    void frameFor([fa, fb].filter((s) => s.trim())).then((b) => {
      if (!live || !b) return
      box.current = b
      centre()
    })
    return () => {
      live = false
    }
  }, [fa, fb]) // eslint-disable-line react-hooks/exhaustive-deps
  // A new plot size keeps the curve centred, unless it has been panned or zoomed.
  useEffect(() => {
    if (!fitted.current || view === fitted.current) centre()
  }, [half.w, half.h, cover]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let live = true
    void (async () => {
      const p = await ask('parse', { expr: da })
      if (!live) return
      if (!p.ok) return setCards({ ...EMPTY, error: { source: 'a', error: p.error } })
      const vars = p.result.variables
      const v = vars.includes('x') || !vars.length ? 'x' : vars[0]
      const env = Object.fromEntries(vars.map((k) => [k, x]))
      const [s, e, d, q, i, l, d1, t, ar] = await Promise.all([
        ask('simplify', { expr: da }),
        ask('expand', { expr: da }),
        ask('derive', { expr: da, order, var: v }),
        ask('evaluate', { expr: da, env }),
        ask('antiderivative', { expr: da, var: v }),
        ask('limit', { expr: da, var: v, at: toward(at) }),
        ask('derive', { expr: da, order: 1, var: v }),
        ask('taylor', { expr: da, var: v, at: x, order: n }),
        ask('integrate', { expr: da, var: v, env, from: 0, to: x }),
      ])
      const m = d1.ok ? await ask('evaluate', { expr: d1.result.derivative.text, env }) : null
      const pb = db.trim() ? await ask('parse', { expr: db }) : null
      const ver = pb?.ok ? await ask('equivalent', { a: da, b: db }) : null
      if (!live) return
      setCards({
        pretty: p.result.expr,
        simplified: s.ok ? s.result.expr : null,
        expanded: e.ok ? e.result.expr : null,
        derivative: d.ok ? { expr: d.result.derivative, note: d.result.note } : null,
        value: q.ok ? q.result : null,
        verdict: ver?.ok ? ver.result : null,
        integral: i.ok ? { ok: true, result: i.result.antiderivative } : answer(i),
        limit: answer(l),
        area: answer(ar),
        taylor: t.ok ? { ok: true, result: t.result } : answer(t),
        tangent: q.ok && m?.ok && Number.isFinite(q.result.value) && Number.isFinite(m.result.value) ? { x, y: q.result.value, m: m.result.value } : null,
        prettyB: pb?.ok ? pb.result.expr : null,
        error: pb && !pb.ok ? { source: 'b', error: pb.error } : null,
      })
      if (ver?.ok && ver.result.verdict === 'identical' && da.trim() !== db.trim()) discover('workbench.equal')
    })()
    return () => {
      live = false
    }
  }, [da, db, order, x, at, n])

  const win = view.scale ? bounds(view, { w: size.w, h: size.h * 0.5 }) : null
  const dwin = useDebounced(win, 100)
  const poly = cards.taylor?.ok ? cards.taylor.result.polynomial.text : null
  useEffect(() => {
    if (!dwin) return
    let live = true
    // Past the edges, so a pan shows curve at once instead of after the debounce.
    const over = (dwin.x1 - dwin.x0) / 2
    const opt = { from: dwin.x0 - over, to: dwin.x1 + over, samples: 1200, yRange: [dwin.y0 - 20, dwin.y1 + 20] as [number, number] }
    void Promise.all([
      ask('sample', { expr: da, ...opt }),
      db.trim() ? ask('sample', { expr: db, ...opt }) : null,
      poly ? ask('sample', { expr: poly, ...opt }) : null,
      ask('analyze', { expr: da, from: dwin.x0, to: dwin.x1 }),
    ]).then(([ca, cb, ct, fa]) => {
      if (live) setCurves({ a: ca.ok ? ca.result : null, b: cb?.ok ? cb.result : null, t: ct?.ok ? ct.result : null, marks: fa.ok ? fa.result : null })
    })
    return () => {
      live = false
    }
  }, [da, db, poly, dwin?.x0, dwin?.x1, dwin?.y0, dwin?.y1]) // eslint-disable-line react-hooks/exhaustive-deps

  usePlane(canvas, { view, size: half, setView })

  const same = cards.verdict?.verdict === 'identical'
  useFrame((_, dt) => {
    const cv = canvas.current
    if (!cv || !half.w || !view.scale) return
    fuse.current += ((same ? 1 : 0) - fuse.current) * Math.min(1, dt * 4)
    const g = fit(cv, half.w, half.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, half.w, half.h)
    drawGrid(g, view, half, inks)
    g.lineJoin = 'round'
    const f = fuse.current
    const tan = cards.tangent
    // The area from 0 to x under A.
    if (curves.a && tan && tan.x !== 0) {
      const [lo, hi] = tan.x < 0 ? [tan.x, 0] : [0, tan.x]
      g.fillStyle = css(inks.cool, 0.16)
      for (const s of curves.a.segments) {
        g.beginPath()
        let first: number | null = null
        let last = 0
        for (let i = 0; i + 1 < s.length; i += 2) {
          if (s[i] < lo || s[i] > hi || !Number.isFinite(s[i + 1])) continue
          const [px, py] = toPx(view, half, s[i], s[i + 1])
          if (first === null) {
            first = s[i]
            g.moveTo(px, toPx(view, half, s[i], 0)[1])
          }
          g.lineTo(px, py)
          last = s[i]
        }
        if (first === null) continue
        g.lineTo(toPx(view, half, last, 0)[0], toPx(view, half, last, 0)[1])
        g.closePath()
        g.fill()
      }
    }
    // The Taylor polynomial around x, faint and dotted under the curves.
    if (curves.t) {
      g.strokeStyle = css(inks.text, 0.5)
      g.lineWidth = 1.6
      g.setLineDash([2, 5])
      strokeWorld(g, view, half, curves.t.segments)
      g.setLineDash([])
    }
    if (curves.b) {
      g.strokeStyle = css(inks.warm, 0.85)
      g.lineWidth = 2 + 4 * f
      g.globalAlpha = 1 - 0.6 * f
      g.setLineDash(f > 0.5 ? [] : [6, 5])
      strokeWorld(g, view, half, curves.b.segments)
      g.setLineDash([])
      g.globalAlpha = 1
    }
    if (curves.a) {
      // A wide faint pass under the line: a canvas shadow here cost a long frame on every drag.
      g.strokeStyle = css(inks.text, 0.16 * f)
      g.lineWidth = 2.2 + 8 * f
      strokeWorld(g, view, half, curves.a.segments)
      g.strokeStyle = css(inks.cool)
      g.lineWidth = 2.2
      g.stroke()
    }
    // Roots and turning points, from the engine's analysis of what is on screen.
    if (curves.marks) {
      for (const p of [...curves.marks.roots, ...curves.marks.extrema]) {
        const [px, py] = toPx(view, half, p.x, p.y)
        g.beginPath()
        g.arc(px, py, 4, 0, Math.PI * 2)
        g.fillStyle = css(inks.base)
        g.fill()
        g.strokeStyle = css(inks.cool)
        g.lineWidth = 1.6
        g.stroke()
      }
    }
    // The point x on A and its tangent.
    if (tan) {
      const reach = (half.w / 2) * view.scale
      const [x0, y0] = toPx(view, half, tan.x - reach, tan.y - tan.m * reach)
      const [x1, y1] = toPx(view, half, tan.x + reach, tan.y + tan.m * reach)
      g.strokeStyle = css(inks.warm, 0.7)
      g.lineWidth = 1.4
      g.beginPath()
      g.moveTo(x0, y0)
      g.lineTo(x1, y1)
      g.stroke()
      const [px, py] = toPx(view, half, tan.x, tan.y)
      g.beginPath()
      g.arc(px, py, 5, 0, Math.PI * 2)
      g.fillStyle = css(inks.warm)
      g.fill()
    }
    const plate = css(inks.base, 0.82)
    const edge = Math.max(64, cover + 8)
    const ta = cards.pretty?.text
    const tb = cards.prettyB?.text
    if (curves.a && ta) {
      const text = f > 0.5 && tb ? `${ta} = ${tb}` : ta
      const at = labelCurve(g, view, half, curves.a.segments, text, css(inks.cool), plate, half.w * 0.7, null, edge)
      if (curves.b && tb && f <= 0.5) labelCurve(g, view, half, curves.b.segments, tb, css(inks.warm), plate, half.w * 0.35, at, edge)
    }
  })

  const v = cards.verdict
  const lim = cards.limit
  // Infinite limits, and the two sides when they differ, read as text.
  const limText = !lim?.ok
    ? undefined
    : lim.result.limit
      ? lim.result.limit.kind === 'infinite' ? limitText(lim.result.limit) : undefined
      : lim.result.left && lim.result.right ? `${limitText(lim.result.left)} from the left, ${limitText(lim.result.right)} from the right` : undefined
  const verdictText =
    !v ? null : v.verdict === 'identical' ? 'Equal everywhere' : v.verdict === 'different' ? `Differ at ${Object.entries(v.at).map(([k, n]) => `${k} = ${fmt(n, 4)}`).join(', ')}: ${fmt(v.a, 6)} ≠ ${fmt(v.b, 6)}` : v.verdict === 'agrees' ? `Agree at ${v.points} points` : 'Could not decide'

  return (
    <div className="world workbench">
      <Tools>
        <Field label="A" name="a" value={a} onChange={setA} invalid={cards.error?.source === 'a'} wide />
        <Field label="B" name="b" value={b} onChange={setB} invalid={cards.error?.source === 'b'} wide />
        <Sep />
        {EXAMPLES.map((e) => (
          <Chip key={e.a} on={a === e.a && b === e.b} onClick={() => { setA(e.a); setB(e.b) }}>{e.a}</Chip>
        ))}
        <Sep />
        <Chip onClick={() => centre()} disabled={view === fitted.current}>
          Centre
        </Chip>
      </Tools>
      <div className="stage bench" ref={stageRef}>
        <canvas ref={canvas} className="bench-plot" tabIndex={0} aria-label="A and B plotted; drag to pan" style={{ height: half.h }} />
        <div className="cards">
          {cards.error ? (
            <div className="card wide">
              <Problem source={cards.error.source === 'a' ? a : b} error={cards.error.error} />
            </div>
          ) : (
            <>
              <Card title="A" kind="exact" value={cards.pretty} swatch="cool" i={0} />
              <Card title="Simplified" kind="exact" value={cards.simplified} i={1} />
              <Card title="Expanded" kind="exact" value={cards.expanded} i={2} />
              <Card
                title={`d${order > 1 ? String(order).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]) : ''}A`}
                kind="exact"
                value={cards.derivative?.expr ?? null}
                note={cards.derivative?.note}
                i={3}
                extra={<Slider name="order" value={order} min={1} max={6} step={1} onChange={(n) => setOrder(Math.round(n))} format={(n) => String(Math.round(n))} />}
              />
              <Card
                title="∫A dx"
                kind={cards.integral?.ok ? 'exact' : null}
                value={cards.integral?.ok ? cards.integral.result : null}
                note={cards.integral ? (cards.integral.ok ? '+ C' : cards.integral.message) : null}
                i={4}
              />
              <Card
                title="lim A"
                kind={lim?.ok ? 'exact' : null}
                value={lim?.ok && lim.result.limit?.kind === 'finite' ? lim.result.limit.value : null}
                text={limText}
                note={lim && !lim.ok ? lim.message : null}
                i={5}
                extra={<Slider name="x →" value={at} min={-EDGE} max={EDGE} step={0.5} onChange={setAt} format={pointText} />}
              />
              <Card
                title="A at"
                kind={cards.value?.evidence === 'exact' ? 'exact' : 'numerical'}
                value={cards.value?.exact ?? null}
                text={cards.value && !cards.value.exact ? fmt(cards.value.value, 12) : undefined}
                i={6}
                extra={<Slider name="x" value={x} min={-10} max={10} step={0.5} onChange={setX} />}
              />
              <Card
                title="∫₀ˣ A"
                kind={cards.area?.ok ? 'numerical' : null}
                value={null}
                text={cards.area?.ok ? fmt(cards.area.result.value, 10) : undefined}
                note={!cards.area ? null : cards.area.ok ? (cards.area.result.converged ? (cards.area.result.errorEstimate > 0 ? `± ${cards.area.result.errorEstimate.toExponential(0)}` : null) : 'Did not converge') : cards.area.message}
                i={7}
              />
              <Card
                title="Taylor at x"
                kind={cards.taylor?.ok ? cards.taylor.result.evidence : null}
                value={cards.taylor?.ok ? cards.taylor.result.polynomial : null}
                note={cards.taylor && !cards.taylor.ok ? cards.taylor.message : null}
                i={8}
                extra={<Slider name="order" value={n} min={1} max={8} step={1} onChange={(k) => setN(Math.round(k))} format={(k) => String(Math.round(k))} />}
              />
              {cards.prettyB && (
                <div className={`card verdict ${v?.verdict ?? ''}`} style={{ '--i': 9 } as CSSProperties}>
                  <div className="card-head">
                    <span className="swatch warm" aria-hidden />
                    <span>A = B?</span>
                    {v && <Evidence kind={v.evidence} />}
                  </div>
                  <div className="card-body">
                    <MathView value={cards.prettyB} />
                  </div>
                  <div className="card-foot" aria-live="polite">{verdictText}</div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Card({ title, value, kind, swatch, note, extra, text, i }: { title: string; value: Formatted | null; kind: 'exact' | 'numerical' | null; swatch?: 'cool'; note?: string | null; extra?: ReactNode; text?: string; i: number }) {
  return (
    <div className="card" style={{ '--i': i } as CSSProperties}>
      <div className="card-head">
        {swatch && <span className={`swatch ${swatch}`} aria-hidden />}
        <span>{title}</span>
        {kind && <Evidence kind={kind} />}
      </div>
      <div className="card-body">{value ? <MathView value={value} /> : text ? <span className="mono">{text}</span> : <span className="muted">—</span>}</div>
      {note && <div className="card-foot muted">{note}</div>}
      {extra && <div className="card-foot">{extra}</div>}
    </div>
  )
}
