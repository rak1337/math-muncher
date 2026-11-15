// The wave equation u_tt = c²∇²u in a ripple tank. The engine steps the leapfrog scheme and
// sends the field in stretches; the page lights it as water and plays it back. A drop is
// scheduled a moment ahead, so frames already here stay true and playback never stalls.
// The water is drawn on the GPU at screen resolution (`lib/water.ts`), with a 2D fallback.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EngineErrorShape, WaveScene } from '@omd/math-core'
import { channel } from '../lib/engine.ts'
import { css, mix, type RGB } from '../lib/color.ts'
import { water, type Water } from '../lib/water.ts'
import { fit, reducedMotion, useDebounced, useFrame, useLatest, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { usePlane } from '../lib/plane.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Line, Problem, Reading, Sep, Slider, useInks, World } from '../lib/ui.tsx'
import { horizon, SCENES, type SceneId, tank, unpackWave } from '../lib/wave.ts'
import { fmt, type View } from '../lib/view.ts'

const DT = 0.5
const EVERY = 2
const CHUNK = 60 // frames per request
const RATE = 60 // steps per second of playback
const CELLS = 64_000
const SIDE = 640
const SHADES = 65
const LIGHTS = 33

interface Frame {
  step: number
  /** Packed by the engine; read on first use, so a stretch never arrives as one long task. */
  packed: string
  range: number
  u: Float32Array | null
  e: number
}

const field = (f: Frame, cells: number) => {
  if (!f.u) {
    f.u = new Float32Array(cells)
    unpackWave(f.packed, f.range, f.u)
    f.packed = ''
  }
  return f.u
}

export default function Waves({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const surface = useRef<HTMLCanvasElement>(null)
  const gpu = useRef<Water | null>(null)
  const [id, setId] = useState<SceneId>(() => qstr(query, 's', 'ripple', SCENES.map((s) => s[0])))
  const [c, setC] = useState(() => qnum(query, 'c', 1, 0.3, 1.4))
  const [lambda, setLambda] = useState(() => qnum(query, 'l', 14, 8, 40))
  const [play, setPlay] = useState(!reducedMotion())
  const [error, setError] = useState<EngineErrorShape | null>(null)
  const [pointer, setPointer] = useState<[number, number] | null>(null)
  const [stats, setStats] = useState({ t: 0, e: 0 })
  const value = useRef<HTMLSpanElement>(null)

  useShare('waves', { s: id === 'ripple' ? null : id, c: c === 1 ? null : c, l: lambda === 14 ? null : lambda })
  useGuide('waves', id, { c, lambda })

  // The tank's cells follow the stage's shape; a resize settles before the tank is rebuilt.
  const settled = useDebounced(size, 220)
  const [W, H] = useMemo(() => {
    if (!settled.w || !settled.h) return [0, 0]
    const cell = Math.sqrt((settled.w * settled.h) / CELLS)
    return [Math.max(8, Math.min(SIDE, Math.round(settled.w / cell))), Math.max(8, Math.min(SIDE, Math.round(settled.h / cell)))]
  }, [settled.w, settled.h])
  const base = useMemo(() => (W ? tank(id, W, H, c, lambda) : null), [id, W, H, c, lambda])

  const clock = useRef({ now: 0, gen: 0, end: 0, pending: false, frames: [] as Frame[], drops: [] as NonNullable<WaveScene['drops']>, lead: 12, sent: 0, rain: 0, dropped: 0, gain: 2, level: 0.12, dirty: Infinity, shown: null as Float32Array | null })
  const gens = useRef(new WeakMap<object, number>())
  const marks = useRef<{ x: number; y: number; t: number }[]>([])

  const scene = (): WaveScene | null => {
    if (!base) return null
    return { ...base.scene, drops: [...(base.scene.drops ?? []), ...clock.current.drops] }
  }

  const ch = useMemo(
    () =>
      channel(
        'wave',
        (out, args) => {
          const k = clock.current
          if (gens.current.get(args) !== k.gen) return
          k.pending = false
          k.lead = Math.max(8, Math.min(60, Math.ceil(((performance.now() - k.sent) / 1000) * RATE * 1.3) + 4))
          if (!out.ok) {
            if (out.error.kind === 'budget') return latest.current.restart()
            setError(out.error)
            return
          }
          setError(null)
          const r = out.result
          r.frames.forEach((packed, i) => k.frames.push({ step: r.from + i * r.every, packed, range: r.range, u: null, e: r.energy[i] }))
          k.end = r.from + r.frames.length * r.every
          // Drops that came in while this stretch was out are folded in now, in one go.
          if (k.dirty < Infinity) latest.current.amend(k.dirty)
        },
        1,
      ),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const request = () => {
    const k = clock.current
    const s = scene()
    if (!s || k.pending) return
    const args = { ...s, from: k.end, frames: CHUNK, every: EVERY, range: base!.range }
    gens.current.set(args, k.gen)
    k.pending = true
    k.sent = performance.now()
    ch(args)
  }

  /** The scene changed from step `at` on: keep the frames before it and fetch the rest. */
  const amend = (at: number) => {
    const k = clock.current
    k.dirty = Infinity
    k.gen++
    k.pending = false
    k.frames = k.frames.filter((f) => f.step < at)
    k.end = Math.min(k.end, Math.max(0, at - (at % EVERY)))
    if (k.frames.length) k.end = Math.min(k.end, k.frames[k.frames.length - 1].step + EVERY)
    request()
  }

  const restart = () => {
    const k = clock.current
    k.gen++
    k.pending = false
    k.now = 0
    k.end = 0
    k.frames = []
    k.drops = []
    k.dirty = Infinity
    request()
  }

  // A new tank starts from rest, and so does a driven one with a new speed or wavelength:
  // the new waves roll in from the source. A settling tank rewrites its past from here on.
  const shape = base?.driven ? `${id} ${W} ${H} ${c} ${lambda}` : `${id} ${W} ${H}`
  const lastShape = useRef('')
  useEffect(() => {
    if (!base) return
    if (lastShape.current !== shape) {
      lastShape.current = shape
      restart()
    } else amend(Math.ceil(clock.current.now))
    if (id === 'double') {
      const t = setTimeout(() => discover('waves.slit'), 6000)
      return () => clearTimeout(t)
    }
  }, [base]) // eslint-disable-line react-hooks/exhaustive-deps

  /** A drop as strong as the water already showing, so a touch never blows the picture out. */
  const touch = (share: number) => {
    const r = base?.range ?? 1
    return Math.max(0.12 * r, Math.min(0.5 * r, clock.current.level * 2 * share))
  }

  const drop = (x: number, y: number, amp: number, width = 7) => {
    const k = clock.current
    if (!base) return
    // While a stretch is being computed, a new drop waits for it rather than cancelling it:
    // cancelling on every move of a drag starves playback.
    const busy = k.pending
    const at = Math.ceil(k.now) + k.lead * (busy ? 2 : 1)
    // Drops older than the engine's memory change nothing; past 60 the oldest go.
    const forget = horizon(base.scene.damping ?? 0, DT)
    k.drops = k.drops.filter((d) => (d.at ?? 0) > k.now - forget).slice(-56)
    if (k.drops.length >= 56 && forget === Infinity) return restart()
    k.drops.push({ x, y, at, amp, width, wavelength: 7 })
    if (++k.dropped >= 12) discover('waves.rain')
    if (busy) k.dirty = Math.min(k.dirty, at)
    else amend(at)
  }

  const fake: View = { cx: 0, cy: 0, scale: 1 }
  usePlane(canvas, {
    view: fake,
    size,
    grab: (_a, _b, px, py) => {
      if (!W) return null
      const at = (qx: number, qy: number): [number, number] => [(qx / size.w) * W, (qy / size.h) * H]
      drop(...at(px, py), touch(1))
      marks.current.push({ x: px, y: py, t: performance.now() })
      let lx = px, ly = py, lt = performance.now()
      return (_x, _y, qx, qy) => {
        const now = performance.now()
        if (Math.hypot(qx - lx, qy - ly) < 18 || now - lt < 90) return
        lx = qx
        ly = qy
        lt = now
        drop(...at(qx, qy), touch(0.55), 5)
        marks.current.push({ x: qx, y: qy, t: now })
      }
    },
    hover: (p) => setPointer(p ? [p.px, p.py] : null),
  })

  // Colour by height and light, built once per palette.
  const lut = useMemo(() => {
    const out = new Uint8ClampedArray(SHADES * LIGHTS * 3)
    for (let s = 0; s < SHADES; s++)
      for (let l = 0; l < LIGHTS; l++) {
        const h = (s / (SHADES - 1)) * 2 - 1
        const li = (l / (LIGHTS - 1)) * 2 - 1
        let col: RGB = mix(inks.base, h < 0 ? inks.cool : inks.warm, Math.pow(Math.abs(h), 0.85) * 0.78)
        col = li > 0 ? mix(col, inks.text, Math.pow(li, 1.4) * 0.5) : mix(col, inks.base, -li * 0.45)
        out.set(col, (s * LIGHTS + l) * 3)
      }
    return out
  }, [inks])
  const wallInk = useMemo(() => mix(inks.base, inks.text, 0.42), [inks])
  const off = useRef<{ c: HTMLCanvasElement; img: ImageData | null }>({ c: document.createElement('canvas'), img: null })
  const mixed = useRef<Float32Array | null>(null)
  const wallMask = useMemo(() => {
    if (!base) return null
    const m = new Uint8Array(base.scene.width! * base.scene.height!)
    for (const [x0, y0, x1, y1] of base.scene.walls ?? []) for (let y = y0; y < Math.min(y1, H); y++) for (let x = x0; x < Math.min(x1, W); x++) m[y * W + x] = 1
    return m
  }, [base, W, H])

  // The GPU draws the water; the 2D canvas above it carries the marks. Without WebGL 2, or
  // after the context is lost, the 2D canvas draws the water too.
  useEffect(() => {
    const cv = surface.current
    if (!cv) return
    gpu.current = water(cv)
    return () => {
      gpu.current?.dispose()
      gpu.current = null
    }
  }, [])
  useEffect(() => {
    if (wallMask) gpu.current?.shape(W, H, wallMask)
  }, [wallMask, W, H])

  const latest = useLatest({ restart, amend })
  const tick = useRef(0)
  useFrame((t, dt) => {
    const k = clock.current
    const cv = canvas.current
    if (!cv || !size.w || !base || !wallMask) return
    // Playback: advance while frames are here; hold the last one while the next stretch comes.
    const last = k.frames.length ? k.frames[k.frames.length - 1].step : 0
    if (play && k.frames.length) k.now = Math.min(k.now + dt * RATE, last)
    while (k.frames.length > 2 && k.frames[1].step <= k.now) k.frames.shift()
    if (play && k.end - k.now < CHUNK * EVERY * 0.75) request()
    if (play && id === 'ripple' && t - k.rain > 2.4) {
      k.rain = t
      drop(W * (0.15 + Math.random() * 0.7), H * (0.15 + Math.random() * 0.7), 0.9)
    }

    const a = k.frames[0]
    const b = k.frames[1]
    const cells = W * H
    if (a && (a.u ? a.u.length : a.packed.length / 2) === cells) {
      const ua = field(a, cells)
      const m = (mixed.current = mixed.current?.length === cells ? mixed.current : new Float32Array(cells))
      const f = b ? Math.max(0, Math.min(1, (k.now - a.step) / (b.step - a.step))) : 0
      if (b && f > 0) {
        const ub = field(b, cells)
        for (let i = 0; i < cells; i++) m[i] = ua[i] + (ub[i] - ua[i]) * f
      } else m.set(ua)
      k.shown = m
    }
    const u = k.shown?.length === cells ? k.shown : null
    const gl = gpu.current && !gpu.current.lost() ? gpu.current : null
    const g = fit(cv, size.w, size.h)
    if (gl) g.clearRect(0, 0, size.w, size.h)
    else {
      g.fillStyle = css(inks.base)
      g.fillRect(0, 0, size.w, size.h)
    }
    if (!u) return

    // Gain follows the field's size, so a fading ripple stays readable.
    // A loud cell or two should not darken the tank, and the faint residue at the open
    // edge should never be blown up into blotches: the gain follows a high percentile
    // of the field, slowly, and stops at a ceiling.
    let peak = 0
    let sum = 0
    let n = 0
    // Only from the scene's focus rightwards: past a slit, not the busy water before it.
    const fx = Math.min(base.focus, W - 1)
    for (let y = 0; y < H; y += 2)
      for (let x = fx; x < W; x += 3) {
        const a = Math.abs(u[y * W + x])
        peak = Math.max(peak, a)
        sum += a * a
        n++
      }
    const level = Math.max(Math.sqrt(sum / n) * 3, peak * 0.55, 0.12)
    k.level = level
    // Like a compressor: quick to duck under a new drop, slow to brighten again.
    const target = 1.15 / level
    k.gain += (target - k.gain) * Math.min(1, dt * (target < k.gain ? 5 : 0.8))
    const gain = k.gain

    if (gl) {
      gl.size(size.w, size.h, Math.min(window.devicePixelRatio || 1, 2))
      gl.draw(u, gain * 2, { base: inks.base, cool: inks.cool, warm: inks.warm, text: inks.text, wall: wallInk })
    } else {
      const o = off.current
      if (o.c.width !== W || o.c.height !== H) {
        o.c.width = W
        o.c.height = H
        o.img = null
      }
      const og = o.c.getContext('2d')!
      const img = (o.img ??= og.createImageData(W, H))
      const px = img.data
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const i = y * W + x
          const p = i * 4
          if (wallMask[i]) {
            px[p] = wallInk[0]
            px[p + 1] = wallInk[1]
            px[p + 2] = wallInk[2]
            px[p + 3] = 255
            continue
          }
          const ul = x > 0 ? u[i - 1] : 0
          const ur = x + 1 < W ? u[i + 1] : 0
          const uu = y > 0 ? u[i - W] : 0
          const ud = y + 1 < H ? u[i + W] : 0
          // Light through a ripple tank focuses under crests: brightness follows −∇²u, with a
          // little side light from the slope so the surface reads as a surface.
          const lap = ul + ur + uu + ud - 4 * u[i]
          const h = Math.tanh(u[i] * gain)
          const l = Math.tanh((-lap * 1.1 + (ul - ur) * 0.35 + (ud - uu) * 0.3) * gain)
          const q = ((Math.round((h + 1) * 0.5 * (SHADES - 1)) * LIGHTS + Math.round((l + 1) * 0.5 * (LIGHTS - 1))) * 3) | 0
          px[p] = lut[q]
          px[p + 1] = lut[q + 1]
          px[p + 2] = lut[q + 2]
          px[p + 3] = 255
        }
      og.putImageData(img, 0, 0)
      g.imageSmoothingEnabled = true
      g.imageSmoothingQuality = 'high'
      g.drawImage(o.c, 0, 0, size.w, size.h)
    }

    const sx = size.w / W
    const sy = size.h / H
    g.strokeStyle = css(inks.mid, 0.45)
    g.lineWidth = 1.2
    for (const l of base.lenses) {
      g.beginPath()
      g.ellipse(l.x * sx, l.y * sy, l.r * sx, l.r * sy, 0, 0, Math.PI * 2)
      g.stroke()
    }
    for (const tn of base.scene.tones ?? []) {
      if (tn.from[0] === tn.to[0] && tn.from[1] === tn.to[1]) {
        g.fillStyle = css(inks.text, 0.7)
        g.beginPath()
        g.arc(tn.from[0] * sx, tn.from[1] * sy, 3, 0, Math.PI * 2)
        g.fill()
      } else {
        g.fillStyle = css(inks.text, 0.16)
        g.fillRect(Math.round(tn.from[0] * sx), 0, 1, size.h)
      }
    }
    // Where a finger landed, until its drop arrives.
    const now = performance.now()
    marks.current = marks.current.filter((mk) => now - mk.t < 420)
    for (const mk of marks.current) {
      const s = (now - mk.t) / 420
      g.strokeStyle = css(inks.text, 0.6 * (1 - s))
      g.lineWidth = 1.5
      g.beginPath()
      g.arc(mk.x, mk.y, 4 + s * 14, 0, Math.PI * 2)
      g.stroke()
    }

    if (pointer && value.current) {
      const cx = Math.floor((pointer[0] / size.w) * W)
      const cy = Math.floor((pointer[1] / size.h) * H)
      const i = cy * W + cx
      value.current.textContent = cx >= 0 && cy >= 0 && cx < W && cy < H ? (wallMask[i] ? 'wall' : fmt(u[i], 3)) : ''
    }
    if (++tick.current % 8 === 0) {
      const e = k.frames[0]?.e ?? 0
      setStats((s) => (Math.abs(s.t - k.now * DT) < 0.5 && s.e === e ? s : { t: k.now * DT, e }))
    }
  })

  const drum = id === 'drum'
  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          {SCENES.map(([s, name]) => (
            <Chip key={s} on={id === s} onClick={() => setId(s)}>
              {name}
            </Chip>
          ))}
          <Sep />
          <Slider name="c" value={c} min={0.3} max={1.4} step={0.05} onChange={setC} playing={play} onPlay={() => setPlay(!play)} format={(v) => fmt(v, 2)} />
          {base?.driven && <Slider name="λ" value={lambda} min={8} max={40} step={1} onChange={setLambda} format={(v) => String(Math.round(v))} />}
        </>
      }
      stage={
        <>
          <canvas ref={surface} className="plot layer" aria-hidden="true" />
          <canvas ref={canvas} className="plot point layer" tabIndex={0} aria-label="Ripple tank; press or drag to drop" />
        </>
      }
      reading={
        pointer && (
          <Reading at={pointer} size={size}>
            <Line label="u" swatch="mid">
              <span className="mono" ref={value} />
              <Evidence kind="numerical" />
            </Line>
          </Reading>
        )
      }
      readout={
        error ? (
          <Problem error={error} />
        ) : (
          <>
            <Line label="u">
              <span className="mono">uⁿ⁺¹ = 2uⁿ − uⁿ⁻¹ + c²Δt²∇²uⁿ{drum ? '' : ' − γΔt·u̇'}</span>
            </Line>
            <Line label="t" swatch="mid">
              <span className="mono">
                {fmt(stats.t, 4)} · c·Δt = {fmt(c * DT, 3)} ≤ 1/√2
              </span>
            </Line>
            <Line label="E" swatch={drum ? 'cool' : 'none'}>
              <span className="mono">{fmt(stats.e, 6)}</span>
              <Evidence kind="numerical" title={drum ? 'The leapfrog scheme conserves this discrete energy exactly, up to rounding' : 'Sources, damping and the open edge change it'} />
            </Line>
          </>
        )
      }
    />
  )
}
