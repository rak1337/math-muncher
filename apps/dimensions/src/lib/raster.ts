// An image covering a world rectangle, drawn under the current view so pans and zooms show
// the last answer at once while a new one is computed.
import { toPx, type Size, type View } from '../view.ts'

export interface Raster {
  canvas: HTMLCanvasElement
  /** World rectangle covered by the image's pixel edges. */
  x0: number
  x1: number
  y0: number
  y1: number
}

export function makeRaster(w: number, h: number, x0: number, x1: number, y0: number, y1: number): Raster {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return { canvas, x0, x1, y0, y1 }
}

/** For grids that sample pixel centres: `span` across `w − 1` steps, centred at (cx, cy). */
export function centredRaster(w: number, h: number, cx: number, cy: number, span: number): Raster {
  const step = span / Math.max(1, w - 1)
  const hw = (span + step) / 2
  const hh = (step * (h - 1) + step) / 2
  return makeRaster(w, h, cx - hw, cx + hw, cy - hh, cy + hh)
}

export function drawRaster(g: CanvasRenderingContext2D, r: Raster, view: View, size: Size, smooth = true) {
  const [ax, ay] = toPx(view, size, r.x0, r.y1)
  const [bx, by] = toPx(view, size, r.x1, r.y0)
  g.imageSmoothingEnabled = smooth
  g.imageSmoothingQuality = 'high'
  g.drawImage(r.canvas, ax, ay, bx - ax, by - ay)
}
