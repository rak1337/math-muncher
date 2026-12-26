// A gallery of equations at work: one canvas, a plate with the equation, and the standing numbers
// checked by the engine. Seventeen and Ramanujan are both galleries.
import { type CSSProperties, type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { ask } from '../../lib/engine.ts'
import { fit, reducedMotion, useDebounced, useFrame, useLatest, useSize } from '../../lib/hooks.ts'
import { openGuide, useGuide } from '../../lib/guide.ts'
import { qnum, qstr, useShare } from '../../lib/route.ts'
import { Chip, Evidence, Line, Segmented, Sep, Slider, useInks, World } from '../../lib/ui.tsx'
import { MathView } from '../../lib/Math.tsx'
import { type Fact, type Kind, type P, paramsOf, type Scene, sci } from './kit.ts'

const when = (y: number) => (y < 0 ? `${-y} BC` : String(y))

const defaults = (s: Scene, m: string): P => Object.fromEntries(paramsOf(s, m).map((q) => [q.key, q.def]))

interface Shown {
  fact: Fact
  text?: string
  kind?: Kind
}

/** Each fact with its engine value, printed. A fact the engine cannot evaluate is dropped. */
async function settle(facts: Fact[], p: P): Promise<Shown[]> {
  return Promise.all(
    facts.map(async (fact): Promise<Shown> => {
      if (!fact.expr) return { fact, text: fact.value, kind: fact.kind }
      const o = await ask('evaluate', { expr: fact.expr, env: fact.env ?? p })
      if (!o.ok) return { fact, text: '—' }
      const v = o.result.value * (fact.scale ?? 1)
      return { fact, text: `${sci(v, fact.digits ?? 4)}${fact.unit ? ` ${fact.unit}` : ''}`, kind: fact.kind ?? o.result.evidence }
    }),
  )
}

function Chevron({ flip }: { flip?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden style={flip ? { scale: '-1 1' } : undefined}>
      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function FactLine({ s }: { s: Shown }) {
  const { fact } = s
  return (
    <Line label={fact.label} swatch={fact.swatch ?? 'none'}>
      {fact.math ? <MathView value={fact.math} /> : <span className="mono">{s.text ?? ''}</span>}
      {s.kind && <Evidence kind={s.kind} />}
    </Line>
  )
}

/** A few sine partials, for scenes that can be heard. */
function useTone(on: boolean, partials: [number, number][]) {
  const ctx = useRef<AudioContext | null>(null)
  const key = JSON.stringify(on ? partials : [])
  useEffect(() => {
    const parts = JSON.parse(key) as [number, number][]
    if (!parts.length) return
    const ac = (ctx.current ??= new AudioContext())
    void ac.resume()
    const master = ac.createGain()
    const peak = 0.18 / Math.max(1, parts.reduce((s, [, a]) => s + Math.abs(a), 0))
    master.gain.setValueAtTime(0, ac.currentTime)
    master.gain.linearRampToValueAtTime(peak, ac.currentTime + 0.06)
    master.connect(ac.destination)
    const oscs = parts
      .filter(([f]) => f > 20 && f < 18000)
      .map(([f, a]) => {
        const o = ac.createOscillator()
        const gn = ac.createGain()
        o.frequency.value = f
        gn.gain.value = a
        o.connect(gn).connect(master)
        o.start()
        return o
      })
    return () => {
      const t = ac.currentTime
      master.gain.cancelScheduledValues(t)
      master.gain.setValueAtTime(master.gain.value, t)
      master.gain.linearRampToValueAtTime(0, t + 0.06)
      oscs.forEach((o) => o.stop(t + 0.08))
    }
  }, [key])
  useEffect(() => () => void ctx.current?.close(), [])
}

/** What a gallery reports as the reader moves, for its discoveries. */
export interface Seen {
  seen: Set<string>
  scene: string
  medium: string
  p: P
  listen: boolean
}

interface Props {
  world: string
  query: URLSearchParams
  scenes: Scene[]
  /** `dial`: numbered dots in date order across the plate. `tabs`: the scene names as a toolbar. */
  nav: 'dial' | 'tabs'
  notice?: (s: Seen) => void
}

export function Gallery({ world, query, scenes: SCENES, nav, notice }: Props) {
  const IDS = SCENES.map((s) => s.id)
  const byId = (id: string) => SCENES.find((s) => s.id === id) ?? SCENES[0]
  const inks = useInks()
  const [stageRef, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const plate = useRef<HTMLDivElement>(null)
  const dots = useRef<(HTMLButtonElement | null)[]>([])

  const [sceneId, setSceneId] = useState(() => qstr(query, 'eq', SCENES[0].id, IDS))
  const scene = byId(sceneId)
  const [medium, setMedium] = useState(() => qstr(query, 'in', scene.media[0].id, scene.media.map((x) => x.id)))
  const [p, setP] = useState<P>(() => {
    const out = defaults(scene, medium)
    for (const q of paramsOf(scene, medium)) out[q.key] = qnum(query, q.key, q.def, q.min, q.max)
    return out
  })
  const [listen, setListen] = useState(false)
  const [run, setRun] = useState(0)
  // Each scene and medium keeps its settings while the reader looks elsewhere.
  const kept = useRef<Record<string, P>>({})

  const open = (id: string, m?: string) => {
    const s = byId(id)
    const mm = m ?? s.media[0].id
    kept.current[`${sceneId}/${medium}`] = p
    setSceneId(id)
    setMedium(mm)
    setP(kept.current[`${id}/${mm}`] ?? defaults(s, mm))
    setListen(false)
  }

  const params = paramsOf(scene, medium)
  useShare(world, { eq: sceneId, in: medium === scene.media[0].id ? null : medium, ...p })
  useGuide(world, sceneId, { medium, ...p })

  // Engine work the drawing needs.
  const [data, setData] = useState<unknown>(null)
  const want = useDebounced(JSON.stringify({ sceneId, medium, p }), 120)
  useEffect(() => {
    const { sceneId: id, medium: m, p: q } = JSON.parse(want) as { sceneId: string; medium: string; p: P }
    const s = SCENES.find((x) => x.id === id) ?? SCENES[0]
    setData(null)
    if (!s.load) return
    let live = true
    s.load(q, m).then(
      (d) => live && setData(d),
      () => live && setData(null),
    )
    return () => {
      live = false
    }
  }, [want])

  // The standing numbers, checked by the engine.
  const [shown, setShown] = useState<Shown[]>([])
  useEffect(() => {
    const { sceneId: id, medium: m, p: q } = JSON.parse(want) as { sceneId: string; medium: string; p: P }
    let live = true
    settle((SCENES.find((x) => x.id === id) ?? SCENES[0]).facts(q, m, data), q).then((r) => live && setShown(r))
    return () => {
      live = false
    }
  }, [want, data])

  // The changing ones, read off the running scene.
  const mem = useRef<Record<string, unknown>>({})
  const origin = useRef(-1)
  useEffect(() => {
    mem.current = {}
    origin.current = -1
  }, [sceneId, medium, run])
  const [live, setLive] = useState<Fact[]>([])
  const now = useLatest({ scene, p, medium })
  useEffect(() => {
    setLive([])
    if (!scene.live) return
    const id = setInterval(() => {
      const n = now.current
      setLive(n.scene.live?.(mem.current, n.p, n.medium) ?? [])
    }, 400)
    return () => clearInterval(id)
  }, [scene, medium, run, now])

  useTone(listen && !!scene.sound, scene.sound?.(p, medium) ?? [])

  // Discoveries.
  const seen = useRef(new Set<string>())
  const told = useLatest(notice)
  useEffect(() => {
    seen.current.add(sceneId)
    told.current?.({ seen: seen.current, scene: sceneId, medium, p, listen })
  }, [sceneId, medium, p, listen, told])

  const facts = shown.length + live.length
  const still = reducedMotion()
  const drawing = useLatest({ scene, p, medium, data, inks, facts })
  useFrame((t, dt) => {
    const cv = canvas.current
    if (!cv || !size.w || !size.h) return
    const g = fit(cv, size.w, size.h)
    g.clearRect(0, 0, size.w, size.h)
    const d = drawing.current
    if (d.scene.away) return
    if (origin.current < 0) origin.current = t
    const phone = size.w < 640
    const pl = plate.current
    const top = pl ? pl.offsetTop + pl.offsetHeight + 10 : 120
    const bottom = Math.min(size.h * 0.4, 28 + d.facts * (phone ? 26 : 24))
    const pad = phone ? 12 : 28
    const box = { x: pad, y: top, w: size.w - pad * 2, h: Math.max(80, size.h - top - bottom - 8) }
    g.save()
    d.scene.draw({ g, box, W: size.w, H: size.h, t: t - origin.current, dt, k: d.inks, p: d.p, m: d.medium, mem: mem.current, data: d.data, still })
    g.restore()
  })

  const step = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'Home' ? -i : e.key === 'End' ? SCENES.length - 1 - i : 0
    if (!d) return
    e.preventDefault()
    const j = (i + d + SCENES.length) % SCENES.length
    open(SCENES[j].id)
    dots.current[j]?.focus()
  }

  const index = SCENES.indexOf(scene)
  const prev = SCENES[(index - 1 + SCENES.length) % SCENES.length]
  const next = SCENES[(index + 1) % SCENES.length]
  const go = (d: number) => SCENES[index + d] && open(SCENES[index + d].id)
  const goRef = useLatest(go)

  // Left and right arrows move through the equations from anywhere that is not a control.
  useEffect(() => {
    if (nav !== 'dial') return
    const on = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      const el = e.target as HTMLElement | null
      if (el?.closest('input, textarea, select, [role=slider], [role=radio], [role=tab], [contenteditable=true]')) return
      e.preventDefault()
      const d = e.key === 'ArrowRight' ? 1 : -1
      if (SCENES[index + d]) goRef.current(d)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [nav, goRef, index, SCENES])
  const eq = useMemo(() => ({ __html: `<math aria-hidden="true">${scene.eq}</math>` }), [scene])

  return (
    <World
      className={`gallery ${world}`}
      stageRef={stageRef}
      tools={
        <>
          {nav === 'tabs' && (
            <Segmented value={sceneId} options={SCENES.map((s) => [s.id, s.short ?? s.name] as const)} onChange={(id) => open(id)} label="Topic" />
          )}
          {nav === 'tabs' && params.length > 0 && <Sep />}
          {params.map((q) => (
            <Slider key={`${sceneId}/${medium}/${q.key}`} name={q.label} value={p[q.key] ?? q.def} min={q.min} max={q.max} step={q.step} format={q.show} onChange={(v) => setP((o) => ({ ...o, [q.key]: v }))} />
          ))}
          {(scene.again || scene.sound) && <Sep />}
          {scene.again && (
            <Chip onClick={() => setRun((r) => r + 1)} label="Start this scene again">
              Again
            </Chip>
          )}
          {scene.sound && (
            <Chip on={listen} onClick={() => setListen((l) => !l)} label={listen ? 'Stop the sound' : 'Play the sound'}>
              Listen
            </Chip>
          )}
        </>
      }
      stage={
        <>
          <canvas ref={canvas} className="plot" aria-hidden />
          <div className="plate" ref={plate}>
            {nav === 'dial' && (
              <nav className="dial" aria-label="Equations">
                <button type="button" className="hop prev" disabled={index === 0} onClick={() => go(-1)} aria-label={`Previous: ${prev.name}`}>
                  <Chevron flip />
                  <span>{prev.name}</span>
                </button>
                <div className="eras" role="radiogroup" aria-label="Equation">
                  {SCENES.map((s, i) => (
                    <button
                      key={s.id}
                      ref={(el) => {
                        dots.current[i] = el
                      }}
                      role="radio"
                      aria-checked={s === scene}
                      aria-label={`${s.name}, ${when(s.year)}`}
                      tabIndex={s === scene ? 0 : -1}
                      className={s.away ? 'away' : undefined}
                      style={{ '--i': i } as CSSProperties}
                      onClick={() => open(s.id)}
                      onKeyDown={(e) => step(e, i)}
                    >
                      <span className="tip" aria-hidden>
                        <b>{i + 1}</b> {s.name} <i>{when(s.year)}</i>
                      </span>
                    </button>
                  ))}
                </div>
                <button type="button" className="hop next" disabled={index === SCENES.length - 1} onClick={() => go(1)} aria-label={`Next: ${next.name}`}>
                  <span>{next.name}</span>
                  <Chevron />
                </button>
              </nav>
            )}
            <h2>
              {nav === 'dial' && (
                <span className="nth">
                  {index + 1}
                  <small>/{SCENES.length}</small>
                </span>
              )}
              {scene.name}
            </h2>
            <div className="eq" role="math" aria-label={scene.name} dangerouslySetInnerHTML={eq} />
            {scene.who && (
              <p className="who">
                {scene.who}, {when(scene.year)}
              </p>
            )}
            <div className="ways">
              {scene.media.length > 1 && (
                <Segmented
                  value={medium}
                  options={scene.media.map((x) => [x.id, x.label] as const)}
                  onChange={(m) => open(sceneId, m)}
                  label="Setting"
                />
              )}
              <button type="button" className="hop explain" onClick={openGuide}>
                How it works
              </button>
            </div>
          </div>
          {scene.away && (
            <div className="elsewhere">
              <p>{scene.away.note}</p>
              <code>
                <a href={`https://${scene.away.link}`}>{scene.away.link}</a>
              </code>
              <pre>{scene.away.run.join('\n')}</pre>
            </div>
          )}
        </>
      }
      readout={
        facts > 0 && (
          <>
            {shown.map((s, i) => (
              <FactLine key={`${i} ${s.fact.label}`} s={s} />
            ))}
            {live.map((f, i) => (
              <FactLine key={`live ${i} ${f.label}`} s={{ fact: f, text: f.value, kind: f.kind }} />
            ))}
          </>
        )
      }
    />
  )
}
