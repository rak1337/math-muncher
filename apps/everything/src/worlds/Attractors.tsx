// Strange attractors in three dimensions. Two trajectories start a millionth apart; the
// sparkline shows how fast they part. Drag to turn the space.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EngineErrorShape } from '@omd/math-core'
import { channel } from '../lib/engine.ts'
import { along, css } from '../lib/color.ts'
import { fit, reducedMotion, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { usePlane } from '../lib/plane.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Line, Problem, Sep, Slider, useInks, World } from '../lib/ui.tsx'
import { fmt, type View } from '../lib/view.ts'
import { clock } from '../lib/clock.ts'

interface System {
  id: string
  name: string
  rates: [string, string, string]
  env: Record<string, number>
  knob: [string, number, number]
  start: [number, number, number]
  dt: number
  steps: number
}

const SYSTEMS: System[] = [
  { id: 'lorenz', name: 'Lorenz', rates: ['s*(y - x)', 'x*(r - z) - y', 'x*y - b*z'], env: { s: 10, r: 28, b: 8 / 3 }, knob: ['r', 1, 60], start: [1, 1, 1], dt: 0.005, steps: 16000 },
  { id: 'rossler', name: 'Rössler', rates: ['-y - z', 'x + a*y', 'b + z*(x - c)'], env: { a: 0.2, b: 0.2, c: 5.7 }, knob: ['c', 2, 12], start: [1, 1, 0], dt: 0.02, steps: 16000 },
  { id: 'thomas', name: 'Thomas', rates: ['sin(y) - b*x', 'sin(z) - b*y', 'sin(x) - b*z'], env: { b: 0.208186 }, knob: ['b', 0.05, 0.33], start: [1.1, 1.1, -0.01], dt: 0.05, steps: 16000 },
  { id: 'aizawa', name: 'Aizawa', rates: ['(z - b)*x - d*y', 'd*x + (z - b)*y', 'c + a*z - z^3/3 - (x^2 + y^2)*(1 + k*z) + f*z*x^3'], env: { a: 0.95, b: 0.7, c: 0.6, d: 3.5, k: 0.25, f: 0.1 }, knob: ['a', 0.6, 1.1], start: [0.1, 0, 0], dt: 0.01, steps: 16000 },
  { id: 'halvorsen', name: 'Halvorsen', rates: ['-a*x - 4*y - 4*z - y^2', '-a*y - 4*z - 4*x - z^2', '-a*z - 4*x - 4*y - x^2'], env: { a: 1.89 }, knob: ['a', 1.2, 2.4], start: [-1.48, -1.51, 2.04], dt: 0.005, steps: 16000 },
]

const TOUR = 'omd.attractors'
const remember = (id: string) => {
  try {
    const seen = new Set<string>(JSON.parse(localStorage.getItem(TOUR) ?? '[]'))
    seen.add(id)
    localStorage.setItem(TOUR, JSON.stringify([...seen]))
    if (SYSTEMS.every((s) => seen.has(s.id))) discover('attractors.tour')
  } catch {
    // Not remembered in private mode.
  }
}

interface Run {
  a: number[]
  b: number[] | null
  times: number[]
  centre: [number, number, number]
  radius: number
  born: number
  stop: string
}

export default function Attractors({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [sys, setSys] = useState(() => SYSTEMS.find((s) => s.id === qstr(query, 'sys', 'lorenz')) ?? SYSTEMS[0])
  const [knob, setKnob] = useState(() => qnum(query, 'p', sys.env[sys.knob[0]], sys.knob[1], sys.knob[2]))
  const [twin, setTwin] = useState(query.get('twin') !== '0')
  const [spin, setSpin] = useState(!reducedMotion())
  const [run, setRun] = useState<Run | null>(null)
  const [error, setError] = useState<EngineErrorShape | null>(null)
  const angle = useRef({ yaw: 0.6, pitch: 0.35 })
  const zoom = useRef(1)

  useShare('attractors', { sys: sys.id, p: knob, twin: twin ? null : 0 })
  useGuide('attractors', sys.id, { knob, twin })

  const runChannel = useMemo(
    () =>
      channel('ode', (out, args) => {
        if (!out.ok) {
          setError(out.error)
          return
        }
        setError(null)
        const [ra, rb] = out.result.runs
        const a = ra.states
        let cx = 0, cy = 0, cz = 0
        const n = a.length / 3
        for (let i = 0; i < n; i++) {
          cx += a[i * 3]
          cy += a[i * 3 + 1]
          cz += a[i * 3 + 2]
        }
        cx /= n
        cy /= n
        cz /= n
        let r = 0
        for (let i = 0; i < n; i++) r = Math.max(r, Math.hypot(a[i * 3] - cx, a[i * 3 + 1] - cy, a[i * 3 + 2] - cz))
        setRun({ a, b: rb ? rb.states : null, times: ra.times, centre: [cx, cy, cz], radius: r || 1, born: clock() / 1000, stop: ra.stop })
        void args
      }),
    [],
  )

  useEffect(() => {
    const env = { ...sys.env, [sys.knob[0]]: knob }
    const [x, y, z] = sys.start
    runChannel({ vars: ['x', 'y', 'z'], rates: sys.rates, env, initial: twin ? [[x, y, z], [x + 1e-6, y, z]] : [[x, y, z]], dt: sys.dt, steps: sys.steps, every: 2 })
  }, [sys, knob, twin, runChannel])

  useEffect(() => remember(sys.id), [sys])

  const choose = (s: System) => {
    setSys(s)
    setKnob(s.env[s.knob[0]])
  }

  const fakeView: View = { cx: 0, cy: 0, scale: 1 }
  usePlane(canvas, {
    view: fakeView,
    size,
    grab: (_wx, _wy, px, py) => {
      let lx = px
      let ly = py
      return (_x, _y, qx, qy) => {
        angle.current.yaw += (qx - lx) * 0.008
        angle.current.pitch = Math.max(-1.5, Math.min(1.5, angle.current.pitch + (qy - ly) * 0.008))
        lx = qx
        ly = qy
      }
    },
  })
  // Wheel zooms the camera.
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      zoom.current = Math.max(0.3, Math.min(6, zoom.current * Math.exp(-e.deltaY * 0.0015)))
    }
    c.addEventListener('wheel', wheel, { passive: false })
    return () => c.removeEventListener('wheel', wheel)
  }, [])

  // Separation of the twins, log10, once per record.
  const separation = useMemo(() => {
    if (!run?.b) return null
    const out: number[] = []
    const n = Math.min(run.a.length, run.b.length) / 3
    for (let i = 0; i < n; i++) out.push(Math.log10(Math.max(1e-12, Math.hypot(run.a[i * 3] - run.b[i * 3], run.a[i * 3 + 1] - run.b[i * 3 + 1], run.a[i * 3 + 2] - run.b[i * 3 + 2]))))
    return out
  }, [run])
  const parted = separation ? separation.findIndex((v) => v > Math.log10((run?.radius ?? 1) * 0.5)) : -1
  useEffect(() => {
    if (parted > 0) discover('attractors.butterfly')
  }, [parted])

  useFrame((t, dt) => {
    const cv = canvas.current
    if (!cv || !size.w) return
    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    if (!run) return
    if (spin) angle.current.yaw += dt * 0.12
    const { yaw, pitch } = angle.current
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
    const [mx, my, mz] = run.centre
    const S = Math.min(size.w, size.h) * 0.42 * zoom.current
    const cam = 3.2
    const project = (x: number, y: number, z: number): [number, number, number] => {
      // Lorenz-style systems read best with z up.
      const X = (x - mx) / run.radius
      const Y = (y - my) / run.radius
      const Z = (z - mz) / run.radius
      const rx = X * cyw - Y * syw
      const ry = X * syw + Y * cyw
      const ty = ry * cp - Z * sp
      const tz = ry * sp + Z * cp
      const k = cam / (cam + ty)
      return [size.w / 2 + rx * S * k, size.h / 2 - tz * S * k, ty]
    }
    const n = run.a.length / 3
    const age = clock() / 1000 - run.born
    const shown = Math.min(n, Math.floor(age * (n / 7)) + 2)
    const CH = 60
    const drawPath = (pts: number[], tint: (u: number) => [number, number, number], alpha: number, width: number) => {
      g.lineWidth = width
      g.lineCap = 'round'
      for (let s = 0; s < shown - 1; s += CH) {
        const e = Math.min(shown - 1, s + CH)
        let depth = 0
        g.beginPath()
        for (let i = s; i <= e; i++) {
          const [x, y, d] = project(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2])
          depth += d
          if (i === s) g.moveTo(x, y)
          else g.lineTo(x, y)
        }
        depth /= e - s + 1
        const fade = Math.max(0.15, Math.min(1, 0.75 - depth * 0.5))
        g.strokeStyle = css(tint(s / n), alpha * fade)
        g.stroke()
      }
    }
    drawPath(run.a, (u) => along(inks, u * 0.6), 0.9, 1.1)
    if (run.b) drawPath(run.b, () => inks.warm, 0.7, 1)
    // Heads.
    for (const pts of run.b ? [run.a, run.b] : [run.a]) {
      const i = shown - 1
      const [x, y] = project(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2])
      const grd = g.createRadialGradient(x, y, 0, x, y, 14)
      grd.addColorStop(0, css(inks.text, 0.9))
      grd.addColorStop(1, css(inks.text, 0))
      g.fillStyle = grd
      g.beginPath()
      g.arc(x, y, 14, 0, Math.PI * 2)
      g.fill()
    }
    // Sparkline of separation.
    if (separation) {
      const W = Math.min(220, size.w * 0.4)
      const H = 44
      const x0 = 16
      const y0 = 16
      g.fillStyle = css(inks.base, 0.7)
      g.fillRect(x0 - 8, y0 - 8, W + 16, H + 26)
      const lo = -7, hi = Math.log10(run.radius * 2)
      g.strokeStyle = css(inks.warm, 0.95)
      g.lineWidth = 1.4
      g.beginPath()
      const m = Math.min(shown, separation.length)
      for (let i = 0; i < m; i += 4) {
        const x = x0 + (i / separation.length) * W
        const y = y0 + H - ((separation[i] - lo) / (hi - lo)) * H
        if (i === 0) g.moveTo(x, Math.max(y0, Math.min(y0 + H, y)))
        else g.lineTo(x, Math.max(y0, Math.min(y0 + H, y)))
      }
      g.stroke()
      g.fillStyle = css(inks.text, 0.55)
      g.font = '14px ui-sans-serif, system-ui, sans-serif'
      g.textAlign = 'left'
      g.textBaseline = 'top'
      const cur = separation[Math.max(0, m - 1)]
      g.fillText(`|Δ| = 10^${cur.toFixed(1)}`, x0, y0 + H + 4)
    }
    void t
  })

  const t1 = run ? run.times[run.times.length - 1] : 0
  const partedAt = run && parted > 0 ? run.times[parted] : null

  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          {SYSTEMS.map((s) => (
            <Chip key={s.id} on={s.id === sys.id} onClick={() => choose(s)}>
              {s.name}
            </Chip>
          ))}
          <Sep />
          <Slider key={sys.id} name={sys.knob[0]} value={knob} min={sys.knob[1]} max={sys.knob[2]} step={(sys.knob[2] - sys.knob[1]) / 500} onChange={setKnob} />
          <Chip on={twin} onClick={() => setTwin(!twin)} dot="warm">Twin</Chip>
          <Chip on={spin} onClick={() => setSpin(!spin)}>Spin</Chip>
        </>
      }
      stage={<canvas ref={canvas} className="plot" tabIndex={0} aria-label={`${sys.name} attractor; drag to turn`} />}
      readout={
        error ? (
          <Problem error={error} />
        ) : (
          run && (
            <>
              <Line label="d/dt">
                <span className="mono">({sys.rates.join(', ')})</span>
              </Line>
              <Line label="t" swatch="cool">
                <span className="mono">
                  0 → {fmt(t1, 4)}, {run.a.length / 3} points{run.stop !== 'done' && ` · stopped: ${run.stop}`}
                </span>
                <Evidence kind="numerical" title={`Runge–Kutta 4, step ${sys.dt}`} />
              </Line>
              {twin && (
                <Line label="Δ" swatch="warm">
                  <span className="mono">{partedAt !== null ? `started 10⁻⁶ apart, parted by t ≈ ${fmt(partedAt, 3)}` : 'started 10⁻⁶ apart, still together'}</span>
                </Line>
              )}
            </>
          )
        )
      }
    />
  )
}
