// The wave equation u_tt = c²∇²u in a ripple tank. The engine steps the leapfrog scheme and
// sends the field in stretches; the page lights it from the side and plays it back. A drop
// is scheduled a moment ahead, so frames already here stay true and playback never stalls.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EngineErrorShape, WaveScene } from '@omd/math-core'
import { channel } from '../engine-client.ts'
import { css, mix, type RGB } from '../lib/color.ts'
import { fit, reducedMotion, useDebounced, useFrame, useLatest, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { usePlane } from '../lib/plane.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Line, Problem, Reading, Sep, Slider, useInks, World } from '../lib/ui.tsx'
import { horizon, SCENES, type SceneId, tank, unpackWave } from '../lib/wave.ts'
import { fmt, type View } from '../view.ts'

const DT = 0.5
const EVERY = 2
const CHUNK = 60 // frames per request
const RATE = 60 // steps per second of playback
const CELLS = 19_200
const SHADES = 65
const LIGHTS = 33

interface Frame {
  step: number
  u: Float32Array
  e: number
}

export default function Waves({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [id, setId] = useState<SceneId>(() => qstr(query, 's', 'ripple', SCENES.map((s) => s[0])))
  const [c, setC] = useState(() => qnum(query, 'c', 1, 0.3, 1.4))
  const [lambda, setLambda] = useState(() => qnum(query, 'l', 16, 6, 32))
  const [play, setPlay] = useState(!reducedMotion())
  const [error, setError] = useState<EngineErrorShape | null>(null)
  const [pointer, setPointer] = useState<[number, number] | null>(null)
  const [stats, setStats] = useState({ t: 0, e: 0 })
  const value = useRef<HTMLSpanElement>(null)

  useShare('waves', { s: id === 'ripple' ? null : id, c: c === 1 ? null : c, l: lambda === 16 ? null : lambda })

  // The tank's cells follow the stage's shape; a resize settles before the tank is rebuilt.
  const settled = useDebounced(size, 220)
  const [W, H] = useMemo(() => {
    if (!settled.w || !settled.h) return [0, 0]
    const cell = Math.sqrt((settled.w * settled.h) / CELLS)
    return [Math.max(8, Math.min(320, Math.round(settled.w / cell))), Math.max(8, Math.min(320, Math.round(settled.h / cell)))]
  }, [settled.w, settled.h])
  const base = useMemo(() => (W ? tank(id, W, H, c, lambda) : null), [id, W, H, c, lambda])

  const clock = useRef({ now: 0, gen: 0, end: 0, pending: false, frames: [] as Frame[], drops: [] as NonNullable<WaveScene['drops']>, lead: 12, sent: 0, rain: 0, dropped: 0, gain: 2, shown: null as Float32Array | null })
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
          const cells = r.width * r.height
          r.frames.forEach((f, i) => {
            const u = new Float32Array(cells)
            unpackWave(f, r.range, u)
            k.frames.push({ step: r.from + i * r.every, u, e: r.energy[i] })
          })
          k.end = r.from + r.frames.length * r.every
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
    request()
  }

  // A new tank starts from rest; a new speed or wavelength rewrites the past from here on.
  const shape = `${id} ${W} ${H}`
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

  const drop = (x: number, y: number, amp: number) => {
    const k = clock.current
    if (!base) return
    const at = Math.ceil(k.now) + k.lead
    // Drops older than the engine's memory change nothing; past 60 the oldest go.
    const forget = horizon(base.scene.damping ?? 0, DT)
    k.drops = k.drops.filter((d) => (d.at ?? 0) > k.now - forget).slice(-56)
    if (k.drops.length >= 56 && forget === Infinity) return restart()
    k.drops.push({ x, y, at, amp, width: 2.5 })
    if (++k.dropped >= 12) discover('waves.rain')
    amend(at)
  }

  const fake: View = { cx: 0, cy: 0, scale: 1 }
  usePlane(canvas, {
    view: fake,
    size,
    grab: (_a, _b, px, py) => {
      if (!W) return null
      const at = (qx: number, qy: number): [number, number] => [(qx / size.w) * W, (qy / size.h) * H]
      drop(...at(px, py), 1.4)
      marks.current.push({ x: px, y: py, t: performance.now() })
      let lx = px, ly = py, lt = performance.now()
      return (_x, _y, qx, qy) => {
        const now = performance.now()
        if (Math.hypot(qx - lx, qy - ly) < 14 || now - lt < 60) return
        lx = qx
        ly = qy
        lt = now
        drop(...at(qx, qy), 0.8)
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
        let col: RGB = mix(inks.base, h < 0 ? inks.cool : inks.warm, Math.pow(Math.abs(h), 0.8) * 0.72)
        col = li > 0 ? mix(col, inks.text, li * 0.6) : mix(col, inks.base, -li * 0.7)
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

  const latest = useLatest({ restart })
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
    if (a && a.u.length === cells) {
      const m = (mixed.current = mixed.current?.length === cells ? mixed.current : new Float32Array(cells))
      const f = b ? Math.max(0, Math.min(1, (k.now - a.step) / (b.step - a.step))) : 0
      if (b && f > 0) for (let i = 0; i < cells; i++) m[i] = a.u[i] + (b.u[i] - a.u[i]) * f
      else m.set(a.u)
      k.shown = m
    }
    const u = k.shown?.length === cells ? k.shown : null
    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    if (!u) return

    // Gain follows the field's size, so a fading ripple stays readable.
    let peak = 0
    for (let i = 0; i < cells; i += 7) peak = Math.max(peak, Math.abs(u[i]))
    k.gain += (1 / Math.max(0.06, peak * 1.1) - k.gain) * Math.min(1, dt * 1.5)
    const gain = k.gain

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
        const gx = (x + 1 < W ? u[i + 1] : 0) - (x > 0 ? u[i - 1] : 0)
        const gy = (y + 1 < H ? u[i + W] : 0) - (y > 0 ? u[i - W] : 0)
        const h = Math.max(-1, Math.min(1, u[i] * gain))
        const l = Math.max(-1, Math.min(1, (-gx * 0.75 + gy * 0.65) * gain * 1.6))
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

    const sx = size.w / W
    const sy = size.h / H
    g.strokeStyle = css(inks.mid, 0.45)
    g.lineWidth = 1.2
    for (const l of base.lenses) {
      g.beginPath()
      g.ellipse(l.x * sx, l.y * sy, l.r * sx, l.r * sy, 0, 0, Math.PI * 2)
      g.stroke()
    }
    g.fillStyle = css(inks.text, 0.7)
    for (const tn of base.scene.tones ?? []) {
      if (tn.from[0] === tn.to[0] && tn.from[1] === tn.to[1]) {
        g.beginPath()
        g.arc(tn.from[0] * sx, tn.from[1] * sy, 3, 0, Math.PI * 2)
        g.fill()
      } else {
        g.fillStyle = css(inks.text, 0.25)
        g.fillRect(tn.from[0] * sx - 1, 0, 2, size.h)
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
          {base?.driven && <Slider name="λ" value={lambda} min={6} max={32} step={1} onChange={setLambda} format={(v) => String(Math.round(v))} />}
        </>
      }
      stage={<canvas ref={canvas} className="plot point" tabIndex={0} aria-label="Ripple tank; press or drag to drop" />}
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
