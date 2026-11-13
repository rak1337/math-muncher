// Ramanujan: five of his discoveries set in motion, every number from the engine's exact work.
import { discover } from '../../lib/journal.ts'
import { Gallery, type Seen } from '../seventeen/Gallery.tsx'
import { RAMANUJAN } from './scenes.ts'

function notice({ seen, scene, medium, p }: Seen) {
  if (seen.size >= RAMANUJAN.length) discover('ramanujan.all')
  if (scene === 'taxicab' && Math.round(p.i) === 455) discover('ramanujan.three')
  if (scene === 'pi' && Math.round(p.n) >= 13) discover('ramanujan.hundred')
  if (scene === 'twelfth' && medium === 'sharp') discover('ramanujan.sharp')
}

export default function Ramanujan({ query }: { query: URLSearchParams }) {
  return <Gallery world="ramanujan" query={query} scenes={RAMANUJAN} nav="tabs" notice={notice} />
}
