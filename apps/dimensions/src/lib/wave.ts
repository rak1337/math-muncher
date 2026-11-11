// Ripple-tank scenes for the `wave` op, and the reader for its packed frames.
import type { WaveScene } from '@omd/math-core'

/** Reads one packed frame (two symbols per cell, `>`…`~` without the backslash) into `out`. */
export function unpackWave(frame: string, range: number, out: Float32Array) {
  const digit = (c: number) => (c > 92 ? c - 1 : c) - 62
  const k = (2 * range) / 4095
  for (let i = 0, j = 0; j < out.length; i += 2, j++) out[j] = (digit(frame.charCodeAt(i)) * 64 + digit(frame.charCodeAt(i + 1))) * k - range
}

export type SceneId = 'ripple' | 'double' | 'single' | 'lens' | 'pair' | 'drum'

export const SCENES: readonly (readonly [SceneId, string])[] = [
  ['ripple', 'Ripple tank'],
  ['double', 'Double slit'],
  ['single', 'Single slit'],
  ['lens', 'Lens'],
  ['pair', 'Two sources'],
  ['drum', 'Drum'],
]

/** Cells inside the open edge's sponge, where sources would be swallowed. */
const EDGE = 16

export interface Tank {
  scene: WaveScene
  /** Sources keep the tank driven; it never settles. */
  driven: boolean
  range: number
  /** Circles drawn over the tank: lenses. */
  lenses: { x: number; y: number; r: number }[]
  /** The first column worth looking at: the picture's brightness is set from there rightwards. */
  focus: number
}

/**
 * A scene on a `w` × `h` tank. `lambda` is the source wavelength in cells and `c` the wave
 * speed; with `dt` fixed at 0.5, `c` must stay at or below √2 for the CFL limit.
 */
export function tank(id: SceneId, w: number, h: number, c: number, lambda: number): Tank {
  const dt = 0.5
  const period = lambda / c
  const mid = Math.round(h / 2)
  // The wall sits near the source, so most of the tank shows what comes through it.
  const wallX = Math.round(w * 0.22)
  const line = { from: [EDGE + 2, 0] as [number, number], to: [EDGE + 2, h] as [number, number], amp: 6 / period, period }
  // A wall across the tank at `wallX` with gaps [a, b) of rows.
  const slits = (gaps: [number, number][]) => {
    const walls: [number, number, number, number][] = []
    let y = 0
    for (const [a, b] of gaps) {
      walls.push([wallX, y, wallX + 3, a])
      y = b
    }
    walls.push([wallX, y, wallX + 3, h])
    return walls
  }
  const gap = Math.max(3, Math.round(lambda * 0.35))
  switch (id) {
    case 'ripple':
      return { scene: { width: w, height: h, c, dt, damping: 0.03, open: true, drops: [{ x: w / 2, y: h / 2, at: 0, amp: 1.4, width: 7, wavelength: 7 }] }, driven: false, range: 2, lenses: [], focus: 0 }
    // Slits get light damping so the fans carry across the tank; 0.01 keeps a run from rest
    // within the engine's budget at 64,000 cells.
    case 'double': {
      const s = Math.max(gap * 2, Math.round(h * 0.11))
      return { scene: { width: w, height: h, c, dt, damping: 0.01, open: true, walls: slits([[mid - s - gap, mid - s + gap], [mid + s - gap, mid + s + gap]]), tones: [line] }, driven: true, range: 1, lenses: [], focus: wallX + 3 }
    }
    case 'single': {
      // Three wavelengths wide: a central beam with dark wedges near 20° and 42°.
      const half = Math.max(gap, Math.round(lambda * 1.5))
      return { scene: { width: w, height: h, c, dt, damping: 0.01, open: true, walls: slits([[mid - half, mid + half]]), tones: [line] }, driven: true, range: 1, lenses: [], focus: wallX + 3 }
    }
    case 'lens': {
      const lens = { x: w * 0.38, y: h / 2, r: Math.min(h * 0.34, w * 0.2), n: 1.6 }
      return { scene: { width: w, height: h, c, dt, damping: 0.02, open: true, lenses: [lens], tones: [line] }, driven: true, range: 1, lenses: [lens], focus: 0 }
    }
    case 'pair': {
      const s = Math.max(lambda * 0.8, h * 0.1)
      const x = Math.round(w * 0.3)
      const point = (y: number) => ({ from: [x, y] as [number, number], to: [x, y] as [number, number], amp: 20 / period, period })
      return { scene: { width: w, height: h, c, dt, damping: 0.02, open: true, tones: [point(mid - s), point(mid + s)] }, driven: true, range: 1, lenses: [], focus: 0 }
    }
    case 'drum':
      return { scene: { width: w, height: h, c, dt, damping: 0, open: false, drops: [{ x: w * 0.34, y: h * 0.4, at: 0, amp: 1.4, width: 7, wavelength: 7 }] }, driven: false, range: 2, lenses: [], focus: 0 }
  }
}

/** Steps after which a damped tank has forgotten a drop (the engine's horizon). */
export const horizon = (damping: number, dt: number) => (damping > 0 ? Math.ceil((2 * Math.log(1e4)) / (damping * dt)) : Infinity)
