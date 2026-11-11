// The unit circle, unrolled. A point turns on the circle while its height and width are
// traced out as sine and cosine. Near a multiple of π/12 the point snaps and the engine
// gives the exact values.
import { useEffect, useRef, useState } from 'react'
import type { Formatted, ResultOf } from '@omd/math-core'
import { ask, type Outcome } from '../lib/engine.ts'
import { css } from '../lib/color.ts'
import { fit, reducedMotion, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { usePlane } from '../lib/plane.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, useShare } from '../lib/route.ts'
import { Chip, Evidence, Line, Slider, useInks, World } from '../lib/ui.tsx'
import { MathView } from '../lib/Math.tsx'
import { fmt, type View } from '../lib/view.ts'

const TAU = Math.PI * 2
const STEP = Math.PI / 12

/** k·π/12 written as a reduced fraction of π. */
function angleText(k: number): string {
  if (k === 0) return '0'
  const g = (a: number, b: number): number => (b ? g(b, a % b) : Math.abs(a))
  const d = g(k, 12)
  const num = k / d, den = 12 / d
  const top = num === 1 ? 'π' : num === -1 ? '−π' : `${num}π`
  return den === 1 ? top : `${top}/${den}`
}

type Exact = { sin: Formatted | null; cos: Formatted | null; tan: Formatted | null }

export default function Circle({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [theta, setTheta] = useState(() => qnum(query, 'a', Math.PI / 6, -100, 100))
  const [play, setPlay] = useState(!reducedMotion() && !query.get('a'))
  const [showTan, setShowTan] = useState(false)
  const [speed, setSpeed] = useState(0.6)
  const [exact, setExact] = useState<{ k: number; e: Exact } | null>(null)

  useShare('circle', { a: play ? null : theta })

  const k = Math.round(theta / STEP)
  const snapped = Math.abs(theta - k * STEP) < 1e-9
  useGuide('circle', '_', { theta: Math.round(theta * 100) / 100, exact: snapped && exact?.k === k ? [exact.e.sin && `sin θ = ${exact.e.sin.text}`, exact.e.cos && `cos θ = ${exact.e.cos.text}`].filter(Boolean).join(', ') || null : null })

  // Exact values at snapped angles: three evaluations, together.
  useEffect(() => {
    if (!snapped) return
    let live = true
    const a = `${k}*pi/12`
    const pick = (o: Outcome<ResultOf<'evaluate'>>) => (o.ok && o.result.evidence === 'exact' ? (o.result.exact ?? null) : null)
    void Promise.all([ask('evaluate', { expr: `sin(${a})` }), ask('evaluate', { expr: `cos(${a})` }), ask('evaluate', { expr: `tan(${a})` })]).then(([s, c, t]) => {
      if (!live) return
      const e = { sin: pick(s), cos: pick(c), tan: pick(t) }
      setExact({ k, e })
      if (e.sin || e.cos) discover('circle.exact')
    })
    return () => {
      live = false
    }
  }, [snapped, k])

  const layout = () => {
    const portrait = size.h > size.w * 1.1
    const R = portrait ? Math.min(size.w * 0.3, size.h * 0.2) : Math.min(size.h * 0.3, size.w * 0.17)
    const cx = portrait ? size.w / 2 : R + Math.max(28, size.w * 0.06)
    const cy = portrait ? R + 36 : size.h / 2
    return { R, cx, cy, portrait }
  }

  const fake: View = { cx: 0, cy: 0, scale: 1 }
  usePlane(canvas, {
    view: fake,
    size,
    grab: (_a, _b, px, py) => {
      const { R, cx, cy } = layout()
      const d = Math.hypot(px - cx, py - cy)
      if (d > R * 1.5) return null
      setPlay(false)
      const base = theta
      const turn = (qx: number, qy: number) => {
        let a = Math.atan2(cy - qy, qx - cx)
        // Keep the winding: move to the branch nearest the current angle.
        a += Math.round((base - a) / TAU) * TAU
        const kk = Math.round(a / STEP)
        if (Math.abs(a - kk * STEP) < 0.035) a = kk * STEP
        setTheta(a)
      }
      turn(px, py)
      return (_x, _y, qx, qy) => turn(qx, qy)
    },
    release: () => {
      setTheta((a) => {
        const kk = Math.round(a / STEP)
        return Math.abs(a - kk * STEP) < 0.06 ? kk * STEP : a
      })
    },
  })

  useFrame((_, dt) => {
    if (play) setTheta((a) => a + dt * speed)
    const cv = canvas.current
    if (!cv || !size.w) return
    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    const { R, cx, cy, portrait } = layout()
    const c = Math.cos(theta), s = Math.sin(theta)
    const px = cx + c * R, py = cy - s * R

    // Axes and circle.
    g.strokeStyle = css(inks.mid, 0.25)
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(cx - R * 1.3, cy)
    g.lineTo(portrait ? cx + R * 1.3 : size.w, cy)
    g.moveTo(cx, portrait ? size.h : cy + R * 1.3)
    g.lineTo(cx, cy - R * 1.3)
    g.stroke()
    g.strokeStyle = css(inks.mid, 0.8)
    g.lineWidth = 1.5
    g.beginPath()
    g.arc(cx, cy, R, 0, TAU)
    g.stroke()
    // π/12 ticks, special ones larger.
    for (let i = 0; i < 24; i++) {
      const a = i * STEP
      const big = i % 2 === 0
      g.fillStyle = css(inks.text, big ? 0.6 : 0.3)
      g.beginPath()
      g.arc(cx + Math.cos(a) * R, cy - Math.sin(a) * R, big ? 2.4 : 1.4, 0, TAU)
      g.fill()
    }
    // Swept angle.
    const wrapped = ((theta % TAU) + TAU) % TAU
    g.fillStyle = css(inks.mid, 0.14)
    g.beginPath()
    g.moveTo(cx, cy)
    g.arc(cx, cy, R * 0.32, 0, -wrapped, true)
    g.closePath()
    g.fill()
    // Legs.
    g.lineWidth = 2.5
    g.strokeStyle = css(inks.cool)
    g.beginPath()
    g.moveTo(px, cy)
    g.lineTo(px, py)
    g.stroke()
    g.strokeStyle = css(inks.warm)
    g.beginPath()
    g.moveTo(cx, cy)
    g.lineTo(px, cy)
    g.stroke()
    g.strokeStyle = css(inks.text, 0.7)
    g.lineWidth = 1.2
    g.beginPath()
    g.moveTo(cx, cy)
    g.lineTo(px, py)
    g.stroke()
    if (showTan && Math.abs(c) > 1e-3) {
      const t = s / c
      g.strokeStyle = css(inks.mid, 0.9)
      g.setLineDash([5, 4])
      g.beginPath()
      g.moveTo(cx, cy)
      g.lineTo(cx + R * Math.sign(c), cy - t * R * Math.sign(c))
      g.moveTo(cx + R, cy - Math.max(-6, Math.min(6, t)) * R)
      g.lineTo(cx + R, cy)
      g.stroke()
      g.setLineDash([])
    }

    // Unrolled waves: one full turn behind the point.
    const x0 = portrait ? 0 : cx + R * 1.6
    const span = portrait ? size.h - (cy + R * 1.6) - 16 : size.w - x0 - 24
    const along = (u: number) => (portrait ? cy + R * 1.6 + u * span : x0 + u * span)
    const wave = (f: (a: number) => number, col: [number, number, number]) => {
      g.strokeStyle = css(col, 0.9)
      g.lineWidth = 2
      g.beginPath()
      for (let i = 0; i <= 240; i++) {
        const u = i / 240
        const a = theta - u * TAU * 1.5
        const v = f(a)
        const X = portrait ? cx + v * R : along(u)
        const Y = portrait ? along(u) : cy - v * R
        if (i) g.lineTo(X, Y)
        else g.moveTo(X, Y)
      }
      g.stroke()
    }
    wave(Math.sin, inks.cool)
    wave(Math.cos, inks.warm)
    // Connectors from the point to the wave heads.
    g.strokeStyle = css(inks.cool, 0.35)
    g.setLineDash([2, 4])
    g.beginPath()
    if (portrait) {
      g.moveTo(px, py)
      g.lineTo(px, along(0))
    } else {
      g.moveTo(px, py)
      g.lineTo(along(0), py)
    }
    g.stroke()
    g.setLineDash([])
    for (const [v, col] of [
      [s, inks.cool],
      [c, inks.warm],
    ] as const) {
      const X = portrait ? cx + v * R : along(0)
      const Y = portrait ? along(0) : cy - v * R
      g.fillStyle = css(col)
      g.beginPath()
      g.arc(X, Y, 4, 0, TAU)
      g.fill()
    }
    // The point itself.
    const glow = g.createRadialGradient(px, py, 0, px, py, 18)
    glow.addColorStop(0, css(inks.text, snapped ? 0.7 : 0.4))
    glow.addColorStop(1, css(inks.text, 0))
    g.fillStyle = glow
    g.beginPath()
    g.arc(px, py, 18, 0, TAU)
    g.fill()
    g.fillStyle = css(inks.text)
    g.beginPath()
    g.arc(px, py, 5, 0, TAU)
    g.fill()
  })

  const e = exact && exact.k === k && snapped ? exact.e : null
  const turns = Math.floor(theta / TAU)

  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          <Slider name="θ" value={theta} min={-TAU} max={TAU * 2} step={STEP / 4} onChange={(v) => { setPlay(false); setTheta(v) }} playing={play} onPlay={() => setPlay(!play)} format={(v) => fmt(v, 4)} wide />
          <Slider name="speed" value={speed} min={0.1} max={3} step={0.05} onChange={setSpeed} />
          <Chip on={showTan} onClick={() => setShowTan(!showTan)} dot="mid">tan</Chip>
          {[0, 2, 3, 4, 6].map((q) => (
            <Chip key={q} on={snapped && ((k % 24) + 24) % 24 === q} onClick={() => { setPlay(false); setTheta(q * STEP) }}>
              {angleText(q)}
            </Chip>
          ))}
        </>
      }
      stage={<canvas ref={canvas} className="plot" tabIndex={0} aria-label="Unit circle; drag the point around it" />}
      readout={
        <>
          <Line label="θ" swatch="mid">
            <span className="mono">
              {snapped ? angleText(k) : fmt(theta, 6)}
              {turns !== 0 && ` · turn ${turns}`}
            </span>
          </Line>
          <Line label="sin" swatch="cool">
            {e?.sin ? <MathView value={e.sin} /> : <span className="mono">{fmt(Math.sin(theta), 8)}</span>}
            <Evidence kind={e?.sin ? 'exact' : 'numerical'} />
          </Line>
          <Line label="cos" swatch="warm">
            {e?.cos ? <MathView value={e.cos} /> : <span className="mono">{fmt(Math.cos(theta), 8)}</span>}
            <Evidence kind={e?.cos ? 'exact' : 'numerical'} />
          </Line>
          {showTan && (
            <Line label="tan" swatch="mid">
              {e?.tan ? <MathView value={e.tan} /> : <span className="mono">{Math.abs(Math.cos(theta)) < 1e-12 ? 'undefined' : fmt(Math.tan(theta), 8)}</span>}
            </Line>
          )}
        </>
      }
    />
  )
}
