import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compileAnimation,advanceTime,ANIMATION_PRESETS} from './animation-math';
test('animation evaluates time and amplitude independently in both dimensions',()=>{
 const f=compileAnimation('a*sin(x-t)',2);assert.ok(Math.abs(f(0,0,4,1)!-0.7568024953079282)<1e-12);
 assert.equal(compileAnimation('x+y+t',3)(1,2,3,1),6);
 for(const p of ANIMATION_PRESETS){assert.notEqual(compileAnimation(p.curve,2)(1,0,2,1),null);assert.notEqual(compileAnimation(p.surface,3)(1,2,2,1),null);}
});
test('animation rejects unsafe syntax and masks poles, nonreal results and invalid domains',()=>{
 for(const input of ['x=2','[x,t]','x.constructor','import("x")','x^100','t^t','factorial(x)'])assert.throws(()=>compileAnimation(input,3));
 assert.throws(()=>compileAnimation('y+t',2));assert.throws(()=>compileAnimation('x+'.repeat(150),2));
 assert.equal(compileAnimation('1/x',2)(0,0,0,1),null);assert.equal(compileAnimation('sqrt(x)',2)(-1,0,0,1),null);
 assert.equal(compileAnimation('x',2)(0,0,13,1),null);
});
test('timeline caps stalled frames and stops at endpoint',()=>{
 assert.equal(advanceTime(11.95,.1,2),12);assert.equal(advanceTime(0,20,1),.1);assert.equal(advanceTime(3,0,1),3);
});
