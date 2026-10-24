import { useEffect, useMemo, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { coordinateFunction, dimensionDefaults, rotatePlane } from "./dimensions";
import "./fold.css";

const TAU = Math.PI * 2;
export function Fold({ onPlot }: { onPlot: () => void }) {
  const [dimension,setDimension]=useState(3);
  const [expressions,setExpressions]=useState(dimensionDefaults(3));
  const [draft,setDraft]=useState(expressions);
  const [error,setError]=useState("");
  const [angle,setAngle]=useState(225);
  const [rotation,setRotation]=useState(25);
  const [plane,setPlane]=useState(2);
  const [view,setView]=useState(-60);
  const [playing,setPlaying]=useState(false);
  const [spin,setSpin]=useState(false);
  const [preset,setPreset]=useState("Helix");
  useEffect(()=>{
    if(!playing && !spin)return;
    let frame=0, previous=0;
    const stop=()=>{if(document.hidden){setPlaying(false);setSpin(false);}};
    const tick=(time:number)=>{
      const dt=previous?Math.min(time-previous,80):0;previous=time;
      if(playing)setAngle(a=>(a+dt*.025)%360);
      if(spin)setRotation(a=>(a+dt*.015)%360);
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);document.addEventListener("visibilitychange",stop);
    return()=>{cancelAnimationFrame(frame);document.removeEventListener("visibilitychange",stop);};
  },[playing,spin]);
  const functions=useMemo(()=>expressions.map(coordinateFunction),[expressions]);
  const samples=useMemo(()=>Array.from({length:481},(_,i)=>functions.map(f=>f(i/480*TAU))),[functions]);
  const theta=angle*Math.PI/180;
  const current=functions.map(f=>f(theta));
  const size=useMemo(()=>Math.max(1,...samples.flat().filter(Number.isFinite).map(Math.abs)),[samples]);
  const project=(point:number[]):[number,number]|null=>{
    if(point.some(v=>!Number.isFinite(v)))return null;
    const normalized=point.map(v=>v/size);
    const p=dimension>1?rotatePlane(normalized,0,plane,rotation*Math.PI/180):normalized;
    const x=p[0],y=(p[1]??0),z=(p[2]??0), yaw=view*Math.PI/180;
    if(dimension===1)return [380+x*220,290];
    if(dimension===2)return [380+x*210,290-y*210];
    return [380+(x*Math.cos(yaw)-z*Math.sin(yaw))*205,290-y*175+(x*Math.sin(yaw)+z*Math.cos(yaw))*72];
  };
  const curve=(values:number[][])=>{
    let connected=false;
    return values.map(v=>{const p=project(v);if(!p){connected=false;return "";}const command=connected?"L":"M";connected=true;return `${command}${p[0].toFixed(2)},${p[1].toFixed(2)}`;}).join(" ");
  };
  const path=curve(samples), point=project(current);
  const chooseDimension=(n:number)=>{
    const next=Array.from({length:n},(_,i)=>expressions[i]??dimensionDefaults(n)[i]);
    setDimension(n);setExpressions(next);setDraft(next);setPlane(Math.max(1,n-1));setError("");setRotation(0);setPreset("Custom");
  };
  const choosePreset=(name:string)=>{
    const next=name==="Circle"?["cos(t)","sin(t)"]:name==="Trefoil"?["sin(t)+2sin(2t)","cos(t)-2cos(2t)","-sin(3t)"]:name==="4D orbit"?["cos(t)","sin(t)","cos(3t)","sin(3t)"]:dimensionDefaults(3);
    setDimension(next.length);setExpressions(next);setDraft(next);setPlane(next.length-1);setRotation(0);setError("");setPreset(name);
  };
  return <section className="fold dimensional-fold" aria-label="Dimension explorer">
    <div className="dimension-nav" aria-label="Dimensions">
      {[1,2,3,4,5].map(n=><button key={n} aria-pressed={dimension===n} onClick={()=>chooseDimension(n)}>{n}D</button>)}
      <label>nD <select aria-label="Number of dimensions" value={dimension>5?dimension:""} onChange={e=>chooseDimension(+e.target.value)}><option value="" disabled>6–12</option>{[6,7,8,9,10,11,12].map(n=><option key={n} value={n}>{n}D</option>)}</select></label>
      <span>ℝ<sup>{dimension}</sup>{dimension>3?" → ℝ³ → screen":dimension===3?" → screen":""}</span>
    </div>
    <div className="fold-copy">
      <div className="fold-title">{preset === "Custom" ? "Parametric curve" : preset}</div>
      <h2 className="dimension-equation">r<span>(t)</span></h2>
      <form className="coordinate-editor" onSubmit={e=>{e.preventDefault();try{draft.forEach(coordinateFunction);setExpressions([...draft]);setError("");setPreset("Custom");}catch(err){setError((err as Error).message);}}}>
        <div className="coordinate-fields">{draft.map((value,i)=><label key={i}><span>x<sub>{i+1}</sub></span><input aria-label={`Coordinate ${i+1}`} autoComplete="off" spellCheck={false} value={value} onChange={e=>setDraft(draft.map((s,j)=>j===i?e.target.value:s))}/></label>)}</div>
        <button className="coordinate-apply" type="submit">Apply coordinates ↗</button>
        {error&&<p role="alert" className="error">{error}</p>}
      </form>
      <div className="coordinate-values">{current.map((v,i)=><span key={i}>x<sub>{i+1}</sub> <output>{Number.isFinite(v)?v.toFixed(3):"undefined"}</output></span>)}</div>
      <details className="fold-reading"><summary>What am I seeing?</summary><p>A one-parameter curve in {dimension}-dimensional space, sampled over 0 ≤ t ≤ 2π. Coordinates share one scale.</p><p>{dimension>3?"The selected plane rotates in the full coordinate space. We keep its first three coordinates, then project them onto the screen. Hidden coordinates can become visible through rotation; this is not a direct view of higher-dimensional space.":"The first two coordinates form the plane. A third coordinate adds depth; the camera projects it onto this screen."}</p><p>Gaps indicate undefined samples. Finite sampling can miss discontinuities. This view is a curve, not a surface or a proof.</p></details>
      <button className="cartesian-link" onClick={onPlot}>Cartesian functions & calculus ↗</button>
    </div>
    <div className="fold-construction">
      {!samples.some(p=>p.every(Number.isFinite))&&<p role="status" className="dimension-empty">No real-valued points on 0 ≤ t ≤ 2π. Check the coordinate domains.</p>}
      <div className="orbit-presets">{["Circle","Helix","Trefoil","4D orbit"].map(name=><button key={name} aria-pressed={preset===name} onClick={()=>choosePreset(name)}>{name}</button>)}</div>
      <svg viewBox="0 0 760 600" role="img" aria-label={`Sampled ${dimension}-dimensional curve at t=${theta.toFixed(3)}, rotation ${rotation.toFixed(1)} degrees`}>
        <defs><linearGradient id="fold-line"><stop stopColor="#8be8ff"/><stop offset=".55" stopColor="#729eff"/><stop offset="1" stopColor="#e5e8ff"/></linearGradient><filter id="fold-glow"><feGaussianBlur stdDeviation="7"/></filter></defs>
        <g aria-hidden="true" className="dimension-stars">{Array.from({length:65},(_,i)=><circle key={i} cx={(i*137.508)%750+5} cy={(i*i*37.1)%580+10} r={i%7===0?1.2:.55} fill="#9cbbec" opacity={i%7===0?.5:.2}/>)}</g>
        <g className="fold-grid">{[-1,-.5,0,.5,1].map(v=><g key={v}><path d={`M110,${290+v*190} L650,${290+v*190}`}/>{dimension>1&&<path d={`M${380+v*220},70 L${380+v*220},510`}/>}</g>)}</g>
        <path d={path} className="fold-halo"/><path d={path} className="fold-curve"/><path d={curve(samples.slice(0,Math.floor(angle/360*480)+1))} className="fold-traced"/>
        {point&&<g><circle cx={point[0]} cy={point[1]} r="17" fill="#b4d9ff" opacity=".15"/><circle cx={point[0]} cy={point[1]} r="5" fill="white"/><text x={point[0]+17} y={point[1]-15} className="fold-point-label">r(t)</text></g>}
      </svg>
      <div className="fold-transport"><button aria-label={playing?"Pause traversal":"Play traversal"} onClick={()=>setPlaying(!playing)}>{playing?<Pause size={18}/>:<Play size={18}/>}</button><label className="fold-angle"><span>t <output>{(angle/180).toFixed(2)}π</output></span><input aria-label="Curve parameter" type="range" min="0" max="360" step=".5" value={angle} onChange={e=>{setPlaying(false);setAngle(+e.target.value);}}/></label><button aria-label="Reset view" onClick={()=>{setPlaying(false);setSpin(false);setAngle(225);setRotation(0);setView(-60);}}><RotateCcw size={16}/></button></div>
      {dimension>1&&<div className="dimension-rotation"><label>Rotate <select aria-label="Rotation plane" value={plane} onChange={e=>setPlane(+e.target.value)}>{Array.from({length:dimension-1},(_,i)=><option key={i} value={i+1}>x₁–x{i+2}</option>)}</select></label><input aria-label="Plane rotation" type="range" min="0" max="360" value={rotation} onChange={e=>{setSpin(false);setRotation(+e.target.value);}}/><button aria-pressed={spin} onClick={()=>setSpin(!spin)}>{spin?"Stop":"Auto"}</button></div>}
    </div>
    <div className="fold-bottom"><span className="fold-caption">0 ≤ t ≤ 2π</span>{dimension>=3&&<label className="fold-depth"><span>Camera</span><input aria-label="Camera angle" type="range" min="-180" max="180" value={view} onChange={e=>setView(+e.target.value)}/></label>}<span className="fold-number">{dimension>3?"Orthographic projection":dimension===3?"3D projection":`${dimension}D coordinates`}</span></div>
  </section>;
}
