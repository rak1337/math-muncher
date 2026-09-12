import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAnimationRecord,parseAnimationHistory} from './animation-record';
const record={format:'axioryn-animation-v1',title:'Wave α',curve:'a*sin(x-t)',formula:'a*cos(x+y-t)',time:3.14,amplitude:1.2,speed:.5,angle:2};
test('animation records round trip all settings and strip foreign fields',()=>{
 assert.deepEqual(parseAnimationRecord(JSON.stringify({...record,playing:true,extra:'ignored'})),record);
 assert.deepEqual(parseAnimationHistory(JSON.stringify([record])),[record]);
 // Data inspection does not compile or execute imported strings.
 assert.equal(parseAnimationRecord(JSON.stringify({...record,curve:'x=2'})).curve,'x=2');
});
test('animation records reject malformed, oversized and out-of-range settings',()=>{
 for(const change of [{time:13},{time:null},{speed:3},{amplitude:-1},{angle:7},{title:'x'.repeat(121)},{curve:''},{formula:'x'.repeat(221)},{format:'forma-experiment-v1'}])assert.throws(()=>parseAnimationRecord(JSON.stringify({...record,...change})));
 assert.throws(()=>parseAnimationRecord(' '.repeat(8193)));assert.throws(()=>parseAnimationRecord('{'));
 assert.throws(()=>parseAnimationHistory(JSON.stringify(Array(21).fill(record))));
});
