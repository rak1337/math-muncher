import { useEffect, useMemo, useRef, useState } from "react";
import { identity,orthonormal,detectDimension,ballVolume,axis,scalar,type Shape,type Space,type Matrix,type Rendered } from "./engine";
import { EquationLabel } from "./EquationLabel";
import { Passage } from "./Passage";
import { Viewport } from "./Viewport";
import "./space.css";
import "./compositions.css";
const choices:Record<number,[Shape,string][]>={
 1:[["mapping","sin(x) mapping"],["prime-gaps","Prime gaps"]],
 2:[["rose","Rose curve"],["lissajous","Lissajous"],["cube","Square"]],
 3:[["torus","Torus"],["saddle","Saddle"],["ripple","Sinc ripple"],["sphere","Sphere"]],
 4:[["cube","Tesseract"],["clifford","Clifford torus"],["sphere","3-sphere slices"]],
 5:[["cube","Penteract"],["simplex","5-simplex"],["sphere","4-sphere slices"]],
 6:[["cube","n-cube"],["simplex","n-simplex"],["cross","Cross-polytope"],["sphere","n-sphere"],["ball","Unit n-ball"]]
};
export function SpaceWorkspace({onWorkbench,initialDimension=3,initialExpression="z = sin(x) * cos(y)"}:{onWorkbench:()=>void;initialDimension?:number;initialExpression?:string}){
 const composition: string="field";
 const [n,setN]=useState(initialDimension),[shape,setShape]=useState<Shape>(initialExpression?"equation":(choices[initialDimension]??choices[6])[0][0]),[out,setOut]=useState<2|3>(initialDimension<3?2:3),[technique,setTechnique]=useState<"projection"|"slice">("projection");
 const [slices,setSlices]=useState<number[]>(Array(12).fill(0)),[rotations,setRotations]=useState<Record<string,number>>({}),[plane,setPlane]=useState(`0,${Math.max(1,initialDimension-1)}`),[auto,setAuto]=useState(false);
 const [included,setIncluded]=useState<number[]>([]),[projection,setProjection]=useState<Matrix|null>(null),[tour,setTour]=useState(false),[mode,setMode]=useState<"space"|"parallel"|"matrix">("space");
 const [expression,setExpression]=useState(initialExpression),[applied,setApplied]=useState(initialExpression),[error,setError]=useState(""),[data,setData]=useState<Rendered|null>(null),[ms,setMs]=useState(0),[coarse,setCoarse]=useState(false);
 const [brushAxis,setBrushAxis]=useState(0),[brushMin,setBrushMin]=useState(-1),[brushMax,setBrushMax]=useState(1),[brushing,setBrushing]=useState(false);
 const worker=useRef<Worker|null>(null),busy=useRef(false),pending=useRef<any>(null),currentKey=useRef(""),seq=useRef(0),settle=useRef<ReturnType<typeof setTimeout>|null>(null);
 const baseProjection=useMemo(()=>{const p=identity(n).slice(0,Math.min(out,n));while(p.length<2)p.push(Array(n).fill(0));if(n===1)return p;for(const i of included)if(i<n)p[i%p.length][i]=.5;return orthonormal(p);},[n,out,included]);
 const space:Space=useMemo(()=>({n,objects:[{kind:shape,expression:applied||undefined}],projection:projection??baseProjection,slices:slices.slice(0,n),rotation:technique==="slice"?[]:Object.entries(rotations).map(([key,angle])=>{const [a,b]=key.split(",").map(Number);return {a,b,angle};}),technique}),[n,shape,applied,projection,baseProjection,slices,rotations,technique]);
 const key=`${n}:${shape}:${technique}:${applied}`;currentKey.current=key;
 useEffect(()=>{
  busy.current=false;pending.current=null;
  const w=new Worker(new URL("./space.worker.ts",import.meta.url),{type:"module"});worker.current=w;
  w.onmessage=({data:reply})=>{busy.current=false;if(reply.key===currentKey.current){if(reply.error)setError(reply.error);else{setData(reply.result);setMs(reply.ms);}}
   if(pending.current){const next=pending.current;pending.current=null;busy.current=true;w.postMessage(next);}};
  w.onerror=()=>{busy.current=false;setError("The geometry worker failed. Reload the workspace to restart it.");};
  return()=>{w.terminate();worker.current=null;busy.current=false;pending.current=null;if(settle.current)clearTimeout(settle.current);};
 },[]);
 useEffect(()=>{const job={id:++seq.current,key,space,coarse:coarse||auto||tour};if(!worker.current)return;if(busy.current)pending.current=job;else{busy.current=true;worker.current.postMessage(job);}},[space,coarse,auto,tour,key]);
 useEffect(()=>{
  if(!auto&&!tour)return;let id=0,last=0,progress=0,from=space.projection,target=from;
  const nextTarget=()=>orthonormal(Array.from({length:Math.min(out,n)},()=>Array.from({length:n},()=>Math.random()*2-1)));
  if(tour&&n>=2)target=nextTarget();
  const hide=()=>{if(document.hidden){setAuto(false);setTour(false);}};
  const animate=(now:number)=>{id=requestAnimationFrame(animate);if(now-last<32)return;const dt=last?Math.min((now-last)/1000,.08):0;last=now;
   if(auto)setRotations(r=>({...r,[plane]:(((r[plane]??0)+dt*.35+Math.PI)%(2*Math.PI))-Math.PI}));
   if(tour&&n>=2){progress+=dt/5;if(progress>=1){from=target;target=nextTarget();progress=0;}const ease=progress*progress*(3-2*progress);try{setProjection(orthonormal(from.map((row,i)=>row.map((v,j)=>v*(1-ease)+target[i][j]*ease))));}catch{/* retain the last independent basis */}}
  };id=requestAnimationFrame(animate);document.addEventListener("visibilitychange",hide);return()=>{cancelAnimationFrame(id);document.removeEventListener("visibilitychange",hide);};
 },[auto,tour,plane,n,out]);
 const changeDimension=(value:number)=>{
  if(!Number.isInteger(value)||value<1||value>12)return;
  setN(value);setShape((choices[value]??choices[6])[0][0]);setOut(value<3?2:3);setRotations({});setPlane(`0,${Math.max(1,value-1)}`);setProjection(null);setIncluded([]);setTechnique("projection");setAuto(false);setTour(false);setData(null);setMode("space");setError("");setExpression("");setApplied("");setBrushAxis(0);setBrushing(false);
 };
 const interactive=()=>{setCoarse(true);if(settle.current)clearTimeout(settle.current);settle.current=setTimeout(()=>setCoarse(false),180);};
 const canSlice=n>3&&["cube","sphere","ball"].includes(shape);
 const caption=technique==="slice"?
  `SLICE · ${Array.from({length:Math.max(0,n-3)},(_,i)=>`${axis(i+3)} = ${slices[i+3].toFixed(2)}`).join(", ")}`:
  mode==="parallel"?`PARALLEL COORDINATES · ${n}D`:mode==="matrix"?`PAIRWISE PROJECTIONS · ${n}D`:`PROJECTION · ${n}D → ${Math.min(out,n)}D${auto?` · rotating ${plane.split(",").map(i=>axis(+i).toUpperCase()).join("")}`:""}`;
 const pairs=Array.from({length:n},(_,a)=>Array.from({length:n-a-1},(_,i)=>[a,a+i+1])).flat();
 return <section className={`space-workspace composition-${composition}`}>
  <aside className="space-rail">
   <nav className="space-dimensions" aria-label="Dimensions">{[1,2,3,4,5].map(value=><button key={value} aria-pressed={n===value} onClick={()=>changeDimension(value)}>{value}D</button>)}<label>nD<input aria-label="Dimension count" type="number" min="1" max="12" value={n} onChange={e=>changeDimension(+e.target.value)}/></label></nav>
   <div className="space-presets" aria-label="Presets">{(choices[n]??choices[6]).map(([kind,label])=><button key={kind} aria-pressed={shape===kind} onClick={()=>{setShape(kind);setApplied("");setExpression("");setError("");setData(null);if(!["cube","sphere","ball"].includes(kind))setTechnique("projection");}}>{label}</button>)}</div>
   </aside><details className="space-controls"><summary>View controls</summary><div className="space-inspector"><div className="space-views"><button aria-pressed={mode==="space"} onClick={()=>setMode("space")}>Space</button>{n>1&&<><button aria-pressed={mode==="parallel"} onClick={()=>setMode("parallel")}>Parallel</button><button aria-pressed={mode==="matrix"} onClick={()=>setMode("matrix")}>Matrix</button></>}</div>
   <label className="space-select">Project to<select aria-label="Projection dimensions" value={out} onChange={e=>{setOut(+e.target.value as 2|3);setProjection(null);setTour(false);}}><option value="2">2D</option>{n>=3&&<option value="3">3D</option>}</select></label>
   {canSlice&&<div className="space-views"><button aria-pressed={technique==="projection"} onClick={()=>setTechnique("projection")}>Projection</button><button aria-pressed={technique==="slice"} onClick={()=>{setTechnique("slice");setAuto(false);setTour(false);setProjection(null);setIncluded([]);}}>Slice</button></div>}
   {n>1&&technique==="projection"&&<div className="space-rotation">
    <label className="space-select">Rotate plane<select aria-label="Rotation plane" value={plane} onChange={e=>setPlane(e.target.value)}>{pairs.map(([a,b])=><option key={`${a},${b}`} value={`${a},${b}`}>{axis(a).toUpperCase()}{axis(b).toUpperCase()}</option>)}</select></label>
    <input aria-label="Rotation angle" type="range" min="-180" max="180" step=".1" value={(rotations[plane]??0)*180/Math.PI} onChange={e=>{setAuto(false);interactive();setRotations(r=>({...r,[plane]:+e.target.value*Math.PI/180}));}}/>
    <div className="space-views">{mode==="matrix"&&<button onClick={()=>{const [a,b]=plane.split(",").map(Number);setOut(2);setProjection([Array.from({length:n},(_,i)=>+(i===a)),Array.from({length:n},(_,i)=>+(i===b))]);setMode("space");setTour(false);setAuto(false);}}>Open selected plane</button>}<button aria-pressed={auto} onClick={()=>setAuto(!auto)}>{auto?"Pause spin":"Auto-spin"}</button><button onClick={()=>{setRotations({});setAuto(false);setTour(false);setProjection(null);}}>Reset</button></div>
   </div>}
   {n>3&&<details className="space-axes" open={technique==="slice"}><summary>Hidden axes</summary>{Array.from({length:n-3},(_,i)=>i+3).map(i=><div key={i}><label>{axis(i)} <output>{slices[i].toFixed(2)}</output><input aria-label={`Slice ${axis(i)}`} type="range" min="-1.2" max="1.2" step=".02" value={slices[i]} disabled={technique!=="slice"} onChange={e=>{interactive();setSlices(s=>s.map((v,j)=>j===i?+e.target.value:v));}}/></label>{technique==="projection"&&<label className="space-include"><input type="checkbox" checked={included.includes(i)} onChange={()=>{setProjection(null);setIncluded(list=>list.includes(i)?list.filter(j=>j!==i):[...list,i]);}}/>Include in projection</label>}</div>)}</details>}
   {n>1&&technique==="projection"&&<div className="space-views"><button aria-pressed={tour} onClick={()=>{setAuto(false);setTour(!tour);}}>{tour?"Pause tour":"Grand Tour"}</button><button disabled={!tour} onClick={()=>setTour(false)}>Freeze view</button></div>}
   {mode==="parallel"&&<div className="space-brush"><label><input type="checkbox" checked={brushing} onChange={e=>setBrushing(e.target.checked)}/>Highlight range</label><label className="space-select">Axis<select aria-label="Brush axis" value={brushAxis} onChange={e=>setBrushAxis(+e.target.value)}>{Array.from({length:n},(_,i)=><option key={i} value={i}>{axis(i)}</option>)}</select></label><label>Min<input aria-label="Brush minimum" type="range" min="-2" max={brushMax} step=".02" value={brushMin} onChange={e=>setBrushMin(+e.target.value)}/></label><label>Max<input aria-label="Brush maximum" type="range" min={brushMin} max="2" step=".02" value={brushMax} onChange={e=>setBrushMax(+e.target.value)}/></label></div>}
   <button className="space-legacy" onClick={onWorkbench}>Existing equation tools ↗</button>
  </div></details>
  <div className="space-stage" key={n}>
   <div className="space-stage-heading"><span>{shape==="equation"?<EquationLabel expression={applied}/>:((choices[n]??choices[6]).find(([key])=>key===shape)?.[1]??applied)}</span><span>ℝ<sup>{n}</sup></span></div>
   <div className="space-readout" aria-label="Space coordinates"><span>ℝ{n} → ℝ{Math.min(n,out)}</span><span>{technique === "slice" ? "Axis section" : "Orthogonal projection"}</span><span>{data?.points.length ?? "—"} {shape === "cube" ? "vertices" : "samples"}</span></div>
   {n>1&&technique==="projection"&&<button className="space-motion" aria-pressed={auto} onClick={()=>{setTour(false);setAuto(!auto);}}>{auto?"Ⅱ Pause rotation":"▷ Rotate space"}</button>}
   {composition==="folio"&&<Passage data={data}/>}
   <div className="space-primary"><Viewport data={data} three={out===3&&n>=3} mode={mode} n={n} brush={brushing?{axis:brushAxis,min:brushMin,max:brushMax}:null} onPair={(a,b)=>{setOut(2);setProjection([Array.from({length:n},(_,i)=>+(i===a)),Array.from({length:n},(_,i)=>+(i===b))]);setMode("space");setTour(false);setAuto(false);}}/></div>
   {composition==="atlas"&&data&&n>1&&<div className="atlas-projections">{([[0,1],[0,Math.min(2,n-1)],[1,Math.min(2,n-1)]] as [number,number][]).filter(([a,b],i,all)=>a!==b&&all.findIndex(([c,d])=>c===a&&d===b)===i).map(([a,b])=><section className="atlas-cell" key={`${a},${b}`}><header><span>{axis(a)} × {axis(b)}</span><button aria-label={`Expand ${axis(a)} ${axis(b)} projection`} onClick={()=>{setRotations({});setOut(2);setProjection([Array.from({length:n},(_,i)=>+(i===a)),Array.from({length:n},(_,i)=>+(i===b))]);setMode("space");setAuto(false);setTour(false);}}>↗</button></header><Viewport data={{...data,projected:data.points.map(p=>[p[a],p[b]])}} three={false} mode="space" n={2} brush={null} onPair={()=>{}}/></section>)}</div>}
   <div className="space-caption">{!data?"Preparing geometry…":caption}{data&&data.points.length===0?" · EMPTY":""}</div>
   <div className="space-dock">   <form className="space-input" onSubmit={e=>{e.preventDefault();try{const detected=detectDimension(expression);if(detected>3)throw Error("General n-variable functions are not implemented yet. Use the nD shape presets.");const rhs=expression.replace(/^[yz]\s*=/,"");scalar(rhs,detected>=3?["x","y"]:["x"]);changeDimension(detected);setExpression(expression);setApplied(expression);setShape("equation");}catch(err){setError((err as Error).message);}}}><label htmlFor="space-expression">Equation</label><div><input id="space-expression" value={expression} onChange={e=>setExpression(e.target.value)} placeholder="z = sin(x) cos(y)" autoComplete="off" spellCheck={false}/><button aria-label="Visualize equation">Plot</button></div></form>
   {error&&<p className="space-error" role="alert">{error}</p>}
</div>
   <div className="space-facts"><span>{data?.points.length??0} {["cube","simplex","cross"].includes(shape)?"vertices":"samples"} · {data?.edges.length??0} edges</span><span>Unit {n}-ball volume {ballVolume(n).toPrecision(5)}</span><span>{ms.toFixed(1)} ms geometry · {coarse||auto||tour?"interactive":"full"} resolution</span></div>
   <details className="space-limits"><summary>Representation & limits</summary><p>Higher-dimensional objects are projected or sliced, never literally displayed. Slice presets use exact axis-aligned cross-sections of unit cubes and spheres/balls; rotation is disabled while slicing. Sphere and ball dots are sampled, not exact meshes. Surface resolution is bounded. Parallel range highlighting uses the controls in the rail. Geometry runs in a worker; rendering frame rate depends on your device.</p><p>The equation bar currently supports real scalar mappings, y=f(x), and z=f(x,y). General implicit equations, inequalities, n-variable functions and additional encodings are still tracked for implementation.</p></details>
  </div>
 </section>;
}
