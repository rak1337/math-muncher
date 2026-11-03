// Compatibility entry for the demo. Mathematical implementation lives in the SDK.
export { compileFormula, integrate, type Formula } from '@one-more-dimension/math-core';
export function transform(m:number[],v:number[]){return[m[0]*v[0]+m[1]*v[1],m[2]*v[0]+m[3]*v[1]];}
export const fmt=(n:number)=>Number.isFinite(n)?Number(n.toFixed(3)).toString():'undefined';
