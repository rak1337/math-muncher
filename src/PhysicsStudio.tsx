import { PlaybackButton } from "./interface/DeckControls";
import { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { PhysicsLab as Lessons } from "./Explore";
import { simulate, type System } from "./dynamics";
import "./physics-studio.css";

const models = {
 spring:{name:"Oscillator",equation:"ẍ + γẋ + 4x = F cos(ωt)",coordinate:"x",unit:"m",initial:"Displacement · m",scope:"Unit mass (1 kg), stiffness 4 N/m. Linear damping and sinusoidal force. Energy is mechanical energy; forcing adds work and damping removes it."},
 pendulum:{name:"Pendulum",equation:"θ̈ + γθ̇ + g sin θ = τ cos(ωt)",coordinate:"θ",unit:"rad",initial:"Release angle · rad",scope:"Unit mass (1 kg), length 1 m, g = 9.81 m/s². Full nonlinear sine restoring force; no small-angle approximation. Drive is torque per unit moment of inertia."},
 orbit:{name:"Orbit",equation:"r̈ = −μr / |r|³",coordinate:"x",unit:"DU",initial:"Tangential speed · DU/TU",scope:"Newtonian test particle around a fixed point mass. Normalized distance/time units with μ = 1 DU³/TU² and initial radius 1 DU. Specific orbital energy in DU²/TU². No relativity, collisions, or multiple bodies."}
};
export function PhysicsStudio({active=true}:{active?:boolean}){
 const [system,setSystem]=useState<System>("orbit"),[legacy,setLegacy]=useState(false);
 const [damping,setDamping]=useState(0),[drive,setDrive]=useState(0),[frequency,setFrequency]=useState(1),[initial,setInitial]=useState(1);
 const [time,setTime]=useState(0),[playing,setPlaying]=useState(false);
 const result=useMemo(()=>simulate(system,{damping,drive,frequency,initial}),[system,damping,drive,frequency,initial]);
 const samples=result.samples,end=samples.at(-1)!.t;
 useEffect(()=>{setTime(0);setPlaying(false);},[result,legacy,active]);
 useEffect(()=>{
  if(!playing||!active||legacy)return;
  let frame=0,last=0;
  const hidden=()=>{if(document.hidden)setPlaying(false);};
  const tick=(now:number)=>{if(last)setTime(t=>{const next=t+Math.min((now-last)/1000,.08);if(next>=end){setPlaying(false);return end;}return next;});last=now;frame=requestAnimationFrame(tick);};
  frame=requestAnimationFrame(tick);document.addEventListener("visibilitychange",hidden);
  return()=>{cancelAnimationFrame(frame);document.removeEventListener("visibilitychange",hidden);};
 },[playing,active,legacy,end]);
 const index=Math.min(samples.length-1,Math.round(time*60)),s=samples[index], model=models[system];
 const choose=(next:System)=>{setLegacy(false);setSystem(next);setInitial(1);setDamping(0);setDrive(0);setTime(0);setPlaying(false);};
 const change=(setter:(n:number)=>void)=>(e:React.ChangeEvent<HTMLInputElement>)=>setter(+e.target.value);
 const control=(label:string,value:number,min:number,max:number,step:number,setter:(n:number)=>void)=><label className="ps-control"><span>{label}<output>{value.toFixed(2)}</output></span><input type="range" aria-label={label} value={value} min={min} max={max} step={step} onChange={change(setter)}/></label>;
 const spatial=(state:number[])=>system==="orbit"?[state[0],state[1]]:system==="pendulum"?[Math.sin(state[0]),-Math.cos(state[0])]:[state[0],0];
 const extent=Math.max(1.5,...samples.flatMap(p=>spatial(p.state).map(Math.abs)))*1.15;
 const xy=(state:number[])=>{const [x,y]=spatial(state);return [350+x/extent*230,270-y/extent*230];};
 const pos=xy(s.state);
 const trail=samples.slice(0,index+1).map((p,i)=>`${i?"L":"M"}${xy(p.state)}`).join(" ");
 const all=samples.map((p,i)=>`${i?"L":"M"}${xy(p.state)}`).join(" ");
 const phaseMax=Math.max(1,...samples.flatMap(p=>[Math.abs(p.state[0]),Math.abs(p.state[system==="orbit"?2:1])]));
 const phase=samples.map((p,i)=>`${i?"L":"M"}${160+p.state[0]/phaseMax*120},${95-p.state[system==="orbit"?2:1]/phaseMax*65}`).join(" ");
 return <div className="physics-studio">
  <div className="ps-tabs">{(Object.keys(models) as System[]).map(key=><button aria-pressed={!legacy&&system===key} key={key} onClick={()=>choose(key)}>{models[key].name}</button>)}<button aria-pressed={legacy} onClick={()=>{setLegacy(true);setPlaying(false);}}>Analytic lessons</button></div>
  {legacy?<Lessons active={active}/>:<>
  <div className="ps-workspace">
   <aside className="ps-editor"><h2>{model.name}</h2><div className="ps-equation">{model.equation}</div>
    {control(model.initial,initial,.2,2.8,.05,setInitial)}
    {system!=="orbit"&&<>{control("Damping γ · s⁻¹",damping,0,2,.05,setDamping)}{control(system==="spring"?"Drive force · N":"Drive acceleration · rad/s²",drive,0,3,.05,setDrive)}{control("Drive frequency · rad/s",frequency,.1,3,.05,setFrequency)}</>}
    <div className="ps-readings"><div><span>Time · {system==="orbit"?"TU":"s"}</span><output>{s.t.toFixed(2)}</output></div><div><span>{system==="orbit"?"Specific energy":"Energy · J"}</span><output>{s.energy.toFixed(4)}</output></div><div><span>{model.coordinate} · {model.unit}</span><output>{s.state[0].toFixed(3)}</output></div><div><span>ΔE</span><output>{(s.energy-samples[0].energy).toExponential(2)}</output></div></div>
    <details><summary>Model & numerical limits</summary><p>{model.scope}</p><p>Fixed-step RK4, Δt = 1/240, 20 time units. Playback samples at 60 Hz. Close approaches below 0.12 DU stop orbital integration. Energy drift is a diagnostic, not an error bound.</p></details>
   </aside>
   <section className="ps-stage">
    <svg viewBox="0 0 700 540" role="img" aria-label={`${model.name} motion at ${s.t.toFixed(2)} time units`}>
     <defs><radialGradient id="ps-sun"><stop stopColor="var(--dp-warm, #fff5d5)"/><stop offset=".25" stopColor="var(--dp-warm, #edbe7d)"/><stop offset="1" stopColor="var(--dp-warm, #edbe7d)" stopOpacity="0"/></radialGradient><filter id="ps-halo"><feGaussianBlur stdDeviation="5"/></filter></defs>
     <g className="ps-grid">{[-2,-1,0,1,2].map(n=><g key={n}><path d={`M80,${270+n*90}H620 M${350+n*90},60V480`}/></g>)}</g>
     {system==="orbit"&&<><circle cx="350" cy="270" r="36" fill="url(#ps-sun)"/><circle cx="350" cy="270" r="6" fill="var(--text, #fff2ce)"/></>}
     {system==="pendulum"&&<><line x1="350" y1="270" x2={pos[0]} y2={pos[1]} stroke="var(--dp-cool, #8daccf)" strokeWidth="2"/><circle cx="350" cy="270" r="5" fill="var(--text, #e5efff)"/></>}
     {system==="spring"&&<path d={`M80,270 L100,270 ${Array.from({length:24},(_,i)=>`L${100+(pos[0]-110)*i/23},${270+(i%2?14:-14)}`).join(" ")} L${pos}`} fill="none" stroke="var(--dp-cool, #9bb8e2)" strokeWidth="2"/>}
     <path d={all} fill="none" stroke="var(--muted, #496080)" strokeWidth="1" strokeDasharray="3 6"/><path d={trail} fill="none" stroke="var(--dp-cool, #82c8ff)" strokeWidth="7" filter="url(#ps-halo)" opacity=".5"/><path d={trail} fill="none" stroke="var(--dp-cool, #a1d8ff)" strokeWidth="2"/>
     <circle cx={pos[0]} cy={pos[1]} r="15" fill="var(--dp-cool, #97cfff)" opacity=".12"/><circle cx={pos[0]} cy={pos[1]} r="6" fill="var(--text, #d9edff)"/>
     <path d="M80,490H180 M80,486V494 M180,486V494" stroke="var(--muted, #829abd)"/><text x="80" y="510" fill="var(--muted, #8096b5)" fontSize="12">{(extent*100/230).toFixed(2)} {model.unit==="rad"?"m":model.unit}</text>
    </svg>
    <div className="ps-playback"><PlaybackButton subject="simulation" playing={playing} onToggle={()=>{if(time>=end)setTime(0);setPlaying(!playing);}}/><input aria-label="Simulation time" type="range" min="0" max={end} step={1/60} value={time} onChange={e=>{setPlaying(false);setTime(+e.target.value);}}/><button aria-label="Reset simulation" onClick={()=>{setPlaying(false);setTime(0);}}><RotateCcw size={17}/></button></div>
    {result.stopped&&<p role="status" className="ps-warning">Trajectory stopped at the close-approach or numerical safety boundary.</p>}
   </section>
  </div>
  <div className="ps-analysis"><section><h3>Phase portrait <span>{model.coordinate} → {system==="orbit"?"vₓ":system==="pendulum"?"θ̇":"v"}</span></h3><svg viewBox="0 0 320 190" role="img" aria-label="Phase trajectory: coordinate horizontally, velocity vertically"><path d="M20,95H300 M160,20V170" className="ps-grid"/><path d={phase} fill="none" stroke="var(--dp-mid, #aaa6f5)" strokeWidth="1.4"/><circle cx={160+s.state[0]/phaseMax*120} cy={95-s.state[system==="orbit"?2:1]/phaseMax*65} r="4" fill="var(--text, #fff)"/></svg></section><section><h3>Energy history <span>{system==="orbit"?"DU²/TU²":"J"}</span></h3><Energy samples={samples} index={index}/></section></div>
  </>}
 </div>;
}
function Energy({samples,index}:{samples:{t:number;energy:number}[];index:number}){
 const min=Math.min(...samples.map(s=>s.energy)),max=Math.max(...samples.map(s=>s.energy)),pad=Math.max((max-min)*.1,.01);
 const y=(e:number)=>155-(e-min+pad)/(max-min+2*pad)*125;
 return <svg viewBox="0 0 600 190" role="img" aria-label={`Energy from ${min.toFixed(4)} to ${max.toFixed(4)}`}><path d="M55,25V160H580" className="ps-grid"/><text x="5" y="35" fill="var(--muted, #879dbd)" fontSize="11">{max.toFixed(3)}</text><text x="5" y="158" fill="var(--muted, #879dbd)" fontSize="11">{min.toFixed(3)}</text><path d={samples.map((s,i)=>`${i?"L":"M"}${55+i/(samples.length-1)*525},${y(s.energy)}`).join(" ")} fill="none" stroke="var(--dp-cool, #9acbe8)" strokeWidth="1.5"/><circle cx={55+index/(samples.length-1)*525} cy={y(samples[index].energy)} r="4" fill="var(--text, white)"/></svg>;
}
