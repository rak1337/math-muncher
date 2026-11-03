import { test } from "node:test";
import assert from "node:assert/strict";
import { compose,mul,identity,generate,ballVolume,detectDimension,orthonormal } from "./engine";
test("composed noncommuting Givens rotations preserve norm and reverse in reverse order",()=>{
 const rotations=[{a:0,b:4,angle:.7},{a:2,b:4,angle:1.2}],p=[1,2,3,4,5];
 const out=mul(compose(5,rotations),p),back=mul(compose(5,[...rotations].reverse().map(r=>({...r,angle:-r.angle}))),out);
 back.forEach((v,i)=>assert.ok(Math.abs(v-p[i])<1e-12));assert.ok(Math.abs(Math.hypot(...out)-Math.hypot(...p))<1e-12);
 assert.notDeepEqual(compose(5,rotations),compose(5,[...rotations].reverse()));
});
test("hypercube incidence, regular simplex distances and exact sphere slice radius",()=>{
 const cube=generate(5,{kind:"cube"},[],false);assert.equal(cube.points.length,32);assert.equal(cube.edges.length,80);
 const simplex=generate(5,{kind:"simplex"},[],false);
 for(const [i,j] of simplex.edges)assert.ok(Math.abs(Math.hypot(...simplex.points[i].map((v,k)=>v-simplex.points[j][k]))-Math.SQRT2)<1e-12);
 const sphere=generate(4,{kind:"sphere"},[0,0,0,.6],true,true);
 for(const p of sphere.points){assert.ok(Math.abs(Math.hypot(...p.slice(0,3))-.8)<1e-12);assert.equal(p[3],.6);}
 assert.equal(generate(4,{kind:"sphere"},[0,0,0,1.1],true).points.length,0);
});
test("dimension detection, unit-ball volumes and orthonormal projection invariants",()=>{
 assert.equal(detectDimension("z=sin(x)+cos(y)"),3);assert.equal(detectDimension("sin(x12)+exp(x1)"),12);assert.throws(()=>detectDimension("x13"));
 const volumes=Array.from({length:12},(_,i)=>ballVolume(i+1));assert.equal(volumes.indexOf(Math.max(...volumes))+1,5);
 const p=orthonormal([[1,2,3,4],[4,3,2,1]]);assert.ok(Math.abs(Math.hypot(...p[0])-1)<1e-12);assert.ok(Math.abs(p[0].reduce((s,x,i)=>s+x*p[1][i],0))<1e-12);assert.equal(identity(3).length,3);
});
test("scene-backed renderer preserves projection coordinates and undefined vertex indices",async()=>{
 const {renderSpace}=await import('./engine');
 const projection=[[1,0,0,0],[0,0,0,1]],rotation=[{a:0,b:3,angle:Math.PI/2}];
 const space={n:4,objects:[{kind:'cube' as const}],projection,slices:[],rotation,technique:'projection' as const};
 const result=renderSpace(space);
 assert.equal(result.points.length,16);assert.equal(result.edges.length,32);
 result.points.forEach((p,i)=>{const expected=mul(projection,mul(compose(4,rotation),p));result.projected[i].forEach((v,j)=>assert.ok(Math.abs(v-expected[j])<1e-12));});
 const gap=renderSpace({n:2,objects:[{kind:'equation',expression:'1/x'}],projection:identity(2),slices:[],rotation:[],technique:'projection'},true);
 assert.equal(gap.points.length,gap.projected.length);
 const center=gap.points.findIndex(p=>p[0]===0);
 assert.ok(center>=0);assert.ok(gap.projected[center].every(Number.isNaN));
 assert.ok(gap.projected[center+1].every(Number.isFinite));
 const empty=renderSpace({...space,objects:[{kind:'sphere'}],slices:[0,0,0,2],technique:'slice'});
 assert.equal(empty.projected.length,0);
});
