import {compileResearchExpression} from './research-plot-math';
export const ANIMATION_PRESETS = [
  {name: 'Traveling waves', curve: 'a*sin(x-t)', surface: 'a*sin(sqrt(x^2+y^2)-t)'},
  {name: 'Standing waves', curve: 'a*sin(x)*cos(t)', surface: 'a*sin(x)*sin(y)*cos(t)'},
  {name: 'Decaying oscillation', curve: 'a*exp(-t/4)*sin(x-t)', surface: 'a*exp(-t/4)*cos(x)*cos(y)'},
];
export function compileAnimation(raw: string, dimensions: 2 | 3) {
  const compiled = compileResearchExpression(raw, 'animation');
  if(compiled.parameters.some(p=>p !== 'a')) throw new Error('Use a as the amplitude parameter; b and c are not supported here.');
  if(dimensions === 2 && /\by\b/.test(raw)) throw new Error('The 2D curve uses x and t; y is its output.');
  return (x:number,y:number,t:number,a:number):number|null => {
    if(t<0 || t>12 || Math.abs(x)>6 || Math.abs(y)>6 || a<0 || a>2) return null;
    return compiled.evaluate(x,y,{a,b:1,c:1},t)?.re ?? null;
  };
}
export function advanceTime(time:number,elapsed:number,speed:number) {
  if(!Number.isFinite(time+elapsed+speed) || elapsed<0 || speed<0) return 0;
  return Math.min(12,Math.max(0,time)+Math.min(elapsed,0.1)*Math.min(speed,2));
}
