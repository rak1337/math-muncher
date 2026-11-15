// Numbers: primes on the Ulam and Sacks spirals, Euclid's algorithm as a tiling, clocks
// that line up by the Chinese remainder theorem, and exact factoring of big integers.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Big, EngineErrorShape } from '@omd/math-core'
import { ask, channel } from '../lib/engine.ts'
import { along, css } from '../lib/color.ts'
import { fit, reducedMotion, useFrame, useSize } from '../lib/hooks.ts'
import { discover } from '../lib/journal.ts'
import { usePlane } from '../lib/plane.ts'
import { useGuide, useLast } from '../lib/guide.ts'
import { qnum, qstr, useShare } from '../lib/route.ts'
import { Chip, Evidence, Field, Line, Problem, Reading, Segmented, Sep, Slider, useInks, World } from '../lib/ui.tsx'
import type { View } from '../lib/view.ts'
import { clock } from '../lib/clock.ts'

type Mode = 'spiral' | 'euclid' | 'clocks' | 'factor'
const MODES = [
  ['spiral', 'Primes'],
  ['euclid', 'Euclid'],
  ['clocks', 'Clocks'],
  ['factor', 'Factor'],
] as const

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
const sup = (n: number) => String(n).split('').map((d) => SUP[Number(d)]).join('')

/** Ulam spiral position of n ≥ 1, centre at 1. */
function ulam(n: number): [number, number] {
  if (n <= 1) return [0, 0]
  const k = Math.ceil((Math.sqrt(n) - 1) / 2)
  const t = 2 * k + 1
  let m = t * t
  const s = t - 1
  if (n >= m - s) return [k - (m - n), -k]
  m -= s
  if (n >= m - s) return [-k, -k + (m - n)]
  m -= s
  if (n >= m - s) return [-k + (m - n), k]
  return [k, k - (m - n - s)]
}

export default function Numbers({ query }: { query: URLSearchParams }) {
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<Mode>(() => qstr(query, 'm', 'spiral', ['spiral', 'euclid', 'clocks', 'factor']))
  const [error, setError] = useState<{ source?: string; error: EngineErrorShape } | null>(null)
  const born = useRef(clock() / 1000)
  const still = useRef(reducedMotion())

  // Spiral
  const [sacks, setSacks] = useState(query.get('s') === 'sacks')
  const [limit, setLimit] = useState(() => Math.round(qnum(query, 'n', 40000, 100, 250000)))
  const [primes, setPrimes] = useState<number[] | null>(null)
  const [view, setView] = useState<View>({ cx: 0, cy: 0, scale: 0 })
  const [hover, setHover] = useState<{ n: number; factors: string; prime: boolean } | null>(null)
  const [at, setAt] = useState<[number, number]>([0, 0])

  // Euclid
  const [ea, setEa] = useState<string>(() => qstr(query, 'a', '1071'))
  const [eb, setEb] = useState<string>(() => qstr(query, 'b', '462'))
  const [euclid, setEuclid] = useState<{ gcd: Big; lcm: Big; bezout: [Big, Big]; steps: [Big, Big, Big, Big][] } | null>(null)

  // Clocks
  const [clocks, setClocks] = useState<[number, number][]>(() => [
    [2, 3],
    [3, 5],
    [2, 7],
  ])
  const [crt, setCrt] = useState<{ solution: Big | null; modulus: Big | null } | null>(null)

  // Factor
  const [big, setBig] = useState<string>(() => qstr(query, 'f', '600851475143'))
  const [factors, setFactors] = useState<{ factors: [Big, number][]; prime: boolean } | null>(null)

  const spot = useLast(mode === 'spiral' && hover ? { kind: 'number', v: { ...hover } } : null, mode)
  useGuide('numbers', mode, mode === 'euclid' ? { a: ea, b: eb, gcd: euclid ? String(euclid.gcd) : null, steps: euclid?.steps.length ?? null } : mode === 'factor' ? { big, factors: factors ? factors.factors.map(([p, e]) => (e > 1 ? `${p}^${e}` : String(p))).join(' × ') : null } : {}, spot)
  useShare('numbers', {
    m: mode,
    s: mode === 'spiral' && sacks ? 'sacks' : null,
    n: mode === 'spiral' ? limit : null,
    a: mode === 'euclid' ? ea : null,
    b: mode === 'euclid' ? eb : null,
    f: mode === 'factor' ? big : null,
  })

  useEffect(() => {
    born.current = clock() / 1000
    setError(null)
  }, [mode])

  useEffect(() => {
    if (mode !== 'spiral') return
    let live = true
    void ask('number', { task: 'primes', limit }).then((out) => {
      if (!live) return
      if (!out.ok) return setError({ error: out.error })
      const r = out.result as { primes: number[] }
      setPrimes(r.primes)
      born.current = clock() / 1000
      discover('numbers.spiral')
    })
    return () => {
      live = false
    }
  }, [mode, limit])

  // Fit the spiral to the stage.
  useEffect(() => {
    if (!size.w) return
    const r = sacks ? Math.sqrt(limit) : Math.sqrt(limit) / 2
    setView({ cx: 0, cy: 0, scale: (r * 2.1) / Math.min(size.w, size.h) })
  }, [size, limit, sacks])

  const pos = (n: number): [number, number] => {
    if (!sacks) return ulam(n)
    const r = Math.sqrt(n)
    const th = r * Math.PI * 2
    return [r * Math.cos(th), r * Math.sin(th)]
  }

  const reading = useRef(false)
  const hoverCh = useMemo(
    () =>
      channel('number', (out, args) => {
        if (!out.ok) return
        const r = out.result as { factors: [Big, number][]; prime: boolean }
        if (!reading.current) return
        setHover({ n: Number((args as { n: number }).n), prime: r.prime, factors: r.factors.map(([p, e]) => `${p}${e > 1 ? sup(e) : ''}`).join(' · ') })
      }),
    [],
  )

  // Nearest n to a world point: Ulam inverts exactly; Sacks searches the nearby turns.
  const nearest = (wx: number, wy: number): number | null => {
    if (!sacks) {
      const x = Math.round(wx), y = Math.round(wy)
      const k = Math.max(Math.abs(x), Math.abs(y))
      for (let n = Math.max(1, (2 * k - 1) ** 2); n <= (2 * k + 1) ** 2; n++) {
        const [a, b] = ulam(n)
        if (a === x && b === y) return n <= limit ? n : null
      }
      return null
    }
    const r = Math.hypot(wx, wy)
    let best = -1, bd = Infinity
    for (let n = Math.max(1, Math.floor((r - 1) ** 2)); n <= Math.ceil((r + 1) ** 2) && n <= limit; n++) {
      const [a, b] = pos(n)
      const d = Math.hypot(a - wx, b - wy)
      if (d < bd) (bd = d), (best = n)
    }
    return best > 0 && bd < 0.7 ? best : null
  }

  usePlane(canvas, {
    view: mode === 'spiral' ? view : { cx: 0, cy: 0, scale: 1 },
    size,
    setView: mode === 'spiral' ? setView : undefined,
    minScale: 0.002,
    hover: (p) => {
      reading.current = mode === 'spiral' && !!p
      if (!reading.current || !p) return setHover(null)
      setAt([p.px, p.py])
      const n = nearest(p.wx, p.wy)
      if (n) hoverCh({ task: 'factor', n })
      else setHover(null)
    },
  })

  // Euclid request
  useEffect(() => {
    if (mode !== 'euclid') return
    const a = ea.trim(), b = eb.trim()
    if (!/^\d{1,18}$/.test(a) || !/^\d{1,18}$/.test(b)) return setEuclid(null)
    let live = true
    void ask('number', { task: 'gcd', a, b }).then((out) => {
      if (!live) return
      if (!out.ok) return setError({ error: out.error })
      setError(null)
      setEuclid(out.result as typeof euclid)
      born.current = clock() / 1000
    })
    return () => {
      live = false
    }
  }, [mode, ea, eb])

  // CRT request
  useEffect(() => {
    if (mode !== 'clocks') return
    let live = true
    void ask('number', { task: 'crt', residues: clocks.map((c) => c[0]), moduli: clocks.map((c) => c[1]) }).then((out) => {
      if (!live) return
      if (!out.ok) return setError({ error: out.error })
      setError(null)
      setCrt(out.result as typeof crt)
      born.current = clock() / 1000
    })
    return () => {
      live = false
    }
  }, [mode, clocks])

  // Factor request
  useEffect(() => {
    if (mode !== 'factor') return
    const s = big.trim()
    if (!/^\d{1,19}$/.test(s)) return setFactors(null)
    let live = true
    void ask('number', { task: 'factor', n: s }).then((out) => {
      if (!live) return
      if (!out.ok) return setError({ source: big, error: out.error })
      setError(null)
      setFactors(out.result as typeof factors)
      born.current = clock() / 1000
      if (s.length >= 13) discover('numbers.giant')
    })
    return () => {
      live = false
    }
  }, [mode, big])

  const [tick, setTick] = useState(0)
  const solved = useRef(false)

  useFrame((t) => {
    const cv = canvas.current
    if (!cv || !size.w) return
    const g = fit(cv, size.w, size.h)
    g.fillStyle = css(inks.base)
    g.fillRect(0, 0, size.w, size.h)
    const age = clock() / 1000 - born.current
    if (mode === 'spiral' && primes && view.scale) {
      const reveal = still.current ? primes.length : Math.min(primes.length, Math.floor((age / 3) ** 2 * primes.length))
      const r = Math.max(0.8, Math.min(3, 0.45 / view.scale))
      for (let i = 0; i < reveal; i++) {
        const p = primes[i]
        const [x, y] = pos(p)
        const px = size.w / 2 + (x - view.cx) / view.scale
        const py = size.h / 2 - (y - view.cy) / view.scale
        if (px < -4 || py < -4 || px > size.w + 4 || py > size.h + 4) continue
        g.fillStyle = css(along(inks, p / limit), i > reveal - 200 ? 1 : 0.85)
        g.fillRect(px - r / 2, py - r / 2, r, r)
      }
      if (hover) {
        const [x, y] = pos(hover.n)
        const px = size.w / 2 + (x - view.cx) / view.scale
        const py = size.h / 2 - (y - view.cy) / view.scale
        g.strokeStyle = css(inks.text, 0.9)
        g.lineWidth = 1.5
        g.beginPath()
        g.arc(px, py, Math.max(6, r * 2), 0, Math.PI * 2)
        g.stroke()
      }
    } else if (mode === 'euclid' && euclid) {
      drawEuclid(g, age)
    } else if (mode === 'clocks' && crt) {
      const n = drawClocks(g, age)
      if (n !== tick) setTick(n)
    } else if (mode === 'factor' && factors) {
      drawFactors(g, age, t)
    }
  })

  function drawEuclid(g: CanvasRenderingContext2D, age: number) {
    const steps = euclid!.steps.map((s) => s.map(Number))
    if (!steps.length) return
    const A = steps[0][0], B = steps[0][2]
    const W = Math.max(A, B), H = Math.min(A, B)
    const S = Math.min((size.w * 0.86) / W, (size.h * 0.7) / H)
    const ox = (size.w - W * S) / 2, oy = (size.h - H * S) / 2 - 10
    g.strokeStyle = css(inks.mid, 0.5)
    g.strokeRect(ox, oy, W * S, H * S)
    // Walk the rectangle: each step removes q squares of side b from an a × b block.
    let x = ox, y = oy, w = W * S, h = H * S
    let horiz = true
    let drawn = 0
    const per = still.current ? 0 : 0.35
    for (let k = 0; k < steps.length; k++) {
      const [, q, b] = steps[k]
      const side = b * S
      for (let i = 0; i < Math.min(q, 600); i++) {
        if (drawn > 900) return
        const appear = per ? (age - drawn * per) / 0.3 : 1
        drawn++
        if (appear <= 0) return
        const a = Math.min(1, appear)
        const c = along(inks, k / Math.max(1, steps.length - 1))
        const sx = horiz ? x + i * side : x
        const sy = horiz ? y : y + i * side
        g.fillStyle = css(c, 0.18 + 0.5 * a)
        g.fillRect(sx + 1, sy + 1, side * a - 2, side * a - 2)
        g.strokeStyle = css(c)
        g.lineWidth = 1
        g.strokeRect(sx + 0.5, sy + 0.5, side - 1, side - 1)
        if (side > 22 && a >= 1) {
          g.fillStyle = css(inks.text, 0.85)
          g.font = `${Math.min(16, side / 3)}px ui-sans-serif, system-ui, sans-serif`
          g.textAlign = 'center'
          g.textBaseline = 'middle'
          g.fillText(String(b), sx + side / 2, sy + side / 2)
        }
      }
      if (horiz) {
        x += q * side
        w -= q * side
      } else {
        y += q * side
        h -= q * side
      }
      horiz = !horiz
      void w
      void h
    }
  }

  function drawClocks(g: CanvasRenderingContext2D, age: number) {
    const sol = crt!.solution !== null ? Number(crt!.solution) : null
    const rate = still.current ? 1e6 : 2.5
    const n = sol === null ? Math.floor(age * rate) % 1000 : Math.min(sol, Math.floor(age * rate))
    const cx = size.w / 2, cy = size.h / 2
    const R0 = Math.min(size.w, size.h) * 0.42
    clocks.forEach(([res, mod], j) => {
      const R = R0 * (1 - j * 0.26)
      const c = along(inks, j / Math.max(1, clocks.length - 1))
      g.strokeStyle = css(c, 0.35)
      g.lineWidth = 1
      g.beginPath()
      g.arc(cx, cy, R, 0, Math.PI * 2)
      g.stroke()
      for (let k = 0; k < mod; k++) {
        const th = -Math.PI / 2 + (k / mod) * Math.PI * 2
        const px = cx + Math.cos(th) * R, py = cy + Math.sin(th) * R
        const target = k === ((res % mod) + mod) % mod
        const here = k === n % mod
        g.fillStyle = css(target ? inks.text : c, here ? 1 : target ? 0.7 : 0.35)
        g.beginPath()
        g.arc(px, py, here ? 8 : target ? 5 : 3, 0, Math.PI * 2)
        g.fill()
        if (target) {
          g.strokeStyle = css(inks.text, 0.7)
          g.beginPath()
          g.arc(px, py, 11, 0, Math.PI * 2)
          g.stroke()
        }
      }
    })
    const hit = sol !== null && n === sol
    if (hit && !solved.current) {
      solved.current = true
      discover('numbers.clock')
    }
    if (!hit) solved.current = false
    g.fillStyle = css(hit ? inks.warm : inks.text, hit ? 1 : 0.8)
    g.font = `${hit ? 44 : 34}px ui-serif, Georgia, serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(String(n), cx, cy)
    return n
  }

  function drawFactors(g: CanvasRenderingContext2D, age: number, t: number) {
    const fs = factors!.factors
    const bubbles: { p: string; i: number }[] = []
    fs.forEach(([p, e]) => {
      for (let k = 0; k < e; k++) bubbles.push({ p: String(p), i: bubbles.length })
    })
    const n = bubbles.length
    const cx = size.w / 2, cy = size.h / 2
    const R = Math.min(size.w, size.h) * 0.3
    const split = still.current ? 1 : Math.min(1, age / 1.2)
    const e = 1 - (1 - split) ** 3
    // The whole number, splitting apart.
    g.globalAlpha = 1 - e
    g.fillStyle = css(inks.text)
    g.font = '28px ui-serif, Georgia, serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(big.trim(), cx, cy)
    g.globalAlpha = 1
    bubbles.forEach((b, k) => {
      const th = (k / n) * Math.PI * 2 - Math.PI / 2 + t * 0.08
      const rr = n === 1 ? 0 : R * e
      const x = cx + Math.cos(th) * rr, y = cy + Math.sin(th) * rr
      const size2 = Math.max(18, Math.min(60, 10 + b.p.length * 5))
      const c = along(inks, Math.min(1, Math.log10(Number(b.p) + 1) / 10))
      const grd = g.createRadialGradient(x, y, 0, x, y, size2)
      grd.addColorStop(0, css(c, 0.5 * e))
      grd.addColorStop(1, css(c, 0))
      g.fillStyle = grd
      g.beginPath()
      g.arc(x, y, size2, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = css(inks.text, e)
      g.font = `${Math.max(12, 22 - b.p.length * 0.6)}px ui-monospace, SFMono-Regular, Menlo, monospace`
      g.fillText(b.p, x, y)
    })
  }

  const setClock = (j: number, k: 0 | 1, v: number) =>
    setClocks((cs) => cs.map((c, i) => (i === j ? (k ? [Math.min(c[0], v - 1), v] : [v, c[1]]) : c)) as [number, number][])

  return (
    <World
      stageRef={stageRef}
      tools={
        <>
          <Segmented value={mode} options={MODES} onChange={setMode} label="View" />
          <Sep />
          {mode === 'spiral' && (
            <>
              <Chip on={!sacks} onClick={() => setSacks(false)}>Ulam</Chip>
              <Chip on={sacks} onClick={() => setSacks(true)}>Sacks</Chip>
              <Slider name="up to" value={limit} min={1000} max={250000} step={1000} onChange={(v) => setLimit(Math.round(v))} format={(v) => Math.round(v).toLocaleString()} wide />
            </>
          )}
          {mode === 'euclid' && (
            <>
              <Field label="a" name="a" value={ea} onChange={setEa} invalid={!/^\d{1,18}$/.test(ea.trim())} />
              <Field label="b" name="b" value={eb} onChange={setEb} invalid={!/^\d{1,18}$/.test(eb.trim())} />
              <Chip onClick={() => { const a = 2 + Math.floor(Math.random() * 400); const b = 2 + Math.floor(Math.random() * 400); setEa(String(Math.max(a, b))); setEb(String(Math.min(a, b))) }}>Random</Chip>
            </>
          )}
          {mode === 'clocks' &&
            clocks.map(([r, m], j) => (
              <span key={j} className="clock-pick">
                <Slider name={`≡`} value={r} min={0} max={m - 1} step={1} onChange={(v) => setClock(j, 0, Math.round(v))} format={(v) => String(Math.round(v))} />
                <Slider name="mod" value={m} min={2} max={13} step={1} onChange={(v) => setClock(j, 1, Math.round(v))} format={(v) => String(Math.round(v))} />
              </span>
            ))}
          {mode === 'factor' && (
            <>
              <Field label="n =" name="Integer to factor" value={big} onChange={setBig} invalid={!/^\d{1,19}$/.test(big.trim())} wide />
              <Chip onClick={() => setBig('9223372036854775783')}>Largest prime</Chip>
              <Chip onClick={() => setBig('1234567890123456789')}>Digits</Chip>
              <Chip onClick={() => setBig('3628800')}>10!</Chip>
            </>
          )}
        </>
      }
      stage={<canvas ref={canvas} className="plot point" tabIndex={0} aria-label={mode === 'spiral' ? 'Prime spiral; hover a point to factor it' : mode} />}
      reading={
        mode === 'spiral' && hover && (
          <Reading at={at} size={size}>
            <span className="name">{hover.n.toLocaleString()}</span>
            <span className="mono">{hover.prime ? 'prime' : hover.factors}</span>
            <Evidence kind="exact" />
          </Reading>
        )
      }
      readout={
        error ? (
          <Problem source={error.source} error={error.error} />
        ) : (
          <>
            {mode === 'spiral' && primes && (
              <Line label="π(n)" swatch="cool">
                <span className="mono">
                  {primes.length.toLocaleString()} primes up to {limit.toLocaleString()}
                </span>
                <Evidence kind="exact" />
              </Line>
            )}
            {mode === 'euclid' && euclid && (
              <>
                <Line label="gcd" swatch="cool">
                  <span className="mono">
                    {String(euclid.gcd)} · lcm {String(euclid.lcm)}
                  </span>
                  <Evidence kind="exact" />
                </Line>
                <Line label="Bézout" swatch="warm">
                  <span className="mono">
                    {ea}·({String(euclid.bezout[0])}) + {eb}·({String(euclid.bezout[1])}) = {String(euclid.gcd)}
                  </span>
                </Line>
              </>
            )}
            {mode === 'clocks' && crt && (
              <Line label="x" swatch="warm">
                <span className="mono">
                  {crt.solution === null ? 'no x fits every clock' : `x ≡ ${String(crt.solution)} (mod ${String(crt.modulus)})`} · now {tick}
                </span>
                <Evidence kind="exact" />
              </Line>
            )}
            {mode === 'factor' && factors && (
              <Line label="n" swatch="cool">
                <span className="mono">
                  {factors.prime ? 'prime' : factors.factors.map(([p, e]) => `${p}${e > 1 ? sup(e) : ''}`).join(' · ')}
                </span>
                <Evidence kind="exact" />
              </Line>
            )}
          </>
        )
      }
    />
  )
}

