import {test} from 'node:test';
import assert from 'node:assert/strict';
import {integer,extendedGcd,inverse,modularPower} from './number-theory';
test('integer parser preserves large exact values and rejects noninteger notation',()=>{
 assert.equal(integer('9007199254740993'),9007199254740993n);
 for(const raw of ['1.5','1e9','1,000','', '9'.repeat(121)])assert.throws(()=>integer(raw));
});
test('Euclidean certificate and division trace hold for signed and zero inputs',()=>{
 for(const a of [-240n,0n,240n,123456789123456789n])for(const b of [-46n,0n,46n]){
  const result=extendedGcd(a,b);assert.equal(a*result.x+b*result.y,result.gcd);assert.ok(result.gcd>=0n);
  for(const s of result.steps){assert.equal(s.dividend,s.quotient*s.divisor+s.remainder);assert.ok(s.remainder>=0n&&s.remainder<s.divisor);}
 }
 assert.equal(extendedGcd(240n,46n).gcd,2n);
});
test('inverse normalizes signs and reports noninvertibility',()=>{
 assert.equal(inverse(3n,11n).value,4n);assert.equal(inverse(-3n,11n).value,7n);
 assert.equal(inverse(6n,9n).value,null);assert.throws(()=>inverse(2n,1n));
});
test('repeated squaring matches direct powers for small cases and handles huge exponents',()=>{
 for(let a=-3n;a<5n;a++)for(let e=0n;e<12n;e++)assert.equal(modularPower(a,e,17n).value,((a**e)%17n+17n)%17n);
 assert.equal(modularPower(2n,1000000000000000000n,17n).value,1n);
 assert.throws(()=>modularPower(2n,-1n,17n));assert.throws(()=>modularPower(2n,2n,0n));
});
