// Level sets: the curves f(x, y) = c for many c at once, coloured from low to high, with
// a sweeping level that moves through them. Equations lhs = rhs draw their zero set.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EngineErrorShape } from '@omd/math-core'
import { channel } from '../lib/engine.ts'
import { along, css } from '../lib/color.ts'
import { fit, reducedMotion, useDebounced, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { drawGrid, fitView, usePlane } from '../lib/plane.ts'
import { useGuide, useLast } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Field, Line, Problem, Reading, Sep, Slider, useInks, World } from '../lib/ui.tsx'
import { bounds, fmt, type View } from '../lib/view.ts'
import { clock } from '../lib/clock.ts'

const PRESETS: { name: string; expr: string; lo: number; hi: number }[] = [
  { name: 'Ripples', expr: 'sin(3 sqrt(x^2 + y^2)) / (1 + (x^2 + y^2) / 8)', lo: -0.7, hi: 0.7 },
  { name: 'Two wells', expr: 'x^4 - 2x^2 + y^2', lo: -1, hi: 3 },
  { name: 'Egg crate', expr: 'sin(x) * sin(y)', lo: -1, hi: 1 },
  { name: 'Saddle', expr: 'x^2 - y^2', lo: -4, hi: 4 },
  { name: 'Heart', expr: '(x^2 + y^2 - 1)^3 - x^2 y^3', lo: -0.6, hi: 1.2 },
  { name: 'Folium', expr: 'x^3 + y^3 - 3x y', lo: -3, hi: 3 },
  { name: 'Cassini', expr: '(x^2 + y^2)^2 - 2(x^2 - y^2)', lo: -1, hi: 2 },
  { name: 'Lemniscate', expr: '(x^2 + y^2)^2 = 2(x^2 - y^2)', lo: 0, hi: 0 },
]

type Levels = { level: number; segments: number[] }[]

export default function Implicit({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [expr, setExpr] = useState<string>(() => qstr(query, 'f', PRESETS[0].expr))
  const [lo, setLo] = useState(() => qnum(query, 'lo', PRESETS[0].lo, -1e6, 1e6))
  const [hi, setHi] = useState(() => qnum(query, 'hi', PRESETS[0].hi, -1e6, 1e6))
  const [count, setCount] = useState(() => Math.round(qnum(query, 'n', 9, 1, 31)))
  const [c, setC] = useState(() => qnum(query, 'c', 0, -1e6, 1e6))
  const [sweep, setSweep] = useState(!reducedMotion())
  const [view, setView] = useState<View>({ cx: 0, cy: 0, scale: 0 })
  const [levels, setLevels] = useState<Levels | null>(null)
  const [moving, setMoving] = useState<Levels | null>(null)
  const [error, setError] = useState<EngineErrorShape | null>(null)
  const [point, setPoint] = useState<{ x: number; y: number; px: number; py: number } | null>(null)
  const [value, setValue] = useState<{ x: number; y: number; v: number | null } | null>(null)
  const born = useRef(0)
  const bornFor = useRef('')
  const swept = useRef(0)

  const equation = expr.includes('=')
  useShare('implicit', { f: expr, lo, hi, n: count })
  const touched = useLast(value && { kind: 'value', v: { ...value } }, expr)
  useGuide('implicit', PRESETS.find((p) => p.expr === expr)?.name ?? '_', { expr }, touched)

  useEffect(() => {
    if (size.w && !view.scale) setView(fitView(size, -3.2, 3.2, -3.2, 3.2))
  }, [size, view.scale])

  const dview = useDebounced(view, 100)
  const win = view.scale ? bounds(dview, size) : null
  const res = size.w > 700 ? 220 : 150
  // Lines are computed past the edges, so a pan shows them at once instead of after the debounce.
  const request = (margin: number) => {
    if (!win) return null
    const mx = (win.x1 - win.x0) * margin
    const my = (win.y1 - win.y0) * margin
    const k = 1 + 2 * margin
    const nx = Math.round(res * k)
    const ny = Math.max(2, Math.min(400, Math.floor(120000 / nx), Math.round((nx * size.h) / size.w)))
    return { expr, x: [win.x0 - mx, win.x1 + mx] as [number, number], y: [win.y0 - my, win.y1 + my] as [number, number], nx, ny }
  }

  const stack = useMemo(
    () =>
      channel('contour', (out, args) => {
        if (!out.ok) return setError(out.error)
        setError(null)
        setLevels(out.result.levels)
        // Levels arrive once per expression; a pan or a zoom must not replay it.
        if (args.expr !== bornFor.current) {
          bornFor.current = args.expr
          born.current = clock()
        }
      }),
    [],
  )
  const one = useMemo(
    () =>
      channel(
        'contour',
        (out) => {
          if (out.ok) setMoving(out.result.levels)
        },
        1,
      ),
    [],
  )

  const list = useMemo(() => {
    if (equation || count < 1) return [0]
    if (count === 1 || hi === lo) return [lo]
    return Array.from({ length: count }, (_, i) => lo + ((hi - lo) * i) / (count - 1))
  }, [equation, count, lo, hi])

  useEffect(() => {
    const r = request(0.3)
    if (r) stack({ ...r, levels: list })
  }, [expr, list, win?.x0, win?.x1, win?.y0, win?.y1, res]) // eslint-disable-line react-hooks/exhaustive-deps

  // The sweeping level rides back and forth across the range.
  const phase = useRef(0)
  useFrame((_, dt) => {
    if (equation || hi === lo) return
    phase.current += dt * 0.35
    const u = (1 - Math.cos(phase.current)) / 2
    setC(lo + (hi - lo) * u)
    swept.current += dt
    if (swept.current > 6) discover('implicit.sweep')
  }, sweep && !equation)

  useEffect(() => {
    if (!win || equation) return setMoving(null)
    one({ ...request(0.1)!, levels: [c] })
  }, [c, expr, equation, win?.x0, win?.x1, win?.y0, win?.y1, res]) // eslint-disable-line react-hooks/exhaustive-deps

  usePlane(canvas, { view, size, setView, hover: (p) => setPoint(p && { x: p.wx, y: p.wy, px: p.px, py: p.py }) })

  // An equation is read as how far its two sides are apart.
  const measure = useMemo(() => {
    const sides = expr.split('=')
    return sides.length === 2 ? `(${sides[0]}) - (${sides[1]})` : expr
  }, [expr])
  const reader = useMemo(
    () =>
      channel(
        'evaluate',
        (out, args) => setValue({ x: args.env?.x ?? 0, y: args.env?.y ?? 0, v: out.ok ? out.result.value : null }),
        1,
      ),
    [],
  )
  useEffect(() => {
    if (point && !error) reader({ expr: measure, env: { x: point.x, y: point.y } })
    else setValue(null)
  }, [point, error, measure, reader])

  useFrame(() => {
    const cv = canvas.current
    if (!cv || !size.w || !view.scale) return
    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    drawGrid(g, view, size, inks, true, 0.6)
    g.lineCap = 'round'
    const age = (clock() - born.current) / 600
    const ox = size.w / 2
    const oy = size.h / 2
    const ik = 1 / view.scale
    const trace = (s: number[]) => {
      for (let j = 0; j + 3 < s.length; j += 4) {
        g.moveTo(ox + (s[j] - view.cx) * ik, oy - (s[j + 1] - view.cy) * ik)
        g.lineTo(ox + (s[j + 2] - view.cx) * ik, oy - (s[j + 3] - view.cy) * ik)
      }
    }
    if (levels) {
      levels.forEach((L, i) => {
        const u = levels.length > 1 ? i / (levels.length - 1) : 0.5
        // Levels arrive one after another, low to high.
        const k = Math.max(0, Math.min(1, age * 2 - u))
        if (!k) return
        const near = moving ? Math.exp(-(((L.level - c) / ((hi - lo || 1) / 8)) ** 2)) : 0
        g.strokeStyle = css(along(inks, u), (equation ? 1 : 0.42 + 0.4 * near) * k)
        g.lineWidth = equation ? 2.6 : 1.1 + near
        g.beginPath()
        trace(L.segments)
        g.stroke()
      })
    }
    if (moving && !equation) {
      g.beginPath()
      for (const L of moving) trace(L.segments)
      g.strokeStyle = css(inks.text, 0.16)
      g.lineWidth = 8
      g.stroke()
      g.strokeStyle = css(inks.text)
      g.lineWidth = 2.6
      g.stroke()
    }
  })

  const pick = (p: (typeof PRESETS)[number]) => {
    setExpr(p.expr)
    setLo(p.lo)
    setHi(p.hi)
    setC(p.lo)
    phase.current = 0
    if (size.w) setView(fitView(size, -3.2, 3.2, -3.2, 3.2))
  }

  const pieces = levels?.reduce((n, L) => n + L.segments.length / 4, 0) ?? 0

  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          <Field label={equation ? 'equation' : 'f(x, y)'} name="f" value={expr} onChange={setExpr} invalid={!!error} wide />
          {!equation && (
            <>
              <Slider name="c" value={c} min={Math.min(lo, hi)} max={Math.max(lo, hi)} step={(Math.abs(hi - lo) || 1) / 400} onChange={(v) => { setSweep(false); setC(v) }} playing={sweep} onPlay={() => setSweep(!sweep)} />
              <Slider name="levels" value={count} min={1} max={31} step={1} onChange={(v) => setCount(Math.round(v))} format={(v) => String(Math.round(v))} />
            </>
          )}
          <Sep />
          {PRESETS.map((p) => (
            <Chip key={p.name} on={expr === p.expr} onClick={() => pick(p)}>{p.name}</Chip>
          ))}
        </>
      }
      stage={<canvas ref={canvas} className="plot point" tabIndex={0} aria-label="Level sets; drag to pan, scroll to zoom" />}
      reading={
        point && value && (
          <Reading at={[point.px, point.py]} size={size}>
            <Line label="x, y" swatch="mid"><span className="mono">{fmt(value.x, 4)}, {fmt(value.y, 4)}</span></Line>
            <Line label={equation ? 'lhs − rhs' : 'f'} swatch="cool"><span className="mono">{value.v === null ? 'undefined' : fmt(value.v, 5)}</span></Line>
            <Evidence kind="numerical" />
          </Reading>
        )
      }
      readout={
        error ? (
          <Problem source={expr} error={error} />
        ) : (
          levels && (
            <>
              {!equation && (
                <Line label="f = c" swatch="none">
                  <span className="mono">c = {fmt(c, 4)}</span>
                </Line>
              )}
              <Line label={equation ? 'zero set' : 'levels'} swatch="cool">
                <span className="mono">
                  {equation ? '' : `${fmt(list[0], 3)} … ${fmt(list[list.length - 1], 3)} · `}
                  {pieces} pieces
                </span>
                <Evidence kind="sampled" title="Marching squares on a grid; thin features between samples can be missed" />
              </Line>
            </>
          )
        )
      }
    />
  )
}
