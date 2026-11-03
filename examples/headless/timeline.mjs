import { calculate, timelineAt } from '@one-more-dimension/math-core';
const timeline = { duration: 12, position: 0, anchor: 0, speed: 1, playing: true };
// Offline frames are evaluated by time, without playing the intervening frames.
for (const frame of [0, 30, 150, 360]) {
  const t = timelineAt(timeline, frame / 30);
  console.log(JSON.stringify({ frame, t, result: calculate({ expression: 'sin(x)', operation: 'value', x: t }) }));
}
