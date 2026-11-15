// Everything: a film of about nine minutes through mathematics as it was, is and will be,
// from the empty set to the Riemann zeros and back. The picture is two layers: a WebGL sky
// (nebula, stars, warp and a perturbation-theory Mandelbrot zoom) and a 2D layer that draws
// each chapter's mathematics. The score is synthesised live. Every number the film states is
// the engine's: the primes and π are exact, the zeros and the staircase built from them are
// numerical, and the fractal is sampled.
import { useEffect, useRef, useState } from 'react'
import type { ZetaResult } from '@omd/math-core'
import { ask } from '../../lib/engine.ts'
import { isPaused, setPaused, togglePaused, usePaused } from '../../lib/clock.ts'
import { css } from '../../lib/color.ts'
import { fit, reducedMotion, useFrame, useLatest } from '../../lib/hooks.ts'
import { discover } from '../../lib/journal.ts'
import { useGuide } from '../../lib/guide.ts'
import { go, qstr } from '../../lib/route.ts'
import { useInks } from '../../lib/ui.tsx'
import { CHAPTERS, END, chapterAt, detailTime, lineAt, skyAt } from './script.ts'
import { type Data, type Reading, SCENES, TARGET, drawMath, mandelView, smooth, zerosShown } from './scenes.ts'
import { Score } from './score.ts'
import { Sky } from './sky.ts'

type Phase = 'ready' | 'playing' | 'ended'
const IDS = CHAPTERS.map((c) => c.id)

export default function Everything({ query }: { query: URLSearchParams }) {
  const k = useInks()
  const paused = usePaused()
  const from = qstr(query, 'from', 'nothing', IDS)
  const [phase, setPhase] = useState<Phase>('ready')
  const [chapter, setChapter] = useState(0)
  const [muted, setMuted] = useState(false)
  const [noSky, setNoSky] = useState(false)

  const root = useRef<HTMLDivElement>(null)
  const skyCanvas = useRef<HTMLCanvasElement>(null)
  const inkCanvas = useRef<HTMLCanvasElement>(null)
  const lineEl = useRef<HTMLParagraphElement>(null)
  const readEl = useRef<HTMLSpanElement>(null)
  const evEl = useRef<HTMLSpanElement>(null)
  const fillEl = useRef<HTMLDivElement>(null)

  const sky = useRef<Sky | null>(null)
  const score = useRef<Score | null>(null)
  const data = useRef<Data>({ isPrime: null, primes: [], pi: null, zeros: null, psi: null })
  const T = useRef(CHAPTERS[IDS.indexOf(from)].start)
  const idle = useRef(0)
  const warpZ = useRef(0)
  const quality = useRef(0.8)
  const frameMs = useRef(16)
  const shown = useRef({ line: '', read: '', kind: '', chapter: -1 })
  const found = useRef(new Set<string>())
  const phaseRef = useLatest(phase)

  // The engine's numbers, fetched once: the film starts without them and they arrive in time.
  useEffect(() => {
    let live = true
    void ask('number', { task: 'primes', limit: 250000 }).then((o) => {
      if (!live || !o.ok) return
      const primes = (o.result as { primes: number[] }).primes
      const isPrime = new Uint8Array(250001)
      for (const p of primes) isPrime[p] = 1
      data.current = { ...data.current, primes, isPrime }
    })
    void ask('number', { task: 'ramanujan-pi', terms: 9, places: 120 }).then((o) => {
      if (!live || !o.ok) return
      const parts = (o.result as unknown as { partials: { digits: string; correct: number }[] }).partials
      const last = parts[parts.length - 1]
      if (last) data.current = { ...data.current, pi: last.digits.slice(0, 2 + last.correct) }
    })
    void ask('zeta', { zeros: 200, psi: { to: 64, samples: 500, orders: [0, 1, 3, 10, 30, 100, 200] } }).then((o) => {
      if (!live || !o.ok) return
      const r = o.result as ZetaResult
      data.current = { ...data.current, zeros: r.zeros, psi: r.psi ?? null }
    })
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    const c = skyCanvas.current
    if (!c) return
    try {
      const s = new Sky(c)
      s.setReference(TARGET[0], TARGET[1])
      sky.current = s
    } catch {
      setNoSky(true)
    }
    return () => {
      sky.current = null
    }
  }, [])

  useEffect(() => sky.current?.setInks(k), [k, noSky])

  useEffect(
    () => () => {
      score.current?.close()
      score.current = null
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    },
    [],
  )

  // Pausing pauses the music too, and so does leaving the tab.
  useEffect(() => {
    const s = score.current
    if (!s) return
    if (paused || document.hidden) s.suspend()
    else s.resume()
  }, [paused])
  useEffect(() => {
    const vis = () => {
      const s = score.current
      if (!s) return
      if (document.hidden) s.suspend()
      else if (!isPaused()) s.resume()
    }
    document.addEventListener('visibilitychange', vis)
    return () => document.removeEventListener('visibilitychange', vis)
  }, [])

  useEffect(() => score.current?.setVolume(muted ? 0 : 0.8), [muted])

  const mark = (id: string) => {
    if (found.current.has(id)) return
    found.current.add(id)
    discover(id)
  }

  const seek = (to: number) => {
    T.current = Math.max(0, Math.min(END - 0.05, to))
    if (phaseRef.current === 'ended') setPhase('playing')
  }

  const begin = async (at = T.current) => {
    T.current = at
    warpZ.current = 0
    setPaused(false)
    if (!score.current) score.current = new Score()
    void score.current.start()
    score.current.setVolume(muted ? 0 : 0.8)
    score.current.setMood(CHAPTERS[chapterAt(at)].id)
    shown.current.chapter = -1
    setPhase('playing')
    const el = root.current
    if (el && !document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen().catch(() => {})
  }

  const leave = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    go(null)
  }

  // Keys while the film plays: arrows jump between chapters, M mutes. Space is the shell's pause.
  useEffect(() => {
    if (phase !== 'playing') return
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input,textarea,[contenteditable]')) return
      const c = chapterAt(T.current)
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        seek(CHAPTERS[Math.min(CHAPTERS.length - 1, c + 1)].start + 0.01)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        const here = T.current - CHAPTERS[c].start
        seek(CHAPTERS[here < 3 && c > 0 ? c - 1 : c].start + 0.01)
      } else if (e.key === 'm' || e.key === 'M') setMuted((m) => !m)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [phase])

  useFrame((_, dt) => {
    const ink = inkCanvas.current
    const wrap = root.current
    if (!ink || !wrap) return
    const t0 = performance.now()
    const w = wrap.clientWidth
    const h = wrap.clientHeight
    if (w < 2 || h < 2) return
    const ph = phaseRef.current
    const reduce = reducedMotion()
    const s = score.current
    const prev = T.current
    if (ph === 'playing') {
      T.current = Math.min(END, T.current + dt)
      if (T.current >= END) {
        setPhase('ended')
        mark('everything.end')
      }
    } else idle.current += dt
    const now = ph === 'ready' ? Math.min(13, idle.current) : T.current
    const ci = chapterAt(now)
    const c = CHAPTERS[ci]
    const local = now - c.start
    const len = c.end - c.start

    if (ph === 'playing' && s) {
      if (shown.current.chapter !== ci) {
        shown.current.chapter = ci
        s.setMood(c.id)
        setChapter(ci)
      }
      const step = T.current - prev
      const pci = chapterAt(prev)
      if (step > 0 && step < 0.5 && pci === ci) c.cue?.(s, prev - c.start, local, data.current)
      s.tick(dt, c.climb?.(local) ?? 0.06)
    }

    // The sky.
    const sk = skyAt(ph === 'ready' ? 30 : now)
    const warp = reduce ? 0 : sk.warp
    warpZ.current += warp * dt * 2.2
    const sv = sky.current
    if (sv && !noSky) {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      const q = quality.current
      const mv = mandelView(detailTime(now))
      sv.draw(
        {
          time: ph === 'ready' ? idle.current : now,
          nebula: sk.nebula,
          stars: sk.stars,
          warp,
          warpZ: warpZ.current,
          mandel: sk.mandel,
          scale: mv.scale,
          offset: mv.offset,
          angle: reduce ? 0 : mv.angle,
          iterations: mv.iterations,
        },
        Math.max(1, Math.round(w * dpr * q)),
        Math.max(1, Math.round(h * dpr * q)),
      )
    }

    // The mathematics.
    const g = fit(ink, w, h)
    g.clearRect(0, 0, w, h)
    const a = ph === 'ready' ? 1 : smooth(0, 1.4, local)
    let reading: Reading | null = SCENES[c.id]({ g, w, h, t: local, len, a, k, d: data.current, reduce, small: w < 600 })
    if (noSky && c.id === 'detail') {
      g.fillStyle = css(k.text, 0.9 * a)
      drawMath(g, [['z ↦ z', 0], ['2', 1], [' + c', 0]], w / 2, h * 0.5, w < 600 ? 30 : 44, true)
      reading = null
    }
    if (ph !== 'playing') reading = null

    if (ph === 'playing') {
      if (c.id === 'detail' && mandelView(local).m > 1e10) mark('everything.deep')
      if (c.id === 'unknown' && data.current.zeros && zerosShown(local, data.current.zeros.length) >= 12) mark('everything.zeros')
    }

    // Words: the narration, and the reading with its evidence.
    const el = lineEl.current
    if (el) {
      const said = ph === 'playing' ? lineAt(c, local) : null
      const txt = said ? (typeof said.line.text === 'string' ? said.line.text : said.line.text(data.current)) : ''
      if (txt !== shown.current.line) {
        shown.current.line = txt
        el.textContent = txt
      }
      const al = said?.alpha ?? 0
      el.style.opacity = String(al)
      el.style.filter = reduce || al > 0.98 ? '' : `blur(${((1 - al) * 6).toFixed(2)}px)`
    }
    const rt = reading?.text ?? ''
    if (readEl.current && rt !== shown.current.read) {
      shown.current.read = rt
      readEl.current.textContent = rt
    }
    const kind = reading?.kind ?? ''
    if (evEl.current && kind !== shown.current.kind) {
      shown.current.kind = kind
      evEl.current.textContent = kind
      evEl.current.className = kind ? `evidence ev-${kind}` : 'evidence'
    }
    if (fillEl.current) fillEl.current.style.transform = `scaleX(${(T.current / END).toFixed(5)})`

    // Hold the frame rate: the sky's resolution follows how long frames take.
    frameMs.current = frameMs.current * 0.95 + (performance.now() - t0) * 0.05
    const busy = dt > 0 ? dt * 1000 : frameMs.current
    if (busy > 22 && quality.current > 0.45) quality.current = Math.max(0.45, quality.current - 0.01)
    else if (busy < 15 && quality.current < 1) quality.current = Math.min(1, quality.current + 0.004)
  })

  const c = CHAPTERS[chapter]
  useGuide('everything', phase === 'playing' ? c.id : 'nothing', { phase })

  // Scrubbing: drag along the thread, or turn the wheel.
  const track = useRef<HTMLDivElement>(null)
  const scrub = (e: React.PointerEvent) => {
    const r = track.current?.getBoundingClientRect()
    if (!r) return
    seek(((e.clientX - r.left) / r.width) * END)
  }

  return (
    <div
      ref={root}
      className={`everything is-${phase}${noSky ? ' no-sky' : ''}`}
      onWheel={(e) => {
        if (phase !== 'ready') seek(T.current + e.deltaY * 0.015)
      }}
    >
      <canvas ref={skyCanvas} className="everything-sky" aria-hidden />
      <canvas ref={inkCanvas} className="everything-ink" aria-hidden />

      {phase === 'playing' && (
        <div className="everything-title" key={chapter} aria-hidden>
          <span className="everything-era">{c.era}</span>
          <span className="everything-name">{c.name}</span>
        </div>
      )}

      <p ref={lineEl} className="everything-line" aria-live="polite" />

      {phase === 'ready' && (
        <div className="everything-gate">
          <h2>Everything</h2>
          <button className="everything-begin" onClick={() => void begin()} autoFocus>
            Begin
          </button>
        </div>
      )}

      {phase === 'ended' && (
        <div className="everything-gate is-end">
          <button className="everything-begin" onClick={() => void begin(0)} autoFocus>
            Again
          </button>
          <button className="everything-quiet" onClick={leave}>
            Leave
          </button>
        </div>
      )}

      {phase !== 'ready' && (
        <div className="everything-thread">
          <div className="everything-reading">
            <span ref={readEl} />
            <span ref={evEl} className="evidence" />
          </div>
          <div className="everything-controls">
            <button className="everything-icon" onClick={togglePaused} aria-label={paused ? 'Play' : 'Pause'} title={paused ? 'Play (space)' : 'Pause (space)'}>
              {paused ? <PlayIcon /> : <PauseIcon />}
            </button>
            <div
              ref={track}
              className="everything-track"
              role="slider"
              aria-label="Position in the film"
              aria-valuemin={0}
              aria-valuemax={Math.round(END)}
              aria-valuenow={Math.round(T.current)}
              aria-valuetext={c.name}
              tabIndex={0}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                scrub(e)
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e)
              }}
            >
              <div className="everything-rail">
                <div ref={fillEl} className="everything-fill" />
              </div>
              {CHAPTERS.map((ch, i) => (
                <button
                  key={ch.id}
                  className="everything-mark"
                  style={{ left: `${(ch.start / END) * 100}%` }}
                  aria-current={i === chapter && phase === 'playing'}
                  aria-label={ch.name}
                  title={ch.name}
                  tabIndex={-1}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => seek(ch.start + 0.01)}
                />
              ))}
            </div>
            <button className="everything-icon" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Sound on' : 'Sound off'} aria-pressed={muted} title="Sound (M)">
              {muted ? <MuteIcon /> : <SoundIcon />}
            </button>
            <button className="everything-icon" onClick={leave} aria-label="Leave" title="Leave">
              <CloseIcon />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

const Svg = ({ children }: { children: React.ReactNode }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
)
const PlayIcon = () => (
  <Svg>
    <path d="M7 5l12 7-12 7z" fill="currentColor" />
  </Svg>
)
const PauseIcon = () => (
  <Svg>
    <path d="M8 5v14M16 5v14" />
  </Svg>
)
const SoundIcon = () => (
  <Svg>
    <path d="M4 10v4h4l5 4V6l-5 4z" />
    <path d="M16.5 8.5a5 5 0 0 1 0 7" />
  </Svg>
)
const MuteIcon = () => (
  <Svg>
    <path d="M4 10v4h4l5 4V6l-5 4z" />
    <path d="M17 9l4 6M21 9l-4 6" />
  </Svg>
)
const CloseIcon = () => (
  <Svg>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
)
