import { useEffect, useState } from "react";
import { Play, Pause, ArrowUpRight, RotateCcw } from "lucide-react";
import "./design-studies.css";
type Concept = "orbital" | "manuscript" | "lens";
const names:Record<Concept,string>={orbital:"Orbital Instrument",manuscript:"Living Manuscript",lens:"Dimensional Lens"};
export function DesignStudies({onExit}:{onExit:()=>void}){
 const [concept,setConcept]=useState<Concept>("orbital");
 const [angle,setAngle]=useState(225),[a,setA]=useState(1),[pitch,setPitch]=useState(1),[playing,setPlaying]=useState(false);
 const [camera,setCamera]=useState(-35),[edit,setEdit]=useState(false),[term,setTerm]=useState<"radius"|"pitch">("radius"),[projection,setProjection]=useState<"space"|"xy"|"xz"|"yz">("space");
 useEffect(()=>{if(!playing)return;let id=0,previous=0;const stop=()=>{if(document.hidden)setPlaying(false);};const tick=(now:number)=>{if(previous)setAngle(v=>(v+Math.min(now-previous,70)*.025)%360);previous=now;id=requestAnimationFrame(tick);};id=requestAnimationFrame(tick);document.addEventListener("visibilitychange",stop);return()=>{cancelAnimationFrame(id);document.removeEventListener("visibilitychange",stop);};},[playing]);
 const t=angle*Math.PI/180;
 const coordinates=(u:number)=>[a*Math.cos(u),a*Math.sin(u),pitch*(u/Math.PI-1)];
 const point=coordinates(t);
 const project=(u:number,view:typeof projection):[number,number]=>{
  const [x,y,z]=coordinates(u),v=camera*Math.PI/180;
  if(view==="xy")return [400+x*140,290-y*140];
  if(view==="xz")return [400+x*140,290-z*140];
  if(view==="yz")return [400+y*140,290-z*140];
  return [400+(x*Math.cos(v)-z*Math.sin(v))*160,290-y*135+(x*Math.sin(v)+z*Math.cos(v))*65];
 };
 const line=(view:typeof projection,end=2*Math.PI)=>Array.from({length:241},(_,i)=>{const p=project(i/240*end,view);return `${i?"L":"M"}${p[0]},${p[1]}`;}).join(" ");
 const graph=(view:typeof projection="space",small=false)=>{
  const p=project(t,view);
  return <svg viewBox={small?"150 60 500 460":"0 0 800 580"} className={small?"study-mini":"study-graph"} role="img" aria-label={`Helix ${view} view at t=${t.toFixed(2)}`}>
   <defs><linearGradient id={`study-ink-${view}-${small}`}><stop stopColor="#8ad7e3"/><stop offset=".5" stopColor="#b6caff"/><stop offset="1" stopColor="#f0d1ab"/></linearGradient></defs>
   {!small&&concept==="orbital"&&<g aria-hidden="true">{Array.from({length:100},(_,i)=><circle key={i} cx={(i*137.5)%790+5} cy={(i*i*19.7)%560+10} r={i%13===0?1.2:.6} fill="#c3d3f0" opacity={i%13===0?.55:.22}/>)}</g>}
   <g className="study-grid">{[-2,-1,0,1,2].map(n=><path key={n} d={`M100,${290+n*85}H700 M${400+n*100},50V530`}/>)}</g>
   <path d={line(view)} className="study-wire"/>
   <path d={line(view,t)} className="study-trace" stroke={concept==="manuscript"?"#324c74":`url(#study-ink-${view}-${small})`}/>
   {!small&&<path d={`M${p[0]},${p[1]}V530 M${p[0]},${p[1]}H100`} className="study-crosshair"/>}
   <circle cx={p[0]} cy={p[1]} r={small?7:16} className="study-aura"/><circle cx={p[0]} cy={p[1]} r={small?4:5} className="study-dot"/>
   {!small&&<text x={p[0]+19} y={p[1]-15} className="study-point">r(t)</text>}
  </svg>;
 };
 const slider=(label:string,value:number,min:number,max:number,set:(n:number)=>void,step=.01)=><label className="study-slider"><span>{label}<output>{value.toFixed(2)}</output></span><input aria-label={label} type="range" min={min} max={max} step={step} value={value} onChange={e=>set(+e.target.value)}/></label>;
 const equation=<div className="study-equation"><span>r(t) =</span><span className={term==="radius"?"term-selected":""}><button onClick={()=>{setTerm("radius");setEdit(true);}} aria-label="Edit radius">a</button> cos t, <button onClick={()=>{setTerm("radius");setEdit(true);}} aria-label="Edit sine radius">a</button> sin t,</span><span className={term==="pitch"?"term-selected":""}><button onClick={()=>{setTerm("pitch");setEdit(true);}} aria-label="Edit pitch">b</button>(t/π − 1)</span></div>;
 const controls=<div className="study-controls">{slider("Radius a",a,.3,1.5,setA)}{slider("Pitch b",pitch,0,1.5,setPitch)}{slider("Camera",camera,-180,180,setCamera,1)}</div>;
 const transport=<div className="study-transport"><button aria-label={playing?"Pause study":"Play study"} onClick={()=>setPlaying(!playing)}>{playing?<Pause size={16}/>:<Play size={16}/>}</button><input aria-label="Study time" type="range" min="0" max="360" step=".5" value={angle} onChange={e=>{setPlaying(false);setAngle(+e.target.value);}}/><output>t = {(angle/180).toFixed(2)}π</output><button aria-label="Reset study" onClick={()=>{setPlaying(false);setAngle(225);setA(1);setPitch(1);setCamera(-35);}}><RotateCcw size={15}/></button></div>;
 return <section className={`design-studies concept-${concept}`} aria-label="Design studies">
  <div className="study-switcher"><nav aria-label="Design concepts">{(Object.keys(names) as Concept[]).map((key,i)=><button key={key} aria-pressed={concept===key} onClick={()=>setConcept(key)}><span>{String.fromCharCode(65+i)}</span>{names[key]}</button>)}</nav><button className="study-exit" onClick={onExit}>Workbench <ArrowUpRight size={14}/></button></div>
  {concept==="orbital"&&<div className="orbital-study">
   <div className="orbital-canvas">{graph()}</div>
   <div className="orbital-equation"><span className="study-name">Helix</span>{equation}<button className="study-edit" aria-expanded={edit} onClick={()=>setEdit(!edit)}>{edit?"Close coordinates":"Edit coordinates"} <span>{edit?"−":"+"}</span></button>{edit&&controls}</div>
   <div className="orbital-scale"><span>ℝ³</span><div/><span>Orthographic</span></div>
   <div className="orbital-readout"><span>x <b>{point[0].toFixed(3)}</b></span><span>y <b>{point[1].toFixed(3)}</b></span><span>z <b>{point[2].toFixed(3)}</b></span></div>
   <div className="orbital-footer">{transport}<span>0 ≤ t ≤ 2π</span></div>
  </div>}
  {concept==="manuscript"&&<div className="manuscript-study">
   <header><div><span className="study-name">Parametric curves</span><h2>Helix construction</h2></div><span className="manuscript-symbol">ℝ³</span></header>
   <div className="manuscript-equation">{equation}</div>
   <div className="manuscript-body"><div className="manuscript-construction">{graph()}<div className="manuscript-caption">Figure · Helix, projected into the plane</div>{transport}</div><aside>
    <div className="manuscript-note"><button aria-pressed={term==="radius"} onClick={()=>setTerm("radius")}>a <span>sets the radius</span></button><button aria-pressed={term==="pitch"} onClick={()=>setTerm("pitch")}>b <span>opens the circle</span></button></div>
    {term==="radius"?slider("Radius a",a,.3,1.5,setA):slider("Pitch b",pitch,0,1.5,setPitch)}
    <p>{term==="radius"?"The first two coordinates stay on a circle of radius a. Follow their projection while the third coordinate changes.":"At b = 0, the third coordinate vanishes. Increase b to separate the turns along the third axis."}</p>
    <div className="manuscript-identity">{term==="radius"?"x² + y² = a²":"z = b(t/π − 1)"}</div>
    <details><summary>Camera & coordinates</summary>{controls}<p>({point.map(v=>v.toFixed(3)).join(", ")})</p></details>
   </aside></div>
  </div>}
  {concept==="lens"&&<div className="lens-study">
   <div className="lens-heading"><div><span className="study-name">Helix</span><h2>Linked projections</h2></div><div>{equation}</div></div>
   <div className="lens-workspace"><aside className="lens-projections">{(["xy","xz","yz"] as const).map(view=><button key={view} aria-pressed={projection===view} onClick={()=>setProjection(view)}><div><span>{view[0]}–{view[1]}</span><span>↗</span></div>{graph(view,true)}</button>)}</aside>
   <div className="lens-main"><div className="lens-view-label"><span>{projection==="space"?"Spatial view":`${projection[0]}–${projection[1]} projection`}</span><button onClick={()=>setProjection("space")} aria-pressed={projection==="space"}>3D</button></div>{graph(projection)}{transport}</div>
   <aside className="lens-inspector"><h3>Construction</h3>{controls}<dl>{point.map((v,i)=><div key={i}><dt>{["x","y","z"][i]}</dt><dd>{v.toFixed(3)}</dd></div>)}</dl><p>Each view follows the same point. Select a projection to bring it into focus.</p></aside></div>
  </div>}
 </section>;
}
