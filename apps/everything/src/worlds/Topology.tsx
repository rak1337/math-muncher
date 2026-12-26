// Topology by sweeping. A plane rises through nine surfaces; each time its slice changes
// shape it passes a critical point of the height, and minima − saddles + maxima is the
// Euler characteristic. The engine builds the meshes and finds the critical points; the
// page cuts the slices.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EngineErrorShape, MorseMesh, MorseSurface } from '@omd/math-core'
import { askOn, LANES } from '../lib/engine.ts'
import { along, css, mix, type RGB } from '../lib/color.ts'
import { fit, reducedMotion, useFrame, useSize, useSweep } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { usePlane } from '../lib/plane.ts'
import { useGuide } from '../lib/guide.ts'
import { useShare } from '../lib/route.ts'
import { Chip, Evidence, Line, Problem, Reading, Sep, Slider, useInks, World } from '../lib/ui.tsx'
import { fmt, type View } from '../lib/view.ts'

const SURFACES: readonly (readonly [MorseSurface, string])[] = [
  ['sphere', 'Sphere'],
  ['torus', 'Torus'],
  ['double-torus', 'Double torus'],
  ['triple-torus', 'Triple torus'],
  ['boy', "Boy's surface"],
  ['cross-cap', 'Cross-cap'],
  ['klein', 'Klein bottle'],
  ['figure-8-klein', 'Figure-8 Klein'],
  ['mobius', 'Möbius band'],
]
const IDS = SURFACES.map((s) => s[0])
const RINGS = 22

/** A mesh ready to draw: centred, scaled into the unit ball, with its level rings cut once. */
interface Shape {
  facts: MorseMesh
  p: Float32Array
  tri: Uint32Array
  /** Flat x y z x y z per segment, with the ring's height. */
  rings: Float32Array
  ringZ: Float32Array
  crit: { x: number; y: number; z: number; kind: MorseMesh['criticals'][number]['kind']; index: number }[]
  /** Height range, so every surface is swept in the same time. */
  lo: number
  hi: number
}

function shape(m: MorseMesh): Shape {
  const n = m.positions.length / 3
  let cx = 0, cy = 0
  for (let i = 0; i < n; i++) {
    cx += m.positions[3 * i]
    cy += m.positions[3 * i + 1]
  }
  cx /= n
  cy /= n
  let r = 1e-9
  for (let i = 0; i < n; i++) r = Math.max(r, Math.hypot(m.positions[3 * i] - cx, m.positions[3 * i + 1] - cy, m.positions[3 * i + 2]))
  const k = 1 / r
  const p = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    p[3 * i] = (m.positions[3 * i] - cx) * k
    p[3 * i + 1] = (m.positions[3 * i + 1] - cy) * k
    p[3 * i + 2] = m.positions[3 * i + 2] * k
  }
  const tri = Uint32Array.from(m.triangles)
  let lo = Infinity, hi = -Infinity
  for (let i = 0; i < n; i++) {
    lo = Math.min(lo, p[3 * i + 2])
    hi = Math.max(hi, p[3 * i + 2])
  }
  const seg: number[] = []
  const zs: number[] = []
  for (let k = 1; k <= RINGS; k++) {
    const l = lo + ((hi - lo) * k) / (RINGS + 1)
    const before = seg.length
    cut(p, tri, l, seg)
    for (let j = before; j < seg.length; j += 6) zs.push(l)
  }
  return {
    facts: m,
    p,
    tri,
    rings: Float32Array.from(seg),
    ringZ: Float32Array.from(zs),
    crit: m.criticals.map((c) => ({ x: p[3 * c.vertex], y: p[3 * c.vertex + 1], z: p[3 * c.vertex + 2], kind: c.kind, index: c.index })),
    lo,
    hi,
  }
}

/** Appends the segments where the plane z = l cuts the triangles. */
function cut(p: Float32Array, tri: Uint32Array, l: number, out: number[]) {
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3
    const za = p[a + 2] - l, zb = p[b + 2] - l, zc = p[c + 2] - l
    const sa = za < 0, sb = zb < 0, sc = zc < 0
    if (sa === sb && sb === sc) continue
    let found = 0
    const edge = (u: number, v: number, zu: number, zv: number) => {
      const f = zu / (zu - zv)
      out.push(p[u] + (p[v] - p[u]) * f, p[u + 1] + (p[v + 1] - p[u + 1]) * f, l)
      found++
    }
    if (sa !== sb) edge(a, b, za, zb)
    if (sb !== sc) edge(b, c, zb, zc)
    if (found < 2 && sc !== sa) edge(c, a, zc, za)
  }
}

// Reused every frame: the moving slice of the largest mesh.
let SLICE: number[] = []

export default function Topology({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [focus, setFocus] = useState<MorseSurface | null>(() => {
    const f = query.get('s')
    return f && IDS.includes(f as MorseSurface) ? (f as MorseSurface) : null
  })
  // With reduced motion the plane rests at the top, where every count is complete.
  const [h, setH] = useState(reducedMotion() ? 1.05 : -1.05)
  const [play, setPlay] = useState(!reducedMotion())
  const [error, setError] = useState<EngineErrorShape | null>(null)
  const [pointer, setPointer] = useState<[number, number] | null>(null)
  const [shapes, setShapes] = useState<Partial<Record<MorseSurface, Shape>>>({})
  const fine = useRef<Partial<Record<MorseSurface, Shape>>>({})
  const [, setFineTick] = useState(0)
  const angle = useRef({ yaw: 0.5, pitch: 0.42, spin: !reducedMotion() })
  const flashes = useRef(new Map<string, number>())
  const last = useRef(h)
  const swept = useRef({ lo: false, hi: false })

  useShare('topology', { s: focus ?? null })
  useSweep(play, h, -1.05, 1.05, setH, 0.42)

  // Nine meshes, spread over the workers.
  useEffect(() => {
    let live = true
    IDS.forEach((surface, i) => {
      void askOn(i % LANES, 'morse', { surface, detail: 1 }).then((out) => {
        if (!live) return
        if (!out.ok) return setError(out.error)
        setShapes((s) => ({ ...s, [surface]: shape(out.result) }))
      })
    })
    return () => {
      live = false
    }
  }, [])

  // A focused surface is cut finer.
  useEffect(() => {
    if (!focus || fine.current[focus]) return
    let live = true
    void askOn(0, 'morse', { surface: focus, detail: 2 }).then((out) => {
      if (!live || !out.ok) return
      fine.current[focus] = shape(out.result)
      setFineTick((n) => n + 1)
    })
    if (focus === 'boy') discover('topology.kuiper')
    return () => {
      live = false
    }
  }, [focus])

  // Cells: the whole stage when focused, else three by three.
  const cells = useMemo(() => {
    if (!size.w) return []
    // The head is left to the header, the foot to the readout.
    const foot = size.w < 640 ? 150 : 80
    const head = size.w < 640 ? 52 : 44
    if (focus) return [{ id: focus, x: 0, y: head, w: size.w, h: size.h - head - foot - 10 }]
    // On a phone the crossing rail sits over the right column; keep clear of it.
    const cw = (size.w - (size.w < 640 ? 40 : 0)) / 3, chh = (size.h - foot - head) / 3
    return IDS.map((id, i) => ({ id, x: (i % 3) * cw, y: head + Math.floor(i / 3) * chh, w: cw, h: chh }))
  }, [size.w, size.h, focus])
  const cellAt = (px: number, py: number) => cells.find((c) => px >= c.x && px < c.x + c.w && py >= c.y && py < c.y + c.h)

  const fake: View = { cx: 0, cy: 0, scale: 1 }
  usePlane(canvas, {
    view: fake,
    size,
    grab: (_a, _b, px, py) => {
      let lx = px
      let ly = py
      return (_x, _y, qx, qy) => {
        angle.current.yaw += (qx - lx) * 0.01
        angle.current.pitch = Math.max(-1.2, Math.min(1.4, angle.current.pitch + (qy - ly) * 0.008))
        angle.current.spin = false
        lx = qx
        ly = qy
      }
    },
    tap: (_x, _y, px, py) => {
      const c = cellAt(px, py)
      if (c) setFocus(focus ? null : c.id)
    },
    hover: (p) => setPointer(p ? [p.px, p.py] : null),
  })
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && focus) setFocus(null)
      // 1 to 9 open a surface, in reading order.
      const n = Number(e.key)
      if (n >= 1 && n <= 9 && !(e.target instanceof HTMLInputElement)) setFocus(IDS[n - 1])
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [focus])

  const kindInk = (k: string): RGB => (k === 'minimum' ? inks.cool : k === 'saddle' ? inks.warm : inks.text)

  useFrame((t, dt) => {
    const cv = canvas.current
    if (!cv || !size.w) return
    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    const a = angle.current
    if (a.spin) a.yaw += dt * 0.25
    const cyw = Math.cos(a.yaw), syw = Math.sin(a.yaw), cp = Math.cos(a.pitch), sp = Math.sin(a.pitch)
    const prev = last.current
    last.current = h
    if (h < -1) swept.current.lo = true
    if (h > 1 && swept.current.lo) {
      swept.current.hi = true
      discover('topology.sweep')
    }
    const small = !focus
    const label = small ? Math.max(14, Math.min(16, size.w / 40)) : 18
    g.textAlign = 'center'

    for (const cell of cells) {
      const sh = (focus && fine.current[cell.id]) || shapes[cell.id]
      const name = SURFACES.find((s) => s[0] === cell.id)![1]
      // Narrow cells stack the running sum over χ.
      const narrow = cell.w < 220
      const top = label * 2.1
      const foot = label * (narrow ? 3.4 : 2.2)
      const R = Math.max(10, Math.min(cell.w * 0.42, (cell.h - top - foot) * 0.5))
      const ox = cell.x + cell.w / 2
      const oy = cell.y + top + (cell.h - top - foot) / 2
      // Turn about z, then tip toward the viewer. Returns screen x, y and depth.
      const P = (x: number, y: number, z: number, out: number[]) => {
        const rx = x * cyw - y * syw
        const ry = x * syw + y * cyw
        const dy = ry * cp - z * sp
        const dz = ry * sp + z * cp
        const k = 3.2 / (3.2 + dy)
        out[0] = ox + rx * R * k
        out[1] = oy - dz * R * k
        out[2] = dy
      }
      const ink = along(inks, IDS.indexOf(cell.id) / (IDS.length - 1))

      g.font = `500 ${label}px ui-sans-serif, system-ui, sans-serif`
      g.fillStyle = css(inks.text, 0.92)
      g.fillText(name, ox, cell.y + label * 1.35)
      if (!sh) continue

      // The sweep runs over each surface's own height, so all nine finish together.
      const mid = (sh.lo + sh.hi) / 2, half = (sh.hi - sh.lo) / 2
      const zh = mid + h * half
      const zp = mid + prev * half
      // Level rings: four strokes, by side of the plane and depth.
      const A = [0, 0, 0], B = [0, 0, 0]
      const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()]
      const r = sh.rings
      for (let i = 0, j = 0; i < r.length; i += 6, j++) {
        P(r[i], r[i + 1], r[i + 2], A)
        P(r[i + 3], r[i + 4], r[i + 5], B)
        const k = (sh.ringZ[j] < zh ? 0 : 2) + (A[2] + B[2] > 0 ? 1 : 0)
        paths[k].moveTo(A[0], A[1])
        paths[k].lineTo(B[0], B[1])
      }
      g.lineWidth = small ? 0.8 : 1
      const alphas = [0.62, 0.26, 0.2, 0.08]
      for (let k = 3; k >= 0; k--) {
        g.strokeStyle = css(k < 2 ? ink : mix(ink, inks.base, 0.3), alphas[k])
        g.stroke(paths[k])
      }

      // The plane, as a faint square at the sweep height.
      if (h > -1.02 && h < 1.02) {
        const q = [0, 0, 0]
        const L = 1.15
        g.beginPath()
        for (const [x, y] of [[-L, -L], [L, -L], [L, L], [-L, L]]) {
          P(x, y, zh, q)
          g.lineTo(q[0], q[1])
        }
        g.closePath()
        g.fillStyle = css(inks.text, 0.045)
        g.fill()
        g.strokeStyle = css(inks.text, 0.12)
        g.lineWidth = 1
        g.stroke()
        // The slice.
        SLICE.length = 0
        cut(sh.p, sh.tri, zh, SLICE)
        const front = new Path2D(), back = new Path2D()
        for (let i = 0; i < SLICE.length; i += 6) {
          P(SLICE[i], SLICE[i + 1], zh, A)
          P(SLICE[i + 3], SLICE[i + 4], zh, B)
          const path = A[2] + B[2] > 0 ? back : front
          path.moveTo(A[0], A[1])
          path.lineTo(B[0], B[1])
        }
        g.lineCap = 'round'
        g.strokeStyle = css(inks.text, 0.35)
        g.lineWidth = small ? 1.2 : 1.6
        g.stroke(back)
        g.strokeStyle = css(inks.text, 0.95)
        g.lineWidth = small ? 1.8 : 2.4
        g.stroke(front)
        g.lineCap = 'butt'
      }

      // Critical points: lit once passed, with a ring when the plane crosses one.
      let tally = 0
      const q = [0, 0, 0]
      sh.crit.forEach((c, i) => {
        const key = `${cell.id}:${i}`
        if ((zp - c.z) * (zh - c.z) < 0) flashes.current.set(key, t)
        const passed = c.z < zh
        if (passed) tally += c.index
        P(c.x, c.y, c.z, q)
        const col = kindInk(c.kind)
        const born = flashes.current.get(key)
        const age = born === undefined ? Infinity : t - born
        if (age < 1.1) {
          const e = age / 1.1
          g.strokeStyle = css(col, 0.9 * (1 - e))
          g.lineWidth = 2
          g.beginPath()
          g.arc(q[0], q[1], (small ? 4 : 6) + e * (small ? 16 : 30), 0, Math.PI * 2)
          g.stroke()
        }
        g.fillStyle = css(col, passed ? 1 : 0.28)
        g.beginPath()
        g.arc(q[0], q[1], (small ? 2.6 : 4) * (passed ? 1 : 0.8), 0, Math.PI * 2)
        g.fill()
      })

      // χ so far, and the invariant the sweep ends on.
      const f = sh.facts
      const done = h > 1
      const tag = f.genus !== undefined ? `g = ${f.genus}` : `k = ${f.crosscaps}`
      // The running sum on the left, the invariant it ends on to its right.
      g.font = `${label}px ui-monospace, SFMono-Regular, Menlo, monospace`
      const run = `Σ ${fmt(tally, 3)}`
      const end = narrow ? `χ = ${f.euler}` : `χ = ${f.euler}, ${tag}`
      const runInk = css(done && tally === f.euler ? inks.text : inks.warm, 0.9)
      const y0 = cell.y + cell.h - label * 0.9
      if (narrow) {
        g.fillStyle = runInk
        g.fillText(run, ox, y0 - label * 1.25)
        g.fillStyle = css(inks.text, 0.6)
        g.fillText(end, ox, y0)
      } else {
        const gap = label * 1.2
        const wr = g.measureText(run).width, we = g.measureText(end).width
        const x0 = ox - (wr + gap + we) / 2
        g.textAlign = 'left'
        g.fillStyle = runInk
        g.fillText(run, x0, y0)
        g.fillStyle = css(inks.text, 0.6)
        g.fillText(end, x0 + wr + gap, y0)
        g.textAlign = 'center'
      }
    }
  })

  const hovered = pointer ? cellAt(pointer[0], pointer[1]) : undefined
  const hf = hovered && (fine.current[hovered.id] ?? shapes[hovered.id])?.facts
  const ff = focus && (fine.current[focus] ?? shapes[focus])?.facts
  useGuide('topology', focus ?? '_', { focus, name: focus ? SURFACES.find((x) => x[0] === focus)![1] : null, chi: ff ? ff.euler : null, orientable: ff ? ff.orientable : null })

  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          {focus && (
            <>
              <Chip onClick={() => setFocus(null)}>All nine</Chip>
              <Sep />
            </>
          )}
          <Slider name="z" value={h} min={-1.05} max={1.05} step={0.005} onChange={(v) => { setPlay(false); setH(v) }} playing={play} onPlay={() => setPlay(!play)} format={(v) => fmt(v, 2)} />
        </>
      }
      stage={<canvas ref={canvas} className="plot point" tabIndex={0} aria-label="Nine surfaces swept by a plane; drag to turn, tap a surface or press 1 to 9 to open it" />}
      reading={
        hf && pointer && (
          <Reading at={pointer} size={size}>
            <Line label="χ">
              <span className="mono">
                {hf.vertices} − {hf.edges} + {hf.faces} = {hf.euler}
              </span>
              <Evidence kind="exact" title="Vertices − edges + faces of the mesh" />
            </Line>
            <Line label="crit" swatch="warm">
              <span className="mono">
                {hf.counts.minima} − {hf.counts.saddles} + {hf.counts.maxima} = {hf.counts.minima - hf.counts.saddles + hf.counts.maxima}
              </span>
            </Line>
            <Line label={hf.orientable ? 'g' : 'k'} swatch="mid">
              <span className="mono">
                {hf.orientable ? hf.genus : hf.crosscaps}
                {hf.orientable ? ' handles' : ' cross-caps'}
                {hf.boundaries ? `, ${hf.boundaries} boundary` : ''}
              </span>
            </Line>
          </Reading>
        )
      }
      readout={
        error ? (
          <Problem error={error} />
        ) : (
          <>
            <Line label="χ">
              <span className="mono">
                = Σ index = minima − saddles + maxima
                {ff ? ` = ${ff.counts.minima} − ${ff.counts.saddles} + ${ff.counts.maxima} = ${ff.euler}` : ''}
              </span>
              <Evidence kind="exact" title="Counts on the mesh; positions are numerical" />
            </Line>
            <Line label="">
              <span className="legend">
                <span><span className="dot dot-cool" aria-hidden /> minimum</span>
                <span><span className="dot dot-warm" aria-hidden /> saddle</span>
                <span><span className="dot dot-text" aria-hidden /> maximum</span>
              </span>
            </Line>
          </>
        )
      }
    />
  )
}
