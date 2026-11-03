import { compileScene } from '@one-more-dimension/math-core';
const amplitude = {version:1,interpolation:'linear',keyframes:[{time:0,value:0},{time:2,value:2}]};
const at = compileScene({version:1,objects:[
  {id:'wave',kind:'scalar-curve',expression:'a*sin(x)',parameters:{a:amplitude},domain:[-Math.PI,Math.PI],samples:65},
  {id:'slope',kind:'scalar-curve',operation:'derivative',expression:'a*sin(x)',parameters:{a:amplitude},domain:[-Math.PI,Math.PI],samples:65},
]});
// Pipe this frame into a renderer or save it as JSON; no DOM is involved.
console.log(JSON.stringify(at(1),null,2));
