// Pointer, wheel, pinch and keyboard handling for any 2-D world, plus the shared grid.
import { type RefObject, useEffect } from 'react'
import { type Inks, css } from './color.ts'
import { useLatest } from './hooks.ts'
import { bounds, type Size, tickLabel, tickStep, toPx, toWorld, type View, zoomAt } from './view.ts'

export interface Gesture {
  view: View
  size: Size
  setView?: (v: View) => void
  /** Return a drag handler to take the pointer instead of panning. */
  grab?: (wx: number, wy: number, px: number, py: number) => ((wx: number, wy: number, px: number, py: number) => void) | null
  release?: () => void
  tap?: (wx: number, wy: number, px: number, py: number) => void
  hover?: (p: { wx: number; wy: number; px: number; py: number } | null) => void
  minScale?: number
  maxScale?: number
}

export function usePlane(el: RefObject<HTMLElement | null>, g: Gesture) {
  const latest = useLatest(g)
  useEffect(() => {
    const node = el.current
    if (!node) return
    let live: View = latest.current.view
    let seen: View = live
    const current = () => {
      if (latest.current.view !== seen) live = seen = latest.current.view
      return live
    }
    const set = (v: View) => {
      const { minScale = 1e-15, maxScale = 1e4 } = latest.current
      live = { ...v, scale: Math.min(maxScale, Math.max(minScale, v.scale)) }
      latest.current.setView?.(live)
    }
    const pts = new Map<number, [number, number]>()
    let drag: ReturnType<NonNullable<Gesture['grab']>> = null
    let moved = 0
    let pinch: { d: number; v: View; mx: number; my: number } | null = null
    let last: [number, number] = [0, 0]
    // Touch has no hover: a press reads the point and the reading stays until tapped again.
    let pinned: [number, number] | null = null
    let repeat = false
    const local = (e: PointerEvent | WheelEvent): [number, number] => {
      const r = node.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top]
    }
    const world = (p: [number, number]) => toWorld(current(), latest.current.size, p[0], p[1])

    const down = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return
      node.setPointerCapture(e.pointerId)
      const p = local(e)
      pts.set(e.pointerId, p)
      if (pts.size === 1) {
        const [wx, wy] = world(p)
        drag = latest.current.grab?.(wx, wy, p[0], p[1]) ?? null
        moved = 0
        last = p
        pinch = null
        if (e.pointerType !== 'mouse') {
          repeat = !!pinned && Math.hypot(p[0] - pinned[0], p[1] - pinned[1]) < 28
          pinned = p
          latest.current.hover?.({ wx, wy, px: p[0], py: p[1] })
        }
      } else if (pts.size === 2 && latest.current.setView) {
        drag = null
        const [a, b] = [...pts.values()]
        pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), v: current(), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 }
      }
    }
    const move = (e: PointerEvent) => {
      const p = local(e)
      if (!pts.has(e.pointerId)) {
        if (e.pointerType === 'mouse') {
          const [wx, wy] = world(p)
          latest.current.hover?.({ wx, wy, px: p[0], py: p[1] })
        }
        return
      }
      pts.set(e.pointerId, p)
      if (pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()]
        const d = Math.hypot(a[0] - b[0], a[1] - b[1])
        const z = zoomAt(pinch.v, latest.current.size, pinch.mx, pinch.my, pinch.d / Math.max(d, 1))
        const mx = (a[0] + b[0]) / 2
        const my = (a[1] + b[1]) / 2
        set({ ...z, cx: z.cx - (mx - pinch.mx) * z.scale, cy: z.cy + (my - pinch.my) * z.scale })
        return
      }
      moved += Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1])
      const dx = p[0] - last[0]
      const dy = p[1] - last[1]
      last = p
      if (drag) {
        const [wx, wy] = world(p)
        drag(wx, wy, p[0], p[1])
      } else if (latest.current.setView) {
        const v = current()
        set({ ...v, cx: v.cx - dx * v.scale, cy: v.cy + dy * v.scale })
      }
      if (e.pointerType !== 'mouse') {
        const [wx, wy] = world(p)
        pinned = p
        latest.current.hover?.({ wx, wy, px: p[0], py: p[1] })
      }
    }
    const up = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return
      const p = local(e)
      pts.delete(e.pointerId)
      if (pts.size === 0) {
        if (e.type !== 'pointercancel' && moved < 6 && !pinch) {
          const [wx, wy] = world(p)
          latest.current.tap?.(wx, wy, p[0], p[1])
          if (e.pointerType !== 'mouse' && repeat) {
            pinned = null
            latest.current.hover?.(null)
          }
        }
        if (drag) latest.current.release?.()
        drag = null
        pinch = null
      } else {
        last = [...pts.values()][0]
      }
    }
    const leave = (e: PointerEvent) => e.pointerType === 'mouse' && pts.size === 0 && latest.current.hover?.(null)
    const wheel = (e: WheelEvent) => {
      if (!latest.current.setView) return
      e.preventDefault()
      const [px, py] = local(e)
      const k = e.deltaMode === 1 ? 0.05 : 0.0016
      set(zoomAt(current(), latest.current.size, px, py, Math.exp(Math.max(-1, Math.min(1, e.deltaY * k)))))
    }
    const key = (e: KeyboardEvent) => {
      if (!latest.current.setView) return
      const v = current()
      const { w, h } = latest.current.size
      const step = 40 * v.scale
      const moves: Record<string, () => View> = {
        ArrowLeft: () => ({ ...v, cx: v.cx - step }),
        ArrowRight: () => ({ ...v, cx: v.cx + step }),
        ArrowUp: () => ({ ...v, cy: v.cy + step }),
        ArrowDown: () => ({ ...v, cy: v.cy - step }),
        '+': () => zoomAt(v, latest.current.size, w / 2, h / 2, 0.8),
        '=': () => zoomAt(v, latest.current.size, w / 2, h / 2, 0.8),
        '-': () => zoomAt(v, latest.current.size, w / 2, h / 2, 1.25),
      }
      const f = moves[e.key]
      if (f) {
        e.preventDefault()
        set(f())
      }
    }
    node.addEventListener('pointerdown', down)
    node.addEventListener('pointermove', move)
    node.addEventListener('pointerup', up)
    node.addEventListener('pointercancel', up)
    node.addEventListener('pointerleave', leave)
    node.addEventListener('wheel', wheel, { passive: false })
    node.addEventListener('keydown', key)
    return () => {
      node.removeEventListener('pointerdown', down)
      node.removeEventListener('pointermove', move)
      node.removeEventListener('pointerup', up)
      node.removeEventListener('pointercancel', up)
      node.removeEventListener('pointerleave', leave)
      node.removeEventListener('wheel', wheel)
      node.removeEventListener('keydown', key)
    }
  }, [el, latest])
}

/** The view of a canvas that turns instead of panning. */
export const STILL: View = { cx: 0, cy: 0, scale: 1 }

/** A `grab` that turns a camera by the drag, with the pitch kept in [`lo`, `hi`]. */
export function orbit(cam: RefObject<{ yaw: number; pitch: number }>, lo: number, hi: number, yaw = 0.008, pitch = 0.008): Gesture['grab'] {
  return (_x, _y, px, py) => {
    let [lx, ly] = [px, py]
    return (_a, _b, qx, qy) => {
      cam.current.yaw += (qx - lx) * yaw
      cam.current.pitch = Math.max(lo, Math.min(hi, cam.current.pitch + (qy - ly) * pitch))
      ;[lx, ly] = [qx, qy]
    }
  }
}

/** Light grid with labelled axes. */
export function drawGrid(g: CanvasRenderingContext2D, view: View, size: Size, k: Inks, alpha = 1) {
  const b = bounds(view, size)
  const step = tickStep(view.scale)
  const px = (x: number, y: number) => toPx(view, size, x, y)
  g.lineWidth = 1
  g.font = '14px ui-sans-serif, system-ui, sans-serif'
  g.textBaseline = 'top'
  const [ox, oy] = px(0, 0)
  const labelY = Math.min(Math.max(oy + 6, 46), size.h - 22)
  const labelX = Math.min(Math.max(ox + 6, 6), size.w - 110)
  for (let x = Math.ceil(b.x0 / step) * step; x <= b.x1; x += step) {
    const [sx] = px(x, 0)
    const axis = Math.abs(x) < step / 2
    g.strokeStyle = css(k.mid, (axis ? 0.4 : 0.08) * alpha)
    g.beginPath()
    g.moveTo(Math.round(sx) + 0.5, 0)
    g.lineTo(Math.round(sx) + 0.5, size.h)
    g.stroke()
    if (!axis) {
      g.fillStyle = css(k.text, 0.62)
      g.textAlign = 'center'
      g.fillText(tickLabel(x, step), sx, labelY)
    }
  }
  for (let y = Math.ceil(b.y0 / step) * step; y <= b.y1; y += step) {
    const [, sy] = px(0, y)
    const axis = Math.abs(y) < step / 2
    g.strokeStyle = css(k.mid, (axis ? 0.4 : 0.08) * alpha)
    g.beginPath()
    g.moveTo(0, Math.round(sy) + 0.5)
    g.lineTo(size.w, Math.round(sy) + 0.5)
    g.stroke()
    if (!axis) {
      g.fillStyle = css(k.text, 0.62)
      g.textAlign = 'left'
      g.fillText(tickLabel(y, step), labelX, sy - 8)
    }
  }
}

/** Strokes flat [x0, y0, x1, y1, …] polylines given in world coordinates. */
export function strokeWorld(g: CanvasRenderingContext2D, view: View, size: Size, segs: number[][]) {
  g.beginPath()
  for (const s of segs) {
    for (let i = 0; i + 1 < s.length; i += 2) {
      const [x, y] = toPx(view, size, s[i], s[i + 1])
      if (i === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
  }
  g.stroke()
}

/** A view whose window [x0, x1] × [y0, y1] fits inside the size. */
export function fitView(size: Size, x0: number, x1: number, y0: number, y1: number, pad = 0.08): View {
  const w = Math.max(size.w, 1)
  const h = Math.max(size.h, 1)
  const scale = Math.max((x1 - x0) / (w * (1 - pad * 2)), (y1 - y0) / (h * (1 - pad * 2)))
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, scale }
}
