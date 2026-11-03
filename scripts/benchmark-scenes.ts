import { performance } from 'node:perf_hooks';
import { renderSpace, identity, type Space, type Shape } from '../src/space/engine';

// Worker computation only: excludes browser messaging, rendering and scheduling.
const cases: { name: string; n: number; kind: Shape; slice?: boolean }[] = [
 {name:'4D tesseract',n:4,kind:'cube'},
 {name:'12D cube',n:12,kind:'cube'},
 {name:'4D sphere slice',n:4,kind:'sphere',slice:true},
 {name:'3D torus',n:3,kind:'torus'},
];
for(const item of cases){
 const space:Space={n:item.n,objects:[{kind:item.kind}],projection:identity(item.n).slice(0,3),slices:Array(item.n).fill(0),rotation:[{a:0,b:item.n-1,angle:.7}],technique:item.slice?'slice':'projection'};
 if(item.slice)space.rotation=[];
 for(let i=0;i<10;i++)renderSpace(space);
 const timings:number[]=[];
 let result=renderSpace(space);
 for(let i=0;i<60;i++){
  const start=performance.now();result=renderSpace(space);timings.push(performance.now()-start);
 }
 timings.sort((a,b)=>a-b);
 console.log(JSON.stringify({case:item.name,points:result.points.length,edges:result.edges.length,medianMs:+timings[30].toFixed(3),p95Ms:+timings[56].toFixed(3)}));
}
