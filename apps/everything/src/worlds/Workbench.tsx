// The workbench: an expression taken apart by the engine. Every card is a different
// question about the same expression, answered as you type. A second expression is
// compared against it; when the engine proves them equal, the two curves fuse.
import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import type { Curve, EngineErrorShape, Formatted, Verdict } from '@omd/math-core'
import { ask } from '../lib/engine.ts'
import { css } from '../lib/color.ts'
import { fit, useDebounced, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { drawGrid, fitView, strokeWorld, usePlane } from '../lib/plane.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Field, Problem, Sep, Slider, Tools, useInks } from '../lib/ui.tsx'
import { MathView } from '../lib/Math.tsx'
import { bounds, fmt, type View } from '../lib/view.ts'

// Each example with the window that puts its curve in the middle of the plot.
const EXAMPLES: { a: string; b: string; frame: [number, number, number, number] }[] = [
  { a: '(x + 1)^2', b: 'x^2 + 2x + 1', frame: [-4, 2, -1, 7] },
  { a: 'sin(x)^2 + cos(x)^2', b: '1', frame: [-6, 6, -2, 4] },
  { a: '(x^2 - 1)/(x - 1)', b: 'x + 1', frame: [-3, 5, -2, 6] },
  { a: 'exp(2x)', b: 'exp(x)^2', frame: [-2.5, 1.5, -1, 8] },
  { a: 'sqrt(x^2)', b: 'x', frame: [-5, 5, -5, 5] },
  { a: 'ln(x^3)', b: '3 ln(x)', frame: [0, 6, -6, 6] },
  { a: '(x + 2)^3', b: 'x^3 + 6x^2 + 12x + 8', frame: [-5, 1, -9, 9] },
  { a: 'sin(2x)', b: '2 sin(x) cos(x)', frame: [-5, 5, -3, 3] },
]
const OPEN: [number, number, number, number] = [-6, 6, -6, 6]

interface Cards {
  pretty: Formatted | null
  simplified: Formatted | null
  expanded: Formatted | null
  derivative: { expr: Formatted; note: string | null } | null
  value: { value: number; exact?: Formatted; evidence: string } | null
  verdict: Verdict | null
  prettyB: Formatted | null
  error: { source: 'a' | 'b'; error: EngineErrorShape } | null
}

const EMPTY: Cards = { pretty: null, simplified: null, expanded: null, derivative: null, value: null, verdict: null, prettyB: null, error: null }

export default function Workbench({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [a, setA] = useState<string>(() => qstr(query, 'a', EXAMPLES[0].a))
  const [b, setB] = useState<string>(() => qstr(query, 'b', EXAMPLES[0].b))
  const [order, setOrder] = useState(() => Math.round(qnum(query, 'd', 1, 1, 6)))
  const [x, setX] = useState(() => qnum(query, 'x', 2, -20, 20))
  const [cards, setCards] = useState<Cards>(EMPTY)
  const [curves, setCurves] = useState<{ a: Curve | null; b: Curve | null }>({ a: null, b: null })
  const [view, setView] = useState<View>({ cx: 0, cy: 0, scale: 0 })
  const fuse = useRef(0)

  useShare('workbench', { a, b, d: order === 1 ? null : order, x: x === 2 ? null : x })
  useGuide('workbench', '_', { a, b, verdict: cards.verdict?.verdict ?? null })

  const da = useDebounced(a, 140)
  const db = useDebounced(b, 140)

  // Frame the curve when an example is chosen, in step with the debounced expressions.
  const framed = useRef<string | null>(null)
  useEffect(() => {
    if (!size.w || !size.h) return
    const pair = `${da}\n${db}`
    if (framed.current === pair) return
    const example = EXAMPLES.find((e) => e.a === da && e.b === db)
    if (framed.current !== null && !example) return
    framed.current = pair
    setView(fitView({ w: size.w, h: Math.round(size.h * 0.5) }, ...(example?.frame ?? OPEN)))
  }, [da, db, size.w, size.h])

  useEffect(() => {
    let live = true
    void (async () => {
      const p = await ask('parse', { expr: da })
      if (!live) return
      if (!p.ok) return setCards({ ...EMPTY, error: { source: 'a', error: p.error } })
      const vars = p.result.variables
      const v = vars.includes('x') || !vars.length ? 'x' : vars[0]
      const [s, e, d, q] = await Promise.all([
        ask('simplify', { expr: da }),
        ask('expand', { expr: da }),
        ask('derive', { expr: da, order, var: v }),
        ask('evaluate', { expr: da, env: Object.fromEntries(vars.map((n) => [n, x])) }),
      ])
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
        prettyB: pb?.ok ? pb.result.expr : null,
        error: pb && !pb.ok ? { source: 'b', error: pb.error } : null,
      })
      if (ver?.ok && ver.result.verdict === 'identical' && da.trim() !== db.trim()) discover('workbench.equal')
    })()
    return () => {
      live = false
    }
  }, [da, db, order, x])

  const win = view.scale ? bounds(view, { w: size.w, h: size.h * 0.5 }) : null
  const dwin = useDebounced(win, 100)
  useEffect(() => {
    if (!dwin) return
    let live = true
    // Past the edges, so a pan shows curve at once instead of after the debounce.
    const over = (dwin.x1 - dwin.x0) / 2
    const opt = { from: dwin.x0 - over, to: dwin.x1 + over, samples: 1200, yRange: [dwin.y0 - 20, dwin.y1 + 20] as [number, number] }
    void Promise.all([ask('sample', { expr: da, ...opt }), db.trim() ? ask('sample', { expr: db, ...opt }) : null]).then(([ca, cb]) => {
      if (live) setCurves({ a: ca.ok ? ca.result : null, b: cb?.ok ? cb.result : null })
    })
    return () => {
      live = false
    }
  }, [da, db, dwin?.x0, dwin?.x1, dwin?.y0, dwin?.y1]) // eslint-disable-line react-hooks/exhaustive-deps

  const half = useMemo(() => ({ w: size.w, h: Math.round(size.h * 0.5) }), [size.w, size.h])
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
  })

  const v = cards.verdict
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
                title="A at"
                kind={cards.value?.evidence === 'exact' ? 'exact' : 'numerical'}
                value={cards.value?.exact ?? null}
                text={cards.value && !cards.value.exact ? fmt(cards.value.value, 12) : undefined}
                i={4}
                extra={<Slider name="x" value={x} min={-10} max={10} step={0.5} onChange={setX} />}
              />
              {cards.prettyB && (
                <div className={`card verdict ${v?.verdict ?? ''}`} style={{ '--i': 5 } as CSSProperties}>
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

function Card({ title, value, kind, swatch, note, extra, text, i }: { title: string; value: Formatted | null; kind: 'exact' | 'numerical'; swatch?: 'cool'; note?: string | null; extra?: ReactNode; text?: string; i: number }) {
  return (
    <div className="card" style={{ '--i': i } as CSSProperties}>
      <div className="card-head">
        {swatch && <span className={`swatch ${swatch}`} aria-hidden />}
        <span>{title}</span>
        <Evidence kind={kind} />
      </div>
      <div className="card-body">{value ? <MathView value={value} /> : text ? <span className="mono">{text}</span> : <span className="muted">—</span>}</div>
      {note && <div className="card-foot muted">{note}</div>}
      {extra && <div className="card-foot">{extra}</div>}
    </div>
  )
}
