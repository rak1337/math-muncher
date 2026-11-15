// Series: a function rebuilt from pieces. Taylor polynomials grow out of one point,
// Fourier sums out of waves, Riemann sums out of rectangles. Each new piece morphs in.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Curve, EngineErrorShape, FourierSeries, TaylorResult } from '@omd/math-core'
import { channel } from '../lib/engine.ts'
import { css, mix } from '../lib/color.ts'
import { fit, reducedMotion, useDebounced, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { drawGrid, fitView, strokeWorld, usePlane } from '../lib/plane.ts'
import { useGuide } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Field, Line, Problem, Segmented, Sep, Slider, useInks, World } from '../lib/ui.tsx'
import { bounds, fmt, toPx, type View } from '../lib/view.ts'

type Mode = 'taylor' | 'fourier' | 'riemann'
const MODES = [
  ['taylor', 'Taylor'],
  ['fourier', 'Fourier'],
  ['riemann', 'Riemann'],
] as const

const TAYLOR = ['sin(x)', 'exp(x)', 'cos(x)', 'ln(1 + x)', '1/(1 - x)', 'atan(x)', 'sqrt(1 + x)']
const WAVES: { id: string; name: string; expr: string }[] = [
  { id: 'square', name: 'Square', expr: 'sign(x)' },
  { id: 'saw', name: 'Saw', expr: 'x' },
  { id: 'triangle', name: 'Triangle', expr: 'abs(x)' },
  { id: 'parabola', name: 'Parabola', expr: 'x^2' },
  { id: 'pulse', name: 'Pulse', expr: 'sign(cos(x) - 0.7) + 1' },
]
const RULES = [
  ['left', 'Left'],
  ['mid', 'Mid'],
  ['right', 'Right'],
  ['trapezoid', 'Trapezoid'],
] as const
type Rule = (typeof RULES)[number][0]

const PI = Math.PI

/** Polyline through samples ys over [x0, x1], broken where a value is missing. */
function line(ys: number[], x0: number, x1: number): number[][] {
  const out: number[][] = []
  let cur: number[] = []
  const n = ys.length
  for (let i = 0; i < n; i++) {
    const y = ys[i]
    if (y === null || !Number.isFinite(y) || Math.abs(y) > 1e6) {
      if (cur.length > 2) out.push(cur)
      cur = []
      continue
    }
    cur.push(x0 + ((x1 - x0) * i) / (n - 1), y)
  }
  if (cur.length > 2) out.push(cur)
  return out
}

/** Keeps the two ends of an interval distinct; an empty interval has nothing to approximate. */
const apart = (v: number, other: number) => (Math.abs(v - other) < 0.05 ? (v >= 9.95 ? v - 0.1 : v + 0.1) : v)

export default function Series({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<Mode>(() => qstr(query, 'm', 'taylor', ['taylor', 'fourier', 'riemann']))
  const [view, setView] = useState<View>({ cx: 0, cy: 0, scale: 0 })

  // Taylor
  const [texpr, setTexpr] = useState<string>(() => qstr(query, 'f', 'sin(x)'))
  const [at, setAt] = useState(() => qnum(query, 'at', 0, -10, 10))
  const [order, setOrder] = useState(() => Math.round(qnum(query, 'n', 1, 0, 12)))
  // Fourier
  const [wave, setWave] = useState<string>(() => qstr(query, 'w', 'square'))
  const [terms, setTerms] = useState(() => Math.round(qnum(query, 'k', 1, 1, 64)))
  // Riemann
  const [rexpr, setRexpr] = useState<string>(() => qstr(query, 'g', 'sin(x) + 1.2'))
  const [a, setA] = useState(() => qnum(query, 'a', 0, -50, 50))
  const [b, setB] = useState(() => qnum(query, 'b', 5, -50, 50))
  const [n, setN] = useState(() => Math.round(qnum(query, 'r', 4, 1, 400)))
  const [rule, setRule] = useState<Rule>(() => qstr(query, 'rule', 'left', ['left', 'mid', 'right', 'trapezoid']))

  const [play, setPlay] = useState(!reducedMotion())
  const [error, setError] = useState<{ source: string; error: EngineErrorShape } | null>(null)
  const [taylor, setTaylor] = useState<{ r: TaylorResult; from: number; to: number } | null>(null)
  const [fourier, setFourier] = useState<FourierSeries | null>(null)
  const [riemann, setRiemann] = useState<{ pieces: number[]; sum: number; integral: number | null } | null>(null)
  const [curve, setCurve] = useState<Curve | null>(null)
  const morph = useRef({ from: 0, to: 0, t: 1 })
  const prevPieces = useRef<number[] | null>(null)
  const pieceT = useRef(1)

  useGuide('series', mode, mode === 'taylor' ? { order, at } : mode === 'fourier' ? { wave, terms } : { n, rule, sum: riemann?.sum ?? null, integral: riemann?.integral ?? null })
  useShare('series', {
    m: mode,
    f: mode === 'taylor' ? texpr : null,
    at: mode === 'taylor' && at !== 0 ? at : null,
    n: mode === 'taylor' ? order : null,
    w: mode === 'fourier' ? wave : null,
    k: mode === 'fourier' ? terms : null,
    g: mode === 'riemann' ? rexpr : null,
    a: mode === 'riemann' ? a : null,
    b: mode === 'riemann' ? b : null,
    r: mode === 'riemann' ? n : null,
    rule: mode === 'riemann' ? rule : null,
  })

  // Home window for each mode.
  useEffect(() => {
    if (!size.w) return
    if (mode === 'taylor') setView(fitView(size, at - 7, at + 7, -3, 3))
    else if (mode === 'fourier') setView(fitView(size, -3 * PI, 3 * PI, -2, 2.4))
    else setView(fitView(size, Math.min(a, b) - 1.5, Math.max(a, b) + 1.5, -1, 3))
    // Only on mode change and first layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, size.w > 0])

  const dview = useDebounced(view, 90)
  const win = view.scale ? bounds(dview, size) : null

  const sampleCh = useMemo(
    () =>
      channel('sample', (out) => {
        if (out.ok) setCurve(out.result)
      }),
    [],
  )
  const taylorCh = useMemo(
    () =>
      channel('taylor', (out, args) => {
        if (!out.ok) return setError({ source: 'f', error: out.error })
        setError(null)
        setTaylor({ r: out.result, from: args.from!, to: args.to! })
      }),
    [],
  )
  const fourierCh = useMemo(
    () =>
      channel('fourier', (out) => {
        if (!out.ok) return setError({ source: 'w', error: out.error })
        setError(null)
        setFourier(out.result as FourierSeries)
      }),
    [],
  )
  const riemannCh = useMemo(
    () =>
      channel('riemann', (out) => {
        if (!out.ok) return setError({ source: 'g', error: out.error })
        setError(null)
        setRiemann((old) => {
          prevPieces.current = old?.pieces ?? null
          pieceT.current = 0
          return { pieces: out.result.pieces, sum: out.result.sum, integral: out.result.integral?.value ?? null }
        })
      }),
    [],
  )

  const waveExpr = WAVES.find((w) => w.id === wave)?.expr ?? WAVES[0].expr
  const expr = mode === 'taylor' ? texpr : mode === 'fourier' ? waveExpr : rexpr

  // The function itself.
  useEffect(() => {
    if (!win) return
    if (mode === 'fourier') sampleCh({ expr, from: -PI, to: PI, samples: 800 })
    else sampleCh({ expr, from: win.x0, to: win.x1, samples: 900, yRange: [win.y0 - 4 * (win.y1 - win.y0), win.y1 + 4 * (win.y1 - win.y0)] })
  }, [expr, mode, win?.x0, win?.x1]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (mode === 'taylor' && win) taylorCh({ expr: texpr, at, order: 12, from: win.x0, to: win.x1, samples: 500 })
  }, [mode, texpr, at, win?.x0, win?.x1]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (mode === 'fourier' && win) fourierCh({ expr: waveExpr, from: -PI, to: PI, terms: 64, orders: [terms], view: [win.x0, win.x1], samples: 900 })
  }, [mode, waveExpr, terms, win?.x0, win?.x1]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (mode === 'riemann') riemannCh({ expr: rexpr, from: Math.min(a, b), to: Math.max(a, b), n, rule })
  }, [mode, rexpr, a, b, n, rule, riemannCh])

  // Order changes morph between partial sums.
  const lastOrder = useRef(order)
  useEffect(() => {
    morph.current = { from: lastOrder.current, to: order, t: reducedMotion() ? 1 : 0 }
    lastOrder.current = order
    if (order === 12 && mode === 'taylor') discover('series.taylor')
  }, [order, mode])

  useEffect(() => {
    if (mode === 'fourier' && wave === 'square' && terms >= 25) discover('series.gibbs')
  }, [mode, wave, terms])

  useEffect(() => {
    if (mode === 'riemann' && n >= 200 && riemann?.integral !== null && riemann && Math.abs(riemann.sum - riemann.integral!) < 1e-3) discover('series.riemann')
  }, [mode, n, riemann])

  // Play: grow the order, the harmonics or the slice count, then rest and start over.
  const clock = useRef(0)
  useFrame((_, dt) => {
    clock.current += dt
    if (!play) return
    if (mode === 'taylor' && clock.current > 0.9) {
      clock.current = 0
      setOrder((o) => (o >= 12 ? 0 : o + 1))
    } else if (mode === 'fourier' && clock.current > 0.45) {
      clock.current = 0
      setTerms((k) => (k >= 64 ? 1 : k < 12 ? k + 1 : Math.min(64, Math.round(k * 1.25))))
    } else if (mode === 'riemann' && clock.current > 0.6) {
      clock.current = 0
      setN((k) => (k >= 256 ? 1 : k * 2))
    }
  }, play)

  usePlane(canvas, { view, size, setView })

  useFrame((_, dt) => {
    const cv = canvas.current
    if (!cv || !size.w || !view.scale) return
    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    drawGrid(g, view, size, inks)
    g.lineJoin = 'round'
    g.lineCap = 'round'

    if (mode === 'riemann' && riemann) {
      pieceT.current = Math.min(1, pieceT.current + dt * 3.5)
      const e = 1 - (1 - pieceT.current) ** 3
      const P = riemann.pieces
      const old = prevPieces.current
      const m = P.length / 4
      for (let i = 0; i < m; i++) {
        const x0 = P[i * 4], x1 = P[i * 4 + 1]
        let l = P[i * 4 + 2], r = P[i * 4 + 3]
        // Each new rectangle grows from the one it split out of.
        if (old && e < 1) {
          const om = old.length / 4
          const j = Math.min(om - 1, Math.floor(((x0 + x1) / 2 - old[0]) / ((old[old.length - 3] - old[0]) / om)))
          if (j >= 0) {
            l = old[j * 4 + 2] + (l - old[j * 4 + 2]) * e
            r = old[j * 4 + 3] + (r - old[j * 4 + 3]) * e
          }
        }
        const [ax, ay] = toPx(view, size, x0, 0)
        const [bx] = toPx(view, size, x1, 0)
        const [, ly] = toPx(view, size, x0, l)
        const [, ry] = toPx(view, size, x1, r)
        const pos = l + r >= 0
        const col = pos ? inks.cool : inks.warm
        g.fillStyle = css(col, 0.22)
        g.strokeStyle = css(col, m > 120 ? 0.25 : 0.7)
        g.lineWidth = 1
        g.beginPath()
        g.moveTo(ax, ay)
        g.lineTo(ax, ly)
        g.lineTo(bx, ry)
        g.lineTo(bx, ay)
        g.closePath()
        g.fill()
        if (m <= 400) g.stroke()
      }
    }

    // The function.
    if (curve) {
      g.strokeStyle = css(inks.text, mode === 'fourier' ? 0.35 : 0.85)
      g.lineWidth = mode === 'fourier' ? 1.5 : 2.2
      if (mode === 'fourier') {
        const b0 = bounds(view, size)
        for (let k = Math.floor((b0.x0 + PI) / (2 * PI)) - 1; k <= Math.ceil((b0.x1 + PI) / (2 * PI)); k++) {
          const shift = k * 2 * PI
          strokeWorld(g, view, size, curve.segments.map((s) => s.map((v, i) => (i % 2 ? v : v + shift))))
        }
      } else strokeWorld(g, view, size, curve.segments)
    }

    if (mode === 'taylor' && taylor?.r.partials) {
      const P = taylor.r.partials
      const top = Math.min(order, P.length - 1)
      // Earlier orders, fading.
      for (let k = Math.max(0, top - 4); k < top; k++) {
        g.strokeStyle = css(inks.mid, 0.12 + 0.08 * (k - top + 4))
        g.lineWidth = 1.2
        strokeWorld(g, view, size, line(P[k], taylor.from, taylor.to))
      }
      const m = morph.current
      m.t = Math.min(1, m.t + dt * 3)
      const e = 1 - (1 - m.t) ** 3
      const A = P[Math.min(m.from, P.length - 1)], B = P[top]
      const ys = B.map((y, i) => A[i] + (y - A[i]) * e)
      g.strokeStyle = css(inks.cool)
      g.lineWidth = 2.6
      g.shadowColor = css(inks.cool, 0.6)
      g.shadowBlur = 8
      strokeWorld(g, view, size, line(ys, taylor.from, taylor.to))
      g.shadowBlur = 0
      const [px, py] = toPx(view, size, at, taylor.r.coefficients[0]?.value ?? 0)
      g.fillStyle = css(inks.warm)
      g.beginPath()
      g.arc(px, py, 5, 0, PI * 2)
      g.fill()
    }

    if (mode === 'fourier' && fourier?.sums && fourier.view) {
      g.strokeStyle = css(inks.cool)
      g.lineWidth = 2.4
      g.shadowColor = css(inks.cool, 0.6)
      g.shadowBlur = 8
      strokeWorld(g, view, size, line(fourier.sums[0], fourier.view[0], fourier.view[1]))
      g.shadowBlur = 0
      // The spectrum, bottom left: one bar per harmonic in use.
      const amps = fourier.a.map((c, i) => Math.hypot(c, fourier.b[i]))
      const max = Math.max(...amps, 1e-9)
      const W = Math.min(size.w * 0.42, 260), H = 46
      const x0 = 16, y0 = size.h - 16
      const bw = W / amps.length
      for (let i = 0; i < amps.length; i++) {
        const h = (amps[i] / max) * H
        g.fillStyle = css(i < terms ? mix(inks.cool, inks.warm, i / 64) : inks.mid, i < terms ? 0.9 : 0.18)
        g.fillRect(x0 + i * bw, y0 - h, Math.max(1, bw - 1), h)
      }
    }
  })

  const fieldErr = (s: string) => error?.source === s

  const polyTerms = useMemo(() => {
    if (!taylor) return null
    const cs = taylor.r.coefficients.slice(0, order + 1)
    const v = 'x'
    const base = at === 0 ? v : `(${v} ${at > 0 ? '−' : '+'} ${fmt(Math.abs(at), 4)})`
    const parts: string[] = []
    cs.forEach((c, k) => {
      const ex = c.exact ?? fmt(c.value, 5)
      if (c.value === 0) return
      const neg = ex.startsWith('-')
      const mag = neg ? ex.slice(1) : ex
      const coef = k === 0 ? mag : mag === '1' ? '' : mag.includes('/') ? `(${mag})` : mag
      const sup = String(k).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d])
      const powText = k === 0 ? '' : k === 1 ? base : base + sup
      parts.push(`${parts.length ? (neg ? ' − ' : ' + ') : neg ? '−' : ''}${coef}${coef && powText ? '·' : ''}${powText}`)
    })
    return parts.join('') || '0'
  }, [taylor, order, at])

  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          <Segmented value={mode} options={MODES} onChange={(m) => { setMode(m); setError(null) }} label="Series" />
          <Sep />
          {mode === 'taylor' && (
            <>
              <Field label="f(x)" name="f" value={texpr} onChange={setTexpr} invalid={fieldErr('f')} />
              <Slider name="order" value={order} min={0} max={12} step={1} onChange={(v) => { setPlay(false); setOrder(Math.round(v)) }} playing={play} onPlay={() => setPlay(!play)} format={(v) => String(Math.round(v))} />
              <Slider name="about" value={at} min={-4} max={4} step={0.05} onChange={setAt} />
              {TAYLOR.slice(0, 5).map((f) => (
                <Chip key={f} on={texpr === f} onClick={() => setTexpr(f)}>{f}</Chip>
              ))}
            </>
          )}
          {mode === 'fourier' && (
            <>
              {WAVES.map((w) => (
                <Chip key={w.id} on={wave === w.id} onClick={() => setWave(w.id)}>{w.name}</Chip>
              ))}
              <Slider name="harmonics" value={terms} min={1} max={64} step={1} onChange={(v) => { setPlay(false); setTerms(Math.round(v)) }} playing={play} onPlay={() => setPlay(!play)} format={(v) => String(Math.round(v))} wide />
            </>
          )}
          {mode === 'riemann' && (
            <>
              <Field label="f(x)" name="g" value={rexpr} onChange={setRexpr} invalid={fieldErr('g')} />
              <Slider name="n" value={n} min={1} max={400} step={1} onChange={(v) => { setPlay(false); setN(Math.round(v)) }} playing={play} onPlay={() => setPlay(!play)} format={(v) => String(Math.round(v))} />
              <Segmented value={rule} options={RULES} onChange={setRule} label="Rule" />
              <Slider name="a" value={a} min={-10} max={10} step={0.1} onChange={(v) => setA(apart(v, b))} />
              <Slider name="b" value={b} min={-10} max={10} step={0.1} onChange={(v) => setB(apart(v, a))} />
            </>
          )}
        </>
      }
      stage={<canvas ref={canvas} className="plot" tabIndex={0} aria-label="Series plot; drag to pan, scroll to zoom" />}
      readout={
        error ? (
          <Problem source={expr} error={error.error} />
        ) : mode === 'taylor' ? (
          taylor && (
            <>
              <Line label={`T${String(order).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[+d])}`} swatch="cool">
                <span className="mono">{polyTerms}</span>
                <Evidence kind={taylor.r.coefficients.slice(0, order + 1).every((c) => c.exact !== null) ? 'exact' : 'numerical'} />
              </Line>
              <Line label="f" swatch="none">
                <span className="mono">{texpr}</span>
              </Line>
            </>
          )
        ) : mode === 'fourier' ? (
          fourier && (
            <>
              <Line label="harmonics" swatch="cool">
                <span className="mono">{terms}</span>
                <Evidence kind="numerical" />
              </Line>
              <Line label="b₁…b₅" swatch="mid">
                <span className="mono">{fourier.b.slice(0, 5).map((v) => fmt(v, 4)).join('  ')}</span>
              </Line>
              {fourier.a.slice(0, 5).some((v) => Math.abs(v) > 1e-8) && (
                <Line label="a₁…a₅" swatch="warm">
                  <span className="mono">{fourier.a.slice(0, 5).map((v) => fmt(v, 4)).join('  ')}</span>
                </Line>
              )}
            </>
          )
        ) : (
          riemann && (
            <>
              <Line label={`Σ, n = ${n}`} swatch="cool">
                <span className="mono">{fmt(riemann.sum, 10)}</span>
                <Evidence kind="numerical" />
              </Line>
              {riemann.integral !== null && (
                <Line label="∫" swatch="none">
                  <span className="mono">{fmt(riemann.integral, 10)}</span>
                  <span className="muted mono">gap {fmt(Math.abs(riemann.sum - riemann.integral), 3)}</span>
                </Line>
              )}
            </>
          )
        )
      }
    />
  )
}
