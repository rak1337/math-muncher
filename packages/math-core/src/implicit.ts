import { compileResearchExpression, type PlotParameters } from './research-expression.js';
import { implicitContours, type ContourSegment } from './contours.js';

export type ImplicitRequest = {
  expression: string;
  parameters?: PlotParameters;
  extent: number;
  resolution: number;
};
export type ImplicitResult = {
  kind: 'contours';
  evidence: 'sampled';
  method: 'marching-squares';
  expression: string;
  parameters: PlotParameters;
  extent: number;
  resolution: number;
  segments: ContourSegment[];
};
/** Serializable bounded computation; callers own worker isolation and cancellation. */
export function sampleImplicit(request: ImplicitRequest): ImplicitResult {
  if (!Number.isFinite(request.extent) || request.extent <= 0 || request.extent > 10000)
    throw new RangeError('Use an extent greater than zero and at most 10000.');
  if (!Number.isInteger(request.resolution) || request.resolution < 16 || request.resolution > 160)
    throw new RangeError('Use an integer resolution from 16 to 160.');
  const expression = compileResearchExpression(request.expression, 'implicit');
  const parameters: PlotParameters = {};
  for (const name of expression.parameters) {
    const value = request.parameters?.[name] ?? 1;
    if (!Number.isFinite(value) || Math.abs(value) > 10)
      throw new RangeError(`Parameter ${name} must be finite and between -10 and 10.`);
    parameters[name] = value;
  }
  return {
    kind: 'contours', evidence: 'sampled', method: 'marching-squares',
    expression: expression.expression, parameters, extent: request.extent, resolution: request.resolution,
    segments: implicitContours((x, y) => expression.evaluate(x, y, parameters)?.re ?? NaN, request.extent, request.resolution),
  };
}
