// Hash routing: #/world?key=value. The old explorer link (#f=…) opens Curves.
import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'

export interface Route {
  world: string | null
  query: URLSearchParams
}

export function parseHash(h = location.hash): Route {
  const s = h.replace(/^#/, '')
  if (/^f=/.test(s)) return { world: 'curves', query: new URLSearchParams(s) }
  const m = s.match(/^\/([a-z]+)\??(.*)$/)
  return m ? { world: m[1], query: new URLSearchParams(m[2]) } : { world: null, query: new URLSearchParams() }
}

const EVENT = 'omd:route'
const encode = (q: URLSearchParams) => q.toString().replace(/\+/g, '%20')

export function go(world: string | null, query?: Record<string, string>) {
  const q = query ? encode(new URLSearchParams(query)) : ''
  history.pushState(null, '', world ? `#/${world}${q ? `?${q}` : ''}` : `${location.pathname}${location.search}`)
  dispatchEvent(new Event(EVENT))
}

type Swap = (apply: () => void, world: string | null) => void
let swap: Swap = (apply) => apply()

/** Lets the shell wrap every change of world, however it was asked for, in a transition. */
export const onSwap = (s: Swap) => {
  swap = s
}

export function useRoute(): Route {
  const [r, setR] = useState(parseHash)
  useEffect(() => {
    let world = parseHash().world
    const on = () => {
      const next = parseHash()
      if (next.world === world) return setR(next)
      world = next.world
      swap(() => flushSync(() => setR(next)), next.world)
    }
    addEventListener('hashchange', on)
    addEventListener('popstate', on)
    addEventListener(EVENT, on)
    return () => {
      removeEventListener('hashchange', on)
      removeEventListener('popstate', on)
      removeEventListener(EVENT, on)
    }
  }, [])
  return r
}

/** Keeps a world's state in the URL so any moment can be shared. */
export function useShare(world: string, state: Record<string, string | number | boolean | null | undefined>) {
  const key = JSON.stringify(state)
  useEffect(() => {
    const t = setTimeout(() => {
      if (parseHash().world !== world) return
      const q = new URLSearchParams()
      for (const [k, v] of Object.entries(JSON.parse(key) as Record<string, unknown>)) {
        if (v === null || v === undefined || v === false) continue
        q.set(k, typeof v === 'number' ? String(Number(v.toPrecision(8))) : String(v))
      }
      const s = encode(q)
      history.replaceState(null, '', `#/${world}${s ? `?${s}` : ''}`)
    }, 300)
    return () => clearTimeout(t)
  }, [world, key])
}

export function qnum(q: URLSearchParams, key: string, d: number, lo = -Infinity, hi = Infinity): number {
  const raw = q.get(key)
  const v = raw === null || raw === '' ? NaN : Number(raw)
  return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d
}

export function qstr<T extends string>(q: URLSearchParams, key: string, d: T, allowed?: readonly T[]): T {
  const v = q.get(key)
  if (v === null) return d
  if (allowed && !allowed.includes(v as T)) return d
  return v.slice(0, 2000) as T
}
