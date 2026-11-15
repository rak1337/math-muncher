// One clock for every animation, so a single switch stops them all. While paused, time stands
// still: frames keep drawing (hover and palette changes still show) but nothing advances, and on
// resume everything carries on from where it stopped.
import { useSyncExternalStore } from 'react'

let paused = false
let frozenAt = 0
let lost = 0
const listeners = new Set<() => void>()

/** Animation time in milliseconds: like `performance.now()`, minus every paused stretch. */
export const clock = () => (paused ? frozenAt : performance.now()) - lost

export const isPaused = () => paused

export function setPaused(p: boolean) {
  if (p === paused) return
  if (p) frozenAt = performance.now()
  else lost += performance.now() - frozenAt
  paused = p
  document.documentElement.toggleAttribute('data-paused', p)
  listeners.forEach((l) => l())
}

export const togglePaused = () => setPaused(!paused)

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const usePaused = () => useSyncExternalStore(subscribe, isPaused)
