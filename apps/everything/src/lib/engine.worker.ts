// Runs the engine off the main thread so dragging never waits on computation.
import { EngineError, loadEngine } from '@omd/math-core'

const ready = loadEngine()

self.onmessage = async (e: MessageEvent<{ id: number; op: string; args: object }>) => {
  const { id, op, args } = e.data
  try {
    const engine = await ready
    const result = engine.request(op as 'capabilities', args)
    self.postMessage({ id, ok: true, result })
  } catch (err) {
    const error =
      err instanceof EngineError
        ? { kind: err.kind, message: err.message, span: err.span }
        : { kind: 'unsupported', message: String((err as Error)?.message ?? err), span: null }
    self.postMessage({ id, ok: false, error })
  }
}
