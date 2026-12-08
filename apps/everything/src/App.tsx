import { Suspense, useEffect, useRef, useState } from 'react'
import { AppearanceMenu, useAppearance } from '@omd/appearance'
import { Atlas } from './atlas/Atlas.tsx'
import { GLYPHS } from './atlas/glyphs.ts'
import { type Inks, readInks } from './lib/color.ts'
import { fit, reducedMotion, useFrame } from './lib/hooks.ts'
import { DISCOVERIES, onDiscovery, visit } from './lib/journal.ts'
import { PauseToggle } from './lib/Pause.tsx'
import { setPaused } from './lib/clock.ts'
import { Guide } from './lib/Guide.tsx'
import { go, onSwap, parseHash, useRoute } from './lib/route.ts'
import { InksContext, ToolSlot } from './lib/ui.tsx'
import { byId, isWorld, load, neighbours, viewOf, WORLDS } from './worlds/registry.ts'

const IN = 'cubic-bezier(.77,0,.175,1)'
const SETTLE = 'cubic-bezier(.32,.72,0,1)'

export function App() {
  const [appearance, setAppearance] = useAppearance()
  const [inks, setInks] = useState<Inks | null>(null)
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const route = useRoute()
  const world = isWorld(route.world) ? route.world : null
  const origin = useRef<[number, number] | null>(null)

  // Inks follow the palette; useAppearance applies its classes in an effect that runs first.
  useEffect(() => setInks(readInks()), [appearance.palette])
  // A pause belongs to the world it was made in; leaving lets everything run again.
  useEffect(() => setPaused(false), [world])

  useEffect(() => {
    if (world) visit(world)
    document.title = world && world !== 'everything' ? `${byId(world)!.name} · Everything` : 'Everything'
  }, [world])

  useEffect(() => {
    onSwap((apply, next) => travel(apply, isWorld(next), origin.current))
    // Fetch every world once the atlas has settled, so that portals never show a spinner.
    const t = setTimeout(() => WORLDS.forEach((w) => void load(w.id)), 1500)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !parseHash().world) return
      if ((e.target as HTMLElement).closest?.('input,textarea,[contenteditable]')) return
      if (document.querySelector('.omd-appearance [role=dialog], .guide')) return
      go(null)
    }
    // Capture, so an open appearance menu is still there to be seen before it closes itself.
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [])

  const enter = (id: string, x: number, y: number) => {
    origin.current = [x, y]
    void load(id).then(() => go(id))
  }

  if (!inks) return null
  return (
    <InksContext.Provider value={inks}>
      <ToolSlot.Provider value={slot}>
        <div className="app">
          <header className="bar">
            <div className="brand">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault()
                  go(null)
                }}
                aria-label="Atlas of worlds"
                title="Atlas"
              >
                <img src="/mark.svg" alt="" width="26" height="26" />
              </a>
              <h1>{world ? byId(world)!.name : 'Everything'}</h1>
            </div>
            <div className="tool-slot" ref={setSlot} />
            <div className="bar-end">
              {!world && <a className="home-link" href="https://rakshak.dev" title="Rakshak D S: more projects">rakshak.dev</a>}
              {world && <PauseToggle />}
              {world && <Guide world={world} />}
              <AppearanceMenu value={appearance} onChange={setAppearance} />
            </div>
          </header>
          <main className="portal" key={world ?? 'atlas'}>
            {world ? (
              <>
                <Suspense fallback={<div className="loading" aria-busy="true" />}>
                  <WorldView id={world} query={route.query} />
                </Suspense>
                <nav className="doors" aria-label="Nearby worlds">
                  {neighbours(world).map((n, i) => (
                    <Door key={n.id} id={n.id} name={n.name} index={i} onEnter={enter} />
                  ))}
                </nav>
              </>
            ) : (
              <Atlas onEnter={enter} />
            )}
          </main>
          <div className="omd-veil" aria-hidden />
          <Toasts />
        </div>
      </ToolSlot.Provider>
    </InksContext.Provider>
  )
}

let crossings = 0

/**
 * Crossing into a world: the old view is pulled towards the point that was chosen while the
 * new one opens from it. Leaving folds the world back into that point.
 */
function travel(apply: () => void, entering: boolean, at: [number, number] | null) {
  if (!document.startViewTransition || reducedMotion()) return apply()
  const [x, y] = at ?? [innerWidth / 2, innerHeight / 2]
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  const open = [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`]
  const crossing = ++crossings
  document.documentElement.classList.toggle('leaving', !entering)
  const t = document.startViewTransition(apply)
  void t.ready.then(() => {
    const play = (pseudo: string, frames: Keyframe[], duration: number, easing: string) =>
      document.documentElement.animate(frames, { pseudoElement: pseudo, duration, easing, fill: 'both' })
    const from = `${x}px ${y}px`
    const OLD = '::view-transition-old(root)'
    const NEW = '::view-transition-new(root)'
    if (entering) {
      play(NEW, [{ clipPath: open[0], transform: 'scale(.94)', transformOrigin: from }, { clipPath: open[1], transform: 'none', transformOrigin: from }], 560, IN)
      play(OLD, [{ transform: 'none', opacity: 1, transformOrigin: from }, { transform: 'scale(1.3)', opacity: 0.35, transformOrigin: from }], 560, IN)
    } else {
      play(OLD, [{ clipPath: open[1], transform: 'none', transformOrigin: from }, { clipPath: open[0], transform: 'scale(.92)', transformOrigin: from }], 380, SETTLE)
      play(NEW, [{ transform: 'scale(1.08)', opacity: 0.5, transformOrigin: from }, { transform: 'none', opacity: 1, transformOrigin: from }], 380, SETTLE)
    }
  }).catch(() => {})
  // A second crossing skips the first; only the latest may clear the class.
  void t.finished.finally(() => {
    if (crossing === crossings) document.documentElement.classList.remove('leaving')
  })
}

function WorldView({ id, query }: { id: string; query: URLSearchParams }) {
  const View = viewOf(id)
  // The query is read once, on entry; later changes come from the world itself.
  const [q] = useState(query)
  return <View query={q} />
}

/** A neighbouring world, shown as its own small living glyph. */
function Door({ id, name, index, onEnter }: { id: string; name: string; index: number; onEnter: (id: string, x: number, y: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [hot, setHot] = useState(false)
  const k = readInksCached()
  useFrame((t) => {
    const c = canvas.current
    if (!c) return
    const g = fit(c, 42, 42)
    g.clearRect(0, 0, 42, 42)
    g.save()
    g.translate(21, 21)
    g.beginPath()
    g.arc(0, 0, 20, 0, Math.PI * 2)
    g.clip()
    GLYPHS[id]?.(g, t * (hot ? 2 : 0.6), 17, k)
    g.restore()
  }, true)
  return (
    <button
      className="door"
      style={{ '--i': index } as React.CSSProperties}
      onPointerEnter={() => setHot(true)}
      onPointerLeave={() => setHot(false)}
      onClick={(e) => {
        const b = e.currentTarget.getBoundingClientRect()
        onEnter(id, b.left + b.width / 2, b.top + b.height / 2)
      }}
    >
      <canvas ref={canvas} aria-hidden style={{ width: 42, height: 42 }} />
      <span className="door-name">{name}</span>
    </button>
  )
}

let cached: { key: string; inks: Inks } | null = null
function readInksCached(): Inks {
  const key = document.documentElement.className
  if (cached?.key !== key) cached = { key, inks: readInks() }
  return cached.inks
}

function Toasts() {
  const [items, setItems] = useState<{ id: string; n: number }[]>([])
  useEffect(() => {
    let n = 0
    return onDiscovery((id) => {
      const item = { id, n: n++ }
      setItems((s) => [...s, item])
      setTimeout(() => setItems((s) => s.filter((x) => x !== item)), 3600)
    })
  }, [])
  return (
    <div className="toasts" aria-live="polite">
      {items.map((t) => (
        <div key={t.n} className="toast">
          <span className="spark" aria-hidden>
            ✦
          </span>
          {DISCOVERIES[t.id].label}
        </div>
      ))}
    </div>
  )
}
