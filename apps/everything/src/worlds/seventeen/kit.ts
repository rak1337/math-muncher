// What every scene of Seventeen is made of, and the small canvas helpers they share.
import type { Formatted } from '@omd/math-core'
import type { Inks, RGB } from '../../lib/color.ts'
import { css } from '../../lib/color.ts'

export type Kind = 'exact' | 'numerical' | 'sampled'
export type P = Record<string, number>

export interface Param {
  key: string
  label: string
  min: number
  max: number
  step: number
  def: number
  /** How the value is printed beside its slider. */
  show?: (v: number) => string
}

/** One way of seeing the equation at work. Its own parameters replace the scene's. */
export interface Medium {
  id: string
  label: string
  params?: Param[]
}

/**
 * A standing result. `expr` is evaluated by the engine with the parameters as its
 * variables (single letters or subscripted names only); `value` is text already known.
 */
export interface Fact {
  label: string
  expr?: string
  env?: P
  value?: string
  /** Shown as typeset mathematics in place of `value`. */
  math?: Formatted
  unit?: string
  digits?: number
  /** Multiplies the engine's value before printing, for unit changes. */
  scale?: number
  kind?: Kind
  swatch?: 'cool' | 'mid' | 'warm'
}

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export interface Ctx {
  g: CanvasRenderingContext2D
  /** The free part of the stage, clear of the plate and the readout. */
  box: Box
  W: number
  H: number
  /** Seconds since the scene or medium was opened, on the shared clock. */
  t: number
  dt: number
  k: Inks
  p: P
  m: string
  /** Kept across frames; emptied when the scene, medium or a parameter's reset changes. */
  mem: Record<string, unknown>
  /** What `load` returned, once it has. */
  data: unknown
  still: boolean
}

export interface Scene {
  id: string
  name: string
  /** A shorter name for a toolbar. */
  short?: string
  who: string
  /** Negative for BC. */
  year: number
  /** The equation as MathML, without the outer element. */
  eq: string
  media: Medium[]
  params?: Param[]
  facts: (p: P, m: string, data: unknown) => Fact[]
  /** Facts that change as the scene runs, read a few times a second. */
  live?: (mem: Record<string, unknown>, p: P, m: string) => Fact[]
  /** Engine work the drawing needs, redone when the parameters change. */
  load?: (p: P, m: string) => Promise<unknown>
  draw: (c: Ctx) => void
  /** Only a pointer to another project; nothing is drawn. */
  away?: { note: string; path: string; run: string[] }
  /** Partials to play, as [frequency in Hz, amplitude], when the reader asks to listen. */
  sound?: (p: P, m: string) => [number, number][]
  /** The scene runs from a starting state the reader may want to see again. */
  again?: boolean
}

export const paramsOf = (s: Scene, m: string): Param[] => s.media.find((x) => x.id === m)?.params ?? s.params ?? []

export const TAU = Math.PI * 2
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (t: number) => {
  t = clamp(t, 0, 1)
  return t * t * (3 - 2 * t)
}
/** A strong ease in and out, for things moving on screen. */
export const ease = (t: number) => {
  t = clamp(t, 0, 1)
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}

let family = ''
export function font(size: number, weight = 400, italic = false, mono = false) {
  if (!family) {
    const s = getComputedStyle(document.documentElement)
    family = s.getPropertyValue('--font').trim() || 'system-ui, sans-serif'
    monoFamily = s.getPropertyValue('--mono').trim() || 'monospace'
  }
  return `${italic ? 'italic ' : ''}${weight} ${size}px ${mono ? monoFamily : family}`
}
let monoFamily = ''

export function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, col: string, size = 14, align: CanvasTextAlign = 'left', base: CanvasTextBaseline = 'middle', weight = 400, italic = false) {
  g.font = font(size, weight, italic)
  g.fillStyle = col
  g.textAlign = align
  g.textBaseline = base
  g.fillText(s, x, y)
}

export function line(g: CanvasRenderingContext2D, pts: [number, number][], col: string, w = 1.5, dash?: number[]) {
  if (pts.length < 2) return
  g.strokeStyle = col
  g.lineWidth = w
  if (dash) g.setLineDash(dash)
  g.beginPath()
  g.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1])
  g.stroke()
  if (dash) g.setLineDash([])
}

export function dot(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  g.fillStyle = col
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fill()
}

export function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, c: RGB, a = 0.5) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r)
  grad.addColorStop(0, css(c, a))
  grad.addColorStop(1, css(c, 0))
  g.fillStyle = grad
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fill()
}

export function arrow(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, col: string, w = 2, head = 8) {
  const a = Math.atan2(y1 - y0, x1 - x0)
  const len = Math.hypot(x1 - x0, y1 - y0)
  const hd = Math.min(head, len * 0.5)
  g.strokeStyle = col
  g.fillStyle = col
  g.lineWidth = w
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(x0, y0)
  g.lineTo(x1 - Math.cos(a) * hd * 0.6, y1 - Math.sin(a) * hd * 0.6)
  g.stroke()
  g.beginPath()
  g.moveTo(x1, y1)
  g.lineTo(x1 - Math.cos(a - 0.42) * hd, y1 - Math.sin(a - 0.42) * hd)
  g.lineTo(x1 - Math.cos(a + 0.42) * hd, y1 - Math.sin(a + 0.42) * hd)
  g.closePath()
  g.fill()
  g.lineCap = 'butt'
}

export function poly(g: CanvasRenderingContext2D, pts: [number, number][], fill?: string, stroke?: string, w = 1.5) {
  g.beginPath()
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.closePath()
  if (fill) {
    g.fillStyle = fill
    g.fill()
  }
  if (stroke) {
    g.strokeStyle = stroke
    g.lineWidth = w
    g.stroke()
  }
}

/** Maps a function's graph into a rectangle: x in [x0, x1], y in [y0, y1]. */
export function frame(b: Box, x0: number, x1: number, y0: number, y1: number) {
  return {
    X: (x: number) => b.x + ((x - x0) / (x1 - x0)) * b.w,
    Y: (y: number) => b.y + b.h - ((y - y0) / (y1 - y0)) * b.h,
  }
}

/** A plain pair of axes along the left and bottom of `b`. */
export function axes(g: CanvasRenderingContext2D, b: Box, k: Inks, xl?: string, yl?: string) {
  line(g, [[b.x, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]], css(k.mid, 0.35), 1)
  if (xl) text(g, xl, b.x + b.w, b.y + b.h + 14, css(k.text, 0.55), 13, 'right', 'top', 400, true)
  if (yl) text(g, yl, b.x + 8, b.y - 4, css(k.text, 0.55), 13, 'left', 'bottom', 400, true)
}

/** A seeded generator, so a scene replays the same way. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

export function gauss(r: () => number) {
  const u = Math.max(1e-12, r())
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * r())
}

/** 1 234 567 style grouping and scientific notation for the very large or small. */
export function sci(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return '—'
  if (v === 0) return '0'
  const a = Math.abs(v)
  if (a >= 1e-3 && a < 1e6) {
    const s = Number(v.toPrecision(digits))
    return s.toLocaleString('en-US', { maximumFractionDigits: Math.min(20, Math.max(6, digits)) }).replace(/,/g, ' ')
  }
  const e = Math.floor(Math.log10(a))
  const m = v / 10 ** e
  const sup = String(e).replace(/-/g, '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)])
  return `${Number(m.toPrecision(digits))} × 10${sup}`
}

/** Remembers a value in a scene's memory, making it on first use. */
export function keep<T>(mem: Record<string, unknown>, key: string, make: () => T): T {
  if (!(key in mem)) mem[key] = make()
  return mem[key] as T
}

/** The largest square of side `s` that fits `b` with a margin, centred. */
export function fitSquare(b: Box, margin = 0.08) {
  const s = Math.min(b.w, b.h) * (1 - margin * 2)
  return { x: b.x + (b.w - s) / 2, y: b.y + (b.h - s) / 2, s }
}

export const ink = (k: Inks, name: 'cool' | 'mid' | 'warm' | 'text', a = 1) => css(k[name], a)
