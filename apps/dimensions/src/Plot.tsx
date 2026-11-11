import { useEffect, useRef, useState } from 'react'
import { inks } from '@omd/appearance'
import type { Study } from '@omd/math-core'
import { bounds, fmt, HOME, type Size, tickLabel, tickStep, toPx, toWorld, type View, zoomAt } from './view.ts'

export interface Probe {
  x: number
  y: number | null
  dy: number | null
}

interface Props {
  view: View
  onView: (v: View) => void
  size: Size
  study: Study | null
  showDerivative: boolean
  area: [number, number] | null
  onArea: (a: [number, number]) => void
  probe: Probe | null
  /** The root or turning point being pointed at, if any. */
  target: { x: number; y: number } | null
  onPoint: (p: { x: number; y: number } | null) => void
  /** Changes when the palette does, so the canvas repaints with new inks. */
  palette: unknown
}

const HANDLE_PX = 12

export function Plot({ view, onView, size, study, showDerivative, area, onArea, probe, target, onPoint, palette }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pointers = useRef(new Map<number, [number, number]>())
  const drag = useRef<{ kind: 'pan'; view: View; x: number; y: number } | { kind: 'bound'; index: 0 | 1 } | null>(null)
  const pinch = useRef<{ dist: number; view: View } | null>(null)
  const [cursor, setCursor] = useState('crosshair')
  // Touch has no hover: a tap pins a reading and a second tap on it dismisses it.
  const press = useRef<[number, number] | null>(null)
  const pin = useRef<[number, number] | null>(null)
  const latest = useRef({ view, size, area })
  latest.current = { view, size, area }

  // Paint.
  useEffect(() => {
    const c = canvas.current
    if (!c || size.w === 0) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (c.width !== Math.round(size.w * dpr)) c.width = Math.round(size.w * dpr)
    if (c.height !== Math.round(size.h * dpr)) c.height = Math.round(size.h * dpr)
    const g = c.getContext('2d')!
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, size.w, size.h)
    const ink = inks()
    const b = bounds(view, size)
    const px = (x: number, y: number) => toPx(view, size, x, y)

    // Grid and axes.
    const step = tickStep(view.scale)
    g.lineWidth = 1
    g.font = '14px ui-sans-serif, system-ui, sans-serif'
    g.textBaseline = 'top'
    const [ox, oy] = px(0, 0)
    const labelY = Math.min(Math.max(oy + 6, 46), size.h - 22)
    const labelX = Math.min(Math.max(ox + 6, 6), size.w - 110)
    for (let x = Math.ceil(b.x0 / step) * step; x <= b.x1; x += step) {
      const [sx] = px(x, 0)
      const axis = Math.abs(x) < step / 2
      g.strokeStyle = withAlpha(ink.mid, axis ? 0.42 : 0.09)
      g.beginPath()
      g.moveTo(Math.round(sx) + 0.5, 0)
      g.lineTo(Math.round(sx) + 0.5, size.h)
      g.stroke()
      if (!axis) {
        g.fillStyle = withAlpha(ink.text, 0.62)
        g.textAlign = 'center'
        g.fillText(tickLabel(x, step), sx, labelY)
      }
    }
    for (let y = Math.ceil(b.y0 / step) * step; y <= b.y1; y += step) {
      const [, sy] = px(0, y)
      const axis = Math.abs(y) < step / 2
      g.strokeStyle = withAlpha(ink.mid, axis ? 0.42 : 0.09)
      g.beginPath()
      g.moveTo(0, Math.round(sy) + 0.5)
      g.lineTo(size.w, Math.round(sy) + 0.5)
      g.stroke()
      if (!axis) {
        g.fillStyle = withAlpha(ink.text, 0.62)
        g.textAlign = 'left'
        g.fillText(tickLabel(y, step), labelX, sy - 8)
      }
    }
    if (!study) return

    // Signed area between the bounds, filled from the sampled curve to y = 0.
    if (area) {
      const [a, z] = area[0] <= area[1] ? area : [area[1], area[0]]
      g.fillStyle = withAlpha(ink.mid, 0.16)
      for (const s of study.curve.segments) {
        g.beginPath()
        let started = false
        let last = 0
        for (let i = 0; i < s.length; i += 2) {
          if (s[i] < a || s[i] > z) continue
          const [sx, sy] = px(s[i], s[i + 1])
          if (!started) {
            g.moveTo(sx, oy)
            started = true
          }
          g.lineTo(sx, sy)
          last = sx
        }
        if (started) {
          g.lineTo(last, oy)
          g.closePath()
          g.fill()
        }
      }
      for (const [i, x] of area.entries()) {
        const [sx] = px(x, 0)
        g.strokeStyle = withAlpha(ink.mid, 0.7)
        g.setLineDash([4, 4])
        g.beginPath()
        g.moveTo(sx, 0)
        g.lineTo(sx, size.h)
        g.stroke()
        g.setLineDash([])
        g.fillStyle = ink.mid
        g.beginPath()
        g.roundRect(sx - 10, 46, 20, 26, 10)
        g.fill()
        g.fillStyle = ink.base
        g.textAlign = 'center'
        g.fillText(i === 0 ? 'a' : 'b', sx, 51)
      }
    }

    const stroke = (segments: number[][], color: string, width: number) => {
      g.strokeStyle = color
      g.lineWidth = width
      g.lineJoin = 'round'
      g.lineCap = 'round'
      for (const s of segments) {
        g.beginPath()
        for (let i = 0; i < s.length; i += 2) {
          const [sx, sy] = px(s[i], s[i + 1])
          if (i === 0) g.moveTo(sx, sy)
          else g.lineTo(sx, sy)
        }
        g.stroke()
      }
    }
    if (showDerivative) stroke(study.derivativeCurve.segments, withAlpha(ink.warm, 0.85), 1.6)
    stroke(study.curve.segments, ink.cool, 2.4)

    // Sampled features: roots hollow, extrema filled.
    for (const r of study.features.roots) {
      const [sx, sy] = px(r.x, r.y)
      g.strokeStyle = ink.cool
      g.fillStyle = ink.base
      g.lineWidth = 2
      g.beginPath()
      g.arc(sx, sy, 4.5, 0, Math.PI * 2)
      g.fill()
      g.stroke()
    }
    for (const m of study.features.extrema) {
      const [sx, sy] = px(m.x, m.y)
      g.fillStyle = ink.warm
      g.beginPath()
      g.arc(sx, sy, 4, 0, Math.PI * 2)
      g.fill()
    }

    if (target) {
      const [sx, sy] = px(target.x, target.y)
      g.strokeStyle = ink.text
      g.lineWidth = 2
      g.beginPath()
      g.arc(sx, sy, 9, 0, Math.PI * 2)
      g.stroke()
    } else if (probe) {
      const [sx] = px(probe.x, 0)
      g.strokeStyle = withAlpha(ink.text, 0.25)
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(Math.round(sx) + 0.5, 0)
      g.lineTo(Math.round(sx) + 0.5, size.h)
      g.stroke()
      const dot = (y: number | null, color: string) => {
        if (y === null || !Number.isFinite(y)) return
        const [, sy] = px(probe.x, y)
        g.fillStyle = color
        g.beginPath()
        g.arc(sx, sy, 4.5, 0, Math.PI * 2)
        g.fill()
      }
      if (showDerivative) dot(probe.dy, ink.warm)
      dot(probe.y, ink.cool)
    }
  }, [view, size, study, showDerivative, area, probe, target, palette])

  // Wheel zoom needs a non-passive listener.
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const { view, size } = latest.current
      const r = c.getBoundingClientRect()
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      onView(zoomAt(view, size, e.clientX - r.left, e.clientY - r.top, Math.exp(delta * 0.0015)))
    }
    c.addEventListener('wheel', wheel, { passive: false })
    return () => c.removeEventListener('wheel', wheel)
  }, [onView])

  const local = (e: React.PointerEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  const boundAt = (sx: number): 0 | 1 | null => {
    if (!area) return null
    const [a] = toPx(view, size, area[0], 0)
    const [b] = toPx(view, size, area[1], 0)
    const da = Math.abs(sx - a)
    const db = Math.abs(sx - b)
    if (Math.min(da, db) > HANDLE_PX) return null
    return da <= db ? 0 : 1
  }

  return (
    <canvas
      ref={canvas}
      className="plot"
      style={{ width: size.w, height: size.h, cursor }}
      tabIndex={0}
      aria-label="Plot. Drag to pan, scroll or pinch to zoom, arrow keys pan, plus and minus zoom, 0 resets."
      onPointerDown={(e) => {
        const p = local(e)
        canvas.current!.setPointerCapture(e.pointerId)
        pointers.current.set(e.pointerId, p)
        if (pointers.current.size === 2) {
          const [m, n] = [...pointers.current.values()]
          pinch.current = { dist: Math.hypot(m[0] - n[0], m[1] - n[1]), view }
          press.current = null
          drag.current = null
          return
        }
        press.current = p
        const bound = boundAt(p[0])
        drag.current = bound === null ? { kind: 'pan', view, x: p[0], y: p[1] } : { kind: 'bound', index: bound }
        setCursor(bound === null ? 'grabbing' : 'ew-resize')
        if (e.pointerType === 'mouse') onPoint(null)
      }}
      onPointerMove={(e) => {
        const p = local(e)
        if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, p)
        if (pinch.current && pointers.current.size === 2) {
          const [m, n] = [...pointers.current.values()]
          const dist = Math.hypot(m[0] - n[0], m[1] - n[1])
          const mid: [number, number] = [(m[0] + n[0]) / 2, (m[1] + n[1]) / 2]
          onView(zoomAt(pinch.current.view, size, mid[0], mid[1], pinch.current.dist / Math.max(dist, 1)))
          return
        }
        const d = drag.current
        if (d?.kind === 'pan') {
          onView({ ...d.view, cx: d.view.cx - (p[0] - d.x) * view.scale, cy: d.view.cy + (p[1] - d.y) * view.scale })
        } else if (d?.kind === 'bound' && area) {
          const [x] = toWorld(view, size, p[0], p[1])
          const next: [number, number] = [...area]
          next[d.index] = snap(x, view.scale)
          onArea(next)
        } else {
          setCursor(boundAt(p[0]) === null ? 'crosshair' : 'ew-resize')
          if (e.pointerType === 'mouse') {
            const [x, y] = toWorld(view, size, p[0], p[1])
            onPoint({ x, y })
          }
        }
      }}
      onPointerUp={(e) => {
        const p = local(e)
        const from = press.current
        press.current = null
        if (e.pointerType !== 'mouse' && from && drag.current?.kind === 'pan' && Math.hypot(p[0] - from[0], p[1] - from[1]) < 8) {
          const [x, y] = toWorld(view, size, p[0], p[1])
          const old = pin.current && toPx(view, size, pin.current[0], pin.current[1])
          if (old && Math.hypot(p[0] - old[0], p[1] - old[1]) < 28) {
            pin.current = null
            onPoint(null)
          } else {
            pin.current = [x, y]
            onPoint({ x, y })
          }
        }
        pointers.current.delete(e.pointerId)
        if (pointers.current.size < 2) pinch.current = null
        drag.current = null
        setCursor('crosshair')
      }}
      onPointerCancel={(e) => {
        pointers.current.delete(e.pointerId)
        pinch.current = null
        drag.current = null
      }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && onPoint(null)}
      onKeyDown={(e) => {
        const pan = 40 * view.scale
        const moves: Record<string, [number, number]> = {
          ArrowLeft: [-pan, 0],
          ArrowRight: [pan, 0],
          ArrowUp: [0, pan],
          ArrowDown: [0, -pan],
        }
        if (moves[e.key]) {
          e.preventDefault()
          onView({ ...view, cx: view.cx + moves[e.key][0], cy: view.cy + moves[e.key][1] })
        } else if (e.key === '+' || e.key === '=') onView(zoomAt(view, size, size.w / 2, size.h / 2, 0.8))
        else if (e.key === '-') onView(zoomAt(view, size, size.w / 2, size.h / 2, 1.25))
        else if (e.key === '0') onView(HOME)
        else return
      }}
    >
      {study ? `Plot of ${study.expr.text}` : 'Plot'}
      {probe && ` at x = ${fmt(probe.x)}`}
    </canvas>
  )
}

/** Rounds a dragged bound to a tidy value for the current zoom. */
function snap(x: number, scale: number): number {
  const q = tickStep(scale, 4)
  return Math.round(x / q) * q
}

function withAlpha(color: string, a: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color)
  if (!m) return color
  const n = parseInt(m[1], 16)
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`
}
