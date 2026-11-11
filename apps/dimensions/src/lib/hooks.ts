import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Size } from './view.ts'
import { clock } from './clock.ts'

/** Tracks an element's content size. */
export function useSize<T extends HTMLElement>(): [RefObject<T | null>, Size] {
  const ref = useRef<T>(null)
  const [size, setSize] = useState<Size>({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      const r = e.contentRect
      setSize((s) => (s.w === Math.floor(r.width) && s.h === Math.floor(r.height) ? s : { w: Math.floor(r.width), h: Math.floor(r.height) }))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, size]
}

/** Sizes a canvas for the device pixel ratio and returns a context in CSS pixels. */
export function fit(c: HTMLCanvasElement, w: number, h: number, cap = 2): CanvasRenderingContext2D {
  const dpr = Math.min(window.devicePixelRatio || 1, cap)
  const W = Math.max(1, Math.round(w * dpr))
  const H = Math.max(1, Math.round(h * dpr))
  if (c.width !== W) c.width = W
  if (c.height !== H) c.height = H
  const g = c.getContext('2d')!
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  return g
}

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * requestAnimationFrame loop; `cb` gets seconds since start and seconds since last frame, both on
 * the shared clock, so while paused it still draws but `t` holds and `dt` is 0.
 */
export function useFrame(cb: (t: number, dt: number) => void, on = true) {
  const fn = useLatest(cb)
  useEffect(() => {
    if (!on) return
    let id = 0
    const start = clock()
    let last = start
    const tick = () => {
      const now = clock()
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (!document.hidden) fn.current((now - start) / 1000, dt)
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [on, fn])
}

export function useLatest<T>(v: T) {
  const r = useRef(v)
  r.current = v
  return r
}

export function useDebounced<T>(v: T, ms: number): T {
  const [d, setD] = useState(v)
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms)
    return () => clearTimeout(t)
  }, [v, ms])
  return d
}

/** Oscillates a value across [min, max] while `on`, starting from its current value. */
export function useSweep(on: boolean, value: number, min: number, max: number, set: (v: number) => void, speed = 0.6) {
  const start = useRef({ value, t0: 0 })
  if (!on) start.current = { value, t0: 0 }
  useFrame((t) => {
    if (start.current.t0 === 0) start.current.t0 = t || 1e-9
    const mid = (min + max) / 2
    const amp = (max - min) / 2
    const phase = Math.asin(Math.max(-1, Math.min(1, (start.current.value - mid) / amp)))
    set(Number((mid + amp * Math.sin(phase + (t - start.current.t0) * speed)).toFixed(4)))
  }, on)
}
