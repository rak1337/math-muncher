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
test('projection scenes compose rotation tracks, preserve metadata and isolate frame mutations',()=>{
 const object={id:'cube',kind:'projection',dimension:4,points:[[1,0,0,0]],edges:[],projection:[[1,0,0,0],[0,0,0,1]],rotations:[{a:0,b:3,angle:{version:1,interpolation:'linear',keyframes:[{time:0,value:0},{time:2,value:Math.PI}]}}]};
 const at=compileScene({version:1,objects:[object]});
 const frame=at(1).objects[0];
 assert.equal(frame.sourceDimension,4);assert.equal(frame.targetDimension,2);
 assert.ok(Math.abs(frame.points[0][0])<1e-12);assert.ok(Math.abs(frame.points[0][1]-1)<1e-12);
 frame.projection[0][0]=99;object.points[0][0]=99;
 assert.deepEqual(at(0).objects[0].points,[[1,0]]);
 assert.equal(at(0).objects[0].projection[0][0],1);
 assert.deepEqual(JSON.parse(JSON.stringify(at(1))),at(1));
 for(const patch of [{dimension:13},{edges:[[0,4]]},{projection:[[1,0]]},{rotations:[{a:0,b:4,angle:0}]}])assert.throws(()=>compileScene({version:1,objects:[{...object,...patch}]}));
});
test('scene budgets apply to aggregate connectivity and animation data before compilation',()=>{
 const object={id:'p',kind:'projection',dimension:2,points:[[0,0]],edges:Array.from({length:65536},()=>[0,0]),projection:[[1,0],[0,1]],rotations:[]};
 assert.throws(()=>compileScene({version:1,objects:[0,1,2].map(i=>({...object,id:String(i)}))}),/edge budget/);
 const track={version:1,interpolation:'linear',keyframes:Array.from({length:4096},(_,time)=>({time,value:time}))};
 assert.throws(()=>compileScene({version:1,objects:[{...curve,parameters:{a:track,b:track,c:track,d:track,k:track}}]}),/keyframe budget/);
 for(const scene of [null,{version:1,objects:[null]},{version:1,objects:[{...object,points:null}]}])assert.throws(()=>compileScene(scene),RangeError);
});
