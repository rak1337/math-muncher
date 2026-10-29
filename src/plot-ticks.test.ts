import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plotTicks, tickLabel } from './plot-ticks';

test('ticks remain ordered, finite and bounded across asymmetric and extreme plot ranges', () => {
  for (const [min, max] of [[-500, 5], [-1e12, 1e12], [1e12, 1e12 + 1], [-1e-9, 3e-9], [-6, 6]]) {
    const ticks = plotTicks(min, max);
    assert.ok(ticks.length >= 2 && ticks.length <= 8);
    assert.ok(ticks.every((v, i) => Number.isFinite(v) && v >= min && v <= max && (i === 0 || v > ticks[i - 1])));
    assert.equal(new Set(ticks).size, ticks.length);
    assert.equal(new Set(ticks.map(tickLabel)).size, ticks.length);
  }
  assert.deepEqual(plotTicks(-500, 5), [-500, -400, -300, -200, -100, 0]);
  assert.deepEqual(plotTicks(Infinity, 3), []);
  assert.deepEqual(plotTicks(5, 5), []);
  assert.equal(tickLabel(1e12), '1e12');
  assert.equal(tickLabel(2e-8), '2e-8');
});
