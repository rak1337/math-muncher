import { complex, parse, type MathNode } from 'mathjs';

export type ResearchPlotMode = 'complex' | 'implicit';
export type ComplexValue = { re: number; im: number };
export type PlotParameters = Record<string, number>;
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

