import {test} from 'node:test';
import assert from 'node:assert/strict';
import {unitCircle} from './unit-circle';
test('tangent poles are undefined without masking their neighborhoods; a full turn closes exactly', () => {
  for (const pole of [90, 270]) {
    assert.equal(unitCircle(pole).tangent, null);
    assert.ok(unitCircle(pole - 0.001).tangent! > 50000);
    assert.ok(unitCircle(pole + 0.001).tangent! < -50000);
  }
  assert.equal(unitCircle(360).sine, 0);
  assert.equal(unitCircle(360).cosine, 1);
  assert.equal(unitCircle(360).radians, 2 * Math.PI);
});
