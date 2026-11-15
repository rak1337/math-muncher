// A 2 × 2 matrix as a motion of the plane. Drag the tips of î and ĵ; the grid, the unit
// square and the unit circle follow. The engine answers exactly: determinant, trace,
// inverse, characteristic polynomial, and the eigenvalues numerically.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EngineErrorShape, MatrixFacts } from '@omd/math-core'
import { channel } from '../lib/engine.ts'
import { css } from '../lib/color.ts'
import { fit, reducedMotion, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { drawGrid, fitView, usePlane } from '../lib/plane.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, useShare } from '../lib/route.ts'
import { Chip, Evidence, Line, Problem, Sep, useInks, World } from '../lib/ui.tsx'
import { fmt, toPx, type View } from '../lib/view.ts'
import { clock } from '../lib/clock.ts'

type M = [number, number, number, number] // a b / c d, columns î = (a, c), ĵ = (b, d)

const PRESETS: [string, M][] = [
  ['Identity', [1, 0, 0, 1]],
  ['Rotate', [0, -1, 1, 0]],
  ['Shear', [1, 1, 0, 1]],
  ['Stretch', [2, 0, 0, 0.5]],
  ['Reflect', [1, 0, 0, -1]],
  ['Project', [1, 0.5, 0, 0]],
  ['Spiral', [0.75, -0.75, 0.75, 0.75]],
  ['Fibonacci', [1, 1, 1, 0]],
]

const snap = (v: number) => Math.round(v * 4) / 4
const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2)

export default function Matrices({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [m, setM] = useState<M>(() => [qnum(query, 'a', 1, -9, 9), qnum(query, 'b', 1, -9, 9), qnum(query, 'c', 0, -9, 9), qnum(query, 'd', 1, -9, 9)])
  const [view, setView] = useState<View>({ cx: 0, cy: 0, scale: 0 })
  const [facts, setFacts] = useState<MatrixFacts | null>(null)
  const [error, setError] = useState<EngineErrorShape | null>(null)
  const [power, setPower] = useState(false)
  const [morph, setMorph] = useState(true)
  // Animation from the identity (or the previous matrix) to the current one.
  const anim = useRef<{ from: M; to: M; t0: number }>({ from: [1, 0, 0, 1], to: m, t0: clock() })
  const shown = useRef<M>([1, 0, 0, 1])
  const iter = useRef<{ pts: [number, number][]; t0: number } | null>(null)

  useShare('matrices', { a: m[0], b: m[1], c: m[2], d: m[3] })
  useGuide('matrices', '_', { a: m[0], b: m[1], c: m[2], d: m[3] })

  useEffect(() => {
    if (size.w && view.scale === 0) setView(fitView(size, -3.2, 3.2, -3.2, 3.2, 0.04))
  }, [size, view.scale])

  const ch = useMemo(
    () =>
      channel('matrix', (out) => {
        if (!out.ok) return setError(out.error)
        setError(null)
        setFacts(out.result)
        const det = out.result.det.value
        if (det < 0) discover('matrices.flip')
        if (det === 0) discover('matrices.collapse')
        if (out.result.eigen.some((e) => Math.abs(e.im) > 1e-12)) discover('matrices.complex')
      }),
    [],
  )
  useEffect(() => {
    ch({ entries: [[m[0], m[1]], [m[2], m[3]]] })
  }, [m, ch])

  const set = (next: M, animate: boolean) => {
    anim.current = animate && !reducedMotion() ? { from: shown.current.slice() as M, to: next, t0: clock() } : { from: next, to: next, t0: 0 }
    setM(next)
  }

  usePlane(canvas, {
    view,
    size,
    setView,
    grab: (wx, wy) => {
      const tips: [number, number][] = [
        [m[0], m[2]],
        [m[1], m[3]],
      ]
      const hit = tips.findIndex(([x, y]) => Math.hypot(x - wx, y - wy) < 22 * view.scale)
      if (hit < 0) return null
      return (x, y) => {
        const sx = snap(x)
        const sy = snap(y)
        setM((cur) => {
          const next: M = hit === 0 ? [sx, cur[1], sy, cur[3]] : [cur[0], sx, cur[2], sy]
          anim.current = { from: next, to: next, t0: 0 }
          return next
        })
      }
    },
    tap: (wx, wy) => {
      if (!power) return
      // Follow a point under repeated application.
      const pts: [number, number][] = [[wx, wy]]
      for (let i = 0; i < 40; i++) {
        const [x, y] = pts[pts.length - 1]
        const nx = m[0] * x + m[1] * y
        const ny = m[2] * x + m[3] * y
        if (!Number.isFinite(nx) || Math.hypot(nx, ny) > 1e6) break
        pts.push([nx, ny])
      }
      iter.current = { pts, t0: clock() }
    },
  })

  useFrame(() => {
    const cv = canvas.current
    if (!cv || !size.w || !view.scale) return
    const a = anim.current
    const u = a.t0 ? Math.min(1, (clock() - a.t0) / 900) : 1
    const k = ease(u)
    const cur: M = morph ? (a.from.map((v, i) => v + (a.to[i] - v) * k) as M) : m
    shown.current = cur
    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    drawGrid(g, view, size, inks, true, 0.6)
    const P = (x: number, y: number) => toPx(view, size, x, y)
    const T = (x: number, y: number): [number, number] => [cur[0] * x + cur[1] * y, cur[2] * x + cur[3] * y]
    // Transformed grid lines.
    const L = 8
    g.lineWidth = 1
    for (let i = -L; i <= L; i++) {
      for (const dir of [0, 1]) {
        g.strokeStyle = css(dir ? inks.warm : inks.cool, i === 0 ? 0.6 : 0.18)
        g.beginPath()
        const [x0, y0] = dir ? T(i, -L) : T(-L, i)
        const [x1, y1] = dir ? T(i, L) : T(L, i)
        g.moveTo(...P(x0, y0))
        g.lineTo(...P(x1, y1))
        g.stroke()
      }
    }
    // Unit square → parallelogram, shaded by determinant sign.
    const det = cur[0] * cur[3] - cur[1] * cur[2]
    g.fillStyle = css(det < 0 ? inks.warm : inks.cool, 0.22)
    g.beginPath()
    g.moveTo(...P(0, 0))
    g.lineTo(...P(...T(1, 0)))
    g.lineTo(...P(...T(1, 1)))
    g.lineTo(...P(...T(0, 1)))
    g.closePath()
    g.fill()
    // Unit circle → ellipse.
    g.strokeStyle = css(inks.mid, 0.9)
    g.setLineDash([4, 4])
    g.beginPath()
    for (let i = 0; i <= 96; i++) {
      const th = (i / 96) * Math.PI * 2
      const [x, y] = P(...T(Math.cos(th), Math.sin(th)))
      if (i) g.lineTo(x, y)
      else g.moveTo(x, y)
    }
    g.stroke()
    g.setLineDash([])
    // Eigenvector lines (real eigenvalues only).
    if (facts && u === 1)
      for (const e of facts.eigen) {
        if (Math.abs(e.im) > 1e-12 || !e.vectors) continue
        for (const v of e.vectors) {
          const n = Math.hypot(v[0], v[1]) || 1
          const [dx, dy] = [v[0] / n, v[1] / n]
          g.strokeStyle = css(inks.text, 0.55)
          g.lineWidth = 1.5
          g.beginPath()
          g.moveTo(...P(-dx * 20, -dy * 20))
          g.lineTo(...P(dx * 20, dy * 20))
          g.stroke()
          g.fillStyle = css(inks.text, 0.8)
          g.font = '15px ui-sans-serif, system-ui, sans-serif'
          const [lx, ly] = P(dx * e.re * 1.0 + dx * 0.3, dy * e.re + dy * 0.3)
          g.fillText(`λ = ${fmt(e.re, 4)}`, lx + 6, ly - 6)
        }
      }
    // Basis arrows.
    const arrow = (x: number, y: number, c = inks.cool, label: string) => {
      const [ox, oy] = P(0, 0)
      const [tx, ty] = P(x, y)
      g.strokeStyle = css(c)
      g.fillStyle = css(c)
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(ox, oy)
      g.lineTo(tx, ty)
      g.stroke()
      const ang = Math.atan2(ty - oy, tx - ox)
      g.beginPath()
      g.moveTo(tx, ty)
      g.lineTo(tx - 11 * Math.cos(ang - 0.4), ty - 11 * Math.sin(ang - 0.4))
      g.lineTo(tx - 11 * Math.cos(ang + 0.4), ty - 11 * Math.sin(ang + 0.4))
      g.closePath()
      g.fill()
      g.beginPath()
      g.arc(tx, ty, 9, 0, Math.PI * 2)
      g.strokeStyle = css(c, 0.4)
      g.lineWidth = 1
      g.stroke()
      g.font = '16px ui-sans-serif, system-ui, sans-serif'
      g.fillText(label, tx + 10, ty + 16)
    }
    arrow(cur[0], cur[2], inks.cool, 'î')
    arrow(cur[1], cur[3], inks.warm, 'ĵ')
    // Iterated point.
    const it = iter.current
    if (it) {
      const shownN = Math.min(it.pts.length, 1 + Math.floor((clock() - it.t0) / 160))
      g.strokeStyle = css(inks.text, 0.5)
      g.lineWidth = 1
      g.beginPath()
      for (let i = 0; i < shownN; i++) {
        const [x, y] = P(...it.pts[i])
        if (i) g.lineTo(x, y)
        else g.moveTo(x, y)
      }
      g.stroke()
      for (let i = 0; i < shownN; i++) {
        const [x, y] = P(...it.pts[i])
        g.fillStyle = css(inks.text, 0.3 + (0.7 * i) / it.pts.length)
        g.beginPath()
        g.arc(x, y, 3, 0, Math.PI * 2)
        g.fill()
      }
    }
  })

  const det = facts?.det
  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          {PRESETS.map(([name, p]) => (
            <Chip key={name} on={p.every((v, i) => v === m[i])} onClick={() => set(p, true)}>
              {name}
            </Chip>
          ))}
          <Sep />
          <Chip onClick={() => (anim.current = { from: [1, 0, 0, 1], to: m, t0: clock() })} label="Replay the motion from the identity">
            Replay
          </Chip>
          <Chip on={morph} onClick={() => setMorph(!morph)}>Morph</Chip>
          <Chip on={power} onClick={() => { setPower(!power); iter.current = null }} dot="mid">Iterate</Chip>
        </>
      }
      stage={<canvas ref={canvas} className="plot" tabIndex={0} aria-label="The plane under the matrix; drag the tips of î and ĵ" />}
      readout={
        error ? (
          <Problem error={error} />
        ) : (
          facts && (
            <>
              <Line label="A" swatch="cool">
                <span className="mono matrix">
                  [{fmt(m[0], 4)} {fmt(m[1], 4)}; {fmt(m[2], 4)} {fmt(m[3], 4)}]
                </span>
              </Line>
              <Line label="det" swatch={det && det.value < 0 ? 'warm' : 'cool'}>
                <span className="mono">
                  {det?.text} · tr {facts.trace.text} · rank {facts.rank}
                </span>
                <Evidence kind="exact" />
              </Line>
              <Line label="λ" swatch="mid">
                <span className="mono">
                  {facts.eigen.map((e) => (Math.abs(e.im) > 1e-12 ? `${fmt(e.re, 4)} ${e.im < 0 ? '−' : '+'} ${fmt(Math.abs(e.im), 4)}i` : fmt(e.re, 5))).join(', ')}
                </span>
                <Evidence kind="numerical" />
              </Line>
              {facts.inverse && (
                <Line label="A⁻¹">
                  <span className="mono">
                    [{facts.inverse[0].map((v) => v.text).join(' ')}; {facts.inverse[1].map((v) => v.text).join(' ')}]
                  </span>
                </Line>
              )}
            </>
          )
        )
      }
    />
  )
}
