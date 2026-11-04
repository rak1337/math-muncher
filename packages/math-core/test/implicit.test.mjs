import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sampleImplicit} from '@one-more-dimension/math-core';
test('implicit request returns serializable provenance and distinguishes invalid input from empty geometry',()=>{
 const request={expression:'x^2+y^2=a',parameters:{a:1},extent:2,resolution:63};
 const result=sampleImplicit(request);
 assert.equal(result.evidence,'sampled');
 assert.equal(result.resolution,63);
 assert.deepEqual(JSON.parse(JSON.stringify(result)),result);
 assert.ok(result.segments.length>20);
 request.parameters.a=4;
 assert.equal(result.parameters.a,1);
 assert.equal(sampleImplicit({...request,expression:'1/x'}).segments.length,0);
 for(const resolution of [0,161,Infinity,32.5])assert.throws(()=>sampleImplicit({...request,resolution}),RangeError);
 assert.throws(()=>sampleImplicit({...request,parameters:{a:11}}),RangeError);
 assert.throws(()=>sampleImplicit({...request,extent:NaN}),RangeError);
});
