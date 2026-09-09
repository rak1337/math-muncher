import {test} from 'node:test';
import assert from 'node:assert/strict';
import {integer,extendedGcd,inverse,modularPower,chineseRemainder} from './number-theory';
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
test('generalized CRT handles shared factors, redundant equations, and conflicts',()=>{
 const a=chineseRemainder(2n,3n,3n,5n);assert.ok(a.compatible);if(a.compatible){assert.equal(a.residue,8n);assert.equal(a.period,15n);}
 const b=chineseRemainder(2n,6n,5n,9n);assert.ok(b.compatible);if(b.compatible){assert.equal(b.residue,14n);assert.equal(b.period,18n);}
 assert.equal(chineseRemainder(1n,4n,2n,6n).compatible,false);
 const c=chineseRemainder(-1n,6n,2n,3n);assert.ok(c.compatible);if(c.compatible){assert.equal(c.residue,5n);assert.equal(c.period,6n);}
 assert.throws(()=>chineseRemainder(0n,1n,0n,2n));
});
test('CRT agrees with exhaustive search across small moduli',()=>{
 for(let m=2n;m<=9n;m++)for(let n=2n;n<=9n;n++)for(let a=0n;a<m;a++)for(let b=0n;b<n;b++){
  const result=chineseRemainder(a,m,b,n);let first:bigint|null=null;
  for(let x=0n;x<m*n;x++)if(x%m===a&&x%n===b){first=x;break;}
  assert.equal(result.compatible,first!==null);if(result.compatible){assert.equal(result.residue,first);assert.equal((result.residue+result.period)%m,a);assert.equal((result.residue+result.period)%n,b);}
 }
});
