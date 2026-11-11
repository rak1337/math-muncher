// The complex plane by domain colouring: hue is the argument of f(z), the bands are powers
// of two in |f(z)|. Zeros and poles are found by winding. A circle measures ∮ f dz.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ComplexGrid, EngineErrorShape, ResultOf } from '@omd/math-core'
import { channel } from '../engine-client.ts'
import { css, ramp } from '../lib/color.ts'
import { fit, reducedMotion, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { drawGrid, usePlane } from '../lib/plane.ts'
import { centredRaster, drawRaster, type Raster } from '../lib/raster.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Field, Line, Problem, Reading, Sep, useInks, World } from '../lib/ui.tsx'
import { MathView } from '../Math.tsx'
import { fmt, toPx, type View } from '../view.ts'

const PRESETS = ['(z^2 - 1)/(z^2 + 1)', 'z^3 - 1', 'sin(z)', 'exp(1/z)', '1/(z^4 + 1)', '(z - i)^2*(z + 1)/(z - 1)', 'z^5 - z', 'tan(z)', '(z^3 - 1)/(z^3 + 1)']

type Loop = { x: number; y: number; r: number }
type Measure = ResultOf<'complex.contour'>

export const fmtC = (re: number, im: number, sig = 5) => {
  const a = Math.abs(re) < 1e-9 ? 0 : re
  const b = Math.abs(im) < 1e-9 ? 0 : im
  if (b === 0) return fmt(a, sig)
  const ib = `${Math.abs(b) === 1 ? '' : fmt(Math.abs(b), sig)}i`
  if (a === 0) return `${b < 0 ? '−' : ''}${ib}`
  return `${fmt(a, sig)} ${b < 0 ? '−' : '+'} ${ib}`
}

export default function Complex({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [expr, setExpr] = useState(() => qstr(query, 'f', PRESETS[0]))
  const [view, setView] = useState<View>(() => ({ cx: qnum(query, 'x', 0), cy: qnum(query, 'y', 0), scale: qnum(query, 's', 1 / 120, 1e-9, 1) }))
  const [loop, setLoop] = useState<Loop | null>(() => (query.has('r') ? { x: qnum(query, 'lx', 0), y: qnum(query, 'ly', 0), r: qnum(query, 'r', 1, 1e-6, 1e3) } : null))
  const [flow, setFlow] = useState(!reducedMotion())
  const [grid, setGrid] = useState<ComplexGrid | null>(null)
  const [error, setError] = useState<{ source: string; error: EngineErrorShape } | null>(null)
  const [measure, setMeasure] = useState<Measure | null>(null)
  const [hover, setHover] = useState<{ x: number; y: number; re: number; im: number; px: number; py: number } | null>(null)
  const raster = useRef<Raster | null>(null)
  const phase = useRef(0)
  const preset = useRef(Math.max(0, PRESETS.indexOf(expr)))

  useShare('complex', { f: expr, x: view.cx, y: view.cy, s: view.scale, lx: loop?.x, ly: loop?.y, r: loop?.r })

  const lut = useMemo(() => ramp([inks.cool, inks.mid, inks.warm, inks.mid], 720, true), [inks])

  // Recolour the cached values; the flow animation only moves the hue offset.
  const paint = (g: ComplexGrid, r: Raster) => {
    const c = r.canvas.getContext('2d')!
    const img = c.createImageData(g.width, g.height)
    const d = img.data
    const off = phase.current
    const n = lut.length / 3
    for (let k = 0; k < g.re.length; k++) {
      const a = g.re[k]
      const b = g.im[k]
      const o = k * 4
      if (!Number.isFinite(a) || !Number.isFinite(b)) {
        d[o] = inks.base[0]
        d[o + 1] = inks.base[1]
        d[o + 2] = inks.base[2]
        d[o + 3] = 255
        continue
      }
      const arg = Math.atan2(b, a) / (2 * Math.PI) + 0.5
      const m = Math.hypot(a, b)
      const lm = Math.log2(m || 1e-300)
      // A short fall in place of the sawtooth's jump: a jump stair-steps on this coarse grid.
      const wrap = lm - Math.floor(lm)
      const band = wrap < 0.9 ? wrap / 0.9 : (1 - wrap) / 0.1
      const spokes = Math.abs(((arg * 12) % 1) - 0.5) * 2
      let l = 0.58 + 0.42 * band
      l *= 0.78 + 0.22 * Math.min(1, spokes * 4)
      // Fade to the base near zeros and toward the text colour near poles.
      const near = m / (1 + m)
      const j = (Math.floor(((arg + off) % 1) * n) % n) * 3
      const t = near < 0.5 ? 1 - (0.5 - near) * 0.9 : 1
      const w = near > 0.97 ? (near - 0.97) * 20 : 0
      for (let ch = 0; ch < 3; ch++) {
        const v = lut[j + ch] * l * t
        const base = inks.base[ch]
        d[o + ch] = base + (v - base) * t + (inks.text[ch] - v) * Math.min(0.7, w)
      }
      d[o + 3] = 255
    }
    c.putImageData(img, 0, 0)
  }

  const gridChannel = useMemo(
    () =>
      channel('complex.grid', (out, args) => {
        if (!out.ok) {
          setError({ source: args.expr, error: out.error })
          return
        }
        setError(null)
        const g = out.result
        const span = args.span!
        const r = centredRaster(g.width, g.height, args.center![0], args.center![1], span)
        raster.current = r
        setGrid(g)
      }),
    [],
  )

  useEffect(() => {
    if (!size.w || !size.h || !expr.trim()) return
    const k = Math.max(1, Math.sqrt((size.w * size.h) / 88000), size.w / 400, size.h / 400)
    const width = Math.max(2, Math.floor(size.w / k))
    const height = Math.max(2, Math.floor(size.h / k))
    const step = (view.scale * size.w) / width
    gridChannel({ expr, center: [view.cx, view.cy], span: step * (width - 1), width, height })
  }, [expr, view, size, gridChannel])

  useEffect(() => {
    if (grid && raster.current) paint(grid, raster.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid, lut])

  const measureChannel = useMemo(
    () =>
      channel('complex.contour', (out) => {
        if (!out.ok) return setMeasure(null)
        setMeasure(out.result)
        const rs = out.result.residueSum
        if (Math.hypot(rs.re, rs.im) > 1e-6) discover('complex.residue')
        if (out.result.winding !== 0) discover('complex.wind')
      }),
    [],
  )
  useEffect(() => {
    if (!loop || error) return setMeasure(null)
    measureChannel({ expr, center: [loop.x, loop.y], radius: loop.r, points: 4096 })
  }, [loop, expr, error, measureChannel])

  const loopRef = useRef(loop)
  loopRef.current = loop
  usePlane(canvas, {
    view,
    size,
    setView,
    minScale: 1e-9,
    maxScale: 1,
    grab: (wx, wy) => {
      const l = loopRef.current
      if (!l) return null
      const d = Math.hypot(wx - l.x, wy - l.y)
      const tol = 14 * view.scale
      if (d < Math.max(tol, l.r * 0.25)) {
        const ox = wx - l.x
        const oy = wy - l.y
        return (x, y) => setLoop((p) => p && { ...p, x: x - ox, y: y - oy })
      }
      if (Math.abs(d - l.r) < tol) return (x, y) => setLoop((p) => p && { ...p, r: Math.max(view.scale * 4, Math.hypot(x - p.x, y - p.y)) })
      return null
    },
    tap: (wx, wy) => {
      const l = loopRef.current
      if (l && Math.hypot(wx - l.x, wy - l.y) < l.r) return setLoop(null)
      setLoop({ x: wx, y: wy, r: 70 * view.scale })
    },
    hover: (p) => {
      if (!p || !grid || !raster.current) return setHover(null)
      const r = raster.current
      const i = Math.round(((p.wx - r.x0) / (r.x1 - r.x0)) * grid.width - 0.5)
      const j = Math.round(((r.y1 - p.wy) / (r.y1 - r.y0)) * grid.height - 0.5)
      if (i < 0 || j < 0 || i >= grid.width || j >= grid.height) return setHover(null)
      const k = j * grid.width + i
      setHover({ x: p.wx, y: p.wy, re: grid.re[k], im: grid.im[k], px: p.px, py: p.py })
    },
  })

  useFrame((t, dt) => {
    const c = canvas.current
    if (!c || !size.w) return
    if (flow && grid && raster.current) {
      phase.current = (phase.current + dt * 0.06) % 1
      paint(grid, raster.current)
    }
    const g = fit(c, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    if (raster.current) drawRaster(g, raster.current, view, size)
    drawGrid(g, view, size, inks, true, 0.6)
    if (grid) {
      for (const z of grid.zeros) mark(g, toPx(view, size, z.re, z.im), z.order, false, t)
      for (const p of grid.poles) mark(g, toPx(view, size, p.re, p.im), p.order, true, t)
    }
    if (loop) {
      const [x, y] = toPx(view, size, loop.x, loop.y)
      const r = loop.r / view.scale
      g.save()
      g.lineWidth = 2
      g.strokeStyle = css(inks.base, 0.55)
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.stroke()
      g.setLineDash([8, 6])
      g.lineDashOffset = -t * 24
      g.strokeStyle = css(inks.text, 0.95)
      g.lineWidth = 1.5
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.stroke()
      g.setLineDash([])
      // Direction arrow, counter-clockwise.
      const a = (t * 0.9) % (Math.PI * 2)
      const ax = x + r * Math.cos(a)
      const ay = y - r * Math.sin(a)
      g.translate(ax, ay)
      g.rotate(-a - Math.PI / 2 + Math.PI)
      g.fillStyle = css(inks.text)
      g.beginPath()
      g.moveTo(0, -6)
      g.lineTo(5, 4)
      g.lineTo(-5, 4)
      g.closePath()
      g.fill()
      g.restore()
      g.fillStyle = css(inks.text, 0.9)
      g.beginPath()
      g.arc(x, y, 3, 0, Math.PI * 2)
      g.fill()
    }
  })

  function mark(g: CanvasRenderingContext2D, [x, y]: [number, number], order: number, pole: boolean, t: number) {
    if (x < -20 || y < -20 || x > size.w + 20 || y > size.h + 20) return
    const pulse = 1 + 0.12 * Math.sin(t * 2.4 + x * 0.01)
    g.lineWidth = 2
    g.strokeStyle = css(inks.base, 0.7)
    g.beginPath()
    g.arc(x, y, 8 * pulse + 1.5, 0, Math.PI * 2)
    g.stroke()
    g.strokeStyle = css(pole ? inks.warm : inks.cool)
    g.beginPath()
    g.arc(x, y, 8 * pulse, 0, Math.PI * 2)
    g.stroke()
    if (pole) {
      g.beginPath()
      g.moveTo(x - 4, y - 4)
      g.lineTo(x + 4, y + 4)
      g.moveTo(x + 4, y - 4)
      g.lineTo(x - 4, y + 4)
      g.stroke()
    }
    if (order > 1) {
      g.font = '600 14px ui-sans-serif, system-ui, sans-serif'
      g.fillStyle = css(inks.text)
      g.textAlign = 'left'
      g.textBaseline = 'bottom'
      g.fillText(String(order), x + 10, y - 6)
    }
  }

  const surprise = () => {
    preset.current = (preset.current + 1) % PRESETS.length
    setExpr(PRESETS[preset.current])
    setLoop(null)
  }

  return (
    <World
      className="bright"
      stageRef={stageRef}
      tools={
        <>
          <Field label="f(z) =" name="Function of z" value={expr} onChange={setExpr} invalid={!!error} wide />
          <Chip onClick={surprise} label="Next function">⟳</Chip>
          <Sep />
          <Chip on={flow} onClick={() => setFlow(!flow)}>Flow</Chip>
          <Chip on={!!loop} onClick={() => setLoop(loop ? null : { x: view.cx, y: view.cy, r: 90 * view.scale })}>Loop</Chip>
          <Chip onClick={() => setView({ cx: 0, cy: 0, scale: 1 / 120 })}>Home</Chip>
        </>
      }
      stage={<canvas ref={canvas} className="plot point" tabIndex={0} aria-label="Domain colouring of f in the complex plane" />}
      reading={
        hover && (
          <Reading at={[hover.px, hover.py]} size={size}>
            <Line label="z" swatch="mid"><span className="mono">{fmtC(hover.x, hover.y, 4)}</span></Line>
            <Line label="f" swatch="cool"><span className="mono">{fmtC(hover.re, hover.im, 4)}</span></Line>
            <Evidence kind="sampled" />
          </Reading>
        )
      }
      readout={
        error ? (
          <Problem source={error.source} error={error.error} />
        ) : (
          grid && (
            <>
              <Line label="f">
                <MathView value={grid.expr} />
                <Evidence kind="sampled" title="Coloured from a grid of samples" />
              </Line>
              <Line label="◦" swatch="cool">
                <span className="mono">
                  {grid.zeros.length} {grid.zeros.length === 1 ? 'zero' : 'zeros'} · {grid.poles.length} {grid.poles.length === 1 ? 'pole' : 'poles'} in view
                </span>
              </Line>
              {measure && (
                <Line label="∮" swatch="warm">
                  <span className="mono">
                    {fmtC(measure.integral.re, measure.integral.im)} · residues {fmtC(measure.residueSum.re, measure.residueSum.im)} · winding {measure.winding}
                  </span>
                  <Evidence kind="numerical" />
                </Line>
              )}
            </>
          )
        )
      }
    />
  )
}
