import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculate, compileFormula, integrate } from '@one-more-dimension/math-core';

test('public package preserves normalized calculus and signed accumulation', () => {
  const input = { expression: 'f(x) = a*x^2', parameters: { a: 3 } };
  assert.equal(calculate({ ...input, operation: 'value', x: 2 }).value, 12);
  assert.equal(calculate({ ...input, operation: 'derivative', x: 2 }).value, 12);
  for (const [lower, upper, expected] of [[-2, 2, 16], [2, -2, -16]]) {
    const result = calculate({ ...input, operation: 'integral', lower, upper });
    assert.equal(result.status, 'ok');
    assert.ok(Math.abs(result.value - expected) < 1e-10);
    assert.equal(result.evidence, 'numerical');
  }
});
test('untrusted grammar, missing parameters and undefined domains remain distinct', () => {
  for (const expression of ['x=2', '[1,2]', 'import("x")']) assert.throws(() => compileFormula(expression));
  assert.equal(calculate({ expression: 'a*x', operation: 'value', x: 1 }).code, 'invalid-input');
  assert.equal(calculate({ expression: 'sqrt(x)', operation: 'value', x: -1 }).code, 'undefined-result');
  assert.equal(calculate({ expression: '1/x', operation: 'integral', lower: -1, upper: 1 }).code, 'undefined-result');
});
test('quadrature rejects unbounded or invalid work instead of hanging or misweighting', () => {
  for (const intervals of [0, -2, 3, Infinity, 100002]) {
    assert.ok(Number.isNaN(integrate(x => x*x, 0, 1, intervals)));
    assert.equal(calculate({ expression: 'x^2', operation: 'integral', lower: 0, upper: 1, intervals }).code, 'invalid-input');
  }
});

test('timeline seeking is frame-rate independent and rebases without jumps', async () => {
  const { timelineAt, rebaseTimeline } = await import('@one-more-dimension/math-core');
  const start = { duration: 12, position: 2, anchor: 100, speed: 1, playing: true };
  for (const t of [100.1, 100.2, 101, 102.5]) timelineAt(start, t);
  assert.equal(timelineAt(start, 103), 5);
  const faster = rebaseTimeline(start, 103, { speed: 2 });
  assert.equal(timelineAt(faster, 104), 7);
  const paused = rebaseTimeline(faster, 104, { playing: false });
  assert.equal(timelineAt(paused, 900), 7);
  const resumed = rebaseTimeline(paused, 900, { playing: true });
  assert.equal(timelineAt(resumed, 901), 9);
  assert.equal(timelineAt(resumed, 1000), 12);
  assert.equal(timelineAt({ ...start, mode: 'loop' }, 111), 1);
  assert.throws(() => timelineAt(start, 99));
  assert.throws(() => timelineAt({ ...start, speed: Infinity }, 101));
});

 test('looping timelines preserve finite positions near numeric limits', async () => {
  const { timelineAt } = await import('@one-more-dimension/math-core');
  const duration = (2 ** 1023) * 1.5;
  const state = {duration, position: duration * .75, anchor: 0, speed: 1, playing: true, mode: 'loop'};
  assert.equal(timelineAt(state, duration * .75), duration * .5);
  assert.equal(timelineAt({...state, position: duration}, 0), 0);
  assert.equal(timelineAt({...state, position: duration * .25}, duration * .25), duration * .5);
 });
