import {test} from 'node:test';import assert from 'node:assert/strict';
import {diceProbability,diceEvents,type DiceEvent} from './probability';
test('conditioning distinguishes independence, dependence, and zero-probability evidence',()=>{
 const independent=diceProbability('sum-seven','first-even');assert.equal(independent.both,3);assert.equal(independent.conditional,1/6);assert.equal(independent.independent,true);
 const dependent=diceProbability('double','sum-even');assert.equal(dependent.conditional,1/3);assert.equal(dependent.independent,false);
 assert.equal(diceProbability('sum-seven','impossible').conditional,null);
});
test('finite event counts obey intersection symmetry and Bayes count identity across all presets',()=>{
 for(const a of Object.keys(diceEvents) as DiceEvent[])for(const b of Object.keys(diceEvents) as DiceEvent[]){const ab=diceProbability(a,b),ba=diceProbability(b,a);assert.equal(ab.both,ba.both);assert.ok(ab.both<=Math.min(ab.countA,ab.countB));if(ab.countA&&ab.countB)assert.ok(Math.abs(ab.conditional!*ab.countB/36-ba.conditional!*ab.countA/36)<1e-12);}
});
