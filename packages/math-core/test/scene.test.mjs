import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileScene } from '@one-more-dimension/math-core';
const curve = {id:'curve',kind:'scalar-curve',expression:'a*x^2',parameters:{a:2},domain:[-1,1],samples:3};
test('scene frames compose tracks with calculus, serialize gaps, and seek independently',()=>{
 const scene={version:1,objects:[{...curve,parameters:{a:{version:1,interpolation:'linear',keyframes:[{time:0,value:0},{time:2,value:2}]}}},{...curve,id:'slope',operation:'derivative'},{...curve,id:'pole',expression:'1/x'}]};
 const at=compileScene(JSON.parse(JSON.stringify(scene)));
 const frame=at(1);
 assert.deepEqual(frame.objects[0].points,[{x:-1,y:1},{x:0,y:0},{x:1,y:1}]);
 assert.deepEqual(frame.objects[1].points,[{x:-1,y:-4},{x:0,y:0},{x:1,y:4}]);
 assert.equal(frame.objects[2].points[1].y,null);
 assert.deepEqual(JSON.parse(JSON.stringify(frame)),frame);
 at(2);at(0);assert.deepEqual(at(1),frame);
 scene.objects[0].domain[0]=-99;assert.deepEqual(at(1),frame);
});
test('scene rejects invalid identities, domains, missing parameters and work budgets',()=>{
 for(const object of [{...curve,samples:1},{...curve,domain:[1,-1]},{...curve,parameters:{}},{...curve,operation:'integral'}]) assert.throws(()=>compileScene({version:1,objects:[object]}));
 assert.throws(()=>compileScene({version:1,objects:[curve,curve]}));
 assert.throws(()=>compileScene({version:1,objects:Array.from({length:5},(_,i)=>({...curve,id:String(i),samples:16384}))}));
 assert.throws(()=>compileScene({version:1,objects:[curve]})(Infinity));
});
