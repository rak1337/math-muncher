import type { EngineErrorShape, Op, RequestOf, ResultOf } from '@omd/math-core'

type Reply = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: EngineErrorShape }

const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })
const pending = new Map<number, (r: Reply) => void>()
let next = 0
worker.onmessage = (e: MessageEvent<Reply>) => {
  pending.get(e.data.id)?.(e.data)
  pending.delete(e.data.id)
}

export type Outcome<T> = { ok: true; result: T } | { ok: false; error: EngineErrorShape }

export function ask<O extends Op>(op: O, args: RequestOf<O>): Promise<Outcome<ResultOf<O>>> {
  const id = next++
  return new Promise((resolve) => {
    pending.set(id, (r) => resolve(r.ok ? { ok: true, result: r.result as ResultOf<O> } : r))
    worker.postMessage({ id, op, args })
  })
}

/**
 * Latest-wins channel: while one request is in flight, newer requests replace the queued
 * one, so a fast drag costs at most one stale computation.
 */
export function channel<O extends Op>(op: O, onResult: (o: Outcome<ResultOf<O>>, args: RequestOf<O>) => void) {
  let busy = false
  let queued: RequestOf<O> | null = null
  const run = async (args: RequestOf<O>) => {
    busy = true
    const out = await ask(op, args)
    busy = false
    if (queued) {
      const q = queued
      queued = null
      void run(q)
    } else onResult(out, args)
  }
  return (args: RequestOf<O>) => {
    if (busy) queued = args
    else void run(args)
  }
}
