// What a world is showing right now, for the guide: the scene it is in and the last thing the
// reader touched. Worlds write here; only the guide panel reads, so a pointer move never
// re-renders the shell.
import { useEffect, useState, useSyncExternalStore } from 'react'

export type Value = number | string | boolean | null
/** The last thing the reader did: a kind the guide knows how to explain, and its values. */
export interface Moment {
  kind: string
  v: Record<string, Value>
}
export interface Now {
  world: string
  topic: string
  /** The scene's settings, for explanations that depend on them. */
  state: Record<string, Value>
  moment: Moment | null
}

let now: Now | null = null
let key = ''
const listeners = new Set<() => void>()

function publish(next: Now | null) {
  const k = JSON.stringify(next)
  if (k === key) return
  key = k
  now = next
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useNow = () => useSyncExternalStore(subscribe, () => now)

/**
 * A world says which scene it is in, its settings, and what was last touched. Values are
 * compared by content, so passing fresh objects each render costs nothing.
 */
export function useGuide(world: string, topic: string, state: Record<string, Value> = {}, moment: Moment | null = null) {
  const k = JSON.stringify([world, topic, state, moment])
  useEffect(() => {
    const [w, t, s, m] = JSON.parse(k) as [string, string, Record<string, Value>, Moment | null]
    publish({ world: w, topic: t, state: s, moment: m })
  }, [k])
  useEffect(() => () => publish(null), [world])
}

/**
 * The last non-empty value, so a reading made by pointing survives the pointer moving off the
 * stage towards the guide. It forgets when `reset` changes.
 */
export function useLast<T>(value: T | null, reset: string): T | null {
  const [last, setLast] = useState<T | null>(null)
  const k = JSON.stringify(value)
  useEffect(() => setLast(null), [reset])
  useEffect(() => {
    if (value != null) setLast(value)
  }, [k])
  return value ?? last
}

/** Ask the guide panel to open, from a button inside a world. */
export const openGuide = () => dispatchEvent(new Event('omd:guide'))
