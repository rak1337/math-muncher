import type { EngineErrorShape, Op, RequestOf, ResultOf } from '@omd/math-core'

type Reply = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: EngineErrorShape }

export type Outcome<T> = { ok: true; result: T } | { ok: false; error: EngineErrorShape }

interface Lane {
  worker: Worker
  pending: Map<number, (r: Reply) => void>
}

const lanes: Lane[] = []
let next = 0

function lane(k: number): Lane {
  while (lanes.length <= k) {
    const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })
    const pending = new Map<number, (r: Reply) => void>()
    worker.onmessage = (e: MessageEvent<Reply>) => {
      pending.get(e.data.id)?.(e.data)
      pending.delete(e.data.id)
    }
    lanes.push({ worker, pending })
  }
  return lanes[k]
}

/** Extra workers for tiled work such as fractals; the first lane serves everything else. */
export const LANES = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1))

export function askOn<O extends Op>(k: number, op: O, args: RequestOf<O>): Promise<Outcome<ResultOf<O>>> {
  const l = lane(k)
  const id = next++
  return new Promise((resolve) => {
    l.pending.set(id, (r) => resolve(r.ok ? { ok: true, result: r.result as ResultOf<O> } : r))
    l.worker.postMessage({ id, op, args })
  })
}

export const ask = <O extends Op>(op: O, args: RequestOf<O>) => askOn(0, op, args)

/**
 * Latest-wins channel: while one request is in flight, newer requests replace the queued
 * one, so a fast drag costs at most one stale computation. A stale answer is still shown:
 * under a steady stream of requests, dropping it would freeze the picture until the stream
 * stops. Stale errors are dropped, since the input that caused them has already changed.
 */
export function channel<O extends Op>(op: O, onResult: (o: Outcome<ResultOf<O>>, args: RequestOf<O>) => void, k = 0) {
  let busy = false
  let queued: RequestOf<O> | null = null
  const run = async (args: RequestOf<O>) => {
    busy = true
    const out = await askOn(k, op, args)
    busy = false
    const q = queued
    queued = null
    if (!q || out.ok) onResult(out, args)
    if (q) void run(q)
  }
  return (args: RequestOf<O>) => {
    if (busy) queued = args
    else void run(args)
  }
}
