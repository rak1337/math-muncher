import {compose,mul,orthonormal,compileTrack} from '@one-more-dimension/math-core';
const angle=compileTrack({version:1,interpolation:'linear',keyframes:[{time:0,value:0},{time:4,value:Math.PI*2}]});
const projection=orthonormal([[1,0,0,.4],[0,1,0,.3],[0,0,1,.2]]);
const vertices=Array.from({length:16},(_,mask)=>Array.from({length:4},(_,axis)=>mask&(1<<axis)?1:-1));
for(const time of [0,1,2]){
 const rotation=compose(4,[{a:0,b:3,angle:angle(time)}]);
 console.log(JSON.stringify({time,caption:'PROJECTION · 4D to 3D · rotating XW',points:vertices.map(p=>mul(projection,mul(rotation,p)))}));
}
