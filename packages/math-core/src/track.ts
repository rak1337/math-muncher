/** Serializable scalar animation data. Time is caller-owned seconds. */
export type ParameterTrack = {
  version: 1;
  interpolation: 'linear' | 'step';
  keyframes: readonly { time: number; value: number }[];
};

/** Compile once, then sample arbitrary frames without playback history. */
export function compileTrack(track: ParameterTrack): (time: number) => number {
  if (track.version !== 1 || !['linear', 'step'].includes(track.interpolation) || !Array.isArray(track.keyframes) || track.keyframes.length < 1 || track.keyframes.length > 4096) {
    throw new RangeError('Use a version 1 linear/step track with 1–4096 keyframes.');
  }
  const frames = track.keyframes.map(frame => ({ ...frame }));
  const interpolation = track.interpolation;
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    if (!Number.isFinite(frame.time) || frame.time < 0 || !Number.isFinite(frame.value) || (i > 0 && frame.time <= frames[i - 1].time)) {
      throw new RangeError('Keyframes require finite values and strictly increasing nonnegative times.');
    }
  }
  return time => {
    if (!Number.isFinite(time)) throw new RangeError('Sample time must be finite.');
    if (time <= frames[0].time) return frames[0].value;
    const last = frames.length - 1;
    if (time >= frames[last].time) return frames[last].value;
    let left = 0, right = last;
    while (right - left > 1) {
      const middle = Math.floor((left + right) / 2);
      if (frames[middle].time <= time) left = middle;
      else right = middle;
    }
    const a = frames[left], b = frames[right];
    if (interpolation === 'step' || time === a.time) return a.value;
    const fraction = (time - a.time) / (b.time - a.time);
    // Weighted sum avoids overflow from subtracting opposite large values.
    return (1 - fraction) * a.value + fraction * b.value;
  };
}
