import { compileScene } from '@one-more-dimension/math-core';
import { parse } from "mathjs";
import { identity, compose, mul, orthonormal, type Matrix, type Rotation } from '@one-more-dimension/math-core';
export { identity, compose, mul, orthonormal, type Matrix, type Rotation } from '@one-more-dimension/math-core';
export type Shape="cube"|"simplex"|"cross"|"sphere"|"ball"|"torus"|"saddle"|"ripple"|"clifford"|"rose"|"lissajous"|"mapping"|"prime-gaps"|"equation";
export type SpaceObject={kind:Shape;expression?:string};
export type Space={n:number;objects:SpaceObject[];projection:Matrix;slices:number[];rotation:Rotation[];technique:"projection"|"slice";};
export type Geometry={points:number[][];edges:[number,number][];faces:[number,number,number][]};
export const axis=(i:number)=>["x","y","z","w","v"][i]??`x${i+1}`;
export function ballVolume(n:number):number{if(!Number.isInteger(n)||n<0||n>100)throw Error("Invalid dimension.");if(n===0)return 1;if(n===1)return 2;return 2*Math.PI/n*ballVolume(n-2);}
export function detectDimension(input:string):number{
 const symbols=input.match(/[A-Za-z_][A-Za-z_0-9]*/g)??[];let n=1;
 for(const symbol of symbols){const index=["x","y","z","w","v"].indexOf(symbol);if(index>=0)n=Math.max(n,index+1);const indexed=/^x([1-9]\d*)$/.exec(symbol);if(indexed)n=Math.max(n,+indexed[1]);}
 if(n>12)throw Error("This workspace supports 1–12 dimensions.");return n;
}
export function scalar(raw:string,variables:string[]){
 if(raw.length>240)throw Error("Use at most 240 characters.");
 const node=parse(raw), allowed=new Set(["sin","cos","tan","sqrt","abs","exp","log","sinh","cosh"]);
 node.traverse((part:any)=>{if(!["ConstantNode","SymbolNode","OperatorNode","FunctionNode","ParenthesisNode"].includes(part.type))throw Error("Use a scalar arithmetic expression.");
 if(part.type==="FunctionNode"&&!allowed.has(part.fn.name))throw Error("Unsupported function.");
 if(part.type==="SymbolNode"&&!variables.includes(part.name)&&!allowed.has(part.name)&&!["pi","e"].includes(part.name))throw Error(`Unsupported variable: ${part.name}`);
 if(part.type==="OperatorNode"&&!["+","-","*","/","^"].includes(part.op))throw Error("Unsupported operator.");});
 const code=node.compile();return (values:number[])=>{try{const v=code.evaluate(Object.fromEntries(variables.map((name,i)=>[name,values[i]])));return typeof v==="number"&&Number.isFinite(v)?v:NaN;}catch{return NaN;}};
}
function random(seed=1389){return()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967296;};}
export function generate(n:number,object:SpaceObject,slices:number[],slice:boolean,coarse=false):Geometry{
 if(!Number.isInteger(n)||n<1||n>12)throw Error("Use 1–12 dimensions.");
 const g:Geometry={points:[],edges:[],faces:[]},kind=object.kind,embed=(p:number[])=>Array.from({length:n},(_,i)=>p[i]??slices[i]??0);
 const add=(p:number[])=>{g.points.push(embed(p));return g.points.length-1;};
 if(kind==="cube"){
  const visible=slice?Math.min(n,3):n;
  if(slice&&slices.slice(3,n).some(x=>Math.abs(x)>1))return g;
  for(let mask=0;mask<2**visible;mask++)add(Array.from({length:n},(_,i)=>i<visible?(mask&(1<<i)?1:-1):slices[i]??0));
  for(let i=0;i<g.points.length;i++)for(let j=0;j<visible;j++){const other=i^(1<<j);if(other>i)g.edges.push([i,other]);}return g;
 }
 if(kind==="cross"){for(let i=0;i<n;i++)for(const sign of [-1,1])add(Array.from({length:n},(_,j)=>j===i?sign:0));for(let i=0;i<2*n;i++)for(let j=i+1;j<2*n;j++)if((i>>1)!==(j>>1))g.edges.push([i,j]);return g;}
 if(kind==="simplex"){
  const basis=orthonormal(Array.from({length:n},(_,i)=>Array.from({length:n+1},(_,j)=>j===i?1:j===n?-1:0)));
  for(let i=0;i<=n;i++)add(basis.map(row=>row[i]));
  for(let i=0;i<=n;i++)for(let j=i+1;j<=n;j++)g.edges.push([i,j]);return g;
 }
 if(kind==="sphere"||kind==="ball"){
  const r2=1-(slice?slices.slice(3,n).reduce((s,v)=>s+v*v,0):0);if(r2<0)return g;
  const visible=slice?Math.min(n,3):n,rng=random(),count=coarse?450:1800;
  for(let i=0;i<count;i++){const v=Array.from({length:visible},()=>Math.sqrt(-2*Math.log(Math.max(1e-9,rng())))*Math.cos(2*Math.PI*rng()));const norm=Math.hypot(...v)||1,radius=Math.sqrt(r2)*(kind==="ball"?rng()**(1/visible):1);add(Array.from({length:n},(_,j)=>j<visible?v[j]/norm*radius:slices[j]??0));}return g;
 }
 if(kind==="mapping"||kind==="prime-gaps"){
  if(kind==="prime-gaps"){let prev=2;for(let k=3;k<=101;k++){let prime=true;for(let d=2;d*d<=k;d++)if(k%d===0)prime=false;if(prime){add([k-prev]);prev=k;}}}
  else{const f=scalar(object.expression??"sin(x)",["x"]);for(let i=0;i<=48;i++)add([f([-Math.PI+i/48*2*Math.PI])]);}
  return g;
 }
 if(["rose","lissajous"].includes(kind)){const count=coarse?160:640;for(let i=0;i<=count;i++){const t=i/count*2*Math.PI;add(kind==="rose"?[Math.cos(5*t)*Math.cos(t),Math.cos(5*t)*Math.sin(t)]:[Math.sin(3*t),Math.sin(2*t)]);if(i)g.edges.push([i-1,i]);}return g;}
 if(kind==="equation"&&n<=2){
  const f=scalar((object.expression??"sin(x)").replace(/^y\s*=/,""),["x"]),count=coarse?160:640;
  for(let i=0;i<=count;i++){const x=-4+i/count*8;add(n===1?[f([x])]:[x,f([x])]);if(i&&g.points[i].every(Number.isFinite)&&g.points[i-1].every(Number.isFinite)&&Math.abs(g.points[i][n-1]-g.points[i-1][n-1])<3)g.edges.push([i-1,i]);}return g;
 }
 const res=coarse?18:40;
 const f=kind==="equation"?scalar((object.expression??"").replace(/^z\s*=/,""),["x","y"]):null;
 for(let i=0;i<=res;i++)for(let j=0;j<=res;j++){
  const u=i/res*2*Math.PI,v=j/res*2*Math.PI,x=i/res*4-2,y=j/res*4-2,r=Math.hypot(x,y);
  let p:number[];
  if(kind==="torus")p=[(1+.35*Math.cos(v))*Math.cos(u),(1+.35*Math.cos(v))*Math.sin(u),.35*Math.sin(v)];
  else if(kind==="clifford")p=[Math.cos(u)/Math.SQRT2,Math.sin(u)/Math.SQRT2,Math.cos(v)/Math.SQRT2,Math.sin(v)/Math.SQRT2];
  else p=[x,y,kind==="saddle"?(x*x-y*y)/3:kind==="ripple"?(r<1e-8?1:Math.sin(4*r)/(4*r)):f?.([x,y])??0];
  const k=add(p);if(i)g.edges.push([k-(res+1),k]);if(j)g.edges.push([k-1,k]);if(i&&j)g.faces.push([k,k-1,k-res-1],[k-1,k-res-2,k-res-1]);
 }return g;
}
export function renderSpace(space:Space,coarse=false){
 if(space.projection.length<2||space.projection.length>3||space.projection.some(row=>row.length!==space.n||row.some(v=>!Number.isFinite(v))))throw Error("Invalid projection matrix.");
 const rotation=compose(space.n,space.rotation);
 const objects=space.objects.map(object=>generate(space.n,object,space.slices,space.technique==="slice",coarse));
 const points:number[][]=[],edges:[number,number][]=[],faces:[number,number,number][]=[];
 for(const g of objects){const offset=points.length;points.push(...g.points);edges.push(...g.edges.map(([a,b]):[number,number]=>[a+offset,b+offset]));faces.push(...g.faces.map(([a,b,c]):[number,number,number]=>[a+offset,b+offset,c+offset]));}
 // Keep original vertex indices for faces/inspection, including undefined samples.
 // Scene inputs are finite; scatter their output back into the renderer's gap slots.
 const finite=points.map((p,index)=>({p,index})).filter(({p})=>p.every(Number.isFinite));
 let projected:number[][];
 if(space.n>=2&&finite.length){
  const frame=compileScene({version:1,objects:[{id:'space',kind:'projection',dimension:space.n,points:finite.map(({p})=>p),edges:[],projection:space.projection,rotations:space.rotation}]})(0).objects[0];
  if(frame.kind!=='projection')throw Error('Expected projected geometry.');
  projected=points.map(()=>Array(space.projection.length).fill(NaN));
  finite.forEach(({index},i)=>{projected[index]=frame.points[i]??Array(space.projection.length).fill(NaN);});
 }else projected=points.map(p=>mul(space.projection,mul(rotation,p)));
 const first=space.objects[0];
 const mapping=space.n===1&&["mapping","equation"].includes(first?.kind)?points.map((p,i)=>({input:first.kind==="mapping"?-Math.PI+i/Math.max(1,points.length-1)*2*Math.PI:-4+i/Math.max(1,points.length-1)*8,output:p[0]})):null;
 return {points,projected,edges,faces,mapping};
}
export type Rendered=ReturnType<typeof renderSpace>;
