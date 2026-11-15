// The map of worlds: where each sits on the atlas and which worlds lead into which.
import { type ComponentType, lazy } from 'react'

export interface WorldInfo {
  id: string
  name: string
  /** Position on the atlas, −1…1 on each axis (swapped in portrait). */
  x: number
  y: number
}

export const WORLDS: WorldInfo[] = [
  { id: 'curves', name: 'Curves', x: 0.14, y: -0.18 },
  { id: 'circle', name: 'Circle', x: -0.42, y: 0.08 },
  { id: 'series', name: 'Series', x: -0.3, y: -0.45 },
  { id: 'workbench', name: 'Workbench', x: 0.05, y: 0.48 },
  { id: 'implicit', name: 'Level sets', x: 0.36, y: 0.3 },
  { id: 'complex', name: 'Complex plane', x: 0.32, y: -0.32 },
  { id: 'fractals', name: 'Fractals', x: 0.62, y: -0.66 },
  { id: 'epicycles', name: 'Epicycles', x: -0.02, y: -0.76 },
  { id: 'flows', name: 'Flows', x: 0.68, y: -0.05 },
  { id: 'attractors', name: 'Attractors', x: 0.95, y: -0.36 },
  { id: 'physics', name: 'Motion', x: 0.92, y: 0.32 },
  { id: 'surfaces', name: 'Surfaces', x: 0.6, y: 0.68 },
  { id: 'hyperspace', name: 'Hyperspace', x: 0.18, y: 0.88 },
  { id: 'matrices', name: 'Matrices', x: -0.4, y: 0.64 },
  { id: 'numbers', name: 'Numbers', x: -0.82, y: -0.38 },
  { id: 'chance', name: 'Chance', x: -0.88, y: 0.3 },
  { id: 'waves', name: 'Waves', x: 0.42, y: -0.02 },
  { id: 'topology', name: 'Topology', x: 0.9, y: 0.74 },
  { id: 'spin', name: 'Spin', x: 0.64, y: 0.3 },
  { id: 'ladders', name: 'Ladders', x: -0.2, y: 0.3 },
  { id: 'seventeen', name: 'Seventeen', x: -0.62, y: -0.02 },
  { id: 'ramanujan', name: 'Ramanujan', x: -0.98, y: -0.72 },
  { id: 'zoom', name: 'Zoom', x: -0.18, y: -0.2 },
  { id: 'everything', name: 'Everything', x: 0, y: 0 },
]

const EDGE_LIST = `curves-circle curves-series curves-workbench curves-implicit curves-complex
circle-epicycles circle-matrices circle-numbers series-epicycles series-workbench
complex-fractals complex-epicycles complex-flows fractals-attractors flows-attractors
flows-physics flows-implicit flows-matrices attractors-physics implicit-surfaces
implicit-workbench surfaces-hyperspace hyperspace-matrices workbench-matrices
numbers-chance chance-physics waves-flows waves-implicit waves-complex
topology-surfaces topology-hyperspace spin-physics spin-flows spin-matrices
ladders-curves ladders-workbench ladders-series
seventeen-circle seventeen-chance seventeen-epicycles seventeen-attractors
ramanujan-numbers ramanujan-series ramanujan-seventeen
zoom-curves zoom-ladders zoom-series
everything-curves everything-zoom everything-circle everything-waves everything-numbers
everything-fractals everything-seventeen`

export const EDGES: [string, string][] = EDGE_LIST.split(/\s+/).map((e) => e.split('-') as [string, string])

export const byId = (id: string) => WORLDS.find((w) => w.id === id)

export const neighbours = (id: string) =>
  EDGES.filter((e) => e.includes(id)).map((e) => byId(e[0] === id ? e[1] : e[0])!)

type View = ComponentType<{ query: URLSearchParams }>
type Importer = () => Promise<{ default: View }>

const IMPORTERS: Record<string, Importer> = {
  curves: () => import('./Curves.tsx'),
  circle: () => import('./Circle.tsx'),
  series: () => import('./Series.tsx'),
  workbench: () => import('./Workbench.tsx'),
  implicit: () => import('./Implicit.tsx'),
  complex: () => import('./Complex.tsx'),
  fractals: () => import('./Fractals.tsx'),
  epicycles: () => import('./Epicycles.tsx'),
  flows: () => import('./Flows.tsx'),
  attractors: () => import('./Attractors.tsx'),
  physics: () => import('./Physics.tsx'),
  surfaces: () => import('./Surfaces.tsx'),
  hyperspace: () => import('./Hyperspace.tsx'),
  matrices: () => import('./Matrices.tsx'),
  numbers: () => import('./Numbers.tsx'),
  chance: () => import('./Chance.tsx'),
  waves: () => import('./Waves.tsx'),
  topology: () => import('./Topology.tsx'),
  ladders: () => import('./Ladders.tsx'),
  spin: () => import('./Spin.tsx'),
  seventeen: () => import('./seventeen/Seventeen.tsx'),
  ramanujan: () => import('./ramanujan/Ramanujan.tsx'),
  zoom: () => import('./Zoom.tsx'),
  everything: () => import('./everything/Everything.tsx'),
}

export const isWorld = (id: string | null): id is string => !!id && id in IMPORTERS

const ready: Record<string, View> = {}
const lazies: Record<string, View> = {}

/** Fetches a world's code so it can open without a loading state. */
export const load = (id: string) =>
  IMPORTERS[id]().then((m) => {
    ready[id] = m.default
  })

/** The world's component: the loaded one if it is ready, a suspending one if not. */
export function viewOf(id: string): View {
  return ready[id] ?? (lazies[id] ??= lazy(IMPORTERS[id]) as unknown as View)
}
