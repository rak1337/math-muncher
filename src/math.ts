import { parse, derivative, type MathNode } from 'mathjs';
export type Formula = { expression:string; parameters:string[]; terms:string[]; evaluate:(x:number,p:Record<string,number>)=>number; slope:(x:number,p:Record<string,number>)=>number; derivative:string };
const functions = new Set(['sin','cos','tan','asin','acos','atan','sinh','cosh','tanh','sqrt','abs','exp','log','log10']);
export function compileFormula(raw:string):Formula {
 const expression=raw.replace(/^\s*(y|f\(x\))\s*=\s*/,'').trim();
 if(!expression || expression.length>240) throw Error('Enter an expression of up to 240 characters.');
 const node=parse(expression), parameters=new Set<string>();
 node.traverse((n:MathNode)=>{
 if(!['OperatorNode','ConstantNode','SymbolNode','FunctionNode','ParenthesisNode'].includes(n.type)) throw Error('Use a numeric function of x, such as a sin(b x) + c.');
 if(n.type==='FunctionNode' && !functions.has((n as any).fn.name)) throw Error('That function is not supported. Try sin, cos, sqrt, exp, log or abs.');
 if(n.type==='OperatorNode' && !['+','-','*','/','^'].includes((n as any).op)) throw Error('Use +, −, *, / and ^ operators.');
 if(n.type==='SymbolNode') {const name=(n as any).name; if(!['x','pi','e'].includes(name)&&!functions.has(name)){if(!/^[a-dkmn]$/.test(name))throw Error(`Use x for the variable and a, b, c, d, k, m or n for parameters.`); parameters.add(name);}}
 });
 const code=node.compile();
 const evaluate=(x:number,p:Record<string,number>)=>{try {const v=code.evaluate({...p,x});return typeof v==='number'&&Number.isFinite(v)?v:NaN;}catch{return NaN;}};
 let dcode:ReturnType<MathNode['compile']>|undefined, label='Numerical derivative';
 try {const d=derivative(node,'x');dcode=d.compile();label=d.toString();}catch{}
 const slope=(x:number,p:Record<string,number>)=>{try{if(dcode){const v=dcode.evaluate({...p,x});return typeof v==='number'?v:NaN;} const h=1e-5;return(evaluate(x+h,p)-evaluate(x-h,p))/(2*h);}catch{return NaN;}};
 const terms:string[]=[];const split=(n:any,sign='')=>{if(n.type==='OperatorNode'&&['+','-'].includes(n.op)&&n.args.length===2){split(n.args[0],sign);split(n.args[1],n.op==='-'? (sign==='-'?'':'-'):sign);}else terms.push(sign?`-(${n.toString()})`:n.toString());};split(node);
 return {expression,parameters:[...parameters].sort(),terms,evaluate,slope,derivative:label};
}
export function integrate(f:(x:number)=>number,a:number,b:number,n=800){const h=(b-a)/n;let sum=0;for(let i=0;i<=n;i++){const y=f(a+i*h);if(!Number.isFinite(y))return NaN;sum+=y*(i===0||i===n?1:i%2?4:2);}return sum*h/3;}
export function transform(m:number[],v:number[]){return[m[0]*v[0]+m[1]*v[1],m[2]*v[0]+m[3]*v[1]];}
export const fmt=(n:number)=>Number.isFinite(n)?Number(n.toFixed(3)).toString():'undefined';
