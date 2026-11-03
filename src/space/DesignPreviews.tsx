import { useEffect, useMemo, useState, useRef } from 'react';
import { plotTicks, tickLabel } from '../plot-ticks';
import { compileFormula } from '../math';
import { CalculusViews } from '../interface/CalculusViews';
import { sampleFlight } from './sample-flight';
import { scalar } from './engine';
import { EquationLabel } from './EquationLabel';
import './design-previews.css';
import { DeckNavigation, DeckToolList, PlaybackButton, useDeckAppearance, type DeckWorkspace } from '../interface/DeckControls';
const names=['Curve','Radial surface','Slope','Accumulated area'];
export type FunctionStudy = { expression: string; params: Record<string, number> };
export type FunctionStudyProps = { active?: "Functions" | "Derivatives" | "Integrals"; study: FunctionStudy; onStudyChange: (study: FunctionStudy) => void; onNavigate: (name: DeckWorkspace) => void };
export function DesignPreviews({onExit,onDimensions,study,onStudyChange,onNavigate,active="Functions"}:FunctionStudyProps & {onExit:()=>void;onDimensions:()=>void}){
 const design=3;
 const [lower,setLower]=useState(-2),[upper,setUpper]=useState(2),[rectangles,setRectangles]=useState(24),[delta,setDelta]=useState(1);

 const [toolsOpen,setToolsOpen]=useState(false);
 const appearance=useDeckAppearance();
 const {palette,atmosphere}=appearance;
 const [followPointer,setFollowPointer]=useState(false);
 const [focus,setFocus]=useState(0),[draft,setDraft]=useState(study.expression),[x,setX]=useState(1.2),[error,setError]=useState(''),[playing,setPlaying]=useState(()=>active==='Functions'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches),[time,setTime]=useState(0);
 const [bounds,setBounds]=useState({min:-6,max:6}),[rangeMin,setRangeMin]=useState('-6'),[rangeMax,setRangeMax]=useState('6');
 const {expression,params}=study;
 const formula=useMemo(()=>compileFormula(expression),[expression]);
 const parameterNames=formula.parameters;
 const effectiveParams=useMemo(()=>Object.fromEntries(parameterNames.map(name=>[name,params[name]??1])),[formula,params]);
 const values=parameterNames.map(name=>effectiveParams[name]);
 const span=bounds.max-bounds.min;
 const screenX=(v:number)=>36+(v-bounds.min)/span*528;
 const ticks=plotTicks(bounds.min,bounds.max,4);
 const animationClock=useRef<number|null>(null);
 const compile=useMemo(()=>scalar(formula.expression,['x',...parameterNames]),[formula,parameterNames.join(',')]);
 const f=(v:number)=>compile([v,...values]);
 const previousMode=useRef(active);
 useEffect(()=>{if(previousMode.current!==active)setPlaying(false);previousMode.current=active;},[active]);
 const slope=formula.slope(x,effectiveParams);
 const secant=(f(x+delta)-f(x))/delta;

 useEffect(()=>{animationClock.current=null;if(!playing)return;let id=0;const tick=(now:number)=>{const previous=animationClock.current;animationClock.current=now;if(previous!==null){const dt=Math.min((now-previous)/1000,.05);setTime(t=>t+dt);setX(v=>bounds.min+((v-bounds.min+span*dt/18)%span+span)%span);}id=requestAnimationFrame(tick);};id=requestAnimationFrame(tick);return()=>{cancelAnimationFrame(id);animationClock.current=null;};},[playing,bounds.min,bounds.max,span]);
 const sampled=useMemo(()=>sampleFlight(v=>compile([v,...values]),bounds.min,bounds.max),[compile,params,bounds.min,bounds.max]);
 const graph=useMemo(()=>[sampled.values,sampled.values,sampled.derivative,sampled.integral],[sampled]);
 const yLimits=useMemo(()=>graph.map(values=>values.reduce((limit,v)=>Number.isFinite(v.y)?Math.max(limit,Math.min(Math.abs(v.y),1e100)):limit,1)*1.15),[graph]);
 const path=(values:{x:number;y:number}[],height=100)=>{let pen=false;return values.map(v=>{if(!Number.isFinite(v.y)||Math.abs(v.y)>height){pen=false;return '';}const command=pen?'L':'M';pen=true;return `${command}${screenX(v.x)},${150-v.y/height*120}`;}).join(' ');};
 const curvePaths=useMemo(()=>graph.map((values,i)=>path(values,yLimits[i])),[graph,yLimits,bounds.min,bounds.max]);
 const radialHeights=useMemo(()=>Array.from({length:40},(_,i)=>compile([i/8,...values])),[compile,params]);
 const yaw=time*.16-.6,cosYaw=Math.cos(yaw),sinYaw=Math.sin(yaw);
 const projectSurface=(radius:number,angle:number,z:number)=>{
  const xx=radius*Math.cos(angle),yy=radius*Math.sin(angle);
  return {x:300+(xx*cosYaw-yy*sinYaw)*43,y:162+(xx*sinYaw+yy*cosYaw)*17-z*34};
 };
 const surfacePath=(radius:number)=>{const z=f(radius);if(!Number.isFinite(z)||Math.abs(z)>4)return '';return Array.from({length:81},(_,j)=>{const q=projectSurface(radius,j*Math.PI/40,z);return `${j?'L':'M'}${q.x},${q.y}`;}).join(' ');};
 const spokePath=(angle:number)=>{let pen=false;return radialHeights.map((z,i)=>{if(!Number.isFinite(z)||Math.abs(z)>=4){pen=false;return '';}const p=projectSurface(i/8,angle,z),command=pen?'L':'M';pen=true;return `${command}${p.x},${p.y}`;}).join(' ');};
 const figure=(kind:number)=> <section key={kind} className={`dp-view dp-view-${kind} ${focus===kind?'is-focus':''}`}>
  <button className="dp-view-title" onClick={()=>setFocus(kind)} aria-pressed={focus===kind}>{kind===0&&active==='Derivatives'?'Tangent & secant':names[kind]} <span>{kind===1?'z = f(r) · 0 ≤ r ≤ 4.75':kind===2?'numerical derivative':kind===3?`∫ from ${bounds.min} to x · sampled`:''}</span></button>
  <div className="dp-plot">
  {kind===0&&active==='Derivatives'&&<div className="dp-tangent-key"><span>Tangent</span><span>Secant</span></div>}
  <svg viewBox={kind===1?"65 38 470 250":"0 0 600 300"} preserveAspectRatio={kind===1?"xMidYMid meet":"none"} role="img" aria-label={`${names[kind]} of ${expression}`} onPointerMove={e=>{if(kind===1||!followPointer)return;setPlaying(false);const r=e.currentTarget.getBoundingClientRect();setX(Math.max(bounds.min,Math.min(bounds.max,bounds.min+((e.clientX-r.left)/r.width*600-36)/528*span)));}}>
   <defs><linearGradient id={`dp-light-${kind}`}><stop stopColor="var(--dp-cool)"/><stop offset=".55" stopColor="var(--dp-mid)"/><stop offset="1" stopColor="var(--dp-warm)"/></linearGradient></defs>
   {kind===1?<>{Array.from({length:19},(_,i)=><path key={i} d={surfacePath((i+1)*.25)} fill="none" stroke={`url(#dp-light-${kind})`} strokeOpacity={.22+i*.025} strokeWidth=".8"/>)}{Array.from({length:20},(_,j)=><path key={j} d={spokePath(j*Math.PI/10)} fill="none" stroke="var(--dp-mid)" strokeOpacity=".18" strokeWidth=".6"/>)}{x>=0&&x<=4.75&&<path d={surfacePath(x)} fill="none" stroke="var(--dp-warm)" strokeWidth="1.6"/>}</>:<>
    <path d={`M28 150H572${bounds.min<=0&&bounds.max>=0?`M${screenX(0)} 30V270`:""}`} stroke="#a4b6da" strokeOpacity=".16" strokeWidth=".7"/>

    {span<=48&&<path d={curvePaths[kind]} stroke={`url(#dp-light-${kind})`} fill="none" strokeWidth="7" opacity=".08"/>}
    <path d={curvePaths[kind]} stroke={`url(#dp-light-${kind})`} fill="none" strokeWidth={span>48?.55:1.3} opacity={span>48?.7:1}/>
    {kind===0&&active==='Derivatives'&&[slope,secant].map((m,i)=>{
     const value=f(x);
     if(!Number.isFinite(m)||!Number.isFinite(value)||Math.abs(value)>yLimits[0])return null;
     // Bound the segment in plot coordinates: steep slopes must not sweep across the whole panel.
     const half=58/Math.hypot(528/span,m*120/yLimits[0]);
     const left=Math.max(bounds.min,x-half),right=Math.min(bounds.max,x+half);
     return <line key={i} x1={screenX(left)} x2={screenX(right)} y1={150-(value+m*(left-x))/yLimits[0]*120} y2={150-(value+m*(right-x))/yLimits[0]*120} stroke={i?'var(--dp-mid)':'var(--dp-warm)'} strokeDasharray={i?'3 4':undefined} strokeOpacity={i?.55:1} strokeWidth={i?.8:1.4}/>;
    })}
    {kind===0&&active==='Integrals'&&Array.from({length:rectangles},(_,i)=>{const dx=(upper-lower)/rectangles,left=lower+i*dx,h=f(left+dx/2);if(!Number.isFinite(h))return null;const y=150-h/yLimits[0]*120;return <rect key={i} x={screenX(Math.min(left,left+dx))} y={Math.max(0,Math.min(150,y))} width={Math.abs(dx/span*528)} height={Math.min(300,Math.abs(y-150))} fill="var(--dp-mid)" fillOpacity=".14" stroke="var(--dp-mid)" strokeOpacity=".3" strokeWidth=".4"/>;})}
    <path d={`M${screenX(x)} 35V265`} stroke="#b8c6e0" strokeWidth=".6" strokeDasharray="2 5" opacity=".22"/>
    {kind===2&&active==='Derivatives'&&Number.isFinite(slope)&&Math.abs(slope)<yLimits[2]&&<circle cx={screenX(x)} cy={150-slope/yLimits[2]*120} r="3" fill="var(--dp-warm)"/>}
    {kind===0&&Number.isFinite(f(x))&&Math.abs(f(x))<yLimits[0]&&<circle cx={screenX(x)} cy={150-f(x)/yLimits[0]*120} r="3.5" fill="#fff2df"/>}
    {kind===0&&active==='Functions'&&span<=48&&Array.from({length:72},(_,i)=>{
     const q=bounds.min+((i/72+time*(.03+(i%7)*.006))%1)*span;
     const offset=Math.sin(i*12.71)*.11;
     const points=Array.from({length:7},(_,j)=>{const u=q-j*span*.003;return {x:u,y:u<bounds.min?NaN:f(u)+offset};});
     return <path key={i} d={path(points,yLimits[0])} fill="none" stroke={`url(#dp-light-${kind})`} strokeWidth={i%5===0?.9:.5} opacity={.18+(i%4)*.1} strokeLinecap="round"/>;
    })}
   </>}
  </svg>
  {kind!==1&&<div className="dp-ticks" aria-hidden="true"><small className="dp-y-scale">±{yLimits[kind].toPrecision(3)}</small>{ticks.map(v=><span key={v} style={{left:`${screenX(v)/6}%`}}>{tickLabel(v)}</span>)}</div>}
  </div>
 </section>;
 return <div className={`design-preview dp-design-${design} dp-focus-${focus} dp-palette-${palette} dp-atmosphere-${atmosphere}`}>
  <a className="skip-link" href="#workspace-content">Skip to workspace</a>
  <DeckNavigation toolsOpen={toolsOpen} active={active} onNavigate={onNavigate} onExit={()=>setToolsOpen(value=>!value)} onHome={()=>setToolsOpen(false)} appearance={appearance} />
  {toolsOpen && <DeckToolList onNavigate={onNavigate} onDimensions={onDimensions} onWorkbench={onExit} />}

  <main id="workspace-content" tabIndex={-1} className="dp-universe">
   <div className="dp-stars" aria-hidden="true">{Array.from({length:180},(_,i)=><i key={i} style={{left:`${(i*37.73)%100}%`,top:`${(i*61.17)%100}%`,opacity:.15+(i%5)*.1,width:i%17===0?2:1,height:i%17===0?2:1}}/>)}</div>
   <div className="dp-equation"><EquationLabel expression={`y = ${expression}`}/></div>
   <form className="dp-range" onSubmit={e=>{e.preventDefault();const min=Number(rangeMin),max=Number(rangeMax);if(!Number.isFinite(min)||!Number.isFinite(max)||max<=min||max-min<1e-8||Math.max(Math.abs(min),Math.abs(max))>1e12){setError('Use increasing finite bounds between −10¹² and 10¹², at least 10⁻⁸ apart.');return;}setPlaying(false);setBounds({min,max});setX((min+max)/2);setError('');}}><label>x min<input aria-label="Plot minimum x" value={rangeMin} onChange={e=>setRangeMin(e.target.value)}/></label><label>x max<input aria-label="Plot maximum x" value={rangeMax} onChange={e=>setRangeMax(e.target.value)}/></label><button>Set range</button><div className="dp-interaction-controls"><button type="button" className="dp-follow-toggle" aria-pressed={followPointer} onClick={()=>setFollowPointer(!followPointer)}>Follow pointer: {followPointer?"On":"Off"}</button><PlaybackButton subject="curve inspection" playing={playing} onToggle={()=>setPlaying(value=>!value)} /></div><span className="dp-sample-note">{sampled.count.toLocaleString()} samples{sampled.capped?" · limit reached; zoom in":" · sampled, not certified"}</span></form>

   <div className="dp-views">{[0,1,2,3].map(figure)}</div>

  </main>
  <footer className="dp-dock"><form onSubmit={e=>{e.preventDefault();try{const parsed=compileFormula(draft);scalar(parsed.expression,['x',...parsed.parameters]);onStudyChange({...study,expression:parsed.expression,params:{...params,...Object.fromEntries(parsed.parameters.map(name=>[name,params[name]??1]))}});setDraft(parsed.expression);setError('');}catch(err){setError((err as Error).message);}}}><label><span>y =</span><input aria-label="Preview equation" value={draft} onChange={e=>setDraft(e.target.value)} maxLength={240} spellCheck={false} aria-invalid={!!error}/></label><div className="dp-form-bottom"><span>{draft!==expression?'Unapplied changes':`x = ${x.toFixed(2)} · f(x) = ${Number.isFinite(f(x))?f(x).toFixed(3):'undefined'}${active==='Derivatives'?` · f′(x) ≈ ${Number.isFinite(slope)?slope.toPrecision(4):'undefined'}`:''}`}</span><button>Plot</button></div>{error&&<p role="alert">{error}</p>}</form>
  <div className="dp-inspect"><label>Inspect x<input type="range" min={bounds.min} max={bounds.max} step={span/1200} value={x} onChange={e=>{setPlaying(false);setX(+e.target.value);}}/></label></div>
  {parameterNames.length>0&&<div className="dp-parameters">{parameterNames.map(name=><label key={name}><span>{name}</span><input aria-label={`Parameter ${name}`} type="range" min={Math.min(-10,effectiveParams[name])} max={Math.max(10,effectiveParams[name])} step=".01" value={effectiveParams[name]} onChange={e=>onStudyChange({...study,params:{...params,[name]:+e.target.value}})}/><output>{effectiveParams[name].toFixed(2)}</output></label>)}</div>}</footer>
 {active!=='Functions'&&<section className="dp-calculus-tools" aria-label={`${active} controls`}>
  {active==='Integrals'&&<div className="dp-integral-bounds"><label>Lower bound<input aria-label="Lower integration bound" type="number" value={lower} min={bounds.min} max={bounds.max} onChange={e=>{if(e.target.value!==''&&Number.isFinite(e.target.valueAsNumber)){setPlaying(false);setLower(Math.max(bounds.min,Math.min(bounds.max,e.target.valueAsNumber)));}}}/></label><label>Upper bound<input aria-label="Upper integration bound" type="number" value={upper} min={bounds.min} max={bounds.max} onChange={e=>{if(e.target.value!==''&&Number.isFinite(e.target.valueAsNumber)){setPlaying(false);setUpper(Math.max(bounds.min,Math.min(bounds.max,e.target.valueAsNumber)));}}}/></label><label>Rectangles<input aria-label="Midpoint rectangle count" type="range" min="4" max="100" value={rectangles} onChange={e=>setRectangles(+e.target.value)}/></label></div>}
  <CalculusViews mode={active} formula={formula} params={effectiveParams} point={x} viewMin={bounds.min} viewMax={bounds.max} lower={lower} upper={upper} rectangles={rectangles} onRectangles={setRectangles} onDelta={setDelta}/>
 </section>}
 </div>;
}
