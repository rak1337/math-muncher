import { test } from 'node:test';
import assert from 'node:assert/strict';
import {sampleFlight} from './space/sample-flight';
test('asymmetric wide-range sine retains oscillations and its accumulated integral',()=>{
 const a=1.3,b=2.2,min=-500,max=5;
 const result=sampleFlight(x=>a*Math.sin(b*x),min,max);
 assert.equal(result.values[0].x,min);assert.equal(result.values.at(-1)!.x,max);
 const crossings=result.values.slice(1).filter((p,i)=>p.y*result.values[i].y<0).length;
 assert.ok(Math.abs(crossings-(max-min)*b/Math.PI)<2);
 for(let i=0;i<result.integral.length;i+=137){const p=result.integral[i];const exact=a/b*(Math.cos(b*min)-Math.cos(b*p.x));assert.ok(Math.abs(p.y-exact)<.001);}
 assert.ok(sampleFlight(x=>x,-1e12,1e12).count<=16385);
});
