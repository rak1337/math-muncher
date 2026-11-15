// Seventeen: the equations Ian Stewart picked as the ones that changed the world, each set to
// work in a few real settings. The engine checks every standing number; the canvas shows the
// equation doing its job.
import { discover } from '../../lib/journal.ts'
import { Gallery, type Seen } from './Gallery.tsx'
import type { Scene } from './kit.ts'
import { SCENES_A } from './scenes-a.ts'
import { SCENES_B } from './scenes-b.ts'

const SCENES: Scene[] = [...SCENES_A, ...SCENES_B].sort((a, b) => a.year - b.year)

function notice({ seen, scene, medium, p, listen }: Seen) {
  if (seen.size >= SCENES.length) discover('seventeen.all')
  if (scene === 'chaos' && (p.k ?? 0) > 3.57) discover('seventeen.chaos')
  if (scene === 'relativity' && medium === 'sun') discover('seventeen.sun')
  if (listen) discover('seventeen.listen')
}

export default function Seventeen({ query }: { query: URLSearchParams }) {
  return <Gallery world="seventeen" query={query} scenes={SCENES} nav="dial" notice={notice} />
}
