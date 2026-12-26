// Motion: a spring, a pendulum, a double pendulum and an orbit, integrated by the engine and
// played back in real time. Drag a body to set where it starts; let go to release it.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EngineErrorShape } from '@omd/math-core'
import { channel } from '../lib/engine.ts'
import { along, css } from '../lib/color.ts'
import { fit, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { usePlane } from '../lib/plane.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Evidence, Line, Problem, Segmented, Slider, useInks, World } from '../lib/ui.tsx'
import { fmt, type View } from '../lib/view.ts'

type Kind = 'spring' | 'pendulum' | 'double' | 'orbit'
const KINDS = [
  ['spring', 'Spring'],
  ['pendulum', 'Pendulum'],
  ['double', 'Double pendulum'],
  ['orbit', 'Orbit'],
] as const

interface Model {
  vars: string[]
  rates: string[]
  env: Record<string, number>
  dt: number
}

const g0 = 9.81
const model = (k: Kind, damp: number): Model => {
  switch (k) {
    case 'spring':
      return { vars: ['x', 'v'], rates: ['v', '-k*x - c*v'], env: { k: 6, c: damp }, dt: 1 / 240 }
    case 'pendulum':
      return { vars: ['a', 'w'], rates: ['w', '-(g/L)*sin(a) - c*w'], env: { g: g0, L: 1.4, c: damp }, dt: 1 / 240 }
    case 'double':
      return {
        vars: ['a', 'b', 'p', 'q'],
        rates: [
          'p',
          'q',
          '(-3*g*sin(a) - g*sin(a - 2*b) - 2*sin(a - b)*(q^2 + p^2*cos(a - b))) / (3 - cos(2*a - 2*b)) - c*p',
          '(2*sin(a - b)*(2*p^2 + 2*g*cos(a) + q^2*cos(a - b))) / (3 - cos(2*a - 2*b)) - c*q',
        ],
        env: { g: g0, c: damp },
        dt: 1 / 480,
      }
    case 'orbit':
      return { vars: ['x', 'y', 'u', 'v'], rates: ['u', 'v', '-x/(x^2 + y^2)^1.5', '-y/(x^2 + y^2)^1.5'], env: {}, dt: 1 / 240 }
  }
}

const START: Record<Kind, number[]> = {
  spring: [1.2, 0],
  pendulum: [2.2, 0],
  double: [2.4, 2.9, 0, 0],
  orbit: [1, 0, 0, 1.15],
}

const CHUNK = 6 // seconds per engine run

export default function Physics({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [kind, setKind] = useState<Kind>(() => qstr(query, 'k', 'double', KINDS.map((k) => k[0])))
  const [damp, setDamp] = useState(() => qnum(query, 'c', 0, 0, 1))
  const [speed, setSpeed] = useState(1)
  const [error, setError] = useState<EngineErrorShape | null>(null)
  const [stats, setStats] = useState({ t: 0, energy: 0, energy0: 0 })
  // Playback buffer: flat states, one record every `dt` seconds.
  const buf = useRef<{ states: number[]; n: number; vars: number; dt: number; t: number; head: number; pending: boolean; gen: number }>({ states: [], n: 0, vars: 2, dt: 1 / 240, t: 0, head: 0, pending: false, gen: 0 })
  const held = useRef<number[] | null>(null)
  const trail = useRef<number[]>([])
  const ghost = useRef<number[][]>([])

  useShare('physics', { k: kind, c: damp || null })
  const [touched, setTouched] = useState<string | null>(null)
  useEffect(() => setTouched(null), [kind])
  useGuide('physics', kind, { damp }, touched ? { kind: 'set', v: { s: touched } } : null)

  const m = useMemo(() => model(kind, damp), [kind, damp])

  // Which restart each request belongs to; replies from an earlier one are dropped.
  const gens = useRef(new WeakMap<object, number>())
  const run = useMemo(
    () =>
      channel('ode', (out, args) => {
        const b = buf.current
        if (gens.current.get(args) !== b.gen) return
        b.pending = false
        if (!out.ok) {
          setError(out.error)
          return
        }
        setError(null)
        const r = out.result.runs[0]
        const vars = args.vars.length
        // Drop the first record; it repeats the last state we hold.
        const fresh = r.states.slice(vars)
        if (b.n === 0) b.states = r.states.slice()
        else b.states = b.states.concat(fresh)
        b.n = b.states.length / vars
      }),
    [],
  )

  const request = (from: number[], t0: number) => {
    const b = buf.current
    b.pending = true
    const args = { vars: m.vars, rates: m.rates, env: m.env, initial: from, dt: m.dt, steps: Math.round(CHUNK / m.dt), every: 2, t0 }
    gens.current.set(args, b.gen)
    run(args)
  }

  const restart = (from: number[]) => {
    const b = buf.current
    b.gen++
    b.vars = m.vars.length
    b.dt = m.dt * 2
    b.states = from.slice()
    b.n = 0
    b.head = 0
    b.t = 0
    trail.current = []
    setStats((s) => ({ ...s, energy0: energy(kind, from, m.env) }))
    request(from, 0)
  }

  useEffect(() => {
    restart(START[kind])
    if (kind === 'double') discover('physics.chaos')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, m])

  // World view: metres, origin at the pivot.
  const scale = kind === 'orbit' ? 4.8 / Math.min(size.w, size.h) : kind === 'double' ? 5 / Math.min(size.w, size.h) : 3.2 / Math.min(size.w, size.h)
  const view: View = { cx: 0, cy: kind === 'spring' ? 0 : kind === 'orbit' ? 0 : -0.3, scale: scale || 1 }

  const state = (): number[] => {
    const b = buf.current
    if (held.current) return held.current
    if (b.n === 0) return b.states.slice(0, b.vars)
    const i = Math.min(b.n - 1, Math.floor(b.head))
    return b.states.slice(i * b.vars, (i + 1) * b.vars)
  }

  const bodies = (s: number[]): [number, number][] => {
    switch (kind) {
      case 'spring':
        return [[s[0], 0]]
      case 'pendulum':
        return [[Math.sin(s[0]) * 1.4, -Math.cos(s[0]) * 1.4]]
      case 'double': {
        const x1 = Math.sin(s[0]), y1 = -Math.cos(s[0])
        return [[x1, y1], [x1 + Math.sin(s[1]), y1 - Math.cos(s[1])]]
      }
      case 'orbit':
        return [[s[0], s[1]]]
    }
  }

  usePlane(canvas, {
    view,
    size,
    grab: (wx, wy) => {
      const s = state()
      const bs = bodies(s)
      const hit = bs.findIndex(([x, y]) => Math.hypot(x - wx, y - wy) < 28 * view.scale)
      if (hit < 0) return null
      const pts: [number, number, number][] = []
      return (x, y) => {
        pts.push([x, y, performance.now()])
        if (pts.length > 6) pts.shift()
        const cur = held.current ?? s.slice()
        if (kind === 'spring') cur[0] = Math.max(-1.8, Math.min(1.8, x)), (cur[1] = 0)
        else if (kind === 'pendulum') cur[0] = Math.atan2(x, -y), (cur[1] = 0)
        else if (kind === 'double') {
          if (hit === 0) cur[0] = Math.atan2(x, -y)
          else {
            const x1 = Math.sin(cur[0]), y1 = -Math.cos(cur[0])
            cur[1] = Math.atan2(x - x1, -(y - y1))
          }
          cur[2] = 0
          cur[3] = 0
        } else {
          cur[0] = x
          cur[1] = y
          // Throw: velocity from the last few pointer samples.
          if (pts.length > 2) {
            const [ax, ay, at] = pts[0]
            const [bx, by, bt] = pts[pts.length - 1]
            const dt = Math.max(16, bt - at) / 1000
            cur[2] = ((bx - ax) / dt) * 0.35
            cur[3] = ((by - ay) / dt) * 0.35
          }
        }
        held.current = cur
        trail.current = []
      }
    },
    release: () => {
      if (held.current) {
        let s = held.current
        if (kind === 'orbit' && Math.hypot(s[2], s[3]) < 1e-6) {
          // A dropped planet gets a gentle circular push.
          const r = Math.hypot(s[0], s[1]) || 1
          const v = 1 / Math.sqrt(r)
          s = [s[0], s[1], (-s[1] / r) * v, (s[0] / r) * v]
        }
        held.current = null
        setTouched(s.map((x) => x.toFixed(4)).join(','))
        restart(s)
      }
    },
    tap: (wx, wy) => {
      if (kind !== 'double') return
      // A tap anywhere releases a ghost twin a hair away to show sensitivity.
      void wx
      void wy
      const s = state()
      ghost.current = [[s[0] + 1e-3, s[1], s[2], s[3]]]
    },
  })

  // Ghost integration for the double pendulum, on the main thread at low cost (RK4).
  const stepGhost = (dt: number) => {
    const env = m.env
    const f = (s: number[]) => {
      const [a, b, p, q] = s
      const d = 3 - Math.cos(2 * a - 2 * b)
      return [
        p,
        q,
        (-env.g * 3 * Math.sin(a) - env.g * Math.sin(a - 2 * b) - 2 * Math.sin(a - b) * (q * q + p * p * Math.cos(a - b))) / d - env.c * p,
        (2 * Math.sin(a - b) * (2 * p * p + 2 * env.g * Math.cos(a) + q * q * Math.cos(a - b))) / d - env.c * q,
      ]
    }
    for (const s of ghost.current) {
      // Whole steps of at most 1/480 s that add up to exactly dt.
      const steps = Math.ceil(dt * 480)
      const h = dt / steps
      for (let n = 0; n < steps; n++) {
        const k1 = f(s)
        const k2 = f(s.map((v, i) => v + (h / 2) * k1[i]))
        const k3 = f(s.map((v, i) => v + (h / 2) * k2[i]))
        const k4 = f(s.map((v, i) => v + h * k3[i]))
        for (let i = 0; i < 4; i++) s[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])
      }
    }
  }

  const lastStats = useRef(0)
  useFrame((t, dt) => {
    const cv = canvas.current
    if (!cv || !size.w) return
    const b = buf.current
    if (!held.current && b.n > 0) {
      const adv = (dt * speed) / b.dt
      if (b.head + adv < b.n - 1) {
        b.head += adv
        if (kind === 'double') stepGhost(dt * speed)
      }
      if (!b.pending && b.n - b.head < (CHUNK * 0.5) / b.dt) {
        const last = b.states.slice((b.n - 1) * b.vars, b.n * b.vars)
        if (last.every(Number.isFinite)) request(last, (b.n - 1) * b.dt)
      }
      // Keep the buffer bounded.
      const drop = Math.floor(b.head) - 4000
      if (drop > 0) {
        b.states = b.states.slice(drop * b.vars)
        b.n -= drop
        b.head -= drop
        b.t += drop * b.dt
      }
    }
    const s = state()
    const ps = bodies(s)
    const tip = ps[ps.length - 1]
    if (!held.current && dt > 0) {
      trail.current.push(tip[0], tip[1])
      if (trail.current.length > (kind === 'orbit' ? 3000 : 900)) trail.current.splice(0, 2)
    }

    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    const P = (x: number, y: number): [number, number] => [size.w / 2 + (x - view.cx) / view.scale, size.h / 2 - (y - view.cy) / view.scale]

    // Trail, fading toward its tail.
    const tr = trail.current
    const n = tr.length / 2
    g.lineCap = 'round'
    for (let i = 1; i < n; i++) {
      const u = i / n
      const [ax, ay] = P(tr[i * 2 - 2], tr[i * 2 - 1])
      const [bx, by] = P(tr[i * 2], tr[i * 2 + 1])
      g.strokeStyle = css(along(inks, u), u * 0.8)
      g.lineWidth = 0.6 + u * 1.6
      g.beginPath()
      g.moveTo(ax, ay)
      g.lineTo(bx, by)
      g.stroke()
    }

    const body = (x: number, y: number, r: number, c = inks.text) => {
      const [px, py] = P(x, y)
      const grd = g.createRadialGradient(px, py, 0, px, py, r * 2.4)
      grd.addColorStop(0, css(c, 0.35))
      grd.addColorStop(1, css(c, 0))
      g.fillStyle = grd
      g.beginPath()
      g.arc(px, py, r * 2.4, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = css(c)
      g.beginPath()
      g.arc(px, py, r, 0, Math.PI * 2)
      g.fill()
    }

    g.strokeStyle = css(inks.mid, 0.7)
    g.lineWidth = 1.5
    if (kind === 'spring') {
      const [wx, wy] = P(-2.2, 0)
      const [bx, by] = P(s[0], 0)
      g.fillStyle = css(inks.mid, 0.4)
      g.fillRect(wx - 4, wy - 30, 4, 60)
      g.beginPath()
      g.moveTo(wx, wy)
      const coils = 14
      for (let i = 1; i < coils; i++) {
        const x = wx + ((bx - 14 - wx) * i) / coils
        g.lineTo(x, wy + (i % 2 ? -12 : 12))
      }
      g.lineTo(bx - 14, by)
      g.stroke()
      // Phase portrait inset.
      const R = Math.min(70, size.w * 0.12)
      const [ix, iy] = [size.w - R - 24, R + 24]
      g.strokeStyle = css(inks.mid, 0.2)
      g.strokeRect(ix - R, iy - R, R * 2, R * 2)
      g.fillStyle = css(inks.warm)
      g.beginPath()
      g.arc(ix + (s[0] / 1.8) * R, iy - (s[1] / 4.5) * R, 3, 0, Math.PI * 2)
      g.fill()
      body(s[0], 0, 14, inks.cool)
    } else if (kind === 'pendulum' || kind === 'double') {
      const [ox, oy] = P(0, 0)
      g.beginPath()
      g.moveTo(ox, oy)
      for (const [x, y] of ps) g.lineTo(...P(x, y))
      g.stroke()
      g.fillStyle = css(inks.mid)
      g.beginPath()
      g.arc(ox, oy, 3, 0, Math.PI * 2)
      g.fill()
      for (const gs of ghost.current) {
        const x1 = Math.sin(gs[0]), y1 = -Math.cos(gs[0])
        const x2 = x1 + Math.sin(gs[1]), y2 = y1 - Math.cos(gs[1])
        g.strokeStyle = css(inks.warm, 0.45)
        g.beginPath()
        g.moveTo(ox, oy)
        g.lineTo(...P(x1, y1))
        g.lineTo(...P(x2, y2))
        g.stroke()
        body(x2, y2, 6, inks.warm)
      }
      ps.forEach(([x, y], i) => body(x, y, i === ps.length - 1 ? 10 : 7, i === ps.length - 1 ? inks.cool : inks.mid))
    } else {
      body(0, 0, 16, inks.warm)
      body(s[0], s[1], 6, inks.cool)
      if (held.current) {
        const [px, py] = P(s[0], s[1])
        g.strokeStyle = css(inks.text, 0.6)
        g.beginPath()
        g.moveTo(px, py)
        g.lineTo(px + s[2] * 0.6 / view.scale, py - s[3] * 0.6 / view.scale)
        g.stroke()
      }
    }

    if (t - lastStats.current > 0.25) {
      lastStats.current = t
      const e = energy(kind, s, m.env)
      setStats((p) => ({ ...p, t: b.t + b.head * b.dt, energy: e }))
      if (kind === 'orbit' && e >= 0 && !held.current && b.n > 0) discover('physics.escape')
    }
  })

  const drift = stats.energy0 !== 0 ? Math.abs((stats.energy - stats.energy0) / stats.energy0) : 0

  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          <Segmented value={kind} options={KINDS} onChange={(k) => { ghost.current = []; setKind(k) }} label="System" />
          {kind !== 'orbit' && <Slider name="damping" value={damp} min={0} max={1} step={0.01} onChange={setDamp} />}
          <Slider name="speed" value={speed} min={0.1} max={3} step={0.05} onChange={setSpeed} format={(v) => `${fmt(v, 2)}×`} />
        </>
      }
      stage={<canvas ref={canvas} className="plot" tabIndex={0} aria-label={`${kind} simulation; drag a body to set it`} />}
      readout={
        error ? (
          <Problem error={error} />
        ) : (
          <>
            <Line label="t" swatch="cool">
              <span className="mono">{fmt(stats.t, 4)} s</span>
              <Evidence kind="numerical" title="Runge–Kutta 4" />
            </Line>
            <Line label="E" swatch="warm">
              <span className="mono">
                {fmt(stats.energy, 5)}
                {damp === 0 && stats.energy0 !== 0 && ` · drift ${drift < 1e-9 ? '< 10⁻⁹' : fmt(drift, 2)}`}
                {kind === 'orbit' && (stats.energy >= 0 ? ' · unbound' : ' · bound')}
              </span>
            </Line>
          </>
        )
      }
    />
  )
}

function energy(k: Kind, s: number[], env: Record<string, number>): number {
  switch (k) {
    case 'spring':
      return 0.5 * s[1] * s[1] + 0.5 * env.k * s[0] * s[0]
    case 'pendulum':
      return 0.5 * env.L * env.L * s[1] * s[1] + env.g * env.L * (1 - Math.cos(s[0]))
    case 'double': {
      const [a, b, p, q] = s
      return p * p + 0.5 * q * q + p * q * Math.cos(a - b) - 2 * env.g * Math.cos(a) - env.g * Math.cos(b)
    }
    case 'orbit':
      return 0.5 * (s[2] * s[2] + s[3] * s[3]) - 1 / Math.hypot(s[0], s[1])
  }
}
