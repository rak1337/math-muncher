import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { EngineErrorShape, Integral, Study } from '@omd/math-core'
import { channel } from '../lib/engine.ts'
import { discover } from '../lib/journal.ts'
import { useGuide, useLast } from '../lib/guide.ts'
import { Chip, Evidence, Line, Problem, Reading, Sep, Tools, useInks } from '../lib/ui.tsx'
import { MathView } from '../lib/Math.tsx'
import { Plot, type Probe } from '../lib/Plot.tsx'
import { type Param, range, readHash, writeHash } from '../lib/state.ts'
import { bounds, fmt, HOME, type Size, toPx, type View } from '../lib/view.ts'
import { clock } from '../lib/clock.ts'

const PRESETS: [string, Record<string, number>][] = [
  ['a sin(x) + x^2/6', { a: 2 }],
  ['sin(a*x) / x', { a: 3 }],
  ['x^3 - a*x', { a: 3 }],
  ['exp(-x^2/a) * cos(4*x)', { a: 4 }],
  ['sin(x) + sin(a*x)/a', { a: 3 }],
  ['tan(x / a)', { a: 1 }],
  ['abs(x) - a', { a: 2 }],
  ['sqrt(a - x^2)', { a: 9 }],
  ['log(abs(x)) * a', { a: 1 }],
  ['floor(x) + a*sin(x*pi)', { a: 0.3 }],
  ['x * sin(1/x) * a', { a: 1 }],
  ['1 / (1 + exp(-a*x))', { a: 2 }],
]

export default function Curves({ query }: { query: URLSearchParams }) {
  const initial = useMemo(() => readHash(query.toString()), [query])
  const [preset, setPreset] = useState(0)
  const inks = useInks()
  const [source, setSource] = useState(initial.source)
  const [params, setParams] = useState<Record<string, Param>>(initial.params)
  const [area, setArea] = useState<[number, number] | null>(initial.area)
  const [view, setView] = useState<View>(initial.view)
  const [size, setSize] = useState<Size>({ w: 0, h: 0 })
  const [showDerivative, setShowDerivative] = useState(true)
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null)
  const [probe, setProbe] = useState<Probe | null>(null)
  const [study, setStudy] = useState<Study | null>(null)
  const [error, setError] = useState<{ source: string; error: EngineErrorShape } | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const stage = useRef<HTMLDivElement>(null)

  // Fit the plot to its container.
  useLayoutEffect(() => {
    const el = stage.current!
    const ro = new ResizeObserver(([entry]) => {
      const r = entry.contentRect
      setSize({ w: Math.floor(r.width), h: Math.floor(r.height) })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Parse first to learn the parameters, so every parameter has a slider before plotting.
  const [parsed, setParsed] = useState<string | null>(null)
  const parseChannel = useMemo(
    () =>
      channel('parse', (out, args) => {
        if (!out.ok) {
          setError({ source: args.expr, error: out.error })
          setStudy(null)
          return
        }
        setParams((prev) => {
          const names = out.result.variables.filter((v) => v !== 'x')
          const next: Record<string, Param> = {}
          for (const name of names) next[name] = prev[name] ?? range(1)
          const same = names.length === Object.keys(prev).length && names.every((k) => prev[k] === next[k])
          return same ? prev : next
        })
        setParsed(args.expr)
      }),
    [],
  )
  useEffect(() => {
    if (!source.trim()) {
      setStudy(null)
      setError(null)
      return
    }
    const t = setTimeout(() => parseChannel({ expr: source }), 90)
    return () => clearTimeout(t)
  }, [source, parseChannel])

  const studyChannel = useMemo(
    () =>
      channel('study', (out, args) => {
        if (out.ok) {
          setStudy(out.result)
          setError(null)
        } else {
          setError({ source: args.expr, error: out.error })
        }
      }),
    [],
  )

  const env = useMemo(() => Object.fromEntries(Object.entries(params).map(([k, p]) => [k, p.value])), [params])

  // Ask for a study whenever the function, parameters, bounds or visible window change.
  // The sampled window is three screens wide so a pan reveals curve that already exists.
  const sampled = useRef<{ x0: number; x1: number; scale: number } | null>(null)
  const requestStudy = useCallback(
    (force: boolean) => {
      if (size.w === 0 || parsed !== source) return
      const b = bounds(view, size)
      const s = sampled.current
      const inside = s && b.x0 >= s.x0 && b.x1 <= s.x1 && Math.abs(Math.log(view.scale / s.scale)) < 0.2
      if (!force && inside) return
      const w = b.x1 - b.x0
      const h = b.y1 - b.y0
      sampled.current = { x0: b.x0 - w, x1: b.x1 + w, scale: view.scale }
      studyChannel({
        expr: source,
        env,
        from: b.x0 - w,
        to: b.x1 + w,
        yRange: [b.y0 - h, b.y1 + h],
        samples: Math.min(2400, Math.max(300, Math.round(size.w * 1.5))),
        budget: 40000,
        ...(area ? { area } : {}),
      })
    },
    [size, source, parsed, view, env, area, studyChannel],
  )
  const contentKey = `${parsed === source ? source : ''}|${JSON.stringify(env)}|${area}|${size.w}x${size.h}`
  const lastKey = useRef('')
  useEffect(() => {
    const force = lastKey.current !== contentKey
    lastKey.current = contentKey
    const t = setTimeout(() => requestStudy(force), force ? 0 : 60)
    return () => clearTimeout(t)
  }, [contentKey, requestStudy])

  // Pointing near a root or turning point reads that feature; anywhere else reads f and f′ at x.
  const target = useMemo(() => {
    if (!point || !study || size.w === 0) return null
    const [mx, my] = toPx(view, size, point.x, point.y)
    let best: { x: number; y: number; name: string } | null = null
    let reach = 18
    const consider = (f: { x: number; y: number }, name: string) => {
      const [sx, sy] = toPx(view, size, f.x, f.y)
      const d = Math.hypot(sx - mx, sy - my)
      if (d < reach) {
        reach = d
        best = { x: f.x, y: f.y, name }
      }
    }
    for (const r of study.features.roots) consider(r, 'Root')
    for (const m of study.features.extrema) consider(m, m.kind === 'minimum' ? 'Minimum' : 'Maximum')
    return best as { x: number; y: number; name: string } | null
  }, [point, study, view, size])
  const touched = useLast(target ? { kind: 'feature', v: { ...target } } : probe ? { kind: 'probe', v: { ...probe } } : null, source)
  useGuide('curves', '_', { source }, touched)
  const probeX = target ? null : (point?.x ?? null)

  const evalChannel = useMemo(
    () =>
      channel('evaluate', (out, args) => {
        const x = args.env?.x ?? 0
        setProbe((p) => (out.ok ? { x, y: out.result.value, dy: p?.x === x ? p.dy : null } : { x, y: null, dy: null }))
      }),
    [],
  )
  const evalD = useMemo(
    () =>
      channel('evaluate', (out, args) => {
        const x = args.env?.x ?? 0
        setProbe((p) => ({ x, y: p?.x === x ? p.y : null, dy: out.ok ? out.result.value : null }))
      }),
    [],
  )
  useEffect(() => {
    if (probeX === null || !study) {
      setProbe(null)
      return
    }
    evalChannel({ expr: study.expr.text, env: { ...env, x: probeX } })
    if (showDerivative) evalD({ expr: study.derivative.text, env: { ...env, x: probeX } })
  }, [probeX, study, env, showDerivative, evalChannel, evalD])

  // Keep the URL shareable.
  useEffect(() => {
    const t = setTimeout(() => history.replaceState(null, '', `#/curves?${writeHash({ source, params, area, view }).slice(1)}`), 250)
    return () => clearTimeout(t)
  }, [source, params, area, view])

  // Play sweeps one parameter back and forth across its range.
  useEffect(() => {
    if (!playing) return
    discover('curves.play')
    let frame = 0
    const start = clock()
    const from = params[playing]
    if (!from) return setPlaying(null)
    const mid = (from.min + from.max) / 2
    const amp = (from.max - from.min) / 2
    const phase = Math.asin(Math.max(-1, Math.min(1, (from.value - mid) / amp)))
    const tick = () => {
      const value = mid + amp * Math.sin(phase + ((clock() - start) / 1000) * 0.6)
      setParams((p) => (p[playing] ? { ...p, [playing]: { ...p[playing], value: Number(value.toFixed(3)) } } : p))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // Restart only when the played parameter changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])

  const names = Object.keys(params)
  const toggleArea = () => {
    if (area) return setArea(null)
    const b = bounds(view, size)
    const w = b.x1 - b.x0
    setArea([Number((b.x0 + w * 0.3).toPrecision(3)), Number((b.x0 + w * 0.6).toPrecision(3))])
  }

  const surprise = () => {
    const n = (preset + 1) % PRESETS.length
    const [f, p] = PRESETS[n]
    setPlaying(null)
    setPreset(n)
    setSource(f)
    setParams(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, range(v)])))
    setArea(null)
    setView(HOME)
  }
  useEffect(() => {
    if (area && study?.integral && !('error' in study.integral)) discover('curves.area')
  }, [area, study])

  return (
    <div className="world">
      <Tools>
        <label className="field">
          <span className="fx">f(x) =</span>
          <input
            value={source}
            onChange={(e) => setSource(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            aria-label="Function of x"
            aria-invalid={!!error && error.source === source}
            maxLength={2000}
          />
        </label>
        <Chip onClick={surprise} label="Another function">
          ⟳
        </Chip>
        <Sep />
        <Chip on={showDerivative} onClick={() => setShowDerivative(!showDerivative)} dot="warm">
          f′
        </Chip>
        <Chip on={!!area} onClick={toggleArea} dot="mid">
          Area
        </Chip>
        <Chip onClick={() => setView(HOME)} disabled={view === HOME}>
          Reset
        </Chip>
        {names.length > 0 && <Sep />}
        {names.map((name) => {
          const p = params[name]
          return (
            <div className="param" key={name}>
              <label htmlFor={`p-${name}`}>{name}</label>
              <input
                id={`p-${name}`}
                type="range"
                min={p.min}
                max={p.max}
                step={(p.max - p.min) / 1000}
                value={p.value}
                onChange={(e) => {
                  if (playing === name) setPlaying(null)
                  setParams({ ...params, [name]: { ...p, value: Number(e.target.value) } })
                }}
              />
              <output htmlFor={`p-${name}`}>{fmt(p.value, 3)}</output>
              <button
                className="play"
                onClick={() => setPlaying(playing === name ? null : name)}
                aria-label={`${playing === name ? 'Pause' : 'Play'} ${name}`}
                aria-pressed={playing === name}
              >
                {playing === name ? <PauseIcon /> : <PlayIcon />}
              </button>
            </div>
          )
        })}
      </Tools>

      <div className="stage" ref={stage}>
        <Plot
          view={view}
          onView={setView}
          size={size}
          study={study}
          showDerivative={showDerivative}
          area={area}
          onArea={setArea}
          probe={probe}
          target={target}
          onPoint={setPoint}
          palette={inks}
        />
        {target ? (
          <Reading at={toPx(view, size, target.x, target.y)} size={size}>
            <span className="name">{target.name}</span>
            <Line label="x" swatch="none"><span className="mono">{fmt(target.x)}</span></Line>
            {target.name !== 'Root' && <Line label="f" swatch="cool"><span className="mono">{fmt(target.y)}</span></Line>}
            <Evidence kind="sampled" />
          </Reading>
        ) : (
          point &&
          probe && (
            <Reading at={toPx(view, size, point.x, point.y)} size={size}>
              <Line label="x" swatch="none"><span className="mono">{fmt(probe.x)}</span></Line>
              <Line label="f" swatch="cool"><span className="mono">{probe.y === null ? 'undefined' : fmt(probe.y)}</span></Line>
              {showDerivative && probe.dy !== null && <Line label="f′" swatch="warm"><span className="mono">{fmt(probe.dy)}</span></Line>}
              <Evidence kind="numerical" />
            </Reading>
          )
        )}
        <div className="readout" aria-live="polite">
          {error && error.source === source ? (
            <Problem source={source} error={error.error} />
          ) : (
            study && (
              <>
                {showDerivative && (
                  <Line label="f′" swatch="warm">
                    <MathView value={study.derivative} />
                    <Evidence kind="exact" />
                    {study.derivativeNote && <small className="note">{study.derivativeNote}</small>}
                  </Line>
                )}
                {area && study.integral && <AreaLine integral={study.integral} area={area} onArea={setArea} />}
              </>
            )
          )}
        </div>
      </div>
    </div>
  )
}

function AreaLine({
  integral,
  area,
  onArea,
}: {
  integral: Integral | { error: EngineErrorShape }
  area: [number, number]
  onArea: (a: [number, number]) => void
}) {
  const bound = (i: 0 | 1) => (
    <input
      className="bound"
      type="number"
      step="any"
      aria-label={i === 0 ? 'Lower bound a' : 'Upper bound b'}
      value={Number(area[i].toPrecision(6))}
      onChange={(e) => {
        const v = Number(e.target.value)
        if (e.target.value !== '' && Number.isFinite(v)) {
          const next: [number, number] = [...area]
          next[i] = v
          onArea(next)
        }
      }}
    />
  )
  return (
    <Line label="∫" swatch="mid">
      <span className="area">
        from {bound(0)} to {bound(1)}
        {'error' in integral ? (
          <span className="bad"> {integral.error.message}</span>
        ) : (
          <>
            {' '}≈ <strong className="mono">{fmt(integral.value, 10)}</strong>
            {!integral.converged && <span className="bad"> not converged</span>}
          </>
        )}
      </span>
      {!('error' in integral) && <Evidence kind="numerical" title={`Error estimate ${fmt(integral.errorEstimate, 2)}, ${integral.evaluations} evaluations`} />}
    </Line>
  )
}

const PlayIcon = () => (
  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden>
    <path d="M4 2.5v11l9-5.5z" fill="currentColor" />
  </svg>
)
const PauseIcon = () => (
  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden>
    <path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor" />
  </svg>
)
