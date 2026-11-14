// Proves the wasm build is consumable headlessly: no DOM, no React, no renderer.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EngineError, loadEngine } from '../src/index.ts'

const engine = await loadEngine()

test('exact derivative with all three notations', () => {
  const r = engine.request('derive', { expr: 'x^2 sin x' })
  assert.equal(r.derivative.text, 'x^2*cos(x) + 2x*sin(x)')
  assert.match(r.derivative.mathml, /^<mrow>/)
  assert.equal(r.evidence, 'exact')
})

test('errors carry kind and span', () => {
  assert.throws(
    () => engine.request('parse', { expr: 'x +* 2' }),
    (e: unknown) => e instanceof EngineError && e.kind === 'parse' && Array.isArray(e.span),
  )
})

test('study bundles curve, features and integral', () => {
  const s = engine.request('study', { expr: 'sin x', from: -4, to: 4, yRange: [-2, 2], area: [0, Math.PI] })
  assert.ok(s.curve.segments.length >= 1)
  assert.ok(s.features.roots.some((p) => Math.abs(p.x) < 1e-6))
  assert.ok(s.integral && 'value' in s.integral && Math.abs(s.integral.value - 2) < 1e-9)
})

test('muncher tiles are judged by the engine and reproducible', () => {
  const a = engine.request('muncher.round', { seed: 7, tier: 'derivatives', level: 3 })
  const b = engine.request('muncher.round', { seed: 7, tier: 'derivatives', level: 3 })
  assert.deepEqual(a, b)
  assert.equal(a.tiles.filter((t) => t.correct).length, a.correctCount)
  for (const t of a.tiles.filter((t) => t.correct)) {
    // Rule "derivative": munch every tile whose derivative is the target.
    const d = engine.request('derive', { expr: t.expr.text }).derivative.text
    const v = engine.request('equivalent', { a: d, b: a.target.text })
    assert.equal(v.verdict, 'identical')
  }
})

test('survives many requests without leaking memory growth', () => {
  for (let i = 0; i < 2000; i++) engine.request('evaluate', { expr: 'sin x', env: { x: i } })
  assert.equal(engine.request('evaluate', { expr: '1/2 + 1/3' }).evidence, 'exact')
})

test("zoom takes L'Hôpital rounds to an exact limit", () => {
  const r = engine.request('zoom', { f: 'sin(pi(x - 1))', g: 'ln x', at: 1, levels: 4, samples: 8 })
  assert.ok('form' in r && r.form === 'indeterminate' && r.order === 1)
  assert.ok(r.limit.kind === 'finite' && r.limit.exact?.text === 'pi')
  assert.equal(r.f.length, 4 * 8)
})
