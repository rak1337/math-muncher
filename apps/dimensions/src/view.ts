// Pure geometry for the plot: no DOM, no engine. Units-per-pixel is the same on both axes.

export interface View {
  /** World coordinates of the canvas centre. */
  cx: number
  cy: number
  /** World units per CSS pixel. */
  scale: number
}

export const HOME: View = { cx: 0, cy: 0, scale: 1 / 64 }

export interface Size {
  w: number
  h: number
}

export const bounds = (v: View, s: Size) => ({
  x0: v.cx - (s.w / 2) * v.scale,
  x1: v.cx + (s.w / 2) * v.scale,
  y0: v.cy - (s.h / 2) * v.scale,
  y1: v.cy + (s.h / 2) * v.scale,
})

export const toPx = (v: View, s: Size, x: number, y: number): [number, number] => [
  s.w / 2 + (x - v.cx) / v.scale,
  s.h / 2 - (y - v.cy) / v.scale,
]

export const toWorld = (v: View, s: Size, px: number, py: number): [number, number] => [
  v.cx + (px - s.w / 2) * v.scale,
  v.cy - (py - s.h / 2) * v.scale,
]

/** Zoom by `factor` (<1 zooms in) keeping the world point under (px, py) fixed. */
export function zoomAt(v: View, s: Size, px: number, py: number, factor: number): View {
  const scale = Math.min(1e4, Math.max(1e-6, v.scale * factor))
  const [wx, wy] = toWorld(v, s, px, py)
  return {
    scale,
    cx: wx - (px - s.w / 2) * scale,
    cy: wy + (py - s.h / 2) * scale,
  }
}

/** A 1-2-5 tick step giving roughly `px` pixels between grid lines. */
export function tickStep(scale: number, px = 90): number {
  const raw = scale * px
  const p = 10 ** Math.floor(Math.log10(raw))
  const m = raw / p
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p
}

/** Shortest label that distinguishes ticks of this step. */
export function tickLabel(v: number, step: number): string {
  if (Math.abs(v) < step / 1e6) return '0'
  const digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9))
  if (Math.abs(v) >= 1e6 || Math.abs(v) < 1e-4) return v.toExponential(1).replace('e+', 'e')
  return v.toFixed(digits).replace('-', '−')
}

/** Compact number for readouts: up to 6 significant digits, no trailing zeros. */
export function fmt(v: number, sig = 6): string {
  if (!Number.isFinite(v)) return '—'
  if (v === 0) return '0'
  if (Math.abs(v) >= 1e7 || Math.abs(v) < 1e-5) return v.toExponential(3).replace('e+', 'e').replace('-', '−')
  return String(Number(v.toPrecision(sig))).replace('-', '−')
}

/** y on a sampled curve at x by linear interpolation within one segment, or null in a gap. */
export function interpolate(segments: number[][], x: number): number | null {
  for (const s of segments) {
    if (s.length < 4 || x < s[0] || x > s[s.length - 2]) continue
    let lo = 0
    let hi = s.length / 2 - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (s[mid * 2] <= x) lo = mid
      else hi = mid
    }
    const [xa, ya, xb, yb] = [s[lo * 2], s[lo * 2 + 1], s[hi * 2], s[hi * 2 + 1]]
    return xb === xa ? ya : ya + ((yb - ya) * (x - xa)) / (xb - xa)
  }
  return null
}
