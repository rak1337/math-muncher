import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AppearanceMenu, useAppearance } from '@omd/appearance'
import type { EngineErrorShape, Integral, Study } from '@omd/math-core'
import { channel } from './engine-client.ts'
import { MathView } from './Math.tsx'
import { Plot, type Probe } from './Plot.tsx'
import { type Param, range, readHash, writeHash } from './state.ts'
import { bounds, fmt, HOME, type Size, type View } from './view.ts'

export function App() {
  const [appearance, setAppearance] = useAppearance()
  const initial = useMemo(() => readHash(location.hash), [])
  const [source, setSource] = useState(initial.source)
  const [params, setParams] = useState<Record<string, Param>>(initial.params)
  const [area, setArea] = useState<[number, number] | null>(initial.area)
  const [view, setView] = useState<View>(initial.view)
  const [size, setSize] = useState<Size>({ w: 0, h: 0 })
  const [showDerivative, setShowDerivative] = useState(true)
  const [follow, setFollow] = useState(false)
  const [probeX, setProbeX] = useState<number | null>(null)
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

  // Follow pointer: exact-evaluation readout of f and f′ at the pointer.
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
    if (!follow || probeX === null || !study) {
      setProbe(null)
      return
    }
    evalChannel({ expr: study.expr.text, env: { ...env, x: probeX } })
    if (showDerivative) evalD({ expr: study.derivative.text, env: { ...env, x: probeX } })
  }, [follow, probeX, study, env, showDerivative, evalChannel, evalD])

  // Keep the URL shareable.
  useEffect(() => {
    const t = setTimeout(() => history.replaceState(null, '', writeHash({ source, params, area, view })), 250)
    return () => clearTimeout(t)
  }, [source, params, area, view])

  // Play sweeps one parameter back and forth across its range.
  useEffect(() => {
    if (!playing) return
    let frame = 0
    const start = performance.now()
    const from = params[playing]
    if (!from) return setPlaying(null)
    const mid = (from.min + from.max) / 2
    const amp = (from.max - from.min) / 2
    const phase = Math.asin(Math.max(-1, Math.min(1, (from.value - mid) / amp)))
    const tick = (now: number) => {
      const value = mid + amp * Math.sin(phase + ((now - start) / 1000) * 0.6)
      setParams((p) => (p[playing] ? { ...p, [playing]: { ...p[playing], value: Number(value.toFixed(3)) } } : p))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // Restart only when the played parameter changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])

  const names = Object.keys(params)
  const visible = useMemo(() => {
    if (!study || size.w === 0) return null
    const b = bounds(view, size)
    const inView = (p: { x: number; y: number }) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1
    return { roots: study.features.roots.filter(inView).length, extrema: study.features.extrema.filter(inView).length }
  }, [study, view, size])
  const toggleArea = () => {
    if (area) return setArea(null)
    const b = bounds(view, size)
    const w = b.x1 - b.x0
    setArea([Number((b.x0 + w * 0.3).toPrecision(3)), Number((b.x0 + w * 0.6).toPrecision(3))])
  }

  return (
    <div className="app">
      <header className="bar">
        <a className="brand" href="/" aria-label="Dimensions home">
          <img src="/mark.svg" alt="" width="26" height="26" />
          <span>Dimensions</span>
        </a>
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
            aria-describedby="problem"
            maxLength={2000}
          />
        </label>
        <AppearanceMenu value={appearance} onChange={setAppearance} />
      </header>

      <div className="tools" role="toolbar" aria-label="Plot controls">
        <Toggle on={showDerivative} onClick={() => setShowDerivative(!showDerivative)} swatch="warm">
          f′
        </Toggle>
        <Toggle on={!!area} onClick={toggleArea} swatch="mid">
          Area
        </Toggle>
        <Toggle on={follow} onClick={() => setFollow(!follow)}>
          Follow pointer
        </Toggle>
        <button className="chip" onClick={() => setView(HOME)} disabled={view === HOME}>
          Reset view
        </button>
        {names.length > 0 && <span className="sep" aria-hidden />}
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
      </div>

      <main className="stage" ref={stage}>
        <Plot
          view={view}
          onView={setView}
          size={size}
          study={study}
          showDerivative={showDerivative}
          area={area}
          onArea={setArea}
          follow={follow}
          probe={probe}
          onProbe={setProbeX}
          palette={appearance.palette}
        />
        <div className="readout" aria-live="polite">
          {error && error.source === source ? (
            <Problem source={source} error={error.error} />
          ) : (
            study && (
              <>
                <Line label="f" swatch="cool">
                  <MathView value={study.expr} />
                  <Evidence kind="exact" />
                </Line>
                {showDerivative && (
                  <Line label="f′" swatch="warm">
                    <MathView value={study.derivative} />
                    <Evidence kind="exact" />
                    {study.derivativeNote && <small className="note">{study.derivativeNote}</small>}
                  </Line>
                )}
                {area && study.integral && <AreaLine integral={study.integral} area={area} onArea={setArea} />}
                {visible && (visible.roots > 0 || visible.extrema > 0) && (
                  <Line label="∘" swatch="cool">
                    <span>
                      {count(visible.roots, 'root')} · {count(visible.extrema, 'turning point')} in view
                    </span>
                    <Evidence kind="sampled" />
                  </Line>
                )}
                {follow && probe && (
                  <Line label="x" swatch="none">
                    <span className="mono">
                      {fmt(probe.x)} → f = {probe.y === null ? 'undefined' : fmt(probe.y)}
                      {showDerivative && probe.dy !== null && `, f′ = ${fmt(probe.dy)}`}
                    </span>
                    <Evidence kind="numerical" />
                  </Line>
                )}
              </>
            )
          )}
        </div>
      </main>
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

function Problem({ source, error }: { source: string; error: EngineErrorShape }) {
  const chars = [...source]
  const [a, b] = error.span ?? [chars.length, chars.length]
  return (
    <div className="problem" id="problem" role="alert">
      {error.span && (
        <code>
          {chars.slice(0, a).join('')}
          <mark>{chars.slice(a, Math.max(b, a + 1)).join('') || ' '}</mark>
          {chars.slice(Math.max(b, a + 1)).join('')}
        </code>
      )}
      <span>{error.message}</span>
    </div>
  )
}

function Line({ label, swatch, children }: { label: string; swatch: 'cool' | 'warm' | 'mid' | 'none'; children: React.ReactNode }) {
  return (
    <div className="line">
      <span className={`key key-${swatch}`}>{label}</span>
      {children}
    </div>
  )
}

const EVIDENCE = { exact: 'exact', numerical: 'numerical', sampled: 'sampled' } as const
function Evidence({ kind, title }: { kind: keyof typeof EVIDENCE; title?: string }) {
  return (
    <span className={`evidence ev-${kind}`} title={title}>
      {EVIDENCE[kind]}
    </span>
  )
}

function Toggle({ on, onClick, swatch, children }: { on: boolean; onClick: () => void; swatch?: 'warm' | 'mid'; children: React.ReactNode }) {
  return (
    <button className="chip" aria-pressed={on} onClick={onClick}>
      {swatch && <span className={`dot dot-${swatch}`} aria-hidden />}
      {children}
    </button>
  )
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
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
