import { useMemo } from "react";
import type { Rendered } from "./engine";

/** Lower-dimensional views of the current sample set, not unrelated illustrations. */
export function Passage({data}:{data:Rendered|null}) {
 const paths=useMemo(()=>{
  if(!data)return ["",""];
  const max=Math.max(1,...data.points.flat().filter(Number.isFinite).map(Math.abs));
  const xy=(p:number[])=>[90+(p[0]??0)/max*65,90-(p[1]??0)/max*65];
  const edges=data.edges.filter((_,i)=>i%Math.max(1,Math.ceil(data.edges.length/450))===0);
  const plane=edges.map(([a,b])=>{const p=xy(data.points[a]),q=xy(data.points[b]);return [...p,...q].every(Number.isFinite)?`M${p[0]},${p[1]}L${q[0]},${q[1]}`:"";}).join(" ");
  const line=data.points.filter((_,i)=>i%Math.max(1,Math.ceil(data.points.length/60))===0).map(p=>{const x=xy(p)[0];return Number.isFinite(x)?`M${x},86v8`:"";}).join(" ");
  return [line,plane];
 },[data]);
 return <div className="dimensional-passage" aria-label="One-dimensional and two-dimensional projections of the current samples">
  <figure><svg viewBox="0 0 180 180" role="img" aria-label="Projection onto x"><path className="passage-axis" d="M10 90H170"/><path d={paths[0]}/></svg><figcaption>x</figcaption></figure>
  <span className="passage-thread" aria-hidden="true"/>
  <figure><svg viewBox="0 0 180 180" role="img" aria-label="Projection onto the x y plane"><path className="passage-axis" d="M15 15H165V165H15ZM15 90H165M90 15V165"/><path d={paths[1]}/></svg><figcaption>x, y</figcaption></figure>
  <span className="passage-thread" aria-hidden="true"/>
 </div>;
}
