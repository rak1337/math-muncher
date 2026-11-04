import assert from 'node:assert/strict';
import { compileResearchExpression } from '@one-more-dimension/math-core';

const reciprocal = compileResearchExpression('1/z', 'complex');
const circle = compileResearchExpression('x^2+y^2=4', 'implicit');
const wave = compileResearchExpression('a*sin(x-t)', 'animation');
assert.deepEqual(reciprocal.evaluate(0, 1), {re: 0, im: -1});
assert.equal(reciprocal.evaluate(0, 0), null);
assert.equal(circle.evaluate(2, 0).re, 0);
assert.equal(wave.evaluate(0, 0, {a: 2}, Math.PI / 2).re, -2);
console.log(JSON.stringify({
  reciprocalAtI: reciprocal.evaluate(0, 1),
  circleResidual: circle.evaluate(2, 0),
  waveAtQuarterCycle: wave.evaluate(0, 0, {a: 2}, Math.PI / 2),
  evidence: 'floating-point evaluation; not proof',
}, null, 2));
