import { compileFormula, integrate } from './scalar.js';
export { compileFormula, integrate, type Formula } from './scalar.js';

export type ScalarRequest = {
  expression: string;
  parameters?: Record<string, number>;
} & ({ operation: 'value' | 'derivative'; x: number } |
     { operation: 'integral'; lower: number; upper: number; intervals?: number });
export type ScalarResult =
  | { status: 'ok'; value: number; method: string; evidence: 'numerical'; expression: string }
  | { status: 'error'; code: 'invalid-input' | 'undefined-result'; message: string };

/** Serializable, headless operation boundary. No renderer or browser globals. */
export function calculate(request: ScalarRequest): ScalarResult {
  try {
    const formula = compileFormula(request.expression);
    const parameters = request.parameters ?? {};
    for (const name of formula.parameters) {
      if (!Number.isFinite(parameters[name])) return { status: 'error', code: 'invalid-input', message: `Provide a finite value for parameter ${name}.` };
    }
    let value: number, method: string;
    if (request.operation === 'integral') {
      const n = request.intervals ?? 800;
      if (!Number.isFinite(request.lower) || !Number.isFinite(request.upper) || !Number.isInteger(n) || n < 2 || n > 100000 || n % 2 !== 0) {
        return { status: 'error', code: 'invalid-input', message: 'Use finite bounds and an even interval count from 2 to 100000.' };
      }
      value = integrate(x => formula.evaluate(x, parameters), request.lower, request.upper, n);
      method = 'Composite Simpson quadrature; sampled domain, no certified error bound';
    } else if (request.operation === 'value' || request.operation === 'derivative') {
      if (!Number.isFinite(request.x)) return { status: 'error', code: 'invalid-input', message: 'Use a finite evaluation point.' };
      value = request.operation === 'value' ? formula.evaluate(request.x, parameters) : formula.slope(request.x, parameters);
      method = request.operation === 'value' ? 'Floating-point evaluation' : formula.derivative === 'Numerical derivative' ? 'Central finite difference' : 'Symbolic derivative evaluated in floating-point arithmetic';
    } else return { status: 'error', code: 'invalid-input', message: 'Unsupported scalar operation.' };
    return Number.isFinite(value)
      ? { status: 'ok', value, method, evidence: 'numerical', expression: formula.expression }
      : { status: 'error', code: 'undefined-result', message: 'No finite real result at the requested point or sampled interval.' };
  } catch (error) {
    return { status: 'error', code: 'invalid-input', message: error instanceof Error ? error.message : 'Invalid scalar request.' };
  }
}
export { timelineAt, rebaseTimeline, type Timeline } from './timeline.js';
export { compileTrack, type ParameterTrack } from './track.js';
export { compileScene, type MathScene, type CurveObject, type SceneFrame } from './scene.js';
export { identity, compose, mul, orthonormal, type Matrix, type Rotation } from './linear.js';
export { type ProjectionObject, type ProjectionFrame } from './projection.js';

export { compileResearchExpression, type ComplexValue, type PlotParameters, type ResearchPlotMode, type ResearchExpression } from './research-expression.js';

export { boundedPlotResolution, implicitContours, type PlotPoint, type ContourSegment } from './contours.js';

export { sampleImplicit, type ImplicitRequest, type ImplicitResult } from './implicit.js';
