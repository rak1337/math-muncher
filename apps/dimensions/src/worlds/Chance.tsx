// Chance: a Galton board whose balls follow the engine's seeded paths, random walkers, and
// the central limit theorem building a bell one mean at a time.
import { useEffect, useRef, useState } from 'react'
import type { ChanceResult, EngineErrorShape } from '@omd/math-core'
import { ask } from '../engine-client.ts'
import { along, css } from '../lib/color.ts'
import { fit, reducedMotion, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Line, Problem, Segmented, Sep, Slider, useInks, World } from '../lib/ui.tsx'
import { fmt } from '../view.ts'

type Mode = 'galton' | 'walk' | 'clt'
const MODES = [
  ['galton', 'Galton'],
  ['walk', 'Walks'],
  ['clt', 'Bell'],
] as const
type Dist = 'uniform' | 'exponential' | 'dice' | 'coin'
const DISTS = [
  ['uniform', 'Uniform'],
  ['exponential', 'Exponential'],
  ['dice', 'Dice'],
  ['coin', 'Coin'],
] as const

export default function Chance({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<Mode>(() => qstr(query, 'm', 'galton', ['galton', 'walk', 'clt']))
  const [rows, setRows] = useState(() => Math.round(qnum(query, 'rows', 12, 2, 40)))
  const [balls, setBalls] = useState(() => Math.round(qnum(query, 'balls', 800, 10, 5000)))
  const [p, setP] = useState(() => qnum(query, 'p', 0.5, 0.01, 0.99))
  const [walkers, setWalkers] = useState(8)
  const [steps, setSteps] = useState(4000)
  const [dist, setDist] = useState<Dist>(() => qstr(query, 'dist', 'exponential', ['uniform', 'exponential', 'dice', 'coin']))
  const [n, setN] = useState(() => Math.round(qnum(query, 'n', 4, 1, 100)))
  const [seed, setSeed] = useState(() => Math.round(qnum(query, 'seed', 1, 0, 1e9)))
  const [result, setResult] = useState<ChanceResult | null>(null)
  const [error, setError] = useState<EngineErrorShape | null>(null)
  const born = useRef(0)
  const fast = useRef(reducedMotion())

  useShare('chance', { m: mode, rows: mode === 'galton' ? rows : null, balls: mode === 'galton' ? balls : null, p: mode === 'galton' && p !== 0.5 ? p : null, dist: mode === 'clt' ? dist : null, n: mode === 'clt' ? n : null, seed })

  useEffect(() => {
    let live = true
    const req =
      mode === 'galton'
        ? { experiment: 'galton' as const, rows, balls, p, seed }
        : mode === 'walk'
          ? { experiment: 'walk' as const, dims: 2 as const, steps, walkers, seed }
          : { experiment: 'clt' as const, dist, n, trials: Math.min(20000, Math.floor(1e6 / n)), bins: 60, seed }
    const t = setTimeout(() => {
      void ask('chance', req).then((out) => {
        if (!live) return
        if (!out.ok) return setError(out.error)
        setError(null)
        setResult(out.result)
        born.current = performance.now() / 1000
      })
    }, 120)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [mode, rows, balls, p, walkers, steps, dist, n, seed])

  const [shownCount, setShownCount] = useState(0)
  const lastCount = useRef(-1)

  useFrame(() => {
    const cv = canvas.current
    if (!cv || !size.w || !result) return
    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    const age = performance.now() / 1000 - born.current
    let count = 0
    if (mode === 'galton' && result.paths && result.bins) count = drawGalton(g, age)
    else if (mode === 'walk' && result.walks) count = drawWalks(g, age)
    else if (mode === 'clt' && result.histogram) count = drawBell(g, age)
    if (count !== lastCount.current) {
      lastCount.current = count
      setShownCount(count)
    }
  })

  useEffect(() => {
    if (mode === 'galton' && result?.paths && shownCount >= 2000) discover('chance.galton')
    if (mode === 'clt' && result?.histogram && shownCount >= (result.means?.length ?? 0) && n >= 30) discover('chance.clt')
  }, [shownCount, mode, result, n])

  function drawGalton(g: CanvasRenderingContext2D, age: number) {
    const paths = result!.paths!
    const R = result!.bins!.length - 1
    const top = 40
    const boardH = size.h * 0.52
    const binTop = top + boardH + 20
    const dx = Math.min((size.w * 0.9) / (R + 1), boardH / R)
    const dy = boardH / R
    const cx = size.w / 2
    // Pegs.
    g.fillStyle = css(inks.mid, 0.5)
    for (let r = 0; r < R; r++)
      for (let k = 0; k <= r; k++) {
        g.beginPath()
        g.arc(cx + (k - r / 2) * dx, top + r * dy + dy * 0.5, Math.max(1.2, dx * 0.08), 0, Math.PI * 2)
        g.fill()
      }
    const rate = fast.current ? 1e9 : Math.max(30, paths.length / 6) // balls per second
    const fall = fast.current ? 0 : 0.06 * R + 0.5 // seconds to fall through
    const released = Math.min(paths.length, Math.floor(age * rate))
    const counts = new Array(R + 1).fill(0)
    let landed = 0
    for (let i = 0; i < released; i++) {
      const tb = age - i / rate
      const path = paths[i]
      const u = fall ? Math.min(1, tb / fall) : 1
      let bin = 0
      for (let r = 0; r < R; r++) if (path & (1 << r)) bin++
      if (u >= 1) {
        counts[bin]++
        landed++
        continue
      }
      // Position along the path: row index and fractional progress.
      const f = u * R
      const r = Math.floor(f)
      let k = 0
      for (let q = 0; q < r; q++) if (path & (1 << q)) k++
      const right = path & (1 << r) ? 1 : 0
      const s = f - r
      const x0 = cx + (k - r / 2) * dx
      const x1 = cx + (k + right - (r + 1) / 2) * dx
      const x = x0 + (x1 - x0) * s
      const y = top + r * dy + s * dy - Math.sin(s * Math.PI) * dy * 0.35
      g.fillStyle = css(along(inks, k / Math.max(1, R)), 0.95)
      g.beginPath()
      g.arc(x, y, Math.max(2, dx * 0.16), 0, Math.PI * 2)
      g.fill()
    }
    // Bins.
    const maxBin = Math.max(1, ...result!.bins!, ...(result!.expected ?? []))
    const binH = size.h - binTop - (size.w < 720 ? 96 : 16)
    const bw = dx * 0.86
    for (let b = 0; b <= R; b++) {
      const x = cx + (b - R / 2) * dx
      const h = (counts[b] / maxBin) * binH
      g.fillStyle = css(along(inks, b / R), 0.85)
      g.fillRect(x - bw / 2, binTop + binH - h, bw, h)
    }
    // Expected binomial counts.
    if (result!.expected) {
      g.strokeStyle = css(inks.text, 0.8)
      g.lineWidth = 1.5
      g.beginPath()
      result!.expected.forEach((e, b) => {
        const x = cx + (b - R / 2) * dx
        const y = binTop + binH - (e / maxBin) * binH * (landed / paths.length)
        if (b) g.lineTo(x, y)
        else g.moveTo(x, y)
      })
      g.stroke()
    }
    return landed
  }

  function drawWalks(g: CanvasRenderingContext2D, age: number) {
    const walks = result!.walks!
    const per = fast.current ? Infinity : steps / 8
    const upto = Math.min(steps, Math.floor(age * per))
    let ext = 1
    for (const w of walks) for (let i = 0; i <= upto * 2 && i < w.length; i++) ext = Math.max(ext, Math.abs(w[i]))
    const S = (Math.min(size.w, size.h) * 0.44) / (ext * 1.05)
    const cx = size.w / 2, cy = size.h / 2
    // √n circle.
    g.strokeStyle = css(inks.mid, 0.35)
    g.setLineDash([3, 5])
    g.beginPath()
    g.arc(cx, cy, Math.sqrt(upto) * S, 0, Math.PI * 2)
    g.stroke()
    g.setLineDash([])
    walks.forEach((w, j) => {
      const c = along(inks, j / Math.max(1, walks.length - 1))
      g.strokeStyle = css(c, 0.7)
      g.lineWidth = 1
      g.beginPath()
      for (let i = 0; i <= upto; i++) {
        const x = cx + w[i * 2] * S, y = cy - w[i * 2 + 1] * S
        if (i) g.lineTo(x, y)
        else g.moveTo(x, y)
      }
      g.stroke()
      const x = cx + w[upto * 2] * S, y = cy - w[upto * 2 + 1] * S
      g.fillStyle = css(c)
      g.beginPath()
      g.arc(x, y, 4, 0, Math.PI * 2)
      g.fill()
    })
    return upto
  }

  function drawBell(g: CanvasRenderingContext2D, age: number) {
    const r = result!
    const hist = r.histogram!
    const [lo, hi] = r.range!
    const means = r.means ?? []
    const rate = fast.current ? Infinity : 90
    const k = Math.min(means.length, Math.floor(age * rate))
    const done = k >= means.length
    const pad = 32
    const W = size.w - pad * 2
    const H = size.h * 0.62
    const base = size.h * 0.82
    const X = (v: number) => pad + ((v - lo) / (hi - lo || 1)) * W
    const bins = hist.length
    const bw = W / bins
    // While means drop in, count them into the same bins; then fade to the full histogram.
    const live = new Array(bins).fill(0)
    for (let i = 0; i < k; i++) {
      const b = Math.min(bins - 1, Math.max(0, Math.floor(((means[i] - lo) / (hi - lo || 1)) * bins)))
      live[b]++
    }
    const total = hist.reduce((a, b) => a + b, 0)
    const blend = done ? Math.min(1, (age - means.length / rate) / 1.2) : 0
    const dens = (c: number, tot: number) => (tot ? c / tot / bw : 0)
    const maxD = Math.max(...hist.map((c) => dens(c, total)), ...live.map((c) => dens(c, Math.max(1, k)))) || 1
    for (let b = 0; b < bins; b++) {
      const d = dens(live[b], Math.max(1, k)) * (1 - blend) + dens(hist[b], total) * blend
      const h = (d / maxD) * H
      g.fillStyle = css(along(inks, b / bins), 0.85)
      g.fillRect(pad + b * bw + 0.5, base - h, Math.max(1, bw - 1), h)
    }
    // Normal density with the expected mean and variance.
    if (r.expectedMean !== undefined && r.expectedVariance) {
      const mu = r.expectedMean, sd = Math.sqrt(r.expectedVariance)
      g.strokeStyle = css(inks.text, 0.85)
      g.lineWidth = 1.6
      g.beginPath()
      for (let i = 0; i <= 200; i++) {
        const v = lo + ((hi - lo) * i) / 200
        const d = Math.exp(-((v - mu) ** 2) / (2 * sd * sd)) / (sd * Math.sqrt(2 * Math.PI))
        // Histogram density is per pixel of bin width; convert.
        const y = base - ((d * ((hi - lo) / W)) / maxD) * H
        if (i) g.lineTo(X(v), y)
        else g.moveTo(X(v), y)
      }
      g.stroke()
    }
    // The latest falling mean.
    if (!done && k > 0) {
      const v = means[k - 1]
      const tFrac = (age * rate) % 1
      g.fillStyle = css(inks.warm)
      g.beginPath()
      g.arc(X(v), base - H - 20 + tFrac * 20, 4, 0, Math.PI * 2)
      g.fill()
    }
    g.strokeStyle = css(inks.mid, 0.4)
    g.beginPath()
    g.moveTo(pad, base + 0.5)
    g.lineTo(size.w - pad, base + 0.5)
    g.stroke()
    g.fillStyle = css(inks.text, 0.45)
    g.font = '11px ui-sans-serif, system-ui, sans-serif'
    g.textAlign = 'left'
    g.fillText(fmt(lo, 3), pad, base + 6)
    g.textAlign = 'right'
    g.fillText(fmt(hi, 3), size.w - pad, base + 6)
    return k
  }

  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          <Segmented value={mode} options={MODES} onChange={(m) => { setResult(null); setMode(m) }} label="Experiment" />
          <Sep />
          {mode === 'galton' && (
            <>
              <Slider name="rows" value={rows} min={2} max={30} step={1} onChange={(v) => setRows(Math.round(v))} format={(v) => String(Math.round(v))} />
              <Slider name="balls" value={balls} min={50} max={5000} step={50} onChange={(v) => setBalls(Math.round(v))} format={(v) => String(Math.round(v))} />
              <Slider name="p" value={p} min={0.05} max={0.95} step={0.01} onChange={setP} />
            </>
          )}
          {mode === 'walk' && (
            <>
              <Slider name="walkers" value={walkers} min={1} max={16} step={1} onChange={(v) => setWalkers(Math.round(v))} format={(v) => String(Math.round(v))} />
              <Slider name="steps" value={steps} min={100} max={12000} step={100} onChange={(v) => setSteps(Math.round(v))} format={(v) => String(Math.round(v))} />
            </>
          )}
          {mode === 'clt' && (
            <>
              <Segmented value={dist} options={DISTS} onChange={setDist} label="Distribution" />
              <Slider name="n" value={n} min={1} max={100} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
            </>
          )}
          <Chip onClick={() => setSeed((s) => (s * 48271 + 11) % 2147483647)} label="Run again with a new seed">
            Again
          </Chip>
        </>
      }
      stage={<canvas ref={canvas} className="plot" tabIndex={0} aria-label={mode === 'galton' ? 'Galton board' : mode === 'walk' ? 'Random walks' : 'Histogram of sample means'} />}
      readout={
        error ? (
          <Problem error={error} />
        ) : (
          result && (
            <>
              {mode === 'galton' && (
                <Line label="balls" swatch="cool">
                  <span className="mono">
                    {shownCount} of {balls} landed · Binomial({rows}, {fmt(p, 3)})
                  </span>
                  <Evidence kind="sampled" title={`seed ${result.seed}`} />
                </Line>
              )}
              {mode === 'walk' && (
                <Line label="steps" swatch="cool">
                  <span className="mono">
                    {shownCount} · typical distance √n ≈ {fmt(Math.sqrt(shownCount), 3)}
                  </span>
                  <Evidence kind="sampled" title={`seed ${result.seed}`} />
                </Line>
              )}
              {mode === 'clt' && result.mean !== undefined && (
                <Line label="x̄" swatch="warm">
                  <span className="mono">
                    mean {fmt(result.mean, 4)} (expect {fmt(result.expectedMean ?? NaN, 4)}) · variance {fmt(result.variance ?? NaN, 4)} (expect {fmt(result.expectedVariance ?? NaN, 4)})
                  </span>
                  <Evidence kind="sampled" title={`seed ${result.seed}`} />
                </Line>
              )}
            </>
          )
        )
      }
    />
  )
}
