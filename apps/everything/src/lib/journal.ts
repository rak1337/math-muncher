// What a visitor has seen and found, remembered in this browser only.
import { useSyncExternalStore } from 'react'

export const DISCOVERIES: Record<string, { world: string; label: string }> = {
  'curves.play': { world: 'curves', label: 'Set a parameter in motion' },
  'curves.area': { world: 'curves', label: 'Measured an area' },
  'circle.exact': { world: 'circle', label: 'Landed on an exact angle' },
  'series.taylor': { world: 'series', label: 'Built a Taylor polynomial of order 12' },
  'series.gibbs': { world: 'series', label: 'Met the Gibbs overshoot' },
  'series.riemann': { world: 'series', label: 'Squeezed a Riemann sum' },
  'workbench.equal': { world: 'workbench', label: 'Proved two expressions equal' },
  'implicit.sweep': { world: 'implicit', label: 'Swept through the level sets' },
  'complex.residue': { world: 'complex', label: 'Caught a residue' },
  'complex.wind': { world: 'complex', label: 'Counted zeros by winding' },
  'fractals.julia': { world: 'fractals', label: 'Opened a Julia set' },
  'fractals.deep': { world: 'fractals', label: 'Zoomed ten thousand times' },
  'fractals.abyss': { world: 'fractals', label: 'Reached the edge of precision' },
  'epicycles.draw': { world: 'epicycles', label: 'Drew with circles' },
  'flows.trajectory': { world: 'flows', label: 'Released a trajectory' },
  'flows.nullclines': { world: 'flows', label: 'Found the nullclines' },
  'attractors.butterfly': { world: 'attractors', label: 'Watched two paths part' },
  'attractors.tour': { world: 'attractors', label: 'Visited five attractors' },
  'physics.chaos': { world: 'physics', label: 'Released a double pendulum' },
  'physics.escape': { world: 'physics', label: 'Reached escape velocity' },
  'surfaces.ripple': { world: 'surfaces', label: 'Set a surface in motion' },
  'hyperspace.tesseract': { world: 'hyperspace', label: 'Turned a tesseract inside out' },
  'hyperspace.eight': { world: 'hyperspace', label: 'Stood in eight dimensions' },
  'hyperspace.slice': { world: 'hyperspace', label: 'Sliced a polytope' },
  'matrices.flip': { world: 'matrices', label: 'Flipped the plane' },
  'matrices.collapse': { world: 'matrices', label: 'Collapsed the plane' },
  'matrices.complex': { world: 'matrices', label: 'Lost the eigenvectors' },
  'numbers.spiral': { world: 'numbers', label: 'Saw primes on a spiral' },
  'numbers.giant': { world: 'numbers', label: 'Split a giant number' },
  'numbers.clock': { world: 'numbers', label: 'Aligned the clocks' },
  'chance.galton': { world: 'chance', label: 'Dropped two thousand balls' },
  'chance.clt': { world: 'chance', label: 'Watched a bell appear' },
  'waves.slit': { world: 'waves', label: 'Sent a wave through two slits' },
  'waves.rain': { world: 'waves', label: 'Dropped a dozen stones' },
  'topology.sweep': { world: 'topology', label: 'Counted a surface by sweeping it' },
  'topology.kuiper': { world: 'topology', label: 'Met the saddle Boy cannot lose' },
  'spin.flip': { world: 'spin', label: 'Watched a spinning handle flip' },
  'ladders.end': { world: 'ladders', label: 'Climbed a ladder down to zero' },
  'ladders.cycle': { world: 'ladders', label: 'Came back to the start after four slopes' },
  'ladders.clairaut': { world: 'ladders', label: 'Swapped the order of two partials' },
  'zoom.pi': { world: 'zoom', label: 'Zoomed 0/0 into π' },
  'zoom.corner': { world: 'zoom', label: 'Found a corner that never straightens' },
  'zoom.wiggle': { world: 'zoom', label: 'Watched a wiggle turn into a line' },
  'zoom.squeeze': { world: 'zoom', label: 'Squeezed a limit between two bounds' },
  'zoom.cycle': { world: 'zoom', label: 'Caught Newton going round in circles' },
  'zoom.digits': { world: 'zoom', label: 'Doubled the correct digits each step' },
  'seventeen.all': { world: 'seventeen', label: 'Opened all seventeen equations' },
  'seventeen.listen': { world: 'seventeen', label: 'Heard a sum of sines' },
  'seventeen.chaos': { world: 'seventeen', label: 'Pushed the logistic map into chaos' },
  'seventeen.sun': { world: 'seventeen', label: 'Weighed what the Sun burns each second' },
  'ramanujan.all': { world: 'ramanujan', label: 'Opened all five of Ramanujan’s finds' },
  'ramanujan.three': { world: 'ramanujan', label: 'Found a number that is two cubes three ways' },
  'ramanujan.hundred': { world: 'ramanujan', label: 'Summed π past a hundred decimals' },
  'everything.end': { world: 'everything', label: 'Went through everything' },
  'everything.deep': { world: 'everything', label: 'Fell ten billion times into the Mandelbrot set' },
  'everything.zeros': { world: 'everything', label: 'Heard the Riemann zeros ring' },
  'ramanujan.sharp': { world: 'ramanujan', label: 'Cut the sum sharply and lost the −1/12' },
}

interface Journal {
  visited: string[]
  found: Record<string, number>
}

const KEY = 'omd.journal'
let state: Journal = load()
const listeners = new Set<() => void>()
const toastListeners = new Set<(id: string) => void>()

function load(): Journal {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return {
      visited: Array.isArray(v.visited) ? v.visited.filter((x: unknown) => typeof x === 'string') : [],
      found: v.found && typeof v.found === 'object' ? v.found : {},
    }
  } catch {
    return { visited: [], found: {} }
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // Not remembered in private mode.
  }
  listeners.forEach((l) => l())
}

export function visit(world: string) {
  if (state.visited.includes(world)) return
  state = { ...state, visited: [...state.visited, world] }
  save()
}

export function discover(id: string) {
  if (!DISCOVERIES[id] || state.found[id]) return
  state = { ...state, found: { ...state.found, [id]: Date.now() } }
  save()
  toastListeners.forEach((l) => l(id))
}

export function onDiscovery(l: (id: string) => void) {
  toastListeners.add(l)
  return () => void toastListeners.delete(l)
}

export function useJournal(): Journal {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    () => state,
  )
}
