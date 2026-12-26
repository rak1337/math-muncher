// Polytopes in up to eight dimensions. The engine gives the exact vertices, edges and
// f-vector; the page turns them in any pair of axes and projects down one dimension at a
// time. A slicing hyperplane cuts the shape, computed by the engine in the same frame.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EngineErrorShape, Polytope } from '@omd/math-core'
import { ask, channel } from '../lib/engine.ts'
import { along, css } from '../lib/color.ts'
import { fit, reducedMotion, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { usePlane } from '../lib/plane.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Line, Problem, Segmented, Sep, Slider, useInks, World } from '../lib/ui.tsx'
import { fmt, type View } from '../lib/view.ts'

type Family = 'cube' | 'simplex' | 'cross'
const FAMILIES = [
  ['cube', 'Cube'],
  ['simplex', 'Simplex'],
  ['cross', 'Cross'],
] as const
const AXES = 'xyzwvuts'
const NAMES: Record<Family, (d: number) => string> = {
  cube: (d) => ['', '', 'square', 'cube', 'tesseract', 'penteract', 'hexeract', 'hepteract', 'octeract'][d],
  simplex: (d) => ['', '', 'triangle', 'tetrahedron', '5-cell', '5-simplex', '6-simplex', '7-simplex', '8-simplex'][d],
  cross: (d) => ['', '', 'square', 'octahedron', '16-cell', '5-orthoplex', '6-orthoplex', '7-orthoplex', '8-orthoplex'][d],
}
const FACE = ['vertices', 'edges', 'faces', 'cells']

export default function Hyperspace({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [family, setFamily] = useState<Family>(() => qstr(query, 'p', 'cube', ['cube', 'simplex', 'cross']))
  const [dim, setDim] = useState(() => Math.round(qnum(query, 'd', 4, 2, 8)))
  const [spinning, setSpinning] = useState<Set<string>>(() => new Set((query.get('spin') ?? 'xw,zw').split(',').filter((p) => /^[xyzwvuts]{2}$/.test(p) && AXES.indexOf(p[0]) < AXES.indexOf(p[1]))))
  const [play, setPlay] = useState(!reducedMotion())
  const [slicing, setSlicing] = useState(query.get('cut') !== null)
  const [cut, setCut] = useState(() => qnum(query, 'cut', 0, -1, 1))
  const [shape, setShape] = useState<Polytope | null>(null)
  const [slice, setSlice] = useState<number[] | null>(null)
  const [error, setError] = useState<EngineErrorShape | null>(null)
  const angles = useRef<Record<string, number>>({})
  const cam = useRef({ yaw: 0.5, pitch: 0.3 })
  const radius = useRef(1)
  const turned = useRef(0)

  useShare('hyperspace', { p: family, d: dim, spin: [...spinning].join(','), cut: slicing ? cut : null })
  useGuide('hyperspace', family, { dim, name: NAMES[family](dim), slicing })

  useEffect(() => {
    let live = true
    void ask('polytope', { family, dim }).then((out) => {
      if (!live) return
      if (!out.ok) return setError(out.error)
      setError(null)
      const v = out.result.vertices
      let r = 0
      for (let i = 0; i < v.length; i += dim) {
        let s = 0
        for (let k = 0; k < dim; k++) s += v[i + k] ** 2
        r = Math.max(r, Math.sqrt(s))
      }
      radius.current = r || 1
      setShape(out.result)
    })
    if (dim === 8) discover('hyperspace.eight')
    angles.current = {}
    turned.current = 0
    return () => {
      live = false
    }
  }, [family, dim])

  // Rotation planes available at this dimension: every pair, extra axes first.
  const planes = useMemo(() => {
    const out: string[] = []
    for (let j = dim - 1; j >= 1; j--) for (let i = 0; i < j; i++) out.push(AXES[i] + AXES[j])
    return out.slice(0, 12)
  }, [dim])

  const rotation = (): [number, number, number][] =>
    Object.entries(angles.current)
      .filter(([p]) => AXES.indexOf(p[1]) < dim)
      .map(([p, a]) => [AXES.indexOf(p[0]), AXES.indexOf(p[1]), a])

  const sliceCh = useMemo(
    () =>
      channel('polytope', (out) => {
        if (out.ok) setSlice(out.result.slice ?? null)
      }),
    [],
  )
  const lastSlice = useRef(0)

  useEffect(() => {
    if (!slicing) setSlice(null)
    else discover('hyperspace.slice')
  }, [slicing])

  const fake: View = { cx: 0, cy: 0, scale: 1 }
  usePlane(canvas, {
    view: fake,
    size,
    grab: (_a, _b, px, py) => {
      let lx = px
      let ly = py
      return (_x, _y, qx, qy) => {
        cam.current.yaw += (qx - lx) * 0.008
        cam.current.pitch = Math.max(-1.5, Math.min(1.5, cam.current.pitch + (qy - ly) * 0.008))
        lx = qx
        ly = qy
      }
    },
  })

  useFrame((t, dt) => {
    const cv = canvas.current
    if (!cv || !size.w) return
    if (play)
      for (const p of spinning) {
        if (AXES.indexOf(p[1]) >= dim) continue
        angles.current[p] = (angles.current[p] ?? 0) + dt * 0.45
        if (family === 'cube' && dim === 4 && p[1] === 'w') {
          turned.current += dt * 0.45
          if (turned.current > Math.PI) discover('hyperspace.tesseract')
        }
      }
    if (slicing && t - lastSlice.current > 0.06) {
      lastSlice.current = t
      sliceCh({ family, dim, rotation: rotation(), slice: cut * radius.current })
    }
    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    if (!shape || shape.dim !== dim) return

    const rot = rotation()
    const R = radius.current
    const S = Math.min(size.w, size.h) * 0.3
    const { yaw, pitch } = cam.current
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
    // Project one point of `dim` coords; returns screen x, y, depth hue and size.
    const proj = (src: number[], off: number, rotate: boolean): [number, number, number, number] => {
      const v = new Array<number>(dim)
      for (let k = 0; k < dim; k++) v[k] = src[off + k] / R
      if (rotate)
        for (const [i, j, a] of rot) {
          const c = Math.cos(a), s = Math.sin(a)
          const x = v[i], y = v[j]
          v[i] = c * x - s * y
          v[j] = s * x + c * y
        }
      let k = 1
      const w = dim > 3 ? v[3] : dim === 3 ? v[2] : 0
      for (let d = dim - 1; d >= 3; d--) {
        const f = 2.4 / (2.4 - v[d])
        k *= f
        for (let q = 0; q < d; q++) v[q] *= f
      }
      const x = v[0], y = v[1] ?? 0, z = dim >= 3 ? v[2] : 0
      const rx = x * cy - y * sy
      const ry = x * sy + y * cy
      const ty = ry * cp - z * sp
      const tz = ry * sp + z * cp
      const f = 4 / (4 + ty)
      return [size.w / 2 + rx * S * f, size.h / 2 - tz * S * f, w, k * f]
    }
    const n = shape.vertices.length / dim
    const P: [number, number, number, number][] = []
    for (let i = 0; i < n; i++) P.push(proj(shape.vertices, i * dim, true))
    const e = shape.edges
    g.lineCap = 'round'
    const faint = Math.max(0.25, 1 - e.length / 2400)
    for (let i = 0; i < e.length; i += 2) {
      const a = P[e[i]], b = P[e[i + 1]]
      const u = ((a[2] + b[2]) / 2 + 1) / 2
      g.strokeStyle = css(along(inks, u), (slicing ? 0.25 : 0.8) * faint)
      g.lineWidth = Math.max(0.6, Math.min(3, ((a[3] + b[3]) / 2) * 1.2))
      g.beginPath()
      g.moveTo(a[0], a[1])
      g.lineTo(b[0], b[1])
      g.stroke()
    }
    if (n <= 256)
      for (const p of P) {
        g.fillStyle = css(along(inks, (p[2] + 1) / 2), slicing ? 0.35 : 0.95)
        g.beginPath()
        g.arc(p[0], p[1], Math.max(1.2, Math.min(4, p[3] * 2)), 0, Math.PI * 2)
        g.fill()
      }
    if (slicing && slice) {
      g.strokeStyle = css(inks.text, 0.95)
      g.lineWidth = 2
      g.shadowColor = css(inks.warm, 0.8)
      g.shadowBlur = 10
      g.beginPath()
      for (let i = 0; i < slice.length; i += 2 * dim) {
        const a = proj(slice, i, false)
        const b = proj(slice, i + dim, false)
        g.moveTo(a[0], a[1])
        g.lineTo(b[0], b[1])
      }
      g.stroke()
      g.shadowBlur = 0
    }
  })

  const toggle = (p: string) => {
    const s = new Set(spinning)
    if (s.has(p)) s.delete(p)
    else s.add(p)
    setSpinning(s)
    if (!play) setPlay(true)
  }

  const name = NAMES[family](dim)

  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          <Segmented value={family} options={FAMILIES} onChange={setFamily} label="Family" />
          <Slider name="dimension" value={dim} min={2} max={8} step={1} onChange={(v) => setDim(Math.round(v))} format={(v) => String(Math.round(v))} playing={play} onPlay={() => setPlay(!play)} />
          <Sep />
          {planes.map((p) => (
            <Chip key={p} on={spinning.has(p)} onClick={() => toggle(p)} label={`Turn in the ${p} plane`}>
              {p}
            </Chip>
          ))}
          <Sep />
          <Chip on={slicing} onClick={() => setSlicing(!slicing)} dot="warm">Slice</Chip>
          {slicing && <Slider name={AXES[dim - 1]} value={cut} min={-1} max={1} step={0.005} onChange={setCut} />}
        </>
      }
      stage={<canvas ref={canvas} className="plot" tabIndex={0} aria-label={`${name}, projected; drag to turn`} />}
      readout={
        error ? (
          <Problem error={error} />
        ) : (
          shape && (
            <>
              <Line label={`${dim}D`} swatch="cool">
                <span>{name}</span>
                <Evidence kind="exact" />
              </Line>
              <Line label="f" swatch="mid">
                <span className="mono">
                  {shape.fVector.slice(0, Math.min(4, dim)).map((c, i) => `${c} ${FACE[i]}`).join(' · ')}
                  {dim > 4 && ' · …'}
                </span>
              </Line>
              <Line label="χ" swatch="warm">
                <span className="mono">
                  {shape.fVector.map((c, i) => (i ? (i % 2 ? ' − ' : ' + ') : '') + c).join('')} = {fmt(shape.euler, 3)}
                </span>
              </Line>
            </>
          )
        )
      }
    />
  )
}
