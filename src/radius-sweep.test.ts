import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sweepRadii} from './radius-sweep';
import {executeJob} from './compute-job';
import {normalizedContourIntegral} from './contour';
test('sweep budgets and endpoints are bounded',()=>{assert.deepEqual(sweepRadii(.5,1.5,3),[.5,1,1.5]);for(const args of [[0,1,2],[1,1,2],[1,101,2],[1,2,13],[1,2,2.5],[NaN,2,2]])assert.throws(()=>sweepRadii(...args as [number,number,number]));});
test('radius sweep distinguishes exterior, on-path and enclosed pole in both directions',()=>{
 for(const direction of [1,-1] as const){const rows=sweepRadii(.5,1.5,3).map(radius=>{try{const result=executeJob({kind:'integral',expression:'1/(z-1)',parameters:{},path:{re:0,im:0,radius,direction},samples:128});assert.equal(result.kind,'integral');if(result.kind==='integral')return normalizedContourIntegral(result.fine,direction).re;}catch{return null;}});assert.ok(Math.abs(rows[0]!)<1e-9);assert.equal(rows[1],null);assert.ok(Math.abs(rows[2]!-1)<1e-9);}
});
