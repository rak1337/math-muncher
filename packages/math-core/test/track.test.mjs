import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileTrack, calculate } from '@one-more-dimension/math-core';

test('serialized tracks seek independently, clamp, and preserve step boundaries', () => {
  const track = { version: 1, interpolation: 'linear', keyframes: [{time:0,value:-2},{time:2,value:2},{time:4,value:0}] };
  const sample = compileTrack(JSON.parse(JSON.stringify(track)));
  for (const [time,value] of [[3,1],[1,0],[-1,-2],[10,0],[2,2]]) assert.equal(sample(time),value);
  const step = compileTrack({...track,interpolation:'step'});
  assert.equal(step(1.999),-2);
  assert.equal(step(2),2);
  assert.equal(calculate({expression:'a*x^2',parameters:{a:sample(3)},operation:'derivative',x:2}).value,4);
  const captured = compileTrack(track);
  track.keyframes[0].value = 99;
  assert.equal(captured(0),-2);
});
test('tracks reject ambiguous and unbounded data and avoid interpolation overflow', () => {
  const base = {version:1,interpolation:'linear',keyframes:[{time:0,value:0}]};
  for (const keyframes of [[],[{time:-1,value:0}],[{time:0,value:Infinity}],[{time:0,value:1},{time:0,value:2}],Array(4097).fill({time:0,value:0})]) assert.throws(()=>compileTrack({...base,keyframes}));
  assert.throws(()=>compileTrack({...base,version:2}));
  assert.throws(()=>compileTrack(base)(NaN));
  const sample=compileTrack({...base,keyframes:[{time:0,value:-1e308},{time:2,value:1e308}]});
  assert.equal(sample(1),0);
});
