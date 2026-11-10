// The workbench: an expression taken apart by the engine. Every card is a different
// question about the same expression, answered as you type. A second expression is
// compared against it; when the engine proves them equal, the two curves fuse.
import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import type { Curve, EngineErrorShape, Formatted, Verdict } from '@omd/math-core'
import { ask } from '../engine-client.ts'
import { css } from '../lib/color.ts'
import { fit, useDebounced, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { drawGrid, fitView, strokeWorld, usePlane } from '../lib/plane.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Field, Problem, Sep, Slider, useInks } from '../lib/ui.tsx'
import { MathView } from '../Math.tsx'
import { bounds, fmt, type View } from '../view.ts'

const PAIRS: [string, string][] = [
  ['(x + 1)^2', 'x^2 + 2x + 1'],
  ['sin(x)^2 + cos(x)^2', '1'],
  ['(x^2 - 1)/(x - 1)', 'x + 1'],
  ['exp(2x)', 'exp(x)^2'],
  ['sqrt(x^2)', 'x'],
  ['ln(x^3)', '3 ln(x)'],
  ['(x + 2)^3', 'x^3 + 6x^2 + 12x + 8'],
  ['sin(2x)', '2 sin(x) cos(x)'],
]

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
  const [a, setA] = useState<string>(() => qstr(query, 'a', PAIRS[0][0]))
  const [b, setB] = useState<string>(() => qstr(query, 'b', PAIRS[0][1]))
  const [order, setOrder] = useState(() => Math.round(qnum(query, 'd', 1, 1, 6)))
  const [x, setX] = useState(() => qnum(query, 'x', 2, -20, 20))
  const [cards, setCards] = useState<Cards>(EMPTY)
  const [curves, setCurves] = useState<{ a: Curve | null; b: Curve | null }>({ a: null, b: null })
  const [view, setView] = useState<View>({ cx: 0, cy: 0, scale: 0 })
  const fuse = useRef(0)

  useShare('workbench', { a, b, d: order === 1 ? null : order, x: x === 2 ? null : x })

  const da = useDebounced(a, 140)
  const db = useDebounced(b, 140)

  useEffect(() => {
    if (size.w && !view.scale) setView(fitView({ w: size.w, h: size.h * 0.5 }, -5, 5, -4, 6))
  }, [size.w, size.h, view.scale])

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
    const opt = { from: dwin.x0, to: dwin.x1, samples: 600, yRange: [dwin.y0 - 20, dwin.y1 + 20] as [number, number] }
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
      g.strokeStyle = css(inks.cool)
      g.lineWidth = 2.2
      g.shadowColor = css(inks.text, 0.7 * f)
      g.shadowBlur = 14 * f
      strokeWorld(g, view, half, curves.a.segments)
      g.shadowBlur = 0
    }
  })

  const v = cards.verdict
  const verdictText =
    !v ? null : v.verdict === 'identical' ? 'Equal everywhere' : v.verdict === 'different' ? `Differ at ${Object.entries(v.at).map(([k, n]) => `${k} = ${fmt(n, 4)}`).join(', ')}: ${fmt(v.a, 6)} ≠ ${fmt(v.b, 6)}` : v.verdict === 'agrees' ? `Agree at ${v.points} points` : 'Could not decide'

  return (
    <div className="world workbench">
      <div className="tools" role="toolbar" aria-label="Expressions">
        <Field label="A" name="a" value={a} onChange={setA} invalid={cards.error?.source === 'a'} wide />
        <Field label="B" name="b" value={b} onChange={setB} invalid={cards.error?.source === 'b'} wide />
        <Sep />
        {PAIRS.map(([p, q], i) => (
          <Chip key={i} on={a === p && b === q} onClick={() => { setA(p); setB(q) }}>{p}</Chip>
        ))}
      </div>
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
