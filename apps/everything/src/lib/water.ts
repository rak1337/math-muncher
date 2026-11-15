// Draws a wave field as lit water, at the screen's full resolution. The engine's grid is
// coarse next to the screen, so each cell carries (u, ∂x u, ∂y u, ∇²u) to the GPU and every
// pixel reads them through a cubic B-spline: the surface, its slope and its curvature stay
// smooth between cells, and the lighting is computed per pixel rather than per cell.
import type { RGB } from './color.ts'

const VERT = `#version 300 es
in vec2 p;
out vec2 uv;
void main() { uv = p * 0.5 + 0.5; uv.y = 1.0 - uv.y; gl_Position = vec4(p, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D field;
uniform sampler2D walls;
uniform vec2 cells;
uniform float gain;
uniform float dpr;
uniform float depth;
uniform vec2 view;
uniform vec3 base, cool, warm, text, wall;

// Cubic B-spline through four bilinear reads (Sigg and Hadwiger).
vec4 bspline(sampler2D t, vec2 at) {
  vec2 g = at * cells - 0.5;
  vec2 i = floor(g);
  vec2 f = g - i;
  vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 s0 = w0 + w1, s1 = w2 + w3;
  vec2 c0 = (i - 0.5 + w1 / s0) / cells;
  vec2 c1 = (i + 1.5 + w3 / s1) / cells;
  return (texture(t, vec2(c0.x, c0.y)) * s0.x + texture(t, vec2(c1.x, c0.y)) * s1.x) * s0.y
       + (texture(t, vec2(c0.x, c1.y)) * s0.x + texture(t, vec2(c1.x, c1.y)) * s1.x) * s1.y;
}

// Distance in CSS pixels to the nearest line of a square grid with spacing sp.
float grid(vec2 p, float sp) {
  vec2 g = abs(fract(p / sp + 0.5) - 0.5) * sp;
  return min(g.x, g.y);
}

void main() {
  vec4 s = bspline(field, uv) * gain;
  // The GPU runs hotter than the 2D path, so faint waves far from a source still bend
  // the floor; height, slope and curvature are compressed softly so the loud ones do not blow out.
  float h = tanh(s.x);
  vec2 slope = s.yz / (1.0 + length(s.yz) * 1.5);
  s.w = s.w / (1.0 + abs(s.w) * 0.5);
  // The floor: graph paper, seen through the surface. Light bends by the slope, so every
  // line wiggles under a ripple; the lines are drawn per screen pixel, so they stay sharp.
  vec2 p = gl_FragCoord.xy / dpr;
  p.y = view.y - p.y;
  vec2 q = p + slope * depth;
  float aa = 0.75 / dpr;
  float minor = 1.0 - smoothstep(0.0, aa + 0.35, grid(q, 24.0));
  float major = 1.0 - smoothstep(0.0, aa + 0.6, grid(q, 120.0));
  vec3 col = base;
  col = mix(col, text, minor * 0.07 + major * 0.13);
  // Tint by height: crests warm, troughs cool, never more than a wash.
  col = mix(col, h < 0.0 ? cool : warm, abs(h) * 0.22);
  // Caustics: light gathers under crests where the surface curves down (−∇²u > 0). The
  // power keeps them to thin bright seams rather than wide bands.
  float focus = max(-s.w * 5.0, 0.0);
  float caustic = pow(focus / (1.0 + focus), 2.5);
  col = mix(col, warm, caustic * 0.5);
  col += (text - col) * pow(caustic, 4.0) * 0.35;
  // The surface: a thin specular line where it faces the light, and a faint sky sheen.
  vec3 n = normalize(vec3(-slope * 3.0, 1.0));
  vec3 light = normalize(vec3(-0.35, -0.55, 0.76));
  vec3 half_ = normalize(light + vec3(0.0, 0.0, 1.0));
  // Side light: faces tilted towards the light brighten, the far faces darken, so long
  // smooth waves still read as relief.
  float lit = dot(n, light) - light.z;
  col = lit > 0.0 ? mix(col, text, min(lit * 1.6, 0.3)) : col * (1.0 + max(lit * 2.0, -0.45));
  float spec = pow(max(dot(n, half_), 0.0), 1400.0);
  float sheen = (1.0 - n.z) * 1.2;
  col = mix(col, text, clamp(spec * 0.7 + sheen * 0.1, 0.0, 1.0));
  // Walls, with an antialiased edge one screen pixel wide.
  float m = texture(walls, uv).r;
  float edge = clamp((m - 0.5) / max(fwidth(m), 1e-4) + 0.5, 0.0, 1.0);
  col = mix(col, wall, edge);
  // A little noise so the gradients do not band.
  float d = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  color = vec4(col + d / 255.0, 1.0);
}`

export interface Water {
  /** Sets the tank's size and its walls (1 per wall cell). */
  shape(w: number, h: number, walls: Uint8Array): void
  /** Draws field `u` (w × h, row 0 at the top) with the given gain. */
  draw(u: Float32Array, gain: number, inks: { base: RGB; cool: RGB; warm: RGB; text: RGB; wall: RGB }): void
  /** Matches the drawing buffer to the canvas's CSS size. */
  size(w: number, h: number, dpr: number): void
  lost(): boolean
  dispose(): void
}

/** A water renderer on `canvas`, or null where WebGL 2 is unavailable. */
export function water(canvas: HTMLCanvasElement): Water | null {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false })
  if (!gl) return null
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
    return s
  }
  let prog: WebGLProgram
  try {
    prog = gl.createProgram()!
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT))
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link')
  } catch (e) {
    console.warn('Waves: falling back to 2D drawing', e)
    return null
  }
  gl.useProgram(prog)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const at = (n: string) => gl.getUniformLocation(prog, n)
  const u = { field: at('field'), walls: at('walls'), cells: at('cells'), gain: at('gain'), dpr: at('dpr'), depth: at('depth'), view: at('view'), base: at('base'), cool: at('cool'), warm: at('warm'), text: at('text'), wall: at('wall') }
  gl.uniform1i(u.field, 0)
  gl.uniform1i(u.walls, 1)

  const texture = (unit: number) => {
    const t = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  const fieldTex = texture(0)
  const wallTex = texture(1)
  let W = 0
  let H = 0
  let wallMask: Uint8Array = new Uint8Array(0)
  let data = new Float32Array(0)
  let gone = false
  const onLost = (e: Event) => {
    e.preventDefault()
    gone = true
  }
  canvas.addEventListener('webglcontextlost', onLost)

  return {
    shape(w, h, walls) {
      W = w
      H = h
      wallMask = walls
      data = new Float32Array(w * h * 4)
      const m = new Uint8Array(w * h)
      for (let i = 0; i < m.length; i++) m[i] = walls[i] ? 255 : 0
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, wallTex)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, m)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, fieldTex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, data)
      gl.uniform2f(u.cells, w, h)
    },
    size(w, h, dpr) {
      const cw = Math.max(1, Math.round(w * dpr))
      const ch = Math.max(1, Math.round(h * dpr))
      if (canvas.width !== cw) canvas.width = cw
      if (canvas.height !== ch) canvas.height = ch
      gl.uniform1f(u.dpr, cw / w)
      gl.uniform2f(u.view, w, h)
      // Refraction in CSS pixels per unit slope (slope is per cell, after gain).
      gl.uniform1f(u.depth, W ? (w / W) * 9.0 : 0)
    },
    draw(field, gain, inks) {
      if (gone || !W || field.length !== W * H) return
      // Height, slope and curvature per cell; walls and the outside hold u = 0.
      const v = (i: number, ok: boolean) => (ok && !wallMask[i] ? field[i] : 0)
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const i = y * W + x
          const c = wallMask[i] ? 0 : field[i]
          const l = v(i - 1, x > 0)
          const r = v(i + 1, x + 1 < W)
          const t = v(i - W, y > 0)
          const b = v(i + W, y + 1 < H)
          const o = i * 4
          data[o] = c
          data[o + 1] = (r - l) * 0.5
          data[o + 2] = (b - t) * 0.5
          data[o + 3] = l + r + t + b - 4 * c
        }
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, fieldTex)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA, gl.FLOAT, data)
      const rgb = (k: keyof typeof inks, c: RGB) => gl.uniform3f(u[k], c[0] / 255, c[1] / 255, c[2] / 255)
      rgb('base', inks.base)
      rgb('cool', inks.cool)
      rgb('warm', inks.warm)
      rgb('text', inks.text)
      rgb('wall', inks.wall)
      gl.uniform1f(u.gain, gain)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    lost: () => gone || gl.isContextLost(),
    dispose() {
      canvas.removeEventListener('webglcontextlost', onLost)
      gl.deleteTexture(fieldTex)
      gl.deleteTexture(wallTex)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
    },
  }
}
