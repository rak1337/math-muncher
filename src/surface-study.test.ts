import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scalar } from './space/engine';
import { surfaceExpression, surfaceSample } from './space/surface-study-math';
test('surface inspection derivatives agree with independent central differences across slider extremes',()=>{
 for(const [a,b,c] of [[.2,.5,3],[2,3,.5],[1,1,1]])for(const [x,y] of [[0,0],[.6,.4],[-2.9,2.7]]){
  const h=1e-5,s=surfaceSample(x,y,a,b,c);
  const numericX=(surfaceSample(x+h,y,a,b,c).value-surfaceSample(x-h,y,a,b,c).value)/(2*h);
  const numericY=(surfaceSample(x,y+h,a,b,c).value-surfaceSample(x,y-h,a,b,c).value)/(2*h);
  assert.ok(Math.abs(s.dx-numericX)<1e-7);assert.ok(Math.abs(s.dy-numericY)<1e-7);assert.ok(Math.abs(s.value)<=a);
 }
});

test('landing handoff preserves the function across parameter extremes',()=>{
 for(const [a,b,c] of [[.2,.5,3],[2,3,.5],[1.35,2.15,.85]]){
  const evaluate=scalar(surfaceExpression({a,b,c}).replace(/^z = /,''),['x','y']);
  for(const [x,y] of [[0,0],[.6,.4],[-2.9,2.7]]) assert.ok(Math.abs(evaluate([x,y])-surfaceSample(x,y,a,b,c).value)<1e-12);
 }
});
