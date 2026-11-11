// Surfaces z = f(x, y, t). The engine samples the grid; the page shades and sorts the
// quads. Drag to turn, play t to set the surface in motion.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EngineErrorShape } from '@omd/math-core'
import { channel } from '../lib/engine.ts'
import { along, css, mix } from '../lib/color.ts'
import { fit, reducedMotion, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { usePlane } from '../lib/plane.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Field, Line, Problem, Sep, Slider, useInks, World } from '../lib/ui.tsx'
import { fmt, type View } from '../lib/view.ts'

const PRESETS: [string, string, number][] = [
  ['Ripple', 'sin(3*sqrt(x^2 + y^2) - 2*t)/(1 + x^2 + y^2)', 3],
  ['Saddle', '(x^2 - y^2)/3*cos(t)', 2.5],
  ['Waves', 'sin(2*x + t)*cos(2*y - t)/2', 3],
  ['Peaks', '3*(1 - x)^2*exp(-x^2 - (y + 1)^2) - 10*(x/5 - x^3 - y^5)*exp(-x^2 - y^2) - exp(-(x + 1)^2 - y^2)/3', 3],
  ['Monkey', '(x^3 - 3*x*y^2)/4*sin(t)', 2],
  ['Egg crate', 'sin(2*x)*sin(2*y)*cos(t)/2', 3.2],
  ['Gaussian', 'exp(-(x - sin(t))^2 - (y - cos(t))^2)*2', 3],
]

const N = 58
const HEIGHTS = 64
const LIGHTS = 96

// Reused every frame: three thousand quads must not allocate.
const SX = new Float32Array(N * N)
const SY = new Float32Array(N * N)
const DEPTH = new Float32Array(N * N)
// Far to near: depth and index packed in one number, so the sort needs no comparator.
const ORDER = new Float64Array((N - 1) * (N - 1))

export default function Surfaces({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [expr, setExpr] = useState(() => qstr(query, 'f', PRESETS[0][1]))
  const [extent, setExtent] = useState(() => qnum(query, 'r', PRESETS[0][2], 0.5, 20))
  const [t, setT] = useState(() => qnum(query, 't', 0, 0, 60))
  const [play, setPlay] = useState(!reducedMotion())
  const [wire, setWire] = useState(false)
  const [error, setError] = useState<EngineErrorShape | null>(null)
  const grid = useRef<{ z: number[]; min: number; max: number } | null>(null)
  const [range, setRange] = useState<[number, number] | null>(null)
  const angle = useRef({ yaw: -0.7, pitch: 0.55 })
  const zoom = useRef(1)
  const moved = useRef(0)
  // Colour strings, built once per height and light and per palette.
  const tints = useMemo(() => ({ fill: new Array<string>(HEIGHTS * LIGHTS), wire: new Array<string>(HEIGHTS * LIGHTS) }), [inks]) // eslint-disable-line react-hooks/exhaustive-deps

  useShare('surfaces', { f: expr, r: extent, t: play ? null : t })
  useGuide('surfaces', PRESETS.find((p) => p[1] === expr)?.[0] ?? '_', { expr })

  const ch = useMemo(
    () =>
      channel('grid', (out) => {
        if (!out.ok) {
          setError(out.error)
          return
        }
        setError(null)
        const f = out.result.fields[0]
        grid.current = { z: f.values, min: f.min ?? 0, max: f.max ?? 0 }
        setRange((r) => (r && r[0] === f.min && r[1] === f.max ? r : [f.min ?? 0, f.max ?? 0]))
      }),
    [],
  )

  useEffect(() => {
    ch({ expr, x: [-extent, extent], y: [-extent, extent], env: { t }, nx: N, ny: N })
  }, [expr, extent, t, ch])

  useFrame((_, dt) => {
    if (play) {
      setT((v) => Number(((v + dt * 1.2) % 60).toFixed(3)))
      moved.current += dt
      if (moved.current > 3 && /\bt\b/.test(expr)) discover('surfaces.ripple')
    }
  })

  const fake: View = { cx: 0, cy: 0, scale: 1 }
  usePlane(canvas, {
    view: fake,
    size,
    grab: (_a, _b, px, py) => {
      let lx = px
      let ly = py
      return (_x, _y, qx, qy) => {
        angle.current.yaw += (qx - lx) * 0.008
        angle.current.pitch = Math.max(0.05, Math.min(1.5, angle.current.pitch + (qy - ly) * 0.006))
        lx = qx
        ly = qy
      }
    },
  })
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      zoom.current = Math.max(0.4, Math.min(4, zoom.current * Math.exp(-e.deltaY * 0.0015)))
    }
    c.addEventListener('wheel', wheel, { passive: false })
    return () => c.removeEventListener('wheel', wheel)
  }, [])

  const tint = (height: number, shade: number) => css(mix(mix(inks.base, along(inks, height), 0.35 + shade * 0.65), inks.text, Math.pow(shade, 12) * 0.5))

  useFrame(() => {
    const cv = canvas.current
    const gr = grid.current
    if (!cv || !size.w) return
    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    if (!gr) return
    const { yaw, pitch } = angle.current
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
    const span = Math.max(1e-9, gr.max - gr.min)
    const zs = Math.min(1.2, 1.6 / span) // keep tall surfaces in frame
    const zmid = (gr.max + gr.min) / 2
    const S = Math.min(size.w, size.h) * 0.36 * zoom.current
    const cam = 4
    const X = (i: number) => (i / (N - 1)) * 2 - 1
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const k = j * N + i
        const z = gr.z[k]
        const x = X(i), y = X(j)
        const zz = Number.isFinite(z) ? (z - zmid) * zs : NaN
        const rx = x * cy - y * sy
        const ry = x * sy + y * cy
        const ty = ry * cp - zz * sp
        const tz = ry * sp + zz * cp
        const persp = cam / (cam + ty)
        SX[k] = size.w / 2 + rx * S * persp
        SY[k] = size.h * 0.54 - tz * S * persp
        DEPTH[k] = ty
      }
    // Quads, far to near.
    let count = 0
    for (let j = 0; j < N - 1; j++)
      for (let i = 0; i < N - 1; i++) {
        const k = j * N + i
        const d = DEPTH[k] + DEPTH[k + 1] + DEPTH[k + N] + DEPTH[k + N + 1]
        if (Number.isNaN(d)) continue
        ORDER[count++] = Math.round((64 - d) * 1e5) * 4096 + k
      }
    const order = ORDER.subarray(0, count).sort()
    const light = [0.4, -0.5, 0.75]
    const h = 2 / (N - 1)
    g.lineJoin = 'round'
    for (let q = 0; q < count; q++) {
      const k = order[q] % 4096
      const z00 = gr.z[k], z10 = gr.z[k + 1], z01 = gr.z[k + N], z11 = gr.z[k + N + 1]
      const dzx = ((z10 - z00 + z11 - z01) / 2) * zs
      const dzy = ((z01 - z00 + z11 - z10) / 2) * zs
      const nl = Math.hypot(dzx, dzy, h)
      // Normal (−dzx, −dzy, h), turned with the surface.
      const nx = -dzx / nl, ny = -dzy / nl, nz = h / nl
      const rnx = nx * cy - ny * sy
      const rny = nx * sy + ny * cy
      const shade = Math.max(0, rnx * light[0] + rny * light[1] + nz * light[2])
      const height = ((z00 + z11) / 2 - gr.min) / span
      const hi = Math.max(0, Math.min(HEIGHTS - 1, Math.round(height * (HEIGHTS - 1))))
      const li = Math.max(0, Math.min(LIGHTS - 1, Math.round(shade * (LIGHTS - 1))))
      const key = hi * LIGHTS + li
      g.beginPath()
      g.moveTo(SX[k], SY[k])
      g.lineTo(SX[k + 1], SY[k + 1])
      g.lineTo(SX[k + N + 1], SY[k + N + 1])
      g.lineTo(SX[k + N], SY[k + N])
      g.closePath()
      if (wire) {
        g.strokeStyle = tints.wire[key] ??= css(along(inks, hi / (HEIGHTS - 1)), 0.25 + (li / (LIGHTS - 1)) * 0.6)
        g.lineWidth = 0.7
        g.stroke()
      } else {
        const c = (tints.fill[key] ??= tint(hi / (HEIGHTS - 1), li / (LIGHTS - 1)))
        g.fillStyle = c
        g.fill()
        g.strokeStyle = c
        g.lineWidth = 0.6
        g.stroke()
      }
    }
  })

  const choose = ([, f, r]: (typeof PRESETS)[number]) => {
    setExpr(f)
    setExtent(r)
  }

  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          <Field label="z =" name="Surface" value={expr} onChange={setExpr} invalid={!!error} wide />
          <Sep />
          {PRESETS.map((p) => (
            <Chip key={p[0]} on={p[1] === expr} onClick={() => choose(p)}>
              {p[0]}
            </Chip>
          ))}
          <Sep />
          <Slider name="t" value={t} min={0} max={60} onChange={(v) => { setPlay(false); setT(v) }} playing={play} onPlay={() => setPlay(!play)} />
          <Slider name="±" value={extent} min={0.5} max={10} step={0.1} onChange={setExtent} />
          <Chip on={wire} onClick={() => setWire(!wire)}>Wire</Chip>
        </>
      }
      stage={<canvas ref={canvas} className="plot" tabIndex={0} aria-label="Surface; drag to turn, scroll to zoom" />}
      readout={
        error ? (
          <Problem source={expr} error={error} />
        ) : (
          range && (
            <Line label="z" swatch="mid">
              <span className="mono">
                {fmt(range[0], 4)} … {fmt(range[1], 4)} on [−{fmt(extent, 3)}, {fmt(extent, 3)}]²
              </span>
              <Evidence kind="sampled" title={`${N} × ${N} grid`} />
            </Line>
          )
        )
      }
    />
  )
}
