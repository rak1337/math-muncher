import { complex, parse, type MathNode } from 'mathjs';

export type ResearchPlotMode = 'complex' | 'implicit';
export type ComplexValue = { re: number; im: number };
export type PlotParameters = Record<string, number>;
export type PlotPoint = { x: number; y: number };
export type ContourSegment = [PlotPoint, PlotPoint];
export type ResearchExpression<M extends ResearchPlotMode | 'animation' = ResearchPlotMode> = {
  expression: string;
  parameters: string[];
  mode: M;
  evaluate: (x: number, y: number, parameters?: PlotParameters, time?: number) => ComplexValue | null;
};
const FUNCTIONS = new Set(['sin', 'cos', 'tan', 'sinh', 'cosh', 'exp', 'log', 'sqrt', 'abs', 'conj', 're', 'im']);
const PARAMETERS = new Set(['a', 'b', 'c']);
const SAFE_NODES = new Set(['OperatorNode', 'ConstantNode', 'SymbolNode', 'FunctionNode', 'ParenthesisNode']);
const MAX_VALUE = 1e100;

function exponentIsBounded(node: any): boolean {
  if (node.type === 'ParenthesisNode') return exponentIsBounded(node.content);
  if (node.type === 'ConstantNode') return typeof node.value === 'number' && Number.isFinite(node.value) && Math.abs(node.value) <= 16;
  if (node.type === 'SymbolNode') return PARAMETERS.has(node.name);
  return node.type === 'OperatorNode' && ['+', '-'].includes(node.op) && node.args.length === 1 && exponentIsBounded(node.args[0]);
}

/** Compile only scalar arithmetic; statements, assignment, indexing and imports never reach compilation. */
export function compileResearchExpression<M extends ResearchPlotMode | 'animation'>(raw: string, mode: M): ResearchExpression<M> {
  const source = raw.trim();
  if (!source || source.length > 220) throw new Error('Use an expression of 1–220 characters.');
  let expression = source;
  if (mode === 'implicit') {
    const parts = source.split('=');
    if (parts.length > 2 || parts.some(part => !part.trim())) throw new Error('Enter one equation, such as x^2 + y^2 = 4.');
    if (parts.length === 2) expression = `(${parts[0]}) - (${parts[1]})`;
  } else if (mode === 'complex') expression = source.replace(/^f\(z\)\s*=\s*/, '');
  let node: MathNode;
  try { node = parse(expression); } catch { throw new Error('Check the expression: use * for multiplication and ^ for powers.'); }
  const parameters = new Set<string>();
  let count = 0;
  const inspect = (n: any, depth = 0) => {
    if (++count > 90 || depth > 14) throw new Error('This expression is too complex for an interactive plot.');
    if (!SAFE_NODES.has(n.type)) throw new Error('Use scalar arithmetic only; assignments, lists and property access are not supported.');
    if (n.type === 'ConstantNode' && (typeof n.value !== 'number' || !Number.isFinite(n.value) || Math.abs(n.value) > 1e12)) throw new Error('Use finite numeric constants no larger than 10^12.');
    if (n.type === 'FunctionNode' && (!n.fn || n.fn.type !== 'SymbolNode' || !FUNCTIONS.has(n.fn.name) || n.args.length !== 1)) throw new Error('Supported one-input functions: sin, cos, tan, sinh, cosh, exp, log, sqrt, abs, conj, re, im.');
    if (n.type === 'OperatorNode') {
      if (!['+', '-', '*', '/', '^'].includes(n.op)) throw new Error('Use +, −, *, / and ^ operators.');
      if (n.op === '^' && !exponentIsBounded(n.args[1])) throw new Error('Powers need a numeric exponent between −16 and 16, or a, b or c.');
    }
    if (n.type === 'SymbolNode') {
      const variables = mode === 'complex' ? ['z', 'i', 'pi', 'e'] : mode === 'animation' ? ['x', 'y', 't', 'pi', 'e'] : ['x', 'y', 'pi', 'e'];
      if (PARAMETERS.has(n.name)) parameters.add(n.name);
      else if (!variables.includes(n.name) && !FUNCTIONS.has(n.name)) throw new Error(mode === 'complex' ? 'Use z as the variable, and a, b or c as parameters.' : 'Use x and y as variables, and a, b or c as parameters.');
    }
    n.forEach((child: MathNode) => inspect(child, depth + 1));
  };
  inspect(node);
  const code = node.compile();
  return {
    expression: source,
    parameters: [...parameters].sort(),
    mode,
    evaluate(x, y, supplied = {}, time = 0) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(time)) return null;
      const p: PlotParameters = {};
      for (const name of parameters) {
        const value = supplied[name] ?? 1;
        if (!Number.isFinite(value) || Math.abs(value) > 10) return null;
        p[name] = value;
      }
      try {
        const result = code.evaluate(mode === 'complex' ? { ...p, z: complex(x, y) } : { ...p, x, y, t: time });
        const value = typeof result === 'number' ? { re: result, im: 0 } : result;
        if (!value || typeof value.re !== 'number' || typeof value.im !== 'number' || !Number.isFinite(value.re) || !Number.isFinite(value.im) || Math.abs(value.re) > MAX_VALUE || Math.abs(value.im) > MAX_VALUE) return null;
        if (mode !== 'complex' && value.im !== 0) return null;
        return { re: value.re, im: value.im };
      } catch { return null; }
    },
  };
}

export function boundedPlotResolution(requested: number, minimum = 16, maximum = 160): number {
  return Math.max(minimum, Math.min(maximum, Number.isFinite(requested) ? Math.round(requested) : minimum));
}

/** Bracket roots and reject sign changes that do not approach zero, including poles. */
function crossing(f: (x: number, y: number) => number, p: PlotPoint, q: PlotPoint, fp: number, fq: number): PlotPoint | null {
  if (!Number.isFinite(fp) || !Number.isFinite(fq) || (fp > 0) === (fq > 0) && fp !== 0 && fq !== 0) return null;
  if (fp === 0) return p;
  if (fq === 0) return q;
  const tolerance = Math.max(1e-10, Math.min(Math.abs(fp), Math.abs(fq)) * 0.002);
  let lo = p, hi = q, flo = fp;
  let best = Math.abs(fp) < Math.abs(fq) ? p : q;
  let bestResidual = Math.min(Math.abs(fp), Math.abs(fq));
  for (let i = 0; i < 18; i++) {
    const mid = { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2 };
    const fm = f(mid.x, mid.y);
    if (!Number.isFinite(fm)) return null;
    if (Math.abs(fm) < bestResidual) { best = mid; bestResidual = Math.abs(fm); }
    if (fm === 0) return mid;
    if ((fm > 0) === (flo > 0)) { lo = mid; flo = fm; } else hi = mid;
  }
  return bestResidual <= tolerance ? best : null;
}

/** Bounded marching squares. This samples geometry; it cannot certify topology or all roots. */
export function implicitContours(f: (x: number, y: number) => number, extent: number, requestedResolution = 88): ContourSegment[] {
  if (!Number.isFinite(extent) || extent <= 0 || extent > 1e4) return [];
  const n = boundedPlotResolution(requestedResolution);
  const step = 2 * extent / n;
  const values = new Float64Array((n + 1) * (n + 1));
  for (let row = 0; row <= n; row++) for (let col = 0; col <= n; col++) values[row * (n + 1) + col] = f(-extent + col * step, -extent + row * step);
  const segments: ContourSegment[] = [];
  for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
    const x = -extent + col * step, y = -extent + row * step;
    const points = [{ x, y }, { x: x + step, y }, { x: x + step, y: y + step }, { x, y: y + step }];
    const val = [values[row * (n + 1) + col], values[row * (n + 1) + col + 1], values[(row + 1) * (n + 1) + col + 1], values[(row + 1) * (n + 1) + col]];
    if (val.some(v => !Number.isFinite(v))) continue;
    const edges: { edge: number; point: PlotPoint }[] = [];
    for (let edge = 0; edge < 4; edge++) {
      const next = (edge + 1) % 4;
      if (val[edge] === 0 && val[next] === 0) continue;
      const point = crossing(f, points[edge], points[next], val[edge], val[next]);
      if (point && !edges.some(entry => Math.hypot(entry.point.x - point.x, entry.point.y - point.y) < step * 1e-8)) edges.push({ edge, point });
    }
    if (edges.length === 2) segments.push([edges[0].point, edges[1].point]);
    else if (edges.length === 4) {
      const center = f(x + step / 2, y + step / 2);
      if (!Number.isFinite(center)) continue;
      const matching = (center > 0) === (val[0] > 0);
      const pairs = matching ? [[0, 1], [2, 3]] : [[0, 3], [1, 2]];
      for (const [a, b] of pairs) segments.push([edges[a].point, edges[b].point]);
    }
  }
  return segments;
}

/** Hue = argument; luminosity = bounded magnitude plus periodic log-magnitude rings. */
export function domainColor(value: ComplexValue | null): [number, number, number, number] {
  if (!value) return [0, 0, 0, 0];
  const magnitude = Math.hypot(value.re, value.im);
  if (!Number.isFinite(magnitude)) return [0, 0, 0, 0];
  if (magnitude < 1e-14) return [4, 6, 12, 255];
  const h = ((Math.atan2(value.im, value.re) / (2 * Math.PI)) % 1 + 1) % 1;
  const ring = 0.86 + 0.14 * Math.cos(2 * Math.PI * Math.log2(magnitude));
  const l = (0.20 + 0.48 * magnitude / (1 + magnitude)) * ring;
  const s = 0.79;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const hue6 = h * 6, secondary = chroma * (1 - Math.abs(hue6 % 2 - 1)), base = l - chroma / 2;
  const sectors = [[chroma, secondary, 0], [secondary, chroma, 0], [0, chroma, secondary], [0, secondary, chroma], [secondary, 0, chroma], [chroma, 0, secondary]];
  const rgb = sectors[Math.min(5, Math.floor(hue6))].map(v => Math.round((v + base) * 255));
  return [rgb[0], rgb[1], rgb[2], 255];
}
