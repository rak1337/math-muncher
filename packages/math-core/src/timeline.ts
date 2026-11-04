/** Clock-independent playback. All times are seconds in one caller-owned clock. */
export type Timeline = {
  duration: number;
  position: number;
  anchor: number;
  speed: number;
  playing: boolean;
  mode?: 'clamp' | 'loop';
};
export function timelineAt(state: Timeline, now: number): number {
  if (![state.duration, state.position, state.anchor, state.speed, now].every(Number.isFinite) || state.duration <= 0 || state.position < 0 || state.position > state.duration || state.speed < 0 || now < state.anchor || (state.mode !== undefined && state.mode !== 'clamp' && state.mode !== 'loop')) {
    throw new RangeError('Use finite timeline values, a positive duration, an in-range position, nonnegative speed and a monotonic clock.');
  }
  if (!state.playing) return state.position;
  const elapsed = (now - state.anchor) * state.speed;
  if (!Number.isFinite(elapsed)) throw new RangeError('Timeline elapsed time exceeds numeric limits.');
  if (state.mode === 'loop') {
    const remaining = state.duration - state.position;
    const wrapped = elapsed % state.duration;
    // Avoid overflowing position + wrapped when both are finite and large.
    return wrapped >= remaining ? wrapped - remaining : state.position + wrapped;
  }
  return elapsed >= state.duration - state.position ? state.duration : state.position + elapsed;
}
/** Rebase when pausing, resuming or changing speed; do not integrate frame deltas. */
export function rebaseTimeline(state: Timeline, now: number, change: Partial<Pick<Timeline, 'playing' | 'speed'>> = {}): Timeline {
  const next = { ...state, position: timelineAt(state, now), anchor: now, ...change };
  timelineAt(next, now);
  return next;
}
