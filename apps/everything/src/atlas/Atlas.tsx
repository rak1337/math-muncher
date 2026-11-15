// The atlas: every world as a living node on one map, joined by the ideas they share.
import { useEffect, useMemo, useRef, useState } from 'react'
import { css, mix } from '../lib/color.ts'
import { fit, reducedMotion, useFrame, useSize } from '../lib/hooks.ts'
import { DISCOVERIES, useJournal } from '../lib/journal.ts'
import { useInks } from '../lib/ui.tsx'
import { EDGES, WORLDS } from '../worlds/registry.ts'
import { GLYPHS } from './glyphs.ts'
import { clock } from '../lib/clock.ts'

const TAU = Math.PI * 2

interface Placed {
  x: number
  y: number
  r: number
}

function place(w: number, h: number): Placed[] {
  const portrait = h > w * 1.1
  const r = Math.max(20, Math.min(40, Math.min(w, h) * 0.05))
  const ax = (w / 2 - r * 1.8) * 0.98
  // The counter along the foot keeps its own strip.
  const field = h - 44
  const ay = (field / 2 - r * 2.2) * 0.96
  const out = WORLDS.map((n) => {
    const [u, v] = portrait ? [n.y, n.x] : [n.x, n.y]
    // Everything is the centre of the map, and a little larger than the rest.
    return { x: w / 2 + u * ax, y: field / 2 + v * ay, r: n.id === 'everything' ? r * 1.4 : r }
  })
  // Narrow screens squeeze the map, so nudge apart any two nodes whose circles or labels touch.
  const box = (i: number) => {
    const { x, y, r } = out[i]
    const half = Math.max(r, WORLDS[i].name.length * 4.6) + 4
    return [x - half, y - r - 4, x + half, y + r + 30] as const
  }
  for (let pass = 0; pass < 40; pass++) {
    let moved = false
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) {
        const a = box(i)
        const b = box(j)
        const ox = Math.min(a[2], b[2]) - Math.max(a[0], b[0])
        const oy = Math.min(a[3], b[3]) - Math.max(a[1], b[1])
        if (ox <= 0 || oy <= 0) continue
        moved = true
        // Push along the cheaper axis; the centre node stays put.
        const [k, d] = ox < oy ? (['x', ox] as const) : (['y', oy] as const)
        const s = Math.sign(out[j][k] - out[i][k]) || 1
        const fi = WORLDS[i].id === 'everything' ? 0 : WORLDS[j].id === 'everything' ? 2 : 1
        out[i][k] -= s * (d / 2 + 1) * fi
        out[j][k] += s * (d / 2 + 1) * (2 - fi)
      }
    for (const [i, n] of out.entries()) {
      const half = Math.max(n.r * 1.4, WORLDS[i].name.length * 4.6 + 6)
      n.x = Math.min(w - half, Math.max(half, n.x))
      n.y = Math.min(field - n.r - 30, Math.max(n.r + 44, n.y))
    }
    if (!moved) break
  }
  return out
}

export function Atlas({ onEnter }: { onEnter: (id: string, x: number, y: number) => void }) {
  const k = useInks()
  const journal = useJournal()
  const [ref, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [sheet, setSheet] = useState(false)
  const pointer = useRef<[number, number]>([0, 0])
  const born = useRef(clock())
  const still = useMemo(reducedMotion, [])
  const nodes = useMemo(() => place(size.w, size.h), [size])
  const index = useMemo(() => new Map(WORLDS.map((w, i) => [w.id, i])), [])
  const edges = useMemo(() => EDGES.map(([a, b]) => [index.get(a)!, index.get(b)!] as const), [index])
  const comets = useRef(
    Array.from({ length: 5 }, () => ({ e: Math.floor(Math.random() * EDGES.length), u: Math.random(), v: 0.05 + Math.random() * 0.08, dir: Math.random() < 0.5 ? 1 : -1 })),
  )
  const visited = useMemo(() => new Set(journal.visited), [journal.visited])
  const found = Object.keys(journal.found).filter((id) => DISCOVERIES[id]).length
  const total = Object.keys(DISCOVERIES).length

  // Where each node is drawn this frame: drifting, with pointer parallax.
  const live = (i: number, t: number): [number, number] => {
    const n = nodes[i]
    if (!n) return [0, 0]
    const d = 0.4 + ((i * 37) % 10) / 16
    const [px, py] = pointer.current
    const drift = still ? 0 : 1
    return [n.x + Math.sin(t * 0.21 + i * 1.7) * 5 * drift - px * 14 * d, n.y + Math.cos(t * 0.17 + i * 2.3) * 5 * drift - py * 14 * d]
  }

  const domRefs = useRef<(HTMLButtonElement | null)[]>([])

  useFrame((t, dt) => {
    const c = canvas.current
    if (!c || size.w === 0) return
    const g = fit(c, size.w, size.h)
    g.clearRect(0, 0, size.w, size.h)
    const age = still ? 99 : (clock() - born.current) / 1000
    const pos = nodes.map((_, i) => live(i, t))
    pos.forEach(([x, y], i) => {
      const el = domRefs.current[i]
      if (el) el.style.transform = `translate(${x}px, ${y}px)`
    })

    // Edges: bowed arcs that draw themselves in.
    const ctrl = (a: number, b: number): [number, number] => {
      const [x1, y1] = pos[a]
      const [x2, y2] = pos[b]
      const mx = (x1 + x2) / 2
      const my = (y1 + y2) / 2
      const bow = 0.12
      return [mx - (y2 - y1) * bow, my + (x2 - x1) * bow]
    }
    const at = (a: number, b: number, u: number): [number, number] => {
      const [x1, y1] = pos[a]
      const [x2, y2] = pos[b]
      const [cx, cy] = ctrl(a, b)
      const v = 1 - u
      return [v * v * x1 + 2 * v * u * cx + u * u * x2, v * v * y1 + 2 * v * u * cy + u * u * y2]
    }
    edges.forEach(([a, b], j) => {
      const grow = Math.max(0, Math.min(1, (age - 0.5 - j * 0.03) / 0.9))
      if (grow <= 0) return
      const lit = hover !== null && (a === hover || b === hover)
      const seen = visited.has(WORLDS[a].id) && visited.has(WORLDS[b].id)
      g.strokeStyle = css(lit ? k.warm : k.mid, lit ? 0.55 : seen ? 0.22 : 0.1)
      g.lineWidth = lit ? 1.4 : 1
      g.beginPath()
      const steps = 24
      for (let s = 0; s <= steps * grow; s++) {
        const [x, y] = at(a, b, s / steps)
        if (s === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.stroke()
      if (lit && !still) {
        // Pulses travel away from the hovered world toward its neighbours.
        for (let p = 0; p < 3; p++) {
          let u = (t * 0.6 + p / 3) % 1
          if (b === hover) u = 1 - u
          const [x, y] = at(a, b, u)
          g.fillStyle = css(k.warm, Math.sin(u * Math.PI) * 0.9)
          g.beginPath()
          g.arc(x, y, 2.2, 0, TAU)
          g.fill()
        }
      }
    })

    // Comets wander the network on their own.
    if (!still && age > 1.5) {
      for (const cm of comets.current) {
        cm.u += cm.v * dt * cm.dir
        if (cm.u > 1 || cm.u < 0) {
          const [a, b] = edges[cm.e]
          const end = cm.u > 1 ? b : a
          const next = edges.map((e, j) => [e, j] as const).filter(([e]) => e[0] === end || e[1] === end)
          const [e, j] = next[Math.floor(Math.random() * next.length)]
          cm.e = j
          cm.dir = e[0] === end ? 1 : -1
          cm.u = cm.dir === 1 ? 0 : 1
        }
        const [a, b] = edges[cm.e]
        for (let s = 0; s < 8; s++) {
          const u = cm.u - s * 0.012 * cm.dir
          if (u < 0 || u > 1) break
          const [x, y] = at(a, b, u)
          g.fillStyle = css(k.cool, (1 - s / 8) * 0.55)
          g.beginPath()
          g.arc(x, y, 1.6 - s * 0.12, 0, TAU)
          g.fill()
        }
      }
    }

    // Nodes: a halo, a ring, and the world's own living glyph inside.
    pos.forEach(([x, y], i) => {
      const n = nodes[i]
      const appear = Math.max(0, Math.min(1, (age - i * 0.045) / 0.6))
      if (appear <= 0) return
      const e = 1 - (1 - appear) ** 3
      const seen = visited.has(WORLDS[i].id)
      const hot = hover === i
      const r = n.r * (0.6 + 0.4 * e) * (hot ? 1.12 : 1)
      g.save()
      g.globalAlpha = e
      g.translate(x, y)
      const halo = g.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.2)
      halo.addColorStop(0, css(seen ? k.cool : k.mid, hot ? 0.22 : seen ? 0.1 : 0.05))
      halo.addColorStop(1, css(k.cool, 0))
      g.fillStyle = halo
      g.beginPath()
      g.arc(0, 0, r * 2.2, 0, TAU)
      g.fill()
      g.fillStyle = css(mix(k.base, k.mid, 0.06))
      g.beginPath()
      g.arc(0, 0, r, 0, TAU)
      g.fill()
      g.strokeStyle = css(hot ? k.warm : k.mid, hot ? 0.9 : seen ? 0.5 : 0.22)
      g.lineWidth = hot ? 1.6 : 1
      g.stroke()
      g.beginPath()
      g.arc(0, 0, r - 2, 0, TAU)
      g.clip()
      g.globalAlpha = e * (seen || hot ? 1 : 0.5)
      GLYPHS[WORLDS[i].id]?.(g, still ? 1.3 : t * (hot ? 1.8 : 1) + i, r * 0.78, k)
      g.restore()
    })
  }, size.w > 0)

  useEffect(() => {
    const move = (e: PointerEvent) => {
      pointer.current = [e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5]
    }
    addEventListener('pointermove', move)
    return () => removeEventListener('pointermove', move)
  }, [])

  const wander = () => {
    const pool = WORLDS.map((w, i) => [w, i] as const).filter(([w]) => !visited.has(w.id))
    const pick = (pool.length ? pool : WORLDS.map((w, i) => [w, i] as const))[Math.floor(Math.random() * (pool.length || WORLDS.length))]
    const [x, y] = live(pick[1], clock() / 1000)
    const r = ref.current!.getBoundingClientRect()
    onEnter(pick[0].id, r.left + x, r.top + y)
  }

  return (
    <div className="atlas" ref={ref}>
      <canvas ref={canvas} className="atlas-canvas" aria-hidden style={{ width: size.w, height: size.h }} />
      <nav className="atlas-nodes" aria-label="Worlds">
        {WORLDS.map((w, i) => (
          <button
            key={w.id}
            ref={(el) => {
              domRefs.current[i] = el
            }}
            className={`node${visited.has(w.id) ? ' seen' : ''}`}
            style={{ '--r': `${nodes[i]?.r ?? 30}px`, '--i': i } as React.CSSProperties}
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            onClick={(e) => {
              const b = e.currentTarget.getBoundingClientRect()
              onEnter(w.id, b.left + b.width / 2, b.top + b.height / 2)
            }}
          >
            <span>{w.name}</span>
          </button>
        ))}
      </nav>
      <div className="atlas-bar">
        <button className="chip" onClick={() => setSheet(true)} aria-haspopup="dialog">
          <span className="mono">
            {journal.visited.filter((v) => WORLDS.some((w) => w.id === v)).length}/{WORLDS.length}
          </span>
          <span aria-hidden>·</span>
          <span className="mono">
            {found} ✦
          </span>
        </button>
        <button className="chip wander" onClick={wander}>
          Wander
        </button>
      </div>
      {sheet && <Journal onClose={() => setSheet(false)} total={total} />}
    </div>
  )
}

function Journal({ onClose, total }: { onClose: () => void; total: number }) {
  const journal = useJournal()
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    close.current?.focus()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [onClose])
  return (
    <div className="sheet-wrap" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Journal">
        <header>
          <h2>Journal</h2>
          <span className="mono muted">
            {Object.keys(journal.found).length}/{total}
          </span>
          <button ref={close} className="chip" onClick={onClose}>
            Close
          </button>
        </header>
        <ul>
          {WORLDS.map((w) => {
            const items = Object.entries(DISCOVERIES).filter(([, d]) => d.world === w.id)
            return (
              <li key={w.id}>
                <h3>{w.name}</h3>
                <div>
                  {items.map(([id, d]) =>
                    journal.found[id] ? (
                      <span key={id} className="found">
                        ✦ {d.label}
                      </span>
                    ) : (
                      <span key={id} className="hidden" aria-label="Not yet found">
                        ✧ ?
                      </span>
                    ),
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
