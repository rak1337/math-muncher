// A spinning T-handle, free in space. Euler's equations and the attitude quaternion run in
// the engine's ODE integrator; the page turns the handle and traces the angular momentum in
// the body's own frame. Spun about its middle axis it turns over again and again, though
// L and the energy never change.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EngineErrorShape } from '@omd/math-core'
import { channel } from '../lib/engine.ts'
import { css, mix, type RGB } from '../lib/color.ts'
import { fit, reducedMotion, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { usePlane } from '../lib/plane.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Line, Problem, Sep, Slider, useInks, World } from '../lib/ui.tsx'
import { fmt, type View } from '../lib/view.ts'

type Axis = 'e1' | 'e2' | 'e3'
const AXES: readonly (readonly [Axis, string])[] = [
  ['e1', 'Long axis'],
  ['e2', 'Middle axis'],
  ['e3', 'Flat axis'],
]
const VARS = ['w_1', 'w_2', 'w_3', 'q_a', 'q_b', 'q_c', 'q_d']
const RATES = [
  '(I_2 - I_3)/I_1*w_2*w_3',
  '(I_3 - I_1)/I_2*w_3*w_1',
  '(I_1 - I_2)/I_3*w_1*w_2',
  '-(q_b*w_1 + q_c*w_2 + q_d*w_3)/2',
  '(q_a*w_1 + q_c*w_3 - q_d*w_2)/2',
  '(q_a*w_2 + q_d*w_1 - q_b*w_3)/2',
  '(q_a*w_3 + q_b*w_2 - q_c*w_1)/2',
]
const DT = 0.004
const CHUNK = 6 // seconds per engine run
const W0 = 6 // rad/s about the chosen axis
const I1 = 1
const I3 = 3

type V3 = [number, number, number]

/** Body to world, from a unit quaternion. */
function turn(q: number[], v: V3): V3 {
  const [a, b, c, d] = q
  const n = Math.hypot(a, b, c, d) || 1
  const w = a / n, x = b / n, y = c / n, z = d / n
  // v + 2w(u × v) + 2u × (u × v), with u = (x, y, z)
  const tx = 2 * (y * v[2] - z * v[1])
  const ty = 2 * (z * v[0] - x * v[2])
  const tz = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)]
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V3): V3 => {
  const n = Math.hypot(...a) || 1
  return [a[0] / n, a[1] / n, a[2] / n]
}

export default function Spin({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [axis, setAxis] = useState<Axis>(() => qstr(query, 'a', 'e2', AXES.map((a) => a[0])))
  const [eps, setEps] = useState(() => qnum(query, 'n', 0.01, 0.001, 0.3))
  const [I2, setI2] = useState(() => qnum(query, 'i', 2, 1.1, 2.9))
  const [play, setPlay] = useState(!reducedMotion())
  const [error, setError] = useState<EngineErrorShape | null>(null)
  const [stats, setStats] = useState({ t: 0, flips: 0, period: NaN, dE: 0, dL: 0 })
  const buf = useRef({ states: [] as number[], n: 0, head: 0, pending: false, gen: 0, t: 0 })
  const gens = useRef(new WeakMap<object, number>())
  const look = useRef({ yaw: 0.6, pitch: 0.35 })
  const trail = useRef<V3[]>([])
  const polhode = useRef<V3[]>([])
  const flips = useRef({ sign: 0, times: [] as number[] })
  const first = useRef({ E: 0, L: 0, Lw: [0, 0, 1] as V3 })
  const frames = useRef(0)

  useShare('spin', { a: axis, n: eps, i: I2 === 2 ? null : I2 })
  useGuide('spin', axis, { eps, I2, flips: stats.flips })

  const env = useMemo(() => ({ I_1: I1, I_2: I2, I_3: I3 }), [I2])
  const k = axis === 'e1' ? 0 : axis === 'e2' ? 1 : 2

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
        const s = out.result.runs[0].states
        if (b.n === 0) b.states = s.slice()
        else b.states = b.states.concat(s.slice(VARS.length))
        b.n = b.states.length / VARS.length
      }),
    [],
  )

  const request = (from: number[], t0: number) => {
    const b = buf.current
    b.pending = true
    const args = { vars: VARS, rates: RATES, env, initial: from, dt: DT, steps: Math.round(CHUNK / DT), every: 2, t0 }
    gens.current.set(args, b.gen)
    run(args)
  }

  useEffect(() => {
    const w: V3 = [eps * W0, eps * W0, eps * W0]
    w[k] = W0
    const from = [...w, 1, 0, 0, 0]
    const b = buf.current
    b.gen++
    b.states = from
    b.n = 0
    b.head = 0
    b.t = 0
    trail.current = []
    polhode.current = []
    flips.current = { sign: 0, times: [] }
    const L: V3 = [I1 * w[0], I2 * w[1], I3 * w[2]]
    first.current = { E: 0.5 * dot(w, L), L: Math.hypot(...L), Lw: unit(L) }
    setStats({ t: 0, flips: 0, period: NaN, dE: 0, dL: 0 })
    request(from, 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [axis, eps, I2])

  const fake: View = { cx: 0, cy: 0, scale: 1 }
  usePlane(canvas, {
    view: fake,
    size,
    grab: (_a, _b, px, py) => {
      let lx = px
      let ly = py
      return (_x, _y, qx, qy) => {
        look.current.yaw += (qx - lx) * 0.01
        look.current.pitch = Math.max(-1.3, Math.min(1.3, look.current.pitch + (qy - ly) * 0.008))
        lx = qx
        ly = qy
      }
    },
  })

  useFrame((_, dt) => {
    const cv = canvas.current
    if (!cv || !size.w) return
    const b = buf.current
    const rec = DT * 2
    if (play && b.n > 1) {
      const adv = Math.min(dt, 0.05) / rec
      if (b.head + adv < b.n - 1) b.head += adv
      if (!b.pending && b.n - b.head < (CHUNK * 0.5) / rec) {
        const last = b.states.slice((b.n - 1) * VARS.length, b.n * VARS.length)
        if (last.every(Number.isFinite)) request(last, (b.n - 1 + 0) * rec + b.t)
      }
      const drop = Math.floor(b.head) - 3000
      if (drop > 0) {
        b.states = b.states.slice(drop * VARS.length)
        b.n -= drop
        b.head -= drop
        b.t += drop * rec
      }
    }
    // Interpolated state.
    const i = Math.min(Math.max(0, b.n - 2), Math.floor(b.head))
    const f = b.n > 1 ? Math.min(1, b.head - i) : 0
    const s = new Array<number>(VARS.length)
    for (let j = 0; j < VARS.length; j++) {
      const a0 = b.states[i * VARS.length + j] ?? 0
      const a1 = b.states[(i + 1) * VARS.length + j] ?? a0
      s[j] = a0 + (a1 - a0) * f
    }
    const time = b.t + b.head * rec
    const w: V3 = [s[0], s[1], s[2]]
    const q = s.slice(3)
    const Lb: V3 = [I1 * w[0], I2 * w[1], I3 * w[2]]

    // Flips: the spin axis's own rate changes sign.
    const sg = Math.sign(w[k])
    const fl = flips.current
    if (play && sg && fl.sign && sg !== fl.sign) {
      fl.times.push(time)
      if (axis === 'e2') discover('spin.flip')
    }
    if (sg) fl.sign = sg

    if (play && dt > 0) {
      polhode.current.push(unit(Lb))
      if (polhode.current.length > 1400) polhode.current.shift()
    }

    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)

    // Camera: L points up the screen; drag turns about it and tips it.
    const up = first.current.Lw
    const side0 = unit(Math.abs(up[0]) < 0.9 ? cross(up, [1, 0, 0]) : cross(up, [0, 1, 0]))
    const fwd0 = cross(side0, up)
    const { yaw, pitch } = look.current
    const side: V3 = [0, 1, 2].map((j) => side0[j] * Math.cos(yaw) + fwd0[j] * Math.sin(yaw)) as V3
    const fwd = cross(side, up)
    const narrow = size.w < 640
    const R = Math.min(size.w * (narrow ? 0.3 : 0.2), size.h * 0.26)
    const ox = narrow ? size.w / 2 : size.w * 0.38
    const oy = narrow ? size.h * 0.58 : size.h * 0.52
    const P = (v: V3): [number, number, number] => {
      const x = dot(v, side), y = dot(v, up), z = dot(v, fwd)
      const yy = y * Math.cos(pitch) - z * Math.sin(pitch)
      const zz = y * Math.sin(pitch) + z * Math.cos(pitch)
      const persp = 5 / (5 + zz)
      return [ox + x * R * persp, oy - yy * R * persp, zz]
    }

    // The handle: a bar along e1 and a stem along e2, about the centre of mass.
    const body = (v: V3) => turn(q, v)
    const e1 = body([1, 0, 0]), e2 = body([0, 1, 0]), e3 = body([0, 0, 1])
    const along = (o: V3, d: V3, t: number): V3 => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]
    const hub = along([0, 0, 0], e2, -0.32)
    const parts: { a: V3; b: V3; w: number; ink: RGB }[] = [
      { a: along(hub, e1, -1.15), b: along(hub, e1, 1.15), w: 0.16, ink: inks.cool },
      { a: hub, b: along(hub, e2, 1.05), w: 0.13, ink: inks.warm },
    ]
    // Trail of the stem's tip.
    const tip = along(hub, e2, 1.05)
    if (play && dt > 0) {
      trail.current.push(tip)
      if (trail.current.length > 160) trail.current.shift()
    }
    g.lineCap = 'round'
    g.lineJoin = 'round'
    const tr = trail.current
    for (let j = 1; j < tr.length; j++) {
      const a = P(tr[j - 1]), c = P(tr[j])
      g.strokeStyle = css(inks.warm, (j / tr.length) * 0.4)
      g.lineWidth = 1.5
      g.beginPath()
      g.moveTo(a[0], a[1])
      g.lineTo(c[0], c[1])
      g.stroke()
    }

    // L, fixed in space.
    const arrow = (v: V3, len: number, ink: RGB, label: string, width = 2) => {
      const o = P([0, 0, 0])
      const e = P([v[0] * len, v[1] * len, v[2] * len])
      g.strokeStyle = css(ink)
      g.lineWidth = width
      g.beginPath()
      g.moveTo(o[0], o[1])
      g.lineTo(e[0], e[1])
      g.stroke()
      const ang = Math.atan2(e[1] - o[1], e[0] - o[0])
      g.fillStyle = css(ink)
      g.beginPath()
      g.moveTo(e[0], e[1])
      g.lineTo(e[0] - 9 * Math.cos(ang - 0.4), e[1] - 9 * Math.sin(ang - 0.4))
      g.lineTo(e[0] - 9 * Math.cos(ang + 0.4), e[1] - 9 * Math.sin(ang + 0.4))
      g.closePath()
      g.fill()
      g.font = '15px ui-sans-serif, system-ui, sans-serif'
      g.textAlign = 'center'
      g.fillText(label, e[0] + 16 * Math.cos(ang), e[1] + 16 * Math.sin(ang) + 5)
    }

    // Far parts first.
    const depth = (p: (typeof parts)[number]) => P(p.a)[2] + P(p.b)[2]
    parts.sort((x, y) => depth(y) - depth(x))
    for (const p of parts) {
      const a = P(p.a), c = P(p.b)
      const shade = 0.75 + 0.25 * Math.tanh(-(a[2] + c[2]))
      g.strokeStyle = css(mix(inks.base, p.ink, shade))
      g.lineWidth = p.w * R * 0.9
      g.beginPath()
      g.moveTo(a[0], a[1])
      g.lineTo(c[0], c[1])
      g.stroke()
      g.strokeStyle = css(inks.text, 0.18)
      g.lineWidth = 1.2
      g.stroke()
    }
    g.lineCap = 'butt'

    // Body axes, short and thin; ω and L long.
    g.globalAlpha = 0.55
    arrow(e1, 0.6, inks.cool, 'e₁', 1)
    arrow(e2, 0.6, inks.warm, 'e₂', 1)
    arrow(e3, 0.6, inks.mid, 'e₃', 1)
    g.globalAlpha = 1
    const ww = body(w)
    arrow(unit(ww), 1.55, inks.mid, 'ω', 2)
    arrow(up, 1.75, inks.text, 'L', 2.4)

    // The momentum sphere in the body frame, with its polhodes.
    const r = Math.min(size.w, size.h) * (narrow ? 0.15 : 0.17)
    const sx = size.w - r - (narrow ? 18 : 40)
    const sy = r + (narrow ? 18 : 40)
    const Q = (v: V3): [number, number, number] => {
      // A fixed oblique look at the body frame, e3 up.
      const a = 0.75, c = 0.38
      const x = v[0] * Math.cos(a) - v[1] * Math.sin(a)
      const y0 = v[0] * Math.sin(a) + v[1] * Math.cos(a)
      const y = v[2] * Math.cos(c) - y0 * Math.sin(c)
      const z = v[2] * Math.sin(c) + y0 * Math.cos(c)
      return [sx + x * r, sy - y * r, z]
    }
    g.strokeStyle = css(inks.text, 0.16)
    g.lineWidth = 1
    g.beginPath()
    g.arc(sx, sy, r, 0, Math.PI * 2)
    g.stroke()
    // Energy levels on the unit sphere: circles about e1 and about e3, split at the separatrix.
    const inv = [1 / I1, 1 / I2, 1 / I3]
    const curve = (fn: (th: number) => V3 | null, ink: RGB, alpha: number, width = 1) => {
      let pen = false
      for (let j = 0; j <= 96; j++) {
        const v = fn((j / 96) * Math.PI * 2)
        if (!v) {
          pen = false
          continue
        }
        const p = Q(v)
        g.strokeStyle = css(ink, p[2] > 0 ? alpha * 0.35 : alpha)
        g.lineWidth = width
        if (pen) {
          g.lineTo(p[0], p[1])
          g.stroke()
        }
        g.beginPath()
        g.moveTo(p[0], p[1])
        pen = true
      }
    }
    for (const [ax, o1, o2] of [[0, 1, 2], [2, 1, 0]] as const) {
      for (const sgn of [1, -1]) {
        for (let m = 1; m <= 4; m++) {
          // From the axis out towards the separatrix.
          const e = inv[ax] + ((inv[1] - inv[ax]) * m) / 4.6
          const a2 = (e - inv[ax]) / (inv[o1] - inv[ax])
          const b2 = (e - inv[ax]) / (inv[o2] - inv[ax])
          curve((th) => {
            const u = Math.sqrt(a2) * Math.cos(th), v = Math.sqrt(b2) * Math.sin(th)
            const rest = 1 - u * u - v * v
            if (rest < 0) return null
            const out: V3 = [0, 0, 0]
            out[ax] = sgn * Math.sqrt(rest)
            out[o1] = u
            out[o2] = v
            return out
          }, ax === 0 ? inks.cool : inks.mid, 0.3)
        }
      }
    }
    // The separatrix: two great circles through ±e2.
    const tilt = Math.sqrt((inv[1] - inv[2]) / (inv[0] - inv[2]))
    for (const sgn of [1, -1])
      curve((th) => {
        const c = Math.cos(th), sn = Math.sin(th)
        return [sgn * tilt * c, sn, Math.sqrt(1 - tilt * tilt) * c]
      }, inks.warm, 0.55, 1.2)
    const ph = polhode.current
    g.lineWidth = 1.8
    for (let j = 1; j < ph.length; j++) {
      const a = Q(ph[j - 1]), c = Q(ph[j])
      g.strokeStyle = css(inks.text, (j / ph.length) * (a[2] > 0 ? 0.4 : 0.95))
      g.beginPath()
      g.moveTo(a[0], a[1])
      g.lineTo(c[0], c[1])
      g.stroke()
    }
    const now = Q(unit(Lb))
    g.fillStyle = css(inks.text)
    g.beginPath()
    g.arc(now[0], now[1], 4, 0, Math.PI * 2)
    g.fill()
    g.font = '14px ui-sans-serif, system-ui, sans-serif'
    g.textAlign = 'center'
    for (const [j, name, ink] of [[0, 'e₁', inks.cool], [1, 'e₂', inks.warm], [2, 'e₃', inks.mid]] as const) {
      const v: V3 = [0, 0, 0]
      v[j] = 1.18
      const p = Q(v)
      g.fillStyle = css(ink, 0.85)
      g.fillText(name, p[0], p[1] + 5)
    }

    if (++frames.current % 10 === 0) {
      const E = 0.5 * dot(w, Lb)
      const L = Math.hypot(...Lb)
      const ts = fl.times
      const gaps = ts.slice(1).map((x, j) => x - ts[j])
      const period = gaps.length ? gaps.reduce((x, y) => x + y, 0) / gaps.length : NaN
      setStats({ t: time, flips: ts.length, period, dE: (E - first.current.E) / first.current.E, dL: (L - first.current.L) / first.current.L })
    }
  })

  const sci = (v: number) => (v === 0 ? '0' : v.toExponential(1).replace('e', '×10^').replace('^-', '^−'))

  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          {AXES.map(([id, name]) => (
            <Chip key={id} on={axis === id} onClick={() => setAxis(id)} dot={id === 'e1' ? 'cool' : id === 'e2' ? 'warm' : 'mid'}>
              {name}
            </Chip>
          ))}
          <Sep />
          <Slider name="nudge" value={eps} min={0.001} max={0.3} step={0.001} onChange={setEps} playing={play} onPlay={() => setPlay(!play)} format={(v) => fmt(v, 2)} />
          <Slider name="I₂" value={I2} min={1.1} max={2.9} step={0.05} onChange={setI2} format={(v) => fmt(v, 2)} />
        </>
      }
      stage={<canvas ref={canvas} className="plot" tabIndex={0} aria-label="A spinning T-handle and its angular momentum in the body frame; drag to look around" />}
      readout={
        error ? (
          <Problem error={error} />
        ) : (
          <>
            <Line label="ω̇">
              <span className="mono">I₁ω̇₁ = (I₂ − I₃)ω₂ω₃, and cyclically; I = (1, {fmt(I2, 2)}, 3)</span>
            </Line>
            <Line label="flip" swatch="warm">
              <span className="mono">
                {stats.flips ? `${stats.flips} so far, every ${Number.isFinite(stats.period) ? fmt(stats.period, 3) : '…'} s` : 'none yet'} at t = {fmt(stats.t, 3)}
              </span>
            </Line>
            <Line label="L, E">
              <span className="mono">
                drift {sci(stats.dL)}, {sci(stats.dE)}
              </span>
              <Evidence kind="numerical" title="RK4, Δt = 0.004; both are conserved exactly by the true motion" />
            </Line>
          </>
        )
      }
    />
  )
}
