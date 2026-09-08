import assert from 'node:assert/strict';
import test from 'node:test';
import { boundedPlotResolution, compileResearchExpression, domainColor, implicitContours } from './research-plot-math';

test('complex evaluation preserves real and imaginary parts for polynomial and exponential maps', () => {
  const square = compileResearchExpression('z^2', 'complex');
  assert.deepEqual(square.evaluate(2, 3), { re: -5, im: 12 });
  const exp = compileResearchExpression('exp(z)', 'complex').evaluate(0, Math.PI);
  assert.ok(exp && Math.abs(exp.re + 1) < 1e-12 && Math.abs(exp.im) < 1e-12);
  const cubic = compileResearchExpression('z^3-1', 'complex');
  assert.deepEqual(cubic.evaluate(1, 0), { re: 0, im: 0 });
});

test('poles are undefined while removable expressions retain their entered domain', () => {
  assert.equal(compileResearchExpression('1/z', 'complex').evaluate(0, 0), null);
  assert.equal(compileResearchExpression('(z^2-1)/(z-1)', 'complex').evaluate(1, 0), null);
  assert.deepEqual(compileResearchExpression('1/z', 'complex').evaluate(0, 2), { re: 0, im: -0.5 });
  assert.equal(compileResearchExpression('exp(z)', 'complex').evaluate(1000, 0), null);
  assert.equal(domainColor(null)[3], 0);
  assert.equal(domainColor({ re: 0, im: 0 })[3], 255);
});

test('restricted grammar rejects statements, access, expensive powers and unsupported functions', () => {
  for (const expression of ['a=2', 'z[1]', 'z.constructor', 'import("x")', 'z^100', 'z^(z^2)', 'factorial(100)', 'random()', '[z,z]', 'sin(z,z)']) {
    assert.throws(() => compileResearchExpression(expression, 'complex'), Error, expression);
  }
  const expression = compileResearchExpression('a*z+b', 'complex');
  assert.deepEqual(expression.parameters, ['a', 'b']);
  assert.deepEqual(expression.evaluate(2, 1, { a: 2, b: -1 }), { re: 3, im: 2 });
  assert.equal(expression.evaluate(1, 1, { a: 100, b: 0 }), null);
});

test('implicit circle contour vertices lie on the circle and cover four quadrants', () => {
  const equation = compileResearchExpression('x^2+y^2=4', 'implicit');
  const segments = implicitContours((x, y) => equation.evaluate(x, y)?.re ?? NaN, 3, 67);
  assert.ok(segments.length > 100);
  const points = segments.flat();
  assert.ok(points.every(({ x, y }) => Math.abs(x * x + y * y - 4) < 1e-5));
  for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) assert.ok(points.some(({ x, y }) => x * sx > 0.5 && y * sy > 0.5));
});

test('implicit contour masks poles and nonreal domains rather than drawing false zero sets', () => {
  assert.equal(implicitContours((x) => 1 / x, 2, 63).length, 0);
  assert.equal(implicitContours((x) => Math.tan(x), 2, 63).some(segment => segment.some(p => Math.abs(p.x) > 1)), false);
  assert.equal(compileResearchExpression('sqrt(x)-y=0', 'implicit').evaluate(-1, 0), null);
  assert.equal(implicitContours(() => NaN, 3).length, 0);
});

test('resolution and plot bounds prevent unbounded work', () => {
  assert.equal(boundedPlotResolution(1e9), 160);
  assert.equal(boundedPlotResolution(NaN), 16);
  assert.equal(implicitContours(() => 1, Infinity).length, 0);
  assert.equal(implicitContours(() => 1, -1).length, 0);
});
