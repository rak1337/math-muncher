// Palette inks as RGB triples, so canvases and pixel buffers paint with the same colours
// as the CSS. Only the four palettes in @omd/appearance are ever used.
import { inks as cssInks } from '@omd/appearance'

export type RGB = [number, number, number]

export interface Inks {
  cool: RGB
  mid: RGB
  warm: RGB
  base: RGB
  text: RGB
}

let probe: CanvasRenderingContext2D | null = null

export function parseColor(c: string): RGB {
  probe ??= document.createElement('canvas').getContext('2d')!
  probe.fillStyle = '#000'
  probe.fillStyle = c
  const s = String(probe.fillStyle)
  if (s.startsWith('#')) return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)]
  const m = s.match(/[\d.]+/g) ?? ['0', '0', '0']
  return [Number(m[0]), Number(m[1]), Number(m[2])]
}

export function readInks(): Inks {
  const i = cssInks()
  return {
    cool: parseColor(i.cool || '#9acde9'),
    mid: parseColor(i.mid || '#bcc6ee'),
    warm: parseColor(i.warm || '#e2d8c8'),
    base: parseColor(i.base || '#03060d'),
    text: parseColor(i.text || '#edf1fa'),
  }
}

export const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`

export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** `n` RGB entries interpolated through `stops`; cyclic ramps wrap back to the first stop. */
export function ramp(stops: RGB[], n: number, cyclic = false): Uint8ClampedArray {
  const out = new Uint8ClampedArray(n * 3)
  const segs = cyclic ? stops.length : stops.length - 1
  for (let i = 0; i < n; i++) {
    const u = (i / (cyclic ? n : n - 1)) * segs
    const j = Math.min(Math.floor(u), segs - 1)
    let f = u - j
    f = f * f * (3 - 2 * f)
    const a = stops[j % stops.length]
    const b = stops[(j + 1) % stops.length]
    out[i * 3] = a[0] + (b[0] - a[0]) * f
    out[i * 3 + 1] = a[1] + (b[1] - a[1]) * f
    out[i * 3 + 2] = a[2] + (b[2] - a[2]) * f
  }
  return out
}

/** A colour along cool → mid → warm, t in [0, 1]. */
export function along(k: Inks, t: number): RGB {
  t = Math.max(0, Math.min(1, t))
  return t < 0.5 ? mix(k.cool, k.mid, t * 2) : mix(k.mid, k.warm, t * 2 - 2 * 0.5)
}
