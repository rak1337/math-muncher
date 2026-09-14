/** Commit synchronously against the latest in-tab snapshot, including across awaited work. */
export function updateHistory<T>(state:{current:T[]},change:(latest:T[])=>T[]):T[]{
 const next=change(state.current).slice(0,20);
 state.current=next;
 return next;
}
