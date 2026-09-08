import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseExperiment} from './experiment-import';
const record={format:'axioryn-experiment-v1',id:'test',at:'2026-09-08T12:00:00Z',request:{expression:'zeta(2)',operation:'simplify',variable:'s',domain:'complex',precision:50},response:{input:{plain:'zeta(2)',latex:'x'},result:{plain:'pi**2/6',latex:'x'},status:'symbolic',method:'simplify',assumptions:[],warnings:[],engine:{name:'SymPy',version:'1.14.0'},durationMs:100}};
test('imports current and legacy experiment records without executing input',()=>{
 for(const format of ['axioryn-experiment-v1','forma-experiment-v1'])assert.equal(parseExperiment(JSON.stringify({...record,format})).request.expression,'zeta(2)');
});
test('rejects malformed, oversized and incomplete experiments',()=>{
 for(const value of ['not json','x'.repeat(262145),'null',JSON.stringify({...record,response:{}}),JSON.stringify({...record,request:{...record.request,precision:1}}),JSON.stringify({...record,at:'invalid'})])assert.throws(()=>parseExperiment(value));
});
