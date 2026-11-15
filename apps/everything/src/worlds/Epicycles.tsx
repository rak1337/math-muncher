// Epicycles: any closed path is a sum of turning circles. Draw one with a finger, or pick
// a curve, and the engine's Fourier transform hands back the circles, largest first.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Epicycles as Result, EngineErrorShape } from '@omd/math-core'
import { channel } from '../lib/engine.ts'
import { along, css } from '../lib/color.ts'
import { fit, reducedMotion, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { fitView, usePlane } from '../lib/plane.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Line, Problem, Sep, Slider, useInks, World } from '../lib/ui.tsx'
import { fmt, toPx, type View } from '../lib/view.ts'

const CURVES: { id: string; name: string; x: string; y: string }[] = [
  { id: 'heart', name: 'Heart', x: '16 sin(t)^3 / 9', y: '(13 cos(t) - 5 cos(2t) - 2 cos(3t) - cos(4t)) / 9' },
  { id: 'star', name: 'Star', x: '(1 + 0.45 cos(5t)) cos(t) * 1.4', y: '(1 + 0.45 cos(5t)) sin(t) * 1.4' },
  { id: 'trefoil', name: 'Trefoil', x: 'sin(t) + 2 sin(2t)', y: 'cos(t) - 2 cos(2t)' },
  { id: 'eight', name: 'Figure eight', x: '2 sin(t)', y: '2 sin(t) cos(t)' },
  { id: 'squircle', name: 'Squircle', x: '1.7 sign(cos(t)) abs(cos(t))^0.3', y: '1.7 sign(sin(t)) abs(sin(t))^0.3' },
  { id: 'butterfly', name: 'Butterfly', x: 'sin(t) (exp(cos(t)) - 2 cos(4t)) * 0.55', y: 'cos(t) (exp(cos(t)) - 2 cos(4t)) * 0.55' },
]

const DRAWN = 256
const OUTLINE = 720

/** Resamples a closed polyline to n points evenly spaced along its length. */
function resample(pts: number[], n: number): number[] {
  const m = pts.length / 2
  const cum = [0]
  for (let i = 1; i <= m; i++) {
    const j = i % m
    cum.push(cum[i - 1] + Math.hypot(pts[j * 2] - pts[(i - 1) * 2], pts[j * 2 + 1] - pts[(i - 1) * 2 + 1]))
  }
  const L = cum[m]
  const out: number[] = []
  let k = 0
  for (let s = 0; s < n; s++) {
    const d = (L * s) / n
    while (k < m - 1 && cum[k + 1] < d) k++
    const seg = cum[k + 1] - cum[k] || 1
    const u = (d - cum[k]) / seg
    const a = k, b = (k + 1) % m
    out.push(pts[a * 2] + (pts[b * 2] - pts[a * 2]) * u, pts[a * 2 + 1] + (pts[b * 2 + 1] - pts[a * 2 + 1]) * u)
  }
  return out
}

export default function Epicycles({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [curve, setCurve] = useState<string>(() => qstr(query, 'c', 'heart'))
  const [circles, setCircles] = useState(() => Math.round(qnum(query, 'n', 40, 1, 256)))
  const [speed, setSpeed] = useState(0.12)
  const [play, setPlay] = useState(!reducedMotion())
  const [showCircles, setShowCircles] = useState(true)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<EngineErrorShape | null>(null)
  const [drawn, setDrawn] = useState<number[] | null>(null)
  const ink = useRef<number[] | null>(null)
  const phase = useRef(0)

  useShare('epicycles', { c: drawn ? null : curve, n: circles })
  useGuide('epicycles', drawn ? 'drawn' : curve, { n: circles })

  const view: View = useMemo(() => (size.w ? fitView(size, -2.6, 2.6, -2.4, 2.4) : { cx: 0, cy: 0, scale: 1 }), [size])

  const fourier = useMemo(
    () =>
      channel('fourier', (out, args) => {
        if (!out.ok) return setError(out.error)
        setError(null)
        setResult(out.result as Result)
        phase.current = 0
        if ('points' in args && args.points) discover('epicycles.draw')
      }),
    [],
  )

  useEffect(() => {
    if (drawn) fourier({ mode: 'curve', points: drawn, keep: DRAWN })
    else {
      const c = CURVES.find((k) => k.id === curve) ?? CURVES[0]
      fourier({ mode: 'curve', exprs: [c.x, c.y], samples: 512, keep: 256 })
    }
  }, [curve, drawn, fourier])

  // The whole outline these circles trace, so changing the count reshapes it at once.
  const path = useMemo(() => {
    if (!result) return null
    const E = result.epicycles
    const N = Math.min(circles, E.length / 3)
    const out = new Float64Array((OUTLINE + 1) * 2)
    for (let i = 0; i <= OUTLINE; i++) {
      const s = i / OUTLINE
      let x = 0, y = 0
      for (let j = 0; j < N; j++) {
        const a = 2 * Math.PI * E[j * 3] * s
        const c = Math.cos(a), sn = Math.sin(a)
        x += E[j * 3 + 1] * c - E[j * 3 + 2] * sn
        y += E[j * 3 + 1] * sn + E[j * 3 + 2] * c
      }
      out[i * 2] = x
      out[i * 2 + 1] = y
    }
    return out
  }, [result, circles])

  usePlane(canvas, {
    view,
    size,
    grab: (wx, wy) => {
      ink.current = [wx, wy]
      setPlay(false)
      return (x, y) => {
        const p = ink.current!
        const n = p.length
        if (Math.hypot(x - p[n - 2], y - p[n - 1]) > view.scale * 3 && n < 4000) p.push(x, y)
      }
    },
    release: () => {
      const p = ink.current
      ink.current = null
      setPlay(!reducedMotion())
      if (!p || p.length < 16) return
      setDrawn(resample(p, DRAWN))
    },
  })

  useFrame((_, dt) => {
    const cv = canvas.current
    if (!cv || !size.w) return
    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    const px = (x: number, y: number) => toPx(view, size, x, y)
    g.lineCap = 'round'
    g.lineJoin = 'round'

    if (ink.current) {
      g.strokeStyle = css(inks.text, 0.9)
      g.lineWidth = 2.5
      g.beginPath()
      const p = ink.current
      for (let i = 0; i < p.length; i += 2) {
        const [x, y] = px(p[i], p[i + 1])
        if (i) g.lineTo(x, y)
        else g.moveTo(x, y)
      }
      g.stroke()
      return
    }
    if (!result) return
    const E = result.epicycles
    const N = Math.min(circles, E.length / 3)
    if (play) phase.current += dt * speed
    const s = phase.current
    // Chain the circles, largest first.
    let x = 0, y = 0
    for (let i = 0; i < N; i++) {
      const f = E[i * 3], re = E[i * 3 + 1], im = E[i * 3 + 2]
      const a = 2 * Math.PI * f * s
      const c = Math.cos(a), sn = Math.sin(a)
      const nx = x + re * c - im * sn
      const ny = y + re * sn + im * c
      if (showCircles) {
        const r = Math.hypot(re, im) / view.scale
        const [cx, cy] = px(x, y)
        const [ex, ey] = px(nx, ny)
        if (r > 0.6) {
          g.strokeStyle = css(along(inks, i / Math.max(1, N - 1)), 0.32 * Math.max(0.25, 1 - i / 60))
          g.lineWidth = 1
          g.beginPath()
          g.arc(cx, cy, r, 0, Math.PI * 2)
          g.stroke()
        }
        g.strokeStyle = css(inks.text, 0.55 * Math.max(0.2, 1 - i / 80))
        g.beginPath()
        g.moveTo(cx, cy)
        g.lineTo(ex, ey)
        g.stroke()
      }
      x = nx
      y = ny
    }
    if (path) {
      g.strokeStyle = css(inks.cool, 0.2)
      g.lineWidth = 1.4
      g.beginPath()
      for (let i = 0; i <= OUTLINE; i++) {
        const [ax, ay] = px(path[i * 2], path[i * 2 + 1])
        if (i) g.lineTo(ax, ay)
        else g.moveTo(ax, ay)
      }
      g.stroke()
      // A bright comet, half the outline long, chases the pen.
      const head = Math.floor((((s % 1) + 1) % 1) * OUTLINE)
      const tail = OUTLINE >> 1
      g.lineWidth = 2.4
      for (let i = 1; i <= tail; i++) {
        const q = (head - tail + i + OUTLINE) % OUTLINE
        const p = (q + OUTLINE - 1) % OUTLINE
        const [ax, ay] = px(path[p * 2], path[p * 2 + 1])
        const [bx, by] = px(path[q * 2], path[q * 2 + 1])
        g.strokeStyle = css(inks.cool, (i / tail) ** 1.4)
        g.beginPath()
        g.moveTo(ax, ay)
        g.lineTo(bx, by)
        g.stroke()
      }
    }
    const [tx, ty] = px(x, y)
    g.fillStyle = css(inks.warm)
    g.shadowColor = css(inks.warm, 0.9)
    g.shadowBlur = 12
    g.beginPath()
    g.arc(tx, ty, 4.5, 0, Math.PI * 2)
    g.fill()
    g.shadowBlur = 0
  })

  const total = result ? result.epicycles.length / 3 : 0
  const energy = useMemo(() => {
    if (!result) return 1
    const E = result.epicycles
    let all = 0, used = 0
    for (let i = 0; i < E.length; i += 3) {
      const p = E[i + 1] ** 2 + E[i + 2] ** 2
      all += p
      if (i / 3 < circles) used += p
    }
    return all ? used / all : 1
  }, [result, circles])

  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          {CURVES.map((c) => (
            <Chip key={c.id} on={!drawn && curve === c.id} onClick={() => { setDrawn(null); setCurve(c.id) }}>{c.name}</Chip>
          ))}
          <Chip on={!!drawn} onClick={() => setDrawn(null)} dot="warm" disabled={!drawn}>Drawn</Chip>
          <Sep />
          <Slider name="circles" value={circles} min={1} max={Math.max(2, total)} step={1} onChange={(v) => setCircles(Math.round(v))} format={(v) => String(Math.round(v))} wide />
          <Slider name="speed" value={speed} min={0.02} max={0.5} step={0.01} onChange={setSpeed} playing={play} onPlay={() => setPlay(!play)} />
          <Chip on={showCircles} onClick={() => setShowCircles(!showCircles)}>Circles</Chip>
        </>
      }
      stage={<canvas ref={canvas} className="plot draw" tabIndex={0} aria-label="Epicycles; draw a closed path to have it redrawn by circles" />}
      readout={
        error ? (
          <Problem error={error} />
        ) : (
          result && (
            <>
              <Line label="circles" swatch="cool">
                <span className="mono">
                  {Math.min(circles, total)} of {total} · {fmt(energy * 100, 4)}% of the path’s energy
                </span>
                <Evidence kind="numerical" />
              </Line>
            </>
          )
        )
      }
    />
  )
}
