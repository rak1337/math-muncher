// Mandelbrot and Julia sets. A coarse pass answers at once, then full-resolution tiles
// arrive from every worker lane. Hovering the Mandelbrot set previews the Julia set of
// that point; an orbit shows where the point travels.
import { useEffect, useMemo, useRef, useState } from 'react'
import { askOn, channel, LANES } from '../lib/engine.ts'
import { css, ramp } from '../lib/color.ts'
import { fit, reducedMotion, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { usePlane } from '../lib/plane.ts'
import { drawRaster, makeRaster, type Raster } from '../lib/raster.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Line, Reading, Segmented, Sep, Slider, useInks, World } from '../lib/ui.tsx'
import { bounds, fmt, toPx, type View } from '../lib/view.ts'
import { fmtC } from './Complex.tsx'

type Kind = 'mandelbrot' | 'julia'

const JUMPS: [string, number, number, number][] = [
  ['Seahorse', -0.7453, 0.1127, 0.012],
  ['Elephant', 0.2549, 0.0005, 0.02],
  ['Spiral', -0.761574, -0.0847596, 0.0006],
  ['Mini', -1.7499, 0, 0.004],
  ['Lightning', -0.170337, -1.06506, 0.004],
]
const SEEDS: [string, number, number][] = [
  ['Dendrite', 0, 1],
  ['Rabbit', -0.123, 0.745],
  ['San Marco', -0.75, 0],
  ['Siegel', -0.391, -0.587],
  ['Dust', 0.285, 0.013],
  ['Galaxy', -0.8, 0.156],
]

const TILE = 192

const SHADES = 2048
const FADES = 32

/** Each pixel as (fade << 11) | hue, so a colour cycle is one table lookup per pixel. */
interface Tile {
  index: Uint16Array
  img: ImageData
  words: Uint32Array
  ox: number
  oy: number
}

function makeTile(counts: number[], w: number, h: number, ox: number, oy: number): Tile {
  const index = new Uint16Array(w * h)
  for (let k = 0; k < index.length; k++) {
    const v = counts[k]
    if (v < 0) continue
    const u = Math.sqrt(v) * 0.09
    const fade = v >= 3 ? FADES - 1 : Math.round((v / 3) * (FADES - 1))
    index[k] = (fade << 11) | (Math.floor((u - Math.floor(u)) * SHADES) & (SHADES - 1))
  }
  const words = new Uint32Array(w * h)
  return { index, img: new ImageData(new Uint8ClampedArray(words.buffer), w, h), words, ox, oy }
}
interface Frame {
  raster: Raster
  tiles: Tile[]
  total: number
  done: boolean
  /** What was computed; a frame of something else must not stand in for this one. */
  content: string
}

export default function Fractals({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [kind, setKind] = useState<Kind>(() => qstr(query, 'k', 'mandelbrot', ['mandelbrot', 'julia']))
  const [c, setC] = useState<[number, number]>(() => [qnum(query, 'cr', -0.123), qnum(query, 'ci', 0.745)])
  const [power, setPower] = useState(() => qnum(query, 'p', 2, 2, 8))
  const [view, setView] = useState<View>(() => ({ cx: qnum(query, 'x', kind === 'julia' ? 0 : -0.6), cy: qnum(query, 'y', 0), scale: qnum(query, 's', 0, 0, 1) }))
  const [depth, setDepth] = useState(() => qnum(query, 'd', 1, 0.25, 4))
  const [cycle, setCycle] = useState(!reducedMotion())
  const [orbit, setOrbit] = useState<number[] | null>(null)
  const [tappedAt, setTappedAt] = useState<[number, number] | null>(null)
  const [pointer, setPointer] = useState<[number, number, number, number] | null>(null)
  const progress = useRef(1)
  const frames = useRef<{ prev: Frame | null; lo: Frame | null; cur: Frame | null }>({ prev: null, lo: null, cur: null })
  const gen = useRef(0)
  const offset = useRef(0)
  const preview = useRef<{ raster: HTMLCanvasElement; c: [number, number] } | null>(null)

  // First visit: fit the whole set.
  useEffect(() => {
    if (view.scale === 0 && size.w) setView((v) => ({ ...v, scale: (kind === 'julia' ? 3.4 : 3.2) / Math.min(size.w, size.h * 1.4) }))
  }, [size, view.scale, kind])

  const steps = orbit ? orbit.length / 2 - 1 : 0
  const escaped = !!orbit && (steps < 400 || Math.hypot(orbit[orbit.length - 2], orbit[orbit.length - 1]) > 2)
  useGuide('fractals', kind, { power, cr: c[0], ci: c[1] }, orbit && tappedAt ? { kind: 'orbit', v: { x: tappedAt[0], y: tappedAt[1], n: steps, escaped } } : null)
  useShare('fractals', { k: kind, x: view.cx, y: view.cy, s: view.scale, p: power, d: depth, cr: kind === 'julia' ? c[0] : null, ci: kind === 'julia' ? c[1] : null })

  const span0 = 3.2 / Math.max(1, size.w)
  const zoom = view.scale ? span0 / view.scale : 1
  const iterations = Math.round(Math.min(1800, (160 + 90 * Math.max(0, Math.log2(zoom))) * depth))

  useEffect(() => {
    if (zoom > 1e4) discover('fractals.deep')
    if (view.scale > 0 && view.scale < 4e-15) discover('fractals.abyss')
  }, [zoom, view.scale])
  useEffect(() => {
    if (kind === 'julia') discover('fractals.julia')
  }, [kind])

  const lut = useMemo(() => ramp([inks.base, inks.cool, inks.mid, inks.warm, inks.text, inks.warm, inks.mid, inks.cool], SHADES, true), [inks])
  // Every hue at every fade, as ready-to-write little-endian RGBA words.
  const table = useMemo(() => {
    const out = new Uint32Array(SHADES * FADES)
    const [r, g, b] = inks.base
    for (let f = 0; f < FADES; f++)
      for (let j = 0; j < SHADES; j++) {
        const u = f / (FADES - 1)
        const R = Math.round(r + (lut[j * 3] - r) * u)
        const G = Math.round(g + (lut[j * 3 + 1] - g) * u)
        const B = Math.round(b + (lut[j * 3 + 2] - b) * u)
        out[(f << 11) | j] = (255 << 24) | (B << 16) | (G << 8) | R
      }
    return out
  }, [lut, inks.base])
  const tableRef = useRef(table)
  tableRef.current = table

  const paintTile = (f: Frame, t: Tile) => {
    const T = tableRef.current
    const off = Math.floor(offset.current * SHADES)
    const { index, words } = t
    for (let k = 0; k < index.length; k++) {
      const e = index[k]
      words[k] = T[(e & 0xf800) | ((e + off) & 0x7ff)]
    }
    f.raster.canvas.getContext('2d')!.putImageData(t.img, t.ox, t.oy)
  }

  // Render: one coarse request, then tiles over every lane, abandoned when the view moves.
  useEffect(() => {
    if (!size.w || !size.h || !view.scale) return
    const id = ++gen.current
    const b = bounds(view, size)
    const request = (cx: number, cy: number, w: number, h: number, s: number, it: number) => ({
      kind,
      c: kind === 'julia' ? c : undefined,
      power,
      center: [cx, cy] as [number, number],
      span: s * (w - 1),
      width: w,
      height: h,
      iterations: it,
    })
    const content = `${kind} ${kind === 'julia' ? c.join() : ''} ${power}`
    const timer = setTimeout(async () => {
      // Coarse pass.
      const k = Math.max(4, Math.ceil(Math.sqrt((size.w * size.h) / 16000)))
      const lw = Math.ceil(size.w / k)
      const lh = Math.ceil(size.h / k)
      const ls = view.scale * k
      const lo = await askOn(0, 'fractal', request(b.x0 + ls / 2 + (ls * (lw - 1)) / 2, b.y1 - ls / 2 - (ls * (lh - 1)) / 2, lw, lh, ls, Math.min(iterations, 600)))
      if (id !== gen.current) return
      if (lo.ok) {
        const x0 = b.x0
        const y1 = b.y1
        const f: Frame = { raster: makeRaster(lw, lh, x0, x0 + ls * lw, y1 - ls * lh, y1), tiles: [], total: 1, done: true, content }
        const t = makeTile(lo.result.counts, lw, lh, 0, 0)
        f.tiles.push(t)
        paintTile(f, t)
        // The last finished frame stays on top of the coarse pass while it is still the
        // same picture and still sharper: otherwise every small pan would blur and re-sharpen.
        const old = frames.current.prev
        if (old && (old.content !== content || (old.raster.x1 - old.raster.x0) / old.raster.canvas.width > ls)) frames.current.prev = null
        frames.current.lo = f
      }
      // Full resolution, in device pixels up to 1.5×.
      const dpr = Math.min(1.5, window.devicePixelRatio || 1)
      const W = Math.ceil(size.w * dpr)
      const H = Math.ceil(size.h * dpr)
      const s = view.scale / dpr
      const th = TILE
      const cur: Frame = { raster: makeRaster(W, H, b.x0, b.x0 + s * W, b.y1 - s * H, b.y1), tiles: [], total: 0, done: false, content }
      const jobs: [number, number, number, number][] = []
      for (let oy = 0; oy < H; oy += th) for (let ox = 0; ox < W; ox += TILE) jobs.push([ox, oy, Math.min(TILE, W - ox), Math.min(th, H - oy)])
      // Centre first: the eye goes there.
      jobs.sort((p, q) => Math.hypot(p[0] - W / 2, p[1] - H / 2) - Math.hypot(q[0] - W / 2, q[1] - H / 2))
      cur.total = jobs.length
      frames.current.cur = cur
      progress.current = 0
      let doneCount = 0
      const lane = async (li: number) => {
        while (jobs.length && id === gen.current) {
          const [ox, oy, w, h] = jobs.shift()!
          const cx = b.x0 + (ox + 0.5) * s + (s * (w - 1)) / 2
          const cy = b.y1 - (oy + 0.5) * s - (s * (h - 1)) / 2
          const out = await askOn(li, 'fractal', request(cx, cy, Math.max(2, w), Math.max(2, h), s, iterations))
          if (id !== gen.current) return
          if (out.ok) {
            const t = makeTile(out.result.counts, out.result.width, out.result.height, ox, oy)
            cur.tiles.push(t)
            paintTile(cur, t)
          }
          doneCount++
          progress.current = doneCount / cur.total
        }
      }
      await Promise.all(Array.from({ length: LANES }, (_, i) => lane(i)))
      if (id !== gen.current) return
      cur.done = true
      frames.current = { prev: cur, lo: null, cur: null }
    }, 60)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, size, kind, c, power, iterations])

  // Repaint everything when the palette changes.
  useEffect(() => {
    for (const f of Object.values(frames.current)) if (f) for (const t of f.tiles) paintTile(f, t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table])

  const orbitChannel = useMemo(
    () =>
      channel('fractal', (out) => {
        if (out.ok) setOrbit(out.result.orbit ?? null)
      }),
    [],
  )
  const juliaChannel = useMemo(
    () =>
      channel('fractal', (out, args) => {
        if (!out.ok) return
        const cv = document.createElement('canvas')
        cv.width = out.result.width
        cv.height = out.result.height
        const f: Frame = { raster: { canvas: cv, x0: 0, x1: 1, y0: 0, y1: 1 }, tiles: [], total: 1, done: true, content: '' }
        paintTile(f, makeTile(out.result.counts, cv.width, cv.height, 0, 0))
        preview.current = { raster: cv, c: args.c! }
      }, Math.min(1, LANES - 1)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  usePlane(canvas, {
    view,
    size,
    setView,
    minScale: 1e-16,
    maxScale: 0.05,
    hover: (p) => {
      if (!p) {
        setPointer(null)
        preview.current = null
        return
      }
      setPointer([p.wx, p.wy, p.px, p.py])
      if (kind === 'mandelbrot') juliaChannel({ kind: 'julia', c: [p.wx, p.wy], power, center: [0, 0], span: 3.2, width: 128, height: 128, iterations: 200 })
    },
    tap: (wx, wy) => {
      setTappedAt([wx, wy])
      orbitChannel({ kind, c: kind === 'julia' ? c : undefined, power, center: [0, 0], span: 1, width: 2, height: 2, iterations: 400, orbit: [wx, wy] })
    },
  })

  useFrame((t, dt) => {
    const cv = canvas.current
    if (!cv || !size.w) return
    if (cycle) {
      offset.current = (offset.current + dt * 0.035) % 1
      // Recolour the finished frame every few frames; tiles in flight colour as they land.
      if (Math.floor(t * 20) !== Math.floor((t - dt) * 20)) for (const f of Object.values(frames.current)) if (f) for (const tile of f.tiles) paintTile(f, tile)
    }
    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    const { prev, lo, cur } = frames.current
    if (lo) drawRaster(g, lo.raster, view, size)
    if (prev) drawRaster(g, prev.raster, view, size)
    if (cur) drawRaster(g, cur.raster, view, size)
    if (orbit && orbit.length >= 4) {
      g.lineWidth = 1.2
      g.strokeStyle = css(inks.text, 0.75)
      g.beginPath()
      const n = Math.min(orbit.length / 2, Math.floor(((t * 60) % 400) + 2))
      for (let i = 0; i < n; i++) {
        const [x, y] = toPx(view, size, orbit[i * 2], orbit[i * 2 + 1])
        if (i === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.stroke()
      g.fillStyle = css(inks.warm)
      for (let i = 0; i < n; i++) {
        const [x, y] = toPx(view, size, orbit[i * 2], orbit[i * 2 + 1])
        g.beginPath()
        g.arc(x, y, i === 0 ? 4 : 2, 0, Math.PI * 2)
        g.fill()
      }
    }
    // Julia preview follows the pointer.
    const pv = preview.current
    if (pv && pointer && kind === 'mandelbrot') {
      const [px, py] = toPx(view, size, pointer[0], pointer[1])
      const S = Math.min(180, size.w * 0.32)
      let x = px + 24
      let y = py - S - 24
      if (x + S > size.w - 8) x = px - S - 24
      if (y < 8) y = py + 24
      g.save()
      g.beginPath()
      g.roundRect(x, y, S, S, 14)
      g.clip()
      g.drawImage(pv.raster, x, y, S, S)
      g.restore()
      g.strokeStyle = css(inks.text, 0.35)
      g.lineWidth = 1
      g.beginPath()
      g.roundRect(x + 0.5, y + 0.5, S - 1, S - 1, 14)
      g.stroke()
    }
    if (progress.current < 1) {
      g.fillStyle = css(inks.mid, 0.8)
      g.fillRect(0, 0, size.w * progress.current, 2)
    }
  })

  const enterJulia = (cr: number, ci: number) => {
    setC([cr, ci])
    setKind('julia')
    setOrbit(null)
    setView({ cx: 0, cy: 0, scale: 3.4 / Math.min(size.w, size.h * 1.4) })
  }
  const enterMandelbrot = () => {
    setKind('mandelbrot')
    setOrbit(null)
    setView({ cx: -0.6, cy: 0, scale: 3.2 / Math.min(size.w, size.h * 1.4) })
  }

  return (
    <World
      className="bright"
      stageRef={stageRef}
      tools={
        <>
          <Segmented label="Set" value={kind} options={[['mandelbrot', 'Mandelbrot'], ['julia', 'Julia']] as const} onChange={(k) => (k === 'julia' ? enterJulia(pointer?.[0] ?? c[0], pointer?.[1] ?? c[1]) : enterMandelbrot())} />
          <Sep />
          {kind === 'mandelbrot'
            ? JUMPS.map(([name, x, y, span]) => (
                <Chip key={name} onClick={() => setView({ cx: x, cy: y, scale: span / Math.min(size.w, size.h) })}>
                  {name}
                </Chip>
              ))
            : SEEDS.map(([name, x, y]) => (
                <Chip key={name} on={c[0] === x && c[1] === y} onClick={() => enterJulia(x, y)}>
                  {name}
                </Chip>
              ))}
          <Sep />
          <Slider name="power" value={power} min={2} max={8} step={1} onChange={setPower} format={(v) => String(v)} />
          <Slider name="depth" value={depth} min={0.25} max={4} step={0.25} onChange={setDepth} format={(v) => `${fmt(v, 2)}×`} />
          <Chip on={cycle} onClick={() => setCycle(!cycle)}>Cycle</Chip>
        </>
      }
      stage={<canvas ref={canvas} className="plot point" tabIndex={0} aria-label={`${kind === 'julia' ? 'Julia' : 'Mandelbrot'} set`} />}
      reading={
        pointer && (
          <Reading at={[pointer[2], pointer[3]]} size={size}>
            <Line label={kind === 'julia' ? 'z' : 'c'} swatch="mid"><span className="mono">{fmtC(pointer[0], pointer[1], 8)}</span></Line>
          </Reading>
        )
      }
      readout={
        <>
          <Line label="×">
            <span className="mono">
              zoom {zoom >= 1e5 ? zoom.toExponential(2).replace('e+', 'e') : fmt(zoom, 4)} · {iterations} iterations
              {kind === 'julia' && ` · c = ${fmtC(c[0], c[1], 4)}`}
            </span>
            <Evidence kind="sampled" title="Each pixel is iterated to a bound; a point that has not escaped may still escape later" />
          </Line>
          {orbit && (
            <Line label="⋯" swatch="warm">
              <span className="mono">
                {orbit.length / 2 >= 400 ? `bounded for ${orbit.length / 2} steps` : `escapes after ${orbit.length / 2} steps`}
              </span>
            </Line>
          )}
          {view.scale > 0 && view.scale < 4e-15 && (
            <Line label="!" swatch="warm">
              <span>At the edge of double precision</span>
            </Line>
          )}
        </>
      }
    />
  )
}
