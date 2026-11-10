import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AppearanceMenu, useAppearance } from '@omd/appearance'
import { Atlas } from './atlas/Atlas.tsx'
import { GLYPHS } from './atlas/glyphs.ts'
import { type Inks, readInks } from './lib/color.ts'
import { fit, reducedMotion, useFrame } from './lib/hooks.ts'
import { DISCOVERIES, onDiscovery, visit } from './lib/journal.ts'
import { go, useRoute } from './lib/route.ts'
import { InksContext } from './lib/ui.tsx'
import { byId, neighbours, VIEWS } from './worlds/registry.ts'

export function App() {
  const [appearance, setAppearance] = useAppearance()
  const [inks, setInks] = useState<Inks | null>(null)
  const route = useRoute()
  const world = route.world && VIEWS[route.world] ? route.world : null
  const origin = useRef<[number, number] | null>(null)
  const portal = useRef<HTMLDivElement>(null)

  // Inks follow the palette; useAppearance applies its classes in an effect that runs first.
  useEffect(() => setInks(readInks()), [appearance.palette])

  useEffect(() => {
    if (world) visit(world)
    document.title = world ? `${byId(world)!.name} · Dimensions` : 'Dimensions'
  }, [world])

  // Entering a world opens it as a growing circle from wherever it was chosen.
  useLayoutEffect(() => {
    const el = portal.current
    if (!el || reducedMotion()) return
    const [x, y] = origin.current ?? [innerWidth / 2, innerHeight / 2]
    origin.current = null
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    el.animate(
      world
        ? [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${far}px at ${x}px ${y}px)` }]
        : [{ opacity: 0, transform: 'scale(1.04)' }, { opacity: 1, transform: 'none' }],
      { duration: world ? 720 : 420, easing: 'cubic-bezier(.65,0,.35,1)' },
    )
  }, [world])

  const enter = (id: string, x: number, y: number) => {
    origin.current = [x, y]
    go(id)
  }

  if (!inks) return null
  return (
    <InksContext.Provider value={inks}>
      <div className="app">
        <header className="bar">
          <a
            className="brand"
            href="/"
            onClick={(e) => {
              e.preventDefault()
              go(null)
            }}
            aria-label="Atlas of worlds"
          >
            <img src="/mark.svg" alt="" width="26" height="26" />
            <span>Dimensions</span>
          </a>
          {world && (
            <div className="crumbs">
              <h1>{byId(world)!.name}</h1>
              <nav className="doors" aria-label="Nearby worlds">
                {neighbours(world).map((n) => (
                  <Door key={n.id} id={n.id} name={n.name} onEnter={enter} />
                ))}
              </nav>
            </div>
          )}
          <AppearanceMenu value={appearance} onChange={setAppearance} />
        </header>
        <div className="portal" ref={portal} key={world ?? 'atlas'}>
          {world ? (
            <Suspense fallback={<div className="loading" aria-busy="true" />}>
              <WorldView id={world} query={route.query} />
            </Suspense>
          ) : (
            <Atlas onEnter={enter} />
          )}
        </div>
        <Toasts />
      </div>
    </InksContext.Provider>
  )
}

function WorldView({ id, query }: { id: string; query: URLSearchParams }) {
  const View = VIEWS[id] as React.ComponentType<{ query: URLSearchParams }>
  // The query is read once, on entry; later changes come from the world itself.
  const [q] = useState(query)
  return <View query={q} />
}

/** A neighbouring world, shown as its own small living glyph. */
function Door({ id, name, onEnter }: { id: string; name: string; onEnter: (id: string, x: number, y: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [hot, setHot] = useState(false)
  const k = readInksCached()
  useFrame((t) => {
    const c = canvas.current
    if (!c) return
    const g = fit(c, 28, 28)
    g.clearRect(0, 0, 28, 28)
    g.save()
    g.translate(14, 14)
    g.beginPath()
    g.arc(0, 0, 13, 0, Math.PI * 2)
    g.clip()
    GLYPHS[id]?.(g, t * (hot ? 2 : 0.6), 11, k)
    g.restore()
  }, true)
  return (
    <button
      className="door"
      aria-label={name}
      title={name}
      onPointerEnter={() => setHot(true)}
      onPointerLeave={() => setHot(false)}
      onClick={(e) => {
        const b = e.currentTarget.getBoundingClientRect()
        onEnter(id, b.left + b.width / 2, b.top + b.height / 2)
      }}
    >
      <canvas ref={canvas} aria-hidden style={{ width: 28, height: 28 }} />
      <span>{name}</span>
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
