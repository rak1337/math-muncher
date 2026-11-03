import { compileTrack, calculate } from '@one-more-dimension/math-core';
// This data can be saved as JSON; cameras and colours belong to the consumer.
const amplitude = compileTrack({
  version: 1, interpolation: 'linear',
  keyframes: [{time:0,value:0},{time:2,value:2},{time:4,value:-2}],
});
for (const time of [0, 2, 3, 1, 4]) {
  const a = amplitude(time);
  console.log(JSON.stringify({time,a,result:calculate({
    expression:'a*x^2',parameters:{a},operation:'derivative',x:2,
  })}));
}
