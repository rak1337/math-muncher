import {test} from 'node:test';
import assert from 'node:assert/strict';
import {executeJob} from './compute-job';
import {startCompute} from './compute-client';
test('raster job preserves pixel layout, undefined values, and progress',()=>{
 const progress:number[]=[];
 const result=executeJob({kind:'plot',expression:'0',mode:'complex',parameters:{},extent:2,resolution:16},p=>progress.push(p));
 assert.equal(result.kind,'raster');if(result.kind!=='raster')return;
 assert.equal(result.pixels.length,16*16*4);assert.deepEqual([...result.pixels.slice(0,4)],[4,6,12,255]);assert.equal(progress.at(-1),100);
 const invalid=executeJob({kind:'plot',expression:'1/0',mode:'complex',parameters:{},extent:2,resolution:16});
 if(invalid.kind==='raster')assert.ok(invalid.pixels.every(v=>v===0));
});
test('worker jobs retain circle contours and reciprocal integral',()=>{
 const contour=executeJob({kind:'plot',expression:'x^2+y^2=1',mode:'implicit',parameters:{},extent:2,resolution:64});
 assert.equal(contour.kind,'contours');if(contour.kind==='contours'){assert.ok(contour.segments.length>20);for(const segment of contour.segments)for(const p of segment)assert.ok(Math.abs(p.x*p.x+p.y*p.y-1)<0.001);}
 const integral=executeJob({kind:'integral',expression:'1/z',parameters:{},path:{re:0,im:0,radius:1,direction:1},samples:64});
 assert.equal(integral.kind,'integral');if(integral.kind==='integral')assert.ok(Math.abs(integral.fine.im-2*Math.PI)<1e-10);
});
test('job boundary rejects oversized allocations and malformed requests',()=>{
 const job={kind:'plot' as const,expression:'z',mode:'complex' as const,parameters:{},extent:2,resolution:16};
 for(const resolution of [-1,513,Infinity,32.5])assert.throws(()=>executeJob({...job,resolution}));
 assert.throws(()=>executeJob({...job,extent:NaN}));
 assert.throws(()=>executeJob({...job,expression:'z.constructor'}));
});
test('cancelled and completed jobs terminate and ignore late messages',()=>{
 const original=globalThis.Worker;
 let current:any;
 class FakeWorker{
  onmessage:any;onerror:any;onmessageerror:any;terminated=false;
  constructor(){current=this;}
  postMessage(){} terminate(){this.terminated=true;}
 }
 Object.defineProperty(globalThis,'Worker',{value:FakeWorker,configurable:true,writable:true});
 try{
  const job={kind:'plot' as const,expression:'z',mode:'complex' as const,parameters:{},extent:2,resolution:16};
  let deliveries=0,progress=0;
  const handlers={result:()=>deliveries++,error:()=>deliveries++,progress:()=>progress++};
  const stop=startCompute(job,handlers);const cancelled=current;stop();
  cancelled.onmessage({data:{type:'progress',percent:80}});cancelled.onmessage({data:{type:'result',result:{kind:'contours',segments:[]}}});
  assert.ok(cancelled.terminated);assert.equal(deliveries,0);assert.equal(progress,0);
  startCompute(job,handlers);current.onmessage({data:{type:'result',result:{kind:'contours',segments:[]}}});
  assert.ok(current.terminated);assert.equal(deliveries,1);
  current.onmessage({data:{type:'result',result:{kind:'contours',segments:[]}}});assert.equal(deliveries,1);
  startCompute(job,handlers);current.onerror();assert.ok(current.terminated);assert.equal(deliveries,2);
 }finally{if(original)globalThis.Worker=original;else Reflect.deleteProperty(globalThis,'Worker');}
});
