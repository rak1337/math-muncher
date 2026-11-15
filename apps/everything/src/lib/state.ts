// The explorer's shareable state lives in the URL hash: #f=…&p=a:1,b:2&area=0,3.14&v=cx,cy,scale
import { HOME, type View } from './view.ts'

export interface Param {
  value: number
  min: number
  max: number
}

export interface Shared {
  source: string
  params: Record<string, Param>
  area: [number, number] | null
  view: View
}

export const DEFAULT: Shared = {
  source: 'a sin(x) + x^2/6',
  params: { a: { value: 2, min: -5, max: 5 } },
  area: null,
  view: HOME,
}

const nums = (s: string | null, n: number): number[] | null => {
  if (!s) return null
  const v = s.split(',').map(Number)
  return v.length === n && v.every(Number.isFinite) ? v : null
}

export function readHash(hash: string): Shared {
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  const source = q.get('f')
  if (source === null) return DEFAULT
  const params: Record<string, Param> = {}
  for (const item of (q.get('p') ?? '').split(',').filter(Boolean)) {
    const [name, raw] = item.split(':')
    const value = Number(raw)
    if (/^\p{L}+$/u.test(name) && Number.isFinite(value)) params[name] = range(value)
  }
  const area = nums(q.get('area'), 2) as [number, number] | null
  const v = nums(q.get('v'), 3)
  return {
    source: source.slice(0, 2000),
    params,
    area,
    view: v && v[2] > 0 ? { cx: v[0], cy: v[1], scale: v[2] } : HOME,
  }
}

export function writeHash(s: Shared): string {
  const q = new URLSearchParams({ f: s.source })
  const p = Object.entries(s.params).map(([k, v]) => `${k}:${round(v.value)}`)
  if (p.length) q.set('p', p.join(','))
  if (s.area) q.set('area', s.area.map(round).join(','))
  if (s.view !== HOME) q.set('v', [round(s.view.cx), round(s.view.cy), Number(s.view.scale.toPrecision(4))].join(','))
  return `#${q.toString().replace(/\+/g, '%20')}`
}

const round = (v: number) => Number(v.toPrecision(6))

/** A slider range that comfortably contains `value`. */
export function range(value: number): Param {
  const m = Math.max(5, Math.ceil(Math.abs(value) * 2))
  return { value, min: -m, max: m }
}
