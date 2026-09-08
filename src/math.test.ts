import {test} from 'node:test';import assert from 'node:assert/strict';import {compileFormula,integrate,transform} from './math';
test('implicit multiplication and parameters',()=>{const f=compileFormula('y = a sin(b x) + c');assert.deepEqual(f.parameters,['a','b','c']);assert.equal(f.evaluate(0,{a:2,b:3,c:4}),4);assert.equal(f.terms.length,2);});
test('symbolic derivative',()=>{const f=compileFormula('x^3 + 2 x');assert.equal(f.slope(2,{}),14);});
test('signed integral and reversed bounds',()=>{assert.ok(Math.abs(integrate(x=>x*x,0,3)-9)<1e-9);assert.ok(Math.abs(integrate(x=>x*x,3,0)+9)<1e-9);assert.equal(integrate(x=>x,1,1),0);});
test('domain errors and unsafe expressions',()=>{assert.ok(Number.isNaN(compileFormula('sqrt(x)').evaluate(-1,{})));for(const s of ['x=2','[1,2]','import("x")','foo(x)','x!'])assert.throws(()=>compileFormula(s));});
test('matrix multiplication',()=>{assert.deepEqual(transform([0,-1,1,0],[2,1]),[-1,2]);assert.deepEqual(transform([1,1,0,1],[2,1]),[3,1]);});
test('subtractive decomposition preserves values',()=>{const f=compileFormula('x - (x^2 + 2)');assert.equal(f.terms.map(t=>compileFormula(t).evaluate(3,{})).reduce((a,b)=>a+b,0),f.evaluate(3,{}));});

import {oscillator,projectile,schwarzschildKm,clockRate} from './physics';
test('spring energy is conserved and period independent of amplitude',()=>{for(const t of [0,.5,1,2,9]){const s=oscillator(t,1.5,8,2);assert.ok(Math.abs(s.kinetic+s.potential-s.total)<1e-10);}assert.equal(oscillator(0,1,8,2).period,oscillator(0,2,8,2).period);});
test('projectile lands at predicted range; complementary angles match',()=>{const p=projectile(0,15,30,9.81),q=projectile(p.flight,15,30,9.81);assert.ok(Math.abs(q.y)<1e-10);assert.ok(Math.abs(q.x-p.range)<1e-10);assert.ok(Math.abs(p.range-projectile(0,15,60,9.81).range)<1e-10);});
test('black hole scales and stationary clock domain',()=>{assert.ok(Math.abs(schwarzschildKm(1)-2.95334)<.001);assert.equal(schwarzschildKm(20),2*schwarzschildKm(10));assert.ok(Math.abs(clockRate(2)-Math.SQRT1_2)<1e-12);assert.ok(Number.isNaN(clockRate(1)));assert.ok(clockRate(1.05)<clockRate(3));});

import {normalizeScan,scanLines} from './scan';
test('scan normalization preserves explicit mathematical symbols',()=>{const expr=normalizeScan(' y = 2 × x² − π ');assert.equal(expr,'y = 2 * x^(2) - pi');assert.ok(Math.abs(compileFormula(expr).evaluate(3,{})-(18-Math.PI))<1e-10);assert.equal(normalizeScan('x⁻²'),'x^(-2)');});
test('scanner preserves uncertain characters for manual review',()=>{assert.equal(normalizeScan('x2 + l'),'x2 + l');assert.deepEqual(scanLines(' first\n\n second \r\n'),['first','second']);});
