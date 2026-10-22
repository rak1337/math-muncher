import {test} from 'node:test';
import assert from 'node:assert/strict';
import {circleIntegral, normalizedContourIntegral, type CirclePath} from './contour';
import {compileResearchExpression} from './research-plot-math';
const circle:CirclePath={re:0,im:0,radius:1,direction:1};
const integral=(formula:string,path=circle,n=256)=>circleIntegral(compileResearchExpression(formula,'complex').evaluate,path,n);
const near=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} vs ${expected}`);
test('contour integral of reciprocal is 2 pi i and reverses with orientation',()=>{
 near(integral('1/z').re,0);near(integral('1/z').im,2*Math.PI);
 near(integral('1/z',{...circle,direction:-1}).im,-2*Math.PI);
});
test('entire function vanishes while conjugation has nonzero circle integral',()=>{
 const value=integral('exp(z)',{...circle,re:0.5,im:0.2});near(value.re,0);near(value.im,0);
 near(integral('conj(z)',{...circle,radius:2}).im,8*Math.PI);
});
test('translated circle distinguishes an enclosed pole from an exterior pole',()=>{
 near(integral('1/(z-2)',{...circle,re:2,radius:0.5}).im,2*Math.PI);
 near(integral('1/(z-2)').im,0);
});
test('undefined path points and invalid budgets are rejected',()=>{
 assert.throws(()=>integral('1/(z-1)'));
 for(const n of [0,31,4097,NaN,32.5])assert.throws(()=>integral('z',circle,n));
 for(const radius of [0,-1,Infinity,101])assert.throws(()=>integral('z',{...circle,radius}));
});

test('normalized integral preserves complex residues in either orientation',()=>{
 for(const direction of [1,-1] as const){const result=normalizedContourIntegral(integral('(2+3*i)/z',{...circle,direction}),direction);near(result.re,2);near(result.im,3);}
});
test('residue sums distinguish enclosed poles but can cancel',()=>{
 const two=normalizedContourIntegral(integral('1/(z-0.3)+2/(z+0.3)'),1);near(two.re,3);near(two.im,0);
 const cancel=normalizedContourIntegral(integral('1/(z-0.3)-1/(z+0.3)'),1);near(cancel.re,0);near(cancel.im,0);
 const outside=normalizedContourIntegral(integral('1/(z-2)'),1);near(outside.re,0);
});
test('normalization is not an analyticity certificate and rejects nonfinite inputs',()=>{
 near(normalizedContourIntegral(integral('conj(z)',{...circle,radius:2}),1).re,4);
 assert.throws(()=>normalizedContourIntegral({re:Infinity,im:0},1));
 assert.throws(()=>normalizedContourIntegral({re:0,im:1},0 as 1));
});
