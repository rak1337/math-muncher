import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compose,mul,identity,orthonormal} from '@one-more-dimension/math-core';
test('public rotation and projection preserve geometric invariants',()=>{
 const turns=[{a:0,b:4,angle:.7},{a:2,b:4,angle:1.2}],point=[1,2,3,4,5];
 const rotated=mul(compose(5,turns),point);
 const restored=mul(compose(5,turns.toReversed().map(r=>({...r,angle:-r.angle}))),rotated);
 restored.forEach((v,i)=>assert.ok(Math.abs(v-point[i])<1e-12));
 assert.ok(Math.abs(Math.hypot(...rotated)-Math.hypot(...point))<1e-12);
 const basis=orthonormal([[1,2,3,4,5],[5,4,3,2,1]]);
 assert.ok(Math.abs(Math.hypot(...basis[0])-1)<1e-12);
 assert.ok(Math.abs(basis[0].reduce((s,v,i)=>s+v*basis[1][i],0))<1e-12);
 assert.ok(Math.hypot(...mul(basis,rotated))<=Math.hypot(...point)+1e-12);
});
test('linear compilation rejects unsafe dimensions and invalid projection bases',()=>{
 for(const n of [0,1.5,33,Infinity])assert.throws(()=>identity(n));
 for(const rows of [[],[[1,2],[3]],[[Infinity,0]],[[1,2],[2,4]]])assert.throws(()=>orthonormal(rows));
 assert.throws(()=>compose(3,[{a:0,b:3,angle:0}]));
 assert.throws(()=>compose(3,Array(4097).fill({a:0,b:1,angle:0})));
});
