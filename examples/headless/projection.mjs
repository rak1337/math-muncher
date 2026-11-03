import {compileScene,orthonormal} from '@one-more-dimension/math-core';
const at=compileScene({version:1,objects:[{
 id:'tesseract',kind:'projection',dimension:4,
 points:Array.from({length:16},(_,mask)=>Array.from({length:4},(_,axis)=>mask&(1<<axis)?1:-1)),
 edges:Array.from({length:16},(_,i)=>Array.from({length:4},(_,j)=>[i,i^(1<<j)]).filter(([a,b])=>a<b)).flat(),
 projection:orthonormal([[1,0,0,.4],[0,1,0,.3],[0,0,1,.2]]),
 rotations:[{a:0,b:3,angle:{version:1,interpolation:'linear',keyframes:[{time:0,value:0},{time:4,value:Math.PI*2}]}}],
}]});
for(const time of [0,1,2])console.log(JSON.stringify(at(time)));
