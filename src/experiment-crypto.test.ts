import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encryptExperiment,openExperimentFile} from './experiment-crypto';
test('encrypted files round trip Unicode and randomize repeated exports',async()=>{
 const source=JSON.stringify({notes:'Private ζ research'}),pass='a long test passphrase';
 const a=await encryptExperiment(source,pass),b=await encryptExperiment(source,pass);
 assert.notEqual(a,b);assert.ok(!a.includes('Private'));assert.equal(await openExperimentFile(a,pass),source);
});
test('wrong passwords, tampering and unbounded encryption settings are rejected',async()=>{
 const encrypted=await encryptExperiment('{"notes":"secret"}','correct passphrase');
 await assert.rejects(openExperimentFile(encrypted,'incorrect passphrase'));
 const data=JSON.parse(encrypted);data.ciphertext=(data.ciphertext[0]==='A'?'B':'A')+data.ciphertext.slice(1);
 await assert.rejects(openExperimentFile(JSON.stringify(data),'correct passphrase'));
 data.iterations=999999999;await assert.rejects(openExperimentFile(JSON.stringify(data),'correct passphrase'));
 await assert.rejects(encryptExperiment('test','short'));
 assert.equal(await openExperimentFile('{"format":"axioryn-experiment-v1"}',''),' {"format":"axioryn-experiment-v1"}'.trim());
});
