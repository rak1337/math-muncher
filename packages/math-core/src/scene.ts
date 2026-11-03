import { compileProjection, type ProjectionObject, type ProjectionFrame } from './projection.js';
import { compileFormula } from './scalar.js';
import { compileTrack, type ParameterTrack } from './track.js';

export type CurveObject = {
  id: string;
  kind: 'scalar-curve';
  expression: string;
  operation?: 'value' | 'derivative';
  parameters?: Record<string, number | ParameterTrack>;
  domain: readonly [number, number];
  samples: number;
};
export type MathScene = { version: 1; objects: readonly (CurveObject | ProjectionObject)[] };
export type SceneFrame = {
  version: 1;
  time: number;
  evidence: 'sampled';
  objects: ({
    id: string;
    kind: 'scalar-curve';
    expression: string;
    operation: 'value' | 'derivative';
    parameters: Record<string, number>;
    points: { x: number; y: number | null }[];
  } | ProjectionFrame)[];
};

/** Compile bounded scene data once. Frames contain math, never cameras or styling. */
export function compileScene(scene: MathScene): (time: number) => SceneFrame {
  if (!scene || scene.version !== 1 || !Array.isArray(scene.objects) || scene.objects.length < 1 || scene.objects.length > 32) throw new RangeError('Use a version 1 scene with 1–32 objects.');
  let total = 0, edges = 0, keyframes = 0;
  const countTrack = (value: unknown) => {
    if (value && typeof value === 'object' && 'keyframes' in value && Array.isArray(value.keyframes)) keyframes += value.keyframes.length;
  };
  const ids = new Set<string>();
  for (const object of scene.objects) {
    if (!object || !['scalar-curve','projection'].includes(object.kind) || typeof object.id !== 'string' || !object.id.length || object.id.length > 80 || ids.has(object.id)) throw new RangeError('Objects require unique IDs and a supported scalar-curve or projection kind.');
    ids.add(object.id);
    if (object.kind === 'projection') {
      if (!Array.isArray(object.points) || !Array.isArray(object.edges) || !Array.isArray(object.rotations)) throw new RangeError('Projection points, edges and rotations must be arrays.');
      total += object.points.length;
      edges += object.edges.length;
      for (const rotation of object.rotations) {
        if (!rotation) throw new RangeError('Invalid rotation.');
        countTrack(rotation.angle);
      }
      continue;
    }
    for (const value of Object.values(object.parameters ?? {})) countTrack(value);
    if (object.operation !== undefined && object.operation !== 'value' && object.operation !== 'derivative') throw new RangeError('Unsupported curve operation.');
    if (!Array.isArray(object.domain) || object.domain.length !== 2 || !object.domain.every(Number.isFinite) || object.domain[0] >= object.domain[1] || !Number.isFinite(object.domain[1] - object.domain[0])) throw new RangeError('Use finite increasing domain bounds with a finite span.');
    if (!Number.isInteger(object.samples) || object.samples < 2 || object.samples > 16384) throw new RangeError('Use 2–16384 samples per curve.');
    total += object.samples;
  }
  if (edges > 131072) throw new RangeError('Scene exceeds the 131072-edge budget.');
  if (keyframes > 16384) throw new RangeError('Scene exceeds the 16384-keyframe budget.');
  if (total > 65536) throw new RangeError('Scene exceeds the 65536-sample frame budget.');
  const objects = scene.objects.map(object => {
    if (object.kind === 'projection') return compileProjection(object);
    const formula = compileFormula(object.expression);
    const parameters = formula.parameters.map(name => {
      const value = object.parameters?.[name];
      if (typeof value === 'number' && Number.isFinite(value)) return { name, sample: (_time: number) => value };
      if (value && typeof value === 'object') return { name, sample: compileTrack(value) };
      throw new RangeError(`Provide a finite value or track for ${name}.`);
    });
    const compiled = { id: object.id, operation: object.operation ?? 'value' as const, formula, parameters,
      min: object.domain[0], max: object.domain[1], count: object.samples };
    return (time: number) => {
      const object = compiled;
      const parameters = Object.fromEntries(object.parameters.map(p => [p.name, p.sample(time)]));
      const points = Array.from({ length: object.count }, (_, index) => {
        const fraction = index / (object.count - 1);
        const x = index === 0 ? object.min : index === object.count - 1 ? object.max : (1 - fraction) * object.min + fraction * object.max;
        const y = object.operation === 'derivative' ? object.formula.slope(x, parameters) : object.formula.evaluate(x, parameters);
        return { x, y: Number.isFinite(y) ? y : null };
      });
      return { id: object.id, kind: 'scalar-curve' as const, expression: object.formula.expression, operation: object.operation, parameters, points };
    };
  });
  return time => {
    if (!Number.isFinite(time)) throw new RangeError('Frame time must be finite.');
    return {version:1,time,evidence:'sampled',objects:objects.map(at=>at(time))};
  };
}
