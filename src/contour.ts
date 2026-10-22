import type {ComplexValue} from './research-plot-math';
export type CirclePath = {re:number; im:number; radius:number; direction:1|-1};
export function circleIntegral(evaluate:(re:number,im:number)=>ComplexValue|null,path:CirclePath,samples:number){
 if(!Number.isInteger(samples)||samples<32||samples>4096)throw Error('Choose 32–4096 samples.');
 if(![path.re,path.im,path.radius].every(Number.isFinite)||Math.abs(path.re)>100||Math.abs(path.im)>100||path.radius<0.01||path.radius>100||![1,-1].includes(path.direction))throw Error('Use a finite center within ±100 and a radius from 0.01 to 100.');
 const step=2*Math.PI/samples;
 let re=0,im=0,cr=0,ci=0;
 const point=(angle:number)=>{const cos=Math.cos(angle),sin=Math.sin(angle);return {c:Math.abs(cos)<1e-15?0:cos,s:Math.abs(sin)<1e-15?0:sin};};
 for(let j=0;j<samples;j++){
  // Check panel boundaries too: midpoint quadrature alone can skip an on-path pole.
  const edge=point(path.direction*j*step);
  const boundary=evaluate(path.re+path.radius*edge.c,path.im+path.radius*edge.s);
  if(!boundary||!Number.isFinite(boundary.re)||!Number.isFinite(boundary.im))throw Error('A sampled point on the path is undefined. Move the contour away from singularities.');
  const p=point(path.direction*(j+0.5)*step),value=evaluate(path.re+path.radius*p.c,path.im+path.radius*p.s);
  if(!value)throw Error('A sampled point on the path is undefined. Move the contour away from singularities.');
  const dx=-path.direction*path.radius*p.s,dy=path.direction*path.radius*p.c;
  const vr=(value.re*dx-value.im*dy)*step,vi=(value.re*dy+value.im*dx)*step;
  if(!Number.isFinite(vr)||!Number.isFinite(vi))throw Error('The integral exceeded floating-point range.');
  // Compensated sums reduce cancellation; they do not certify an error bound.
  const yr=vr-cr,tr=re+yr;cr=(tr-re)-yr;re=tr;
  const yi=vi-ci,ti=im+yi;ci=(ti-im)-yi;im=ti;
 }
 if(!Number.isFinite(re)||!Number.isFinite(im))throw Error('The integral exceeded floating-point range.');
 return {re,im};
}

/** Orientation-normalized integral. Interpretable as a residue sum only under the residue theorem's hypotheses. */
export function normalizedContourIntegral(integral:ComplexValue,direction:1|-1):ComplexValue {
 if(![1,-1].includes(direction)||!Number.isFinite(integral.re)||!Number.isFinite(integral.im))throw Error('A finite integral and valid direction are required.');
 const divisor=direction*2*Math.PI;
 return {re:integral.im/divisor,im:-integral.re/divisor};
}
