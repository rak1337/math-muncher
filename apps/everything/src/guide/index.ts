// Everything the guide can say, by world. Loaded only when the guide first opens.
import { EQUATIONS } from './equations.ts'
import { FUNCTIONS } from './functions.ts'
import { MOTION } from './motion.ts'
import { SPACE } from './space.ts'
import type { Entry, Topic } from './types.ts'

export type { Entry, Said, Topic } from './types.ts'
export const GUIDE: Record<string, Entry> = { ...MOTION, ...FUNCTIONS, ...SPACE, ...EQUATIONS }

/** A scene's topic laid over its world's base: specifics first, then what holds for every scene. */
export function topicOf(entry: Entry, topic: string): Topic {
  const base = entry.topics._ ?? {}
  const own = topic === '_' ? {} : (entry.topics[topic] ?? {})
  const join = <T,>(a?: T[], b?: T[]) => (a || b ? [...(a ?? []), ...(b ?? [])] : undefined)
  return {
    name: own.name ?? base.name,
    see: own.see ?? base.see,
    eq: join(own.eq, base.eq),
    how: join(own.how, base.how),
    cases: own.cases ?? base.cases,
    try: join(own.try, base.try),
    real: join(own.real, base.real),
  }
}
