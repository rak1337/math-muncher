// Phase portraits. Thousands of motes drift through the sampled vector field; a tap
// releases an exact-to-RK4 trajectory forward and backward in time.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EngineErrorShape } from '@omd/math-core'
import { ask, channel } from '../lib/engine.ts'
import { along, css } from '../lib/color.ts'
import { fit, reducedMotion, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { drawGrid, fitView, usePlane } from '../lib/plane.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Field, Line, Problem, Reading, Sep, useInks, World } from '../lib/ui.tsx'
import { bounds, toPx, type View } from '../lib/view.ts'
import { clock } from '../lib/clock.ts'

const SYSTEMS: { id: string; name: string; dx: string; dy: string; win: [number, number, number, number] }[] = [
  { id: 'pendulum', name: 'Pendulum', dx: 'y', dy: '-sin(x) - 0.15y', win: [-7, 7, -3.5, 3.5] },
  { id: 'vdp', name: 'Van der Pol', dx: 'y', dy: '1.5(1 - x^2)y - x', win: [-4, 4, -5, 5] },
  { id: 'lv', name: 'Predator–prey', dx: 'x(1.1 - 0.4y)', dy: 'y(0.1x - 0.4)', win: [0, 12, 0, 7] },
  { id: 'duffing', name: 'Duffing', dx: 'y', dy: 'x - x^3 - 0.25y', win: [-2.2, 2.2, -1.6, 1.6] },
  { id: 'spiral', name: 'Spiral', dx: '-0.2x - y', dy: 'x - 0.2y', win: [-3, 3, -3, 3] },
  { id: 'saddle', name: 'Saddle', dx: 'x', dy: '-y', win: [-3, 3, -3, 3] },
  { id: 'dipole', name: 'Dipole', dx: '2x y', dy: 'y^2 - x^2', win: [-3, 3, -3, 3] },
]

// In a tall frame a wide window would fit by width alone and show mostly the far field;
// meet the two fits halfway so that the structure near the middle fills the screen.
function fit2(size: { w: number; h: number }, win: [number, number, number, number]) {
  const v = fitView(size, ...win)
  if (size.h <= size.w) return v
  const byHeight = (win[3] - win[2]) / (size.h * 0.84)
  return { ...v, scale: Math.sqrt(v.scale * byHeight) }
}

interface Path {
  pts: number[]
  born: number
  hue: number
}
interface VecField {
  u: number[]
  v: number[]
  nx: number
  ny: number
  x0: number
  x1: number
  y0: number
  y1: number
  max: number
}

const MOTES = 2400

export default function Flows({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const start = SYSTEMS.find((s) => s.id === qstr(query, 'sys', 'pendulum')) ?? SYSTEMS[0]
  const [dx, setDx] = useState(() => qstr(query, 'dx', start.dx))
  const [dy, setDy] = useState(() => qstr(query, 'dy', start.dy))
  const [view, setView] = useState<View>({ cx: 0, cy: 0, scale: 0 })
  const [nullclines, setNullclines] = useState(false)
  const [drift, setDrift] = useState(!reducedMotion())
  const [error, setError] = useState<{ source: string; error: EngineErrorShape } | null>(null)
  const [paths, setPaths] = useState<Path[]>([])
  const [clines, setClines] = useState<{ x: number[][]; y: number[][] } | null>(null)
  const [hover, setHover] = useState<[number, number, number, number] | null>(null)
  const [tapped, setTapped] = useState<{ x: number; y: number; u: number | null; v: number | null } | null>(null)
  const field = useRef<VecField | null>(null)
  const trail = useRef<HTMLCanvasElement | null>(null)
  const motes = useRef<Float32Array>(new Float32Array(MOTES * 3))
  const win = useRef((SYSTEMS.find((s) => s.dx === dx && s.dy === dy) ?? start).win)

  useShare('flows', { dx, dy })
  const system = SYSTEMS.find((s) => s.dx === dx && s.dy === dy)?.id ?? 'custom'
  useGuide('flows', system, { dx, dy }, tapped && { kind: 'tap', v: tapped })
  useEffect(() => setTapped(null), [dx, dy])

  useEffect(() => {
    if (size.w && view.scale === 0) setView(fit2(size, win.current))
  }, [size, view.scale])

  const choose = (s: (typeof SYSTEMS)[number]) => {
    setDx(s.dx)
    setDy(s.dy)
    setPaths([])
    win.current = s.win
    setView(fit2(size, s.win))
  }

  const fieldChannel = useMemo(
    () =>
      channel('grid', (out, args) => {
        if (!out.ok) {
          setError({ source: `${(args as { exprs: string[] }).exprs.join(', ')}`, error: out.error })
          field.current = null
          return
        }
        setError(null)
        const [u, v] = out.result.fields
        let max = 0
        for (let i = 0; i < u.values.length; i++) {
          const m = Math.hypot(u.values[i], v.values[i])
          if (Number.isFinite(m) && m > max) max = m
        }
        field.current = { u: u.values, v: v.values, nx: out.result.nx, ny: out.result.ny, x0: args.x[0], x1: args.x[1], y0: args.y[0], y1: args.y[1], max: max || 1 }
      }),
    [],
  )
  useEffect(() => {
    if (!size.w || !view.scale) return
    const b = bounds(view, size)
    const pad = (b.x1 - b.x0) * 0.05
    const nx = Math.min(90, Math.max(16, Math.round(size.w / 14)))
    const ny = Math.min(90, Math.max(12, Math.round(size.h / 14)))
    fieldChannel({ exprs: [dx, dy], x: [b.x0 - pad, b.x1 + pad], y: [b.y0 - pad, b.y1 + pad], nx, ny })
  }, [dx, dy, view, size, fieldChannel])

  // Clear trails when the picture moves.
  useEffect(() => {
    const t = trail.current
    if (t) t.getContext('2d')!.clearRect(0, 0, t.width, t.height)
  }, [view, dx, dy, size])

  useEffect(() => {
    if (!nullclines || !size.w || !view.scale) return setClines(null)
    const b = bounds(view, size)
    let live = true
    const win2 = { x: [b.x0, b.x1] as [number, number], y: [b.y0, b.y1] as [number, number], nx: 160, ny: 120 }
    void Promise.all([ask('contour', { ...win2, expr: dx }), ask('contour', { ...win2, expr: dy })]).then(([a, c]) => {
      if (!live) return
      if (a.ok && c.ok) {
        setClines({ x: a.result.levels.map((l) => l.segments), y: c.result.levels.map((l) => l.segments) })
        discover('flows.nullclines')
      }
    })
    return () => {
      live = false
    }
  }, [nullclines, dx, dy, view, size])

  const sample = (x: number, y: number): [number, number] | null => {
    const f = field.current
    if (!f) return null
    const fi = ((x - f.x0) / (f.x1 - f.x0)) * (f.nx - 1)
    const fj = ((y - f.y0) / (f.y1 - f.y0)) * (f.ny - 1)
    const i = Math.floor(fi)
    const j = Math.floor(fj)
    if (i < 0 || j < 0 || i >= f.nx - 1 || j >= f.ny - 1) return null
    const a = fi - i
    const b = fj - j
    const k = j * f.nx + i
    const lerp = (q: number[]) => (q[k] * (1 - a) + q[k + 1] * a) * (1 - b) + (q[k + f.nx] * (1 - a) + q[k + f.nx + 1] * a) * b
    const u = lerp(f.u)
    const v = lerp(f.v)
    return Number.isFinite(u) && Number.isFinite(v) ? [u, v] : null
  }

  const release = async (x: number, y: number) => {
    const hue = Math.random()
    const common = { vars: ['x', 'y'], rates: [dx, dy], initial: [x, y], steps: 6000, every: 3 }
    const [fwd, back] = await Promise.all([ask('ode', { ...common, dt: 0.01 }), ask('ode', { ...common, dt: -0.01 })])
    if (!fwd.ok || !back.ok) return
    const b = back.result.runs[0].states
    const rev: number[] = []
    for (let i = b.length - 2; i >= 2; i -= 2) rev.push(b[i], b[i + 1])
    const f = fwd.result.runs[0].states
    setPaths((p) => [...p.slice(-9), { pts: [...rev, ...f], born: clock() / 1000, hue }])
    discover('flows.trajectory')
  }

  usePlane(canvas, {
    view,
    size,
    setView,
    tap: (wx, wy) => {
      const s = sample(wx, wy)
      setTapped({ x: wx, y: wy, u: s?.[0] ?? null, v: s?.[1] ?? null })
      void release(wx, wy)
    },
    hover: (p) => setHover(p ? [p.wx, p.wy, p.px, p.py] : null),
  })

  useFrame((t, dt) => {
    const cv = canvas.current
    if (!cv || !size.w || !size.h || !view.scale) return
    const g = fit(cv, size.w, size.h)
    // Motes on their own fading layer.
    let tr = trail.current
    if (!tr) tr = trail.current = document.createElement('canvas')
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    if (tr.width !== Math.round(size.w * dpr) || tr.height !== Math.round(size.h * dpr)) {
      tr.width = Math.round(size.w * dpr)
      tr.height = Math.round(size.h * dpr)
    }
    const tg = tr.getContext('2d')!
    tg.setTransform(dpr, 0, 0, dpr, 0, 0)
    tg.globalCompositeOperation = 'destination-out'
    tg.fillStyle = `rgba(0,0,0,${(1 - Math.exp(-Math.min(dt, 0.25) * 3.2)).toFixed(4)})`
    tg.fillRect(0, 0, size.w, size.h)
    tg.globalCompositeOperation = 'source-over'
    const b = bounds(view, size)
    const m = motes.current
    const f = field.current
    if (f) {
      const speed = (0.9 * (b.x1 - b.x0)) / 14 / f.max
      tg.lineWidth = 1.4
      for (let k = 0; k < MOTES; k++) {
        let x = m[k * 3]
        let y = m[k * 3 + 1]
        let life = m[k * 3 + 2]
        if (life <= 0 || x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) {
          x = b.x0 + Math.random() * (b.x1 - b.x0)
          y = b.y0 + Math.random() * (b.y1 - b.y0)
          life = 1 + Math.random() * 3
        }
        const s = drift ? sample(x, y) : null
        if (s) {
          const nx = x + s[0] * speed * dt
          const ny = y + s[1] * speed * dt
          const [ax, ay] = toPx(view, size, x, y)
          const [bx, by] = toPx(view, size, nx, ny)
          const mag = Math.min(1, Math.hypot(s[0], s[1]) / f.max)
          tg.strokeStyle = css(along(inks, mag), 0.75)
          tg.beginPath()
          tg.moveTo(ax, ay)
          tg.lineTo(bx, by)
          tg.stroke()
          x = nx
          y = ny
        } else if (!drift) {
          life = 0
        }
        m[k * 3] = x
        m[k * 3 + 1] = y
        m[k * 3 + 2] = life - dt
      }
    }
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    drawGrid(g, view, size, inks, true, 0.7)
    // Arrow lattice, faint, when not drifting.
    if (f && !drift) {
      const step = 34
      g.strokeStyle = css(inks.mid, 0.45)
      g.lineWidth = 1
      for (let py = step / 2; py < size.h; py += step)
        for (let px = step / 2; px < size.w; px += step) {
          const wx = b.x0 + (px / size.w) * (b.x1 - b.x0)
          const wy = b.y1 - (py / size.h) * (b.y1 - b.y0)
          const s = sample(wx, wy)
          if (!s) continue
          const l = Math.hypot(s[0], s[1]) || 1
          const len = 6 + 8 * Math.min(1, l / f.max)
          const ux = s[0] / l
          const uy = -s[1] / l
          g.beginPath()
          g.moveTo(px - ux * len * 0.5, py - uy * len * 0.5)
          g.lineTo(px + ux * len * 0.5, py + uy * len * 0.5)
          g.lineTo(px + ux * len * 0.5 - (ux + uy * 0.6) * 4, py + uy * len * 0.5 - (uy - ux * 0.6) * 4)
          g.stroke()
        }
    }
    g.drawImage(tr, 0, 0, size.w, size.h)
    if (clines) {
      g.lineWidth = 2
      g.setLineDash([6, 5])
      g.strokeStyle = css(inks.cool, 0.9)
      strokeSegments(g, clines.x)
      g.strokeStyle = css(inks.warm, 0.9)
      strokeSegments(g, clines.y)
      g.setLineDash([])
    }
    const now = clock() / 1000
    for (const p of paths) {
      const n = p.pts.length / 2
      const shown = Math.min(n, Math.floor((now - p.born) * 900) + 2)
      const mid = Math.floor(n / 2)
      const lo = Math.max(0, mid - shown / 2) | 0
      const hi = Math.min(n, mid + shown / 2) | 0
      g.lineWidth = 2
      g.strokeStyle = css(along(inks, p.hue), 0.95)
      g.beginPath()
      for (let i = lo; i < hi; i++) {
        const [x, y] = toPx(view, size, p.pts[i * 2], p.pts[i * 2 + 1])
        if (i === lo) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.stroke()
      // A bead rides the trajectory forever.
      const k = mid + Math.floor(((t * 120) % Math.max(1, n - mid)))
      if (k < n) {
        const [x, y] = toPx(view, size, p.pts[k * 2], p.pts[k * 2 + 1])
        g.fillStyle = css(inks.text)
        g.beginPath()
        g.arc(x, y, 3.5, 0, Math.PI * 2)
        g.fill()
      }
      const [sx, sy] = toPx(view, size, p.pts[mid * 2], p.pts[mid * 2 + 1])
      g.strokeStyle = css(inks.text, 0.8)
      g.lineWidth = 1.5
      g.beginPath()
      g.arc(sx, sy, 5, 0, Math.PI * 2)
      g.stroke()
    }
  })

  function strokeSegments(g: CanvasRenderingContext2D, levels: number[][]) {
    g.beginPath()
    for (const s of levels)
      for (let i = 0; i + 3 < s.length; i += 4) {
        const [a, b] = toPx(view, size, s[i], s[i + 1])
        const [c, d] = toPx(view, size, s[i + 2], s[i + 3])
        g.moveTo(a, b)
        g.lineTo(c, d)
      }
    g.stroke()
  }

  const here = hover ? sample(hover[0], hover[1]) : null

  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          <Field label="ẋ =" name="Rate of x" value={dx} onChange={setDx} invalid={!!error} />
          <Field label="ẏ =" name="Rate of y" value={dy} onChange={setDy} invalid={!!error} />
          <Sep />
          {SYSTEMS.map((s) => (
            <Chip key={s.id} on={s.dx === dx && s.dy === dy} onClick={() => choose(s)}>
              {s.name}
            </Chip>
          ))}
          <Sep />
          <Chip on={drift} onClick={() => setDrift(!drift)}>Drift</Chip>
          <Chip on={nullclines} onClick={() => setNullclines(!nullclines)}>Nullclines</Chip>
          <Chip onClick={() => setPaths([])} disabled={!paths.length}>Clear</Chip>
        </>
      }
      stage={<canvas ref={canvas} className="plot point" tabIndex={0} aria-label="Phase portrait; tap to release a trajectory" />}
      reading={
        hover && here && (
          <Reading at={[hover[2], hover[3]]} size={size}>
            <Line label="at" swatch="mid"><span className="mono">({hover[0].toFixed(2)}, {hover[1].toFixed(2)})</span></Line>
            <Line label="v" swatch="cool"><span className="mono">({here[0].toFixed(3)}, {here[1].toFixed(3)})</span></Line>
            <Evidence kind="sampled" />
          </Reading>
        )
      }
      readout={
        error ? (
          <Problem error={error.error} />
        ) : (
          <>
            <Line label="→">
              <span className="mono">
                ({dx}, {dy})
              </span>
              <Evidence kind="sampled" title="Motes follow a sampled grid of the field" />
            </Line>
            {paths.length > 0 && (
              <Line label="γ" swatch="warm">
                <span className="mono">
                  {paths.length} {paths.length === 1 ? 'trajectory' : 'trajectories'}, ±60 time units
                </span>
                <Evidence kind="numerical" title="Runge–Kutta 4, step 0.01" />
              </Line>
            )}
            {clines && (
              <Line label="0" swatch="cool">
                <span className="muted">ẋ = 0 cool, ẏ = 0 warm</span>
              </Line>
            )}
          </>
        )
      }
    />
  )
}
