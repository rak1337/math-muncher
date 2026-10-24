import { compileFormula } from "./math";

/** Orthogonal rotation in a coordinate plane; preserves Euclidean length. */
export function rotatePlane(point: number[], a: number, b: number, angle: number): number[] {
  if (a === b || a < 0 || b < 0 || a >= point.length || b >= point.length)
    throw new Error("Choose two different coordinate axes.");
  const result = [...point], c = Math.cos(angle), s = Math.sin(angle);
  result[a] = c * point[a] - s * point[b];
  result[b] = s * point[a] + c * point[b];
  return result;
}
export function coordinateFunction(expression: string) {
  const formula = compileFormula(expression.replace(/(?<![A-Za-z_])t(?![A-Za-z0-9_])/g, "x"));
  if (formula.parameters.length) throw new Error("Use t and numeric constants in each coordinate.");
  return (t: number) => formula.evaluate(t, {});
}
export function dimensionDefaults(n: number): string[] {
  return Array.from({length:n}, (_,i) => i === 0 ? "cos(t)" : i === 1 ? "sin(t)" : i === 2 ? "t/pi - 1" : i % 2 ? `sin(${Math.ceil(i/2)}t)` : `cos(${Math.ceil(i/2)}t)`);
}
