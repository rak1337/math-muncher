// The sky behind the journey, drawn with WebGL 2: a slow nebula, a starfield that can stream
// past at warp, and the Mandelbrot set. The set is drawn by perturbation: one reference orbit
// is iterated on the CPU in double precision, and each pixel iterates only its small offset
// from it in single precision on the GPU, rebasing onto the reference whenever the offset
// grows larger than the orbit itself. That keeps the picture sharp past a magnification of
// 10¹¹, where plain single precision would have dissolved into blocks near 10⁴.
import type { Inks, RGB } from '../../lib/color.ts'

const VERT = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uRes;
uniform float uTime;
uniform float uNebula;
uniform float uStars;
uniform float uWarp;
uniform float uWarpZ;
uniform float uMandel;
uniform vec2 uDc0;
uniform float uScale;
uniform float uAngle;
uniform int uIter;
uniform int uRefLen;
uniform sampler2D uOrbit;
uniform vec3 uCool, uMid, uWarm, uBase, uText;
out vec4 o;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 6; i++) { s += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return s;
}
vec2 cmul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }

vec3 palette(float t) {
  t = fract(t);
  vec3 a = uCool, b = uMid, c = uWarm, d = mix(uBase, uCool, 0.35);
  if (t < 0.25) return mix(d, a, t * 4.0);
  if (t < 0.5) return mix(a, b, (t - 0.25) * 4.0);
  if (t < 0.75) return mix(b, c, (t - 0.5) * 4.0);
  return mix(c, d, (t - 0.75) * 4.0);
}

vec3 mandel(vec2 frag) {
  vec2 q = (frag - 0.5 * uRes) / uRes.y;
  float ca = cos(uAngle), sa = sin(uAngle);
  q = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y);
  vec2 dc = uDc0 + q * (2.0 * uScale);
  vec2 dz = vec2(0.0);
  int m = 0;
  float r2 = 0.0;
  int i = 0;
  vec2 z = vec2(0.0);
  for (i = 0; i < 4000; i++) {
    if (i >= uIter) break;
    vec2 Z = texelFetch(uOrbit, ivec2(m, 0), 0).xy;
    dz = 2.0 * cmul(Z, dz) + cmul(dz, dz) + dc;
    m++;
    z = texelFetch(uOrbit, ivec2(m, 0), 0).xy + dz;
    r2 = dot(z, z);
    if (r2 > 1e4) break;
    if (r2 < dot(dz, dz) || m >= uRefLen) { dz = z; m = 0; }
  }
  if (i >= uIter) return uBase * 0.5;
  float nu = float(i) + 1.0 - log2(log(r2) * 0.5);
  float t = log(nu + 1.0) * 0.55 + uTime * 0.01;
  vec3 col = palette(t);
  float edge = exp(-nu * 0.012);
  return mix(col, uText, 0.25 * (1.0 - edge) * smoothstep(40.0, 600.0, nu)) * (0.42 + 0.58 * (1.0 - edge * 0.6));
}

vec3 stars(vec2 uv, float density) {
  vec3 c = vec3(0.0);
  for (int l = 0; l < 3; l++) {
    float s = 140.0 + float(l) * 160.0;
    vec2 g = uv * s + float(l) * 31.7;
    vec2 i = floor(g), f = fract(g) - 0.5;
    float h = hash(i);
    if (h > 1.0 - density * (0.05 + 0.03 * float(l))) {
      vec2 off = vec2(hash(i + 3.1), hash(i + 7.7)) - 0.5;
      float d = length(f - off * 0.7);
      float tw = 0.6 + 0.4 * sin(uTime * (0.6 + h * 2.0) + h * 40.0);
      c += mix(uMid, uWarm, hash(i + 1.3)) * smoothstep(0.08, 0.0, d) * tw * (1.0 - float(l) * 0.25);
    }
  }
  return c;
}

vec3 warp(vec2 uv) {
  // Stars on rays from the centre, rushing outward; streaks lengthen with speed.
  float a = atan(uv.y, uv.x);
  float r = length(uv);
  vec3 c = vec3(0.0);
  for (int l = 0; l < 3; l++) {
    float n = 90.0 + float(l) * 70.0;
    float cell = floor((a / 6.2831853 + 0.5) * n);
    float h = hash(vec2(cell, float(l) * 13.0));
    float ac = (cell + 0.5) / n * 6.2831853 - 3.14159265;
    float da = abs(a - ac) * r;
    float z = fract(h * 7.0 + uWarpZ * (0.3 + h * 0.7) * (1.0 + float(l) * 0.4));
    float rr = z * z * 1.6;
    float len = 0.002 + uWarp * 0.35 * rr;
    float along = smoothstep(rr - len, rr, r) * smoothstep(rr + 0.004, rr, r);
    float w = smoothstep(0.0025 + 0.002 * z, 0.0, da);
    c += mix(uCool, uText, h) * along * w * (0.4 + z) * step(0.35, h);
  }
  return c;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = (frag - 0.5 * uRes) / uRes.y;
  vec3 col = uBase;
  if (uNebula > 0.001) {
    vec2 p = uv * 1.6 + vec2(uTime * 0.006, -uTime * 0.004);
    float n = fbm(p + fbm(p * 0.7 + uTime * 0.01));
    float n2 = fbm(p * 1.8 - 4.0);
    vec3 neb = mix(uCool, uMid, n2) * pow(n, 3.0) * 0.55 + uWarm * pow(n2, 5.0) * 0.25;
    col += neb * uNebula * (1.0 - 0.5 * length(uv));
  }
  if (uStars > 0.001) col += stars(uv, uStars) * uStars;
  if (uWarp > 0.001) col += warp(uv) * min(1.0, uWarp * 3.0);
  if (uMandel > 0.001) {
    // Dim the set toward the bottom, where the words are spoken over it.
    vec3 m = mandel(frag) * (1.0 - 0.55 * smoothstep(-0.05, -0.42, uv.y));
    col = mix(col, m, uMandel);
  }
  // Vignette and a little grain, so dark gradients do not band.
  col *= 1.0 - 0.35 * dot(uv, uv);
  col += (hash(frag + fract(uTime) * 100.0) - 0.5) / 255.0 * 2.0;
  o = vec4(col, 1.0);
}`

export interface SkyFrame {
  time: number
  nebula: number
  stars: number
  warp: number
  warpZ: number
  mandel: number
  /** Half the view's height in the complex plane. */
  scale: number
  /** The view's centre, as an offset from the reference point. */
  offset: [number, number]
  angle: number
  iterations: number
}

const MAX_ORBIT = 4096

export class Sky {
  private gl: WebGL2RenderingContext
  private prog: WebGLProgram
  private u: Record<string, WebGLUniformLocation | null> = {}
  private orbit: WebGLTexture
  private refLen = 0
  lost = false

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('no webgl2')
    this.gl = gl
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      this.lost = true
    })
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
      return s
    }
    const prog = gl.createProgram()!
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT))
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link')
    this.prog = prog
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    for (const n of ['uRes', 'uTime', 'uNebula', 'uStars', 'uWarp', 'uWarpZ', 'uMandel', 'uDc0', 'uScale', 'uAngle', 'uIter', 'uRefLen', 'uOrbit', 'uCool', 'uMid', 'uWarm', 'uBase', 'uText'])
      this.u[n] = gl.getUniformLocation(prog, n)
    this.orbit = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, this.orbit)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }

  /** Iterates the reference orbit of c in double precision and uploads it. */
  setReference(cx: number, cy: number) {
    const data = new Float32Array(MAX_ORBIT * 2)
    let x = 0
    let y = 0
    let n = 0
    for (; n < MAX_ORBIT - 1; n++) {
      data[n * 2] = x
      data[n * 2 + 1] = y
      const nx = x * x - y * y + cx
      y = 2 * x * y + cy
      x = nx
      if (x * x + y * y > 1e4) break
    }
    data[n * 2] = x
    data[n * 2 + 1] = y
    this.refLen = n
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.orbit)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, MAX_ORBIT, 1, 0, gl.RG, gl.FLOAT, data)
  }

  setInks(k: Inks) {
    const gl = this.gl
    gl.useProgram(this.prog)
    const v = (c: RGB) => [c[0] / 255, c[1] / 255, c[2] / 255] as const
    gl.uniform3f(this.u.uCool, ...v(k.cool))
    gl.uniform3f(this.u.uMid, ...v(k.mid))
    gl.uniform3f(this.u.uWarm, ...v(k.warm))
    gl.uniform3f(this.u.uBase, ...v(k.base))
    gl.uniform3f(this.u.uText, ...v(k.text))
  }

  draw(f: SkyFrame, w: number, h: number) {
    const gl = this.gl
    if (this.lost || gl.isContextLost()) return
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    gl.viewport(0, 0, w, h)
    gl.useProgram(this.prog)
    gl.uniform2f(this.u.uRes, w, h)
    gl.uniform1f(this.u.uTime, f.time)
    gl.uniform1f(this.u.uNebula, f.nebula)
    gl.uniform1f(this.u.uStars, f.stars)
    gl.uniform1f(this.u.uWarp, f.warp)
    gl.uniform1f(this.u.uWarpZ, f.warpZ)
    gl.uniform1f(this.u.uMandel, f.mandel)
    gl.uniform2f(this.u.uDc0, f.offset[0], f.offset[1])
    gl.uniform1f(this.u.uScale, f.scale)
    gl.uniform1f(this.u.uAngle, f.angle)
    gl.uniform1i(this.u.uIter, Math.min(4000, Math.round(f.iterations)))
    gl.uniform1i(this.u.uRefLen, this.refLen)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.orbit)
    gl.uniform1i(this.u.uOrbit, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
