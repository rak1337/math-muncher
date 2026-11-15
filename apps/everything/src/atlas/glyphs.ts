// A tiny, live drawing for each world on the atlas. Decorative only: none of these are results.
import { css, type Inks, mix } from '../lib/color.ts'

type Glyph = (g: CanvasRenderingContext2D, t: number, r: number, k: Inks) => void
const TAU = Math.PI * 2

const path = (g: CanvasRenderingContext2D, n: number, f: (u: number) => [number, number], close = false) => {
  g.beginPath()
  for (let i = 0; i <= n; i++) {
    const [x, y] = f(i / n)
    if (i === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  if (close) g.closePath()
}

export const GLYPHS: Record<string, Glyph> = {
  curves(g, t, r, k) {
    g.strokeStyle = css(k.cool)
    g.lineWidth = 1.6
    path(g, 40, (u) => {
      const x = (u * 2 - 1) * r
      return [x, -Math.sin(u * TAU * 1.5 + t * 1.2) * r * 0.45 - (x / r) ** 2 * r * 0.15]
    })
    g.stroke()
  },
  circle(g, t, r, k) {
    g.strokeStyle = css(k.mid, 0.6)
    g.lineWidth = 1
    g.beginPath()
    g.arc(0, 0, r * 0.7, 0, TAU)
    g.stroke()
    const a = t * 0.9
    const [x, y] = [Math.cos(a) * r * 0.7, -Math.sin(a) * r * 0.7]
    g.strokeStyle = css(k.cool)
    g.lineWidth = 1.5
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(x, y)
    g.lineTo(x, 0)
    g.stroke()
    g.fillStyle = css(k.warm)
    g.beginPath()
    g.arc(x, y, 2.4, 0, TAU)
    g.fill()
  },
  series(g, t, r, k) {
    const n = 1 + Math.floor((t * 0.7) % 6)
    for (let m = 0; m < 2; m++) {
      g.strokeStyle = m ? css(k.warm, 0.9) : css(k.mid, 0.35)
      g.lineWidth = m ? 1.5 : 1
      path(g, 60, (u) => {
        const x = (u * 2 - 1) * Math.PI
        let s = 0
        if (m) for (let j = 1; j <= n; j++) s += (4 / Math.PI) * Math.sin((2 * j - 1) * x) / (2 * j - 1)
        else s = Math.sign(Math.sin(x))
        return [(x / Math.PI) * r, -s * r * 0.4]
      })
      g.stroke()
    }
  },
  workbench(g, t, r, k) {
    g.font = `italic ${Math.round(r * 0.55)}px ui-serif, Georgia, serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const p = (Math.sin(t * 0.8) + 1) / 2
    g.fillStyle = css(mix(k.cool, k.warm, p))
    g.fillText(p > 0.5 ? '(a+b)²' : 'a²+2ab+b²', 0, 0)
  },
  implicit(g, t, r, k) {
    for (let j = 0; j < 4; j++) {
      const c = 0.3 + j * 0.25 + Math.sin(t * 0.6) * 0.1
      g.strokeStyle = css(j % 2 ? k.mid : k.cool, 0.8 - j * 0.15)
      g.lineWidth = 1.2
      // Cassini ovals: polar form r² = a² cos 2θ ± …, drawn by sampling.
      path(g, 80, (u) => {
        const th = u * TAU
        const cos2 = Math.cos(2 * th)
        const disc = c ** 4 - Math.sin(2 * th) ** 2 * 0.0625
        const rr = Math.sqrt(Math.max(0, 0.25 * cos2 + Math.sqrt(Math.max(disc, 0))))
        return [Math.cos(th) * rr * r * 0.9, Math.sin(th) * rr * r * 0.9]
      }, true)
      g.stroke()
    }
  },
  complex(g, t, r, k) {
    const n = 18
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + t * 0.5
      g.strokeStyle = css(i % 3 === 0 ? k.cool : i % 3 === 1 ? k.mid : k.warm, 0.85)
      g.lineWidth = 3
      g.beginPath()
      g.arc(0, 0, r * 0.62, a, a + TAU / n + 0.02)
      g.stroke()
    }
    g.fillStyle = css(k.base)
    g.beginPath()
    g.arc(0, 0, r * 0.18, 0, TAU)
    g.fill()
  },
  fractals(g, t, r, k) {
    g.strokeStyle = css(k.mid, 0.9)
    g.lineWidth = 1.2
    // Cardioid plus bulb: the outline of the main body of the Mandelbrot set.
    const s = r * 0.62
    path(g, 80, (u) => {
      const th = u * TAU
      const x = 0.5 * Math.cos(th) - 0.25 * Math.cos(2 * th)
      const y = 0.5 * Math.sin(th) - 0.25 * Math.sin(2 * th)
      return [(x + 0.2) * s * 1.6, y * s * 1.6]
    }, true)
    g.stroke()
    g.beginPath()
    g.arc((-1 + 0.2) * s * 1.6, 0, 0.25 * s * 1.6, 0, TAU)
    g.stroke()
    const a = t * 0.8
    g.fillStyle = css(k.warm)
    g.beginPath()
    g.arc((-1 + 0.2 + 0.25 * Math.cos(a)) * s * 1.6, 0.25 * Math.sin(a) * s * 1.6, 2, 0, TAU)
    g.fill()
  },
  epicycles(g, t, r, k) {
    let x = 0
    let y = 0
    const cs = [
      [1, 0.45],
      [-2, 0.22],
      [3, 0.12],
    ]
    g.lineWidth = 1
    for (const [f, a] of cs) {
      g.strokeStyle = css(k.mid, 0.35)
      g.beginPath()
      g.arc(x, y, a * r, 0, TAU)
      g.stroke()
      const nx = x + Math.cos(f * t) * a * r
      const ny = y + Math.sin(f * t) * a * r
      g.strokeStyle = css(k.cool, 0.8)
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(nx, ny)
      g.stroke()
      x = nx
      y = ny
    }
    g.strokeStyle = css(k.warm, 0.9)
    g.lineWidth = 1.4
    path(g, 60, (u) => {
      const s = t - u * 2
      let px = 0
      let py = 0
      for (const [f, a] of cs) {
        px += Math.cos(f * s) * a * r
        py += Math.sin(f * s) * a * r
      }
      return [px, py]
    })
    g.stroke()
  },
  flows(g, t, r, k) {
    for (let i = 0; i < 5; i++) {
      g.strokeStyle = css(i % 2 ? k.mid : k.cool, 0.75)
      g.lineWidth = 1.2
      const a0 = (i / 5) * TAU + t * 0.4
      path(g, 40, (u) => {
        const a = a0 + u * 3
        const rr = r * (0.85 - u * 0.6)
        return [Math.cos(a) * rr, Math.sin(a) * rr]
      })
      g.stroke()
    }
  },
  attractors(g, t, r, k) {
    // A short Lorenz trace, integrated on the fly from a fixed seed.
    let [x, y, z] = [1, 1, 20]
    g.lineWidth = 1
    g.beginPath()
    const n = 500
    const rot = t * 0.3
    for (let i = 0; i < n; i++) {
      const dt = 0.01
      const dx = 10 * (y - x)
      const dy = x * (28 - z) - y
      const dz = x * y - (8 / 3) * z
      x += dx * dt
      y += dy * dt
      z += dz * dt
      const px = (x * Math.cos(rot) - y * Math.sin(rot)) * r * 0.036
      const py = -(z - 25) * r * 0.036
      if (i === 0) g.moveTo(px, py)
      else g.lineTo(px, py)
    }
    g.strokeStyle = css(k.warm, 0.7)
    g.stroke()
  },
  physics(g, t, r, k) {
    const a = Math.sin(t * 1.6) * 0.9
    const b = Math.sin(t * 2.3 + 1) * 1.4
    const l = r * 0.42
    const x1 = Math.sin(a) * l
    const y1 = Math.cos(a) * l - r * 0.5
    const x2 = x1 + Math.sin(b) * l
    const y2 = y1 + Math.cos(b) * l
    g.strokeStyle = css(k.mid, 0.7)
    g.lineWidth = 1.2
    g.beginPath()
    g.moveTo(0, -r * 0.5)
    g.lineTo(x1, y1)
    g.lineTo(x2, y2)
    g.stroke()
    for (const [x, y, c] of [
      [x1, y1, k.cool],
      [x2, y2, k.warm],
    ] as const) {
      g.fillStyle = css(c)
      g.beginPath()
      g.arc(x, y, 3, 0, TAU)
      g.fill()
    }
  },
  surfaces(g, t, r, k) {
    g.lineWidth = 1
    for (let j = -3; j <= 3; j++) {
      g.strokeStyle = css(k.cool, 0.25 + (j + 3) * 0.08)
      path(g, 30, (u) => {
        const x = u * 2 - 1
        const y = j / 3
        const z = Math.cos(Math.hypot(x, y) * 5 - t * 2) * 0.18
        return [(x - y * 0.5) * r * 0.7, (y * 0.35 - z) * r * 0.9]
      })
      g.stroke()
    }
  },
  hyperspace(g, t, r, k) {
    const vs: number[][] = []
    for (let i = 0; i < 16; i++) vs.push([0, 1, 2, 3].map((b) => ((i >> b) & 1 ? 1 : -1)))
    const a = t * 0.6
    const p = vs.map(([x, y, z, w]) => {
      const x2 = x * Math.cos(a) - w * Math.sin(a)
      const w2 = x * Math.sin(a) + w * Math.cos(a)
      const y2 = y * Math.cos(a * 0.6) - z * Math.sin(a * 0.6)
      const z2 = y * Math.sin(a * 0.6) + z * Math.cos(a * 0.6)
      const s = 1 / (2.6 - w2) / (3 - z2 * 0.3)
      return [x2 * s * r * 2.2, y2 * s * r * 2.2, w2]
    })
    g.lineWidth = 1
    for (let i = 0; i < 16; i++)
      for (let b = 0; b < 4; b++) {
        const j = i ^ (1 << b)
        if (j < i) continue
        g.strokeStyle = css(mix(k.cool, k.warm, (p[i][2] + p[j][2] + 2) / 4), 0.8)
        g.beginPath()
        g.moveTo(p[i][0], p[i][1])
        g.lineTo(p[j][0], p[j][1])
        g.stroke()
      }
  },
  matrices(g, t, r, k) {
    const s = Math.sin(t * 0.7)
    const m = [1, s * 0.6, s * -0.3, 1 - s * 0.2]
    g.lineWidth = 1
    for (let i = -2; i <= 2; i++) {
      g.strokeStyle = css(k.mid, 0.3)
      g.beginPath()
      g.moveTo((m[0] * i - m[1] * 2) * r * 0.22, -(m[2] * i - m[3] * 2) * r * 0.22)
      g.lineTo((m[0] * i + m[1] * 2) * r * 0.22, -(m[2] * i + m[3] * 2) * r * 0.22)
      g.moveTo((m[0] * -2 + m[1] * i) * r * 0.22, -(m[2] * -2 + m[3] * i) * r * 0.22)
      g.lineTo((m[0] * 2 + m[1] * i) * r * 0.22, -(m[2] * 2 + m[3] * i) * r * 0.22)
      g.stroke()
    }
    g.lineWidth = 2
    g.strokeStyle = css(k.cool)
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(m[0] * r * 0.5, -m[2] * r * 0.5)
    g.stroke()
    g.strokeStyle = css(k.warm)
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(m[1] * r * 0.5, -m[3] * r * 0.5)
    g.stroke()
  },
  numbers(g, t, r, k) {
    const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97]
    const lit = Math.floor(t * 6) % 100
    for (const p of primes) {
      const a = Math.sqrt(p) * TAU * 0.5
      const rr = Math.sqrt(p) * r * 0.085
      g.fillStyle = css(p <= lit ? k.warm : k.mid, p <= lit ? 0.95 : 0.35)
      g.beginPath()
      g.arc(Math.cos(a) * rr, Math.sin(a) * rr, 1.6, 0, TAU)
      g.fill()
    }
  },
  chance(g, t, r, k) {
    const bins = 9
    for (let i = 0; i < bins; i++) {
      const c = Math.exp(-((i - 4) ** 2) / 4.5) * (0.6 + 0.4 * Math.abs(Math.sin(t * 0.7 + i)))
      g.fillStyle = css(k.cool, 0.75)
      const w = (r * 1.4) / bins
      g.fillRect(-r * 0.7 + i * w + 1, r * 0.5 - c * r, w - 2, c * r)
    }
    const y = ((t * 1.3) % 1) * r * 0.9 - r * 0.6
    g.fillStyle = css(k.warm)
    g.beginPath()
    g.arc(Math.sin(t * 9) * r * 0.2, y, 2.2, 0, TAU)
    g.fill()
  },
  waves(g, t, r, k) {
    for (let i = 0; i < 4; i++) {
      const s = ((t * 0.45 + i / 4) % 1)
      g.strokeStyle = css(i % 2 ? k.warm : k.cool, 0.9 * (1 - s))
      g.lineWidth = 1.4
      g.beginPath()
      g.arc(0, 0, r * (0.12 + s * 0.85), 0, TAU)
      g.stroke()
    }
  },
  topology(g, t, r, k) {
    // A torus seen from the side, with the sweeping plane and the curve where it cuts.
    const R = r * 0.55
    const a = r * 0.25
    g.strokeStyle = css(k.mid, 0.5)
    g.lineWidth = 1
    for (const [rx, ry] of [[R + a, (R + a) * 0.38], [R - a, (R - a) * 0.38]]) {
      g.beginPath()
      g.ellipse(0, 0, rx, ry, 0, 0, TAU)
      g.stroke()
    }
    const h = Math.sin(t * 0.8) * a * 0.95
    g.strokeStyle = css(k.text, 0.85)
    g.lineWidth = 1.3
    const w = Math.sqrt(Math.max(0, a * a - h * h))
    for (const s of [1, -1]) {
      g.beginPath()
      g.ellipse(0, -h * 0.9, R + s * w, (R + s * w) * 0.38, 0, 0, TAU)
      g.stroke()
    }
    g.strokeStyle = css(k.warm, 0.35)
    g.beginPath()
    g.moveTo(-r, -h * 0.9)
    g.lineTo(r, -h * 0.9)
    g.stroke()
  },
  spin(g, t, r, k) {
    // A T-handle spinning about its middle axis, turning over every few seconds.
    const flip = Math.cos(Math.PI * Math.tanh(Math.sin(t * 0.7) * 4) * 0.5 + Math.PI * 0.5)
    const spin = t * 5
    const bar = r * 0.75 * Math.cos(spin)
    g.strokeStyle = css(k.cool)
    g.lineWidth = 2.2
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(-bar, 0)
    g.lineTo(bar, 0)
    g.stroke()
    g.strokeStyle = css(k.warm)
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(0, flip * r * 0.65)
    g.stroke()
    g.lineCap = 'butt'
  },
  ladders(g, t, r, k) {
    // Three rungs: a step, its slope, the slope of that, with one cursor sweeping through.
    const f = [(x: number) => Math.tanh(x * 2), (x: number) => 2 / Math.cosh(x * 2) ** 2 / 2, (x: number) => -Math.tanh(x * 2) / Math.cosh(x * 2) ** 2 * 1.3]
    const inks = [k.cool, k.mid, k.warm]
    const u = Math.sin(t * 0.8) * 0.9
    g.lineWidth = 1.8
    g.lineCap = 'round'
    f.forEach((fn, i) => {
      const y0 = (i - 1) * r * 0.62
      g.strokeStyle = css(inks[i])
      g.beginPath()
      for (let j = 0; j <= 24; j++) {
        const x = -1 + j / 12
        const px = x * r * 0.9
        const py = y0 - fn(x) * r * 0.22
        if (j) g.lineTo(px, py)
        else g.moveTo(px, py)
      }
      g.stroke()
      g.fillStyle = css(inks[i])
      g.beginPath()
      g.arc(u * r * 0.9, y0 - fn(u) * r * 0.22, 2.4, 0, Math.PI * 2)
      g.fill()
    })
    g.lineCap = 'butt'
  },
  zoom(g, t, r, k) {
    // Two curves through one point, flattening into lines as the magnification breathes.
    const m = 1 + 5 * (0.5 - 0.5 * Math.cos(t * 0.6))
    const bend = 1 / m
    g.lineWidth = 1.8
    g.lineCap = 'round'
    for (const [ink, slope, c] of [[k.cool, 0.9, 1.6], [k.warm, -0.45, -1.2]] as const) {
      g.strokeStyle = css(ink)
      path(g, 24, (u) => {
        const x = -1 + 2 * u
        return [x * r * 0.85, -(slope * x + c * bend * x * x) * r * 0.55]
      })
      g.stroke()
    }
    const b = r * 0.32 * (1 + 0.15 * Math.sin(t * 0.6))
    g.strokeStyle = css(k.text, 0.45)
    g.lineWidth = 1
    g.strokeRect(-b, -b, b * 2, b * 2)
    g.fillStyle = css(k.text)
    g.beginPath()
    g.arc(0, 0, 2.2, 0, TAU)
    g.fill()
    g.lineCap = 'butt'
  },
  seventeen(g, t, r, k) {
    // Seventeen marks round a dial, with a wave passing through the one that is lit.
    const lit = Math.floor(t * 0.7) % 17
    for (let i = 0; i < 17; i++) {
      const a = -Math.PI / 2 + (i / 17) * TAU
      g.fillStyle = css(i === lit ? k.warm : mix(k.text, k.cool, 0.4), i === lit ? 1 : 0.55)
      g.beginPath()
      g.arc(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82, i === lit ? 3.2 : 1.8, 0, TAU)
      g.fill()
    }
    g.strokeStyle = css(k.mid)
    g.lineWidth = 1.8
    path(g, 40, (u) => [(u * 2 - 1) * r * 0.5, -Math.sin(u * TAU * 1.5 - t * 2) * r * 0.22])
    g.stroke()
  },
  everything(g, t, r, k) {
    // The empty set, with the first numbers nested inside it: {∅}, then {∅, {∅}}.
    g.lineWidth = 1.6
    g.strokeStyle = css(k.text, 0.85)
    g.beginPath()
    g.ellipse(0, 0, r * 0.62, r * 0.78, 0, 0, TAU)
    g.stroke()
    g.strokeStyle = css(k.warm, 0.9)
    g.beginPath()
    g.moveTo(-r * 0.6, r * 0.84)
    g.lineTo(r * 0.6, -r * 0.84)
    g.stroke()
    const p = (Math.sin(t * 0.8) + 1) / 2
    g.lineWidth = 1.1
    g.strokeStyle = css(k.cool, 0.4 + 0.4 * p)
    g.beginPath()
    g.arc(-r * 0.2, r * 0.1, r * 0.22, 0, TAU)
    g.stroke()
    g.strokeStyle = css(k.cool, 0.8 - 0.4 * p)
    g.beginPath()
    g.arc(r * 0.24, -r * 0.18, r * 0.14, 0, TAU)
    g.stroke()
  },
  ramanujan(g, t, r, k) {
    // A Young diagram of a partition of 12, its rows filling in turn.
    const rows = [5, 3, 2, 1, 1]
    const c = r * 0.3
    const lit = Math.floor(t * 1.2) % 13
    let i = 0
    rows.forEach((len, y) => {
      for (let x = 0; x < len; x++, i++) {
        g.fillStyle = css(i === lit ? k.warm : mix(k.text, k.cool, 0.4), i === lit ? 1 : 0.5)
        g.fillRect(-r * 0.78 + x * c + 1, -r * 0.78 + y * c + 1, c - 2, c - 2)
      }
    })
  },
}
