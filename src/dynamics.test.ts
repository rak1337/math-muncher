import { test } from "node:test";
import assert from "node:assert/strict";
import { simulate } from "./dynamics";
const base={damping:0,drive:0,frequency:1,initial:1};
test("numerical spring follows independent analytic solution and damping dissipates energy",()=>{
 const s=simulate("spring",base).samples;
 for(const p of s){assert.ok(Math.abs(p.state[0]-Math.cos(2*p.t))<1e-6);assert.ok(Math.abs(p.energy-2)<1e-6);}
 const damped=simulate("spring",{...base,damping:.4}).samples;
 assert.ok(damped.at(-1)!.energy < damped[0].energy*.01);
 for(let i=1;i<damped.length;i++)assert.ok(damped[i].energy<=damped[i-1].energy+1e-9);
});
test("circular orbit preserves radius and energy; close approaches stop safely",()=>{
 const orbit=simulate("orbit",base);
 assert.equal(orbit.stopped,false);
 for(const p of orbit.samples){assert.ok(Math.abs(Math.hypot(p.state[0],p.state[1])-1)<1e-6);assert.ok(Math.abs(p.energy+.5)<1e-6);}
 assert.equal(simulate("orbit",{...base,initial:.2}).stopped,true);
 assert.throws(()=>simulate("orbit",{...base,initial:NaN}));
});
test("nonlinear pendulum conserves energy at large amplitude",()=>{
 const result=simulate("pendulum",{...base,initial:2.5});
 for(const p of result.samples)assert.ok(Math.abs(p.energy-result.samples[0].energy)<1e-5);
});
