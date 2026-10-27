import { useEffect, useMemo, useState, useRef } from 'react';
import { sampleFlight } from './sample-flight';
import { scalar } from './engine';
import { EquationLabel } from './EquationLabel';
import './design-previews.css';
const palettes=['Moonlight','Aurora','Ultraviolet','Solar dust'];
const atmospheres=['Quiet','Starfield'];
const names=['Curve','Radial surface','Slope','Accumulated area'];
export function DesignPreviews({onExit}:{onExit:()=>void}){
 const design=3;
 const [palette,setPalette]=useState(0),[atmosphere,setAtmosphere]=useState(1);
 const [followPointer,setFollowPointer]=useState(false);
 const [focus,setFocus]=useState(0),[draft,setDraft]=useState('a*sin(b*x)'),[expression,setExpression]=useState(draft),[a,setA]=useState(1.3),[b,setB]=useState(2.2),[x,setX]=useState(1.2),[error,setError]=useState(''),[playing,setPlaying]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches),[time,setTime]=useState(0);
 const [bounds,setBounds]=useState({min:-6,max:6}),[rangeMin,setRangeMin]=useState('-6'),[rangeMax,setRangeMax]=useState('6');
 const span=bounds.max-bounds.min;
 const screenX=(v:number)=>36+(v-bounds.min)/span*528;
 const tickStep=10**Math.floor(Math.log10(span/4));
 const niceStep=[1,2,5,10].map(v=>v*tickStep).find(v=>v>=span/4)??tickStep*10;
 const ticks=Array.from({length:8},(_,i)=>(Math.ceil(bounds.min/niceStep)+i)*niceStep).filter(v=>v<=bounds.max);
 const animationClock=useRef<number|null>(null);
 const compile=useMemo(()=>scalar(expression,['x','a','b']),[expression]);
 const f=(v:number)=>compile([v,a,b]);
 useEffect(()=>{animationClock.current=null;if(!playing)return;let id=0;const tick=(now:number)=>{const previous=animationClock.current;animationClock.current=now;if(previous!==null){const dt=Math.min((now-previous)/1000,.05);setTime(t=>t+dt);setX(v=>bounds.min+((v-bounds.min+span*dt/18)%span+span)%span);}id=requestAnimationFrame(tick);};id=requestAnimationFrame(tick);return()=>{cancelAnimationFrame(id);animationClock.current=null;};},[playing,bounds.min,bounds.max,span]);
 const sampled=useMemo(()=>sampleFlight(v=>compile([v,a,b]),bounds.min,bounds.max),[compile,a,b,bounds.min,bounds.max]);
 const graph=[sampled.values,sampled.values,sampled.derivative,sampled.integral];
 const yLimits=graph.map(values=>Math.max(1,...values.map(v=>Number.isFinite(v.y)?Math.min(Math.abs(v.y),1e100):0))*1.15);
 const path=(values:{x:number;y:number}[],height=100)=>{let pen=false;return values.map(v=>{if(!Number.isFinite(v.y)||Math.abs(v.y)>height){pen=false;return '';}const command=pen?'L':'M';pen=true;return `${command}${screenX(v.x)},${150-v.y/height*120}`;}).join(' ');};
 const surface=(radius:number)=>Array.from({length:81},(_,j)=>{const angle=j*Math.PI/40,xx=radius*Math.cos(angle),yy=radius*Math.sin(angle),z=f(radius);const yaw=time*.16-.6;return {x:300+(xx*Math.cos(yaw)-yy*Math.sin(yaw))*43,y:162+(xx*Math.sin(yaw)+yy*Math.cos(yaw))*17-z*34};});
 const surfacePath=(radius:number)=>{const p=surface(radius);if(!Number.isFinite(f(radius))||Math.abs(f(radius))>4)return '';return p.map((q,i)=>`${i?'L':'M'}${q.x},${q.y}`).join(' ');};
 const figure=(kind:number)=> <section key={kind} className={`dp-view dp-view-${kind} ${focus===kind?'is-focus':''}`}>
  <button className="dp-view-title" onClick={()=>setFocus(kind)} aria-pressed={focus===kind}>{names[kind]} <span>{kind===1?'z = f(r) · 0 ≤ r ≤ 4.75':kind===2?'numerical derivative':kind===3?`∫ from ${bounds.min} to x · sampled`:''}</span></button>
  <div className="dp-plot">
  <svg viewBox={kind===1?"65 38 470 250":"0 0 600 300"} preserveAspectRatio={kind===1?"xMidYMid meet":"none"} role="img" aria-label={`${names[kind]} of ${expression}`} onPointerMove={e=>{if(kind===1||!followPointer)return;setPlaying(false);const r=e.currentTarget.getBoundingClientRect();setX(Math.max(bounds.min,Math.min(bounds.max,bounds.min+((e.clientX-r.left)/r.width*600-36)/528*span)));}}>
   <defs><linearGradient id={`dp-light-${kind}`}><stop stopColor="var(--dp-cool)"/><stop offset=".55" stopColor="var(--dp-mid)"/><stop offset="1" stopColor="var(--dp-warm)"/></linearGradient></defs>
   {kind===1?<>{Array.from({length:19},(_,i)=><path key={i} d={surfacePath((i+1)*.25)} fill="none" stroke={`url(#dp-light-${kind})`} strokeOpacity={.22+i*.025} strokeWidth=".8"/>)}{Array.from({length:20},(_,j)=><path key={j} d={Array.from({length:40},(_,i)=>{const p=surface(i/8)[j*4];return Number.isFinite(p.y)&&Math.abs(f(i/8))<4?`${i?'L':'M'}${p.x},${p.y}`:'';}).join(' ')} fill="none" stroke="var(--dp-mid)" strokeOpacity=".18" strokeWidth=".6"/>)}{x>=0&&x<=4.75&&<path d={surfacePath(x)} fill="none" stroke="var(--dp-warm)" strokeWidth="1.6"/>}</>:<>
    <path d={`M28 150H572${bounds.min<=0&&bounds.max>=0?`M${screenX(0)} 30V270`:""}`} stroke="#a4b6da" strokeOpacity=".16" strokeWidth=".7"/>

    {span<=48&&<path d={path(graph[kind],yLimits[kind])} stroke={`url(#dp-light-${kind})`} fill="none" strokeWidth="7" opacity=".08"/>}
    <path d={path(graph[kind],yLimits[kind])} stroke={`url(#dp-light-${kind})`} fill="none" strokeWidth={span>48?.55:1.3} opacity={span>48?.7:1}/>
    <path d={`M${screenX(x)} 35V265`} stroke="#b8c6e0" strokeWidth=".7" strokeDasharray="2 5" opacity=".5"/>
    {kind===0&&Number.isFinite(f(x))&&Math.abs(f(x))<yLimits[0]&&<circle cx={screenX(x)} cy={150-f(x)/yLimits[0]*120} r="3.5" fill="#fff2df"/>}
    {kind===0&&span<=48&&Array.from({length:72},(_,i)=>{
     const q=bounds.min+((i/72+time*(.03+(i%7)*.006))%1)*span;
     const offset=Math.sin(i*12.71)*.11;
     const points=Array.from({length:7},(_,j)=>{const u=q-j*span*.003;return {x:u,y:u<bounds.min?NaN:f(u)+offset};});
     return <path key={i} d={path(points,yLimits[0])} fill="none" stroke={`url(#dp-light-${kind})`} strokeWidth={i%5===0?.9:.5} opacity={.18+(i%4)*.1} strokeLinecap="round"/>;
    })}
   </>}
  </svg>
  {kind!==1&&<div className="dp-ticks" aria-hidden="true"><small className="dp-y-scale">±{yLimits[kind].toPrecision(3)}</small>{ticks.map(v=><span key={v} style={{left:`${screenX(v)/6}%`}}>{Number(v.toPrecision(5)).toLocaleString('en',{maximumSignificantDigits:5})}</span>)}</div>}
  </div>
 </section>;
 return <div className={`design-preview dp-design-${design} dp-focus-${focus} dp-palette-${palette} dp-atmosphere-${atmosphere}`}>
  <header className="dp-nav"><button type="button" className="dp-brand" aria-label="One More Dimension home" onClick={onExit}><img src="/one-more-dimension-mark.svg" width="28" height="28" alt="" aria-hidden="true"/><span>One More Dimension</span></button><span className="dp-active">Functions</span><a href="?workspace=Derivatives">Derivatives</a><a href="?workspace=Integrals">Integrals</a><details className="dp-appearance" onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus();}}}><summary>Appearance</summary>  <div className="dp-theme-bar"><div role="group" aria-label="Colour scheme"><span>Palette</span>{palettes.map((name,i)=><button key={name} aria-pressed={palette===i} onClick={()=>setPalette(i)}><i className={`dp-swatch dp-swatch-${i}`}/>{name}</button>)}</div><div role="group" aria-label="Space atmosphere"><span>Space</span>{atmospheres.map((name,i)=><button key={name} aria-pressed={atmosphere===i} onClick={()=>setAtmosphere(i)}>{name}</button>)}</div></div></details><button onClick={onExit} className="dp-tools">All tools ↗</button></header>

  <main className="dp-universe">
   <div className="dp-stars" aria-hidden="true">{Array.from({length:180},(_,i)=><i key={i} style={{left:`${(i*37.73)%100}%`,top:`${(i*61.17)%100}%`,opacity:.15+(i%5)*.1,width:i%17===0?2:1,height:i%17===0?2:1}}/>)}</div>
   <div className="dp-equation"><EquationLabel expression={`y = ${expression}`}/></div>
   <form className="dp-range" onSubmit={e=>{e.preventDefault();const min=Number(rangeMin),max=Number(rangeMax);if(!Number.isFinite(min)||!Number.isFinite(max)||max<=min||max-min<1e-8||Math.max(Math.abs(min),Math.abs(max))>1e12){setError('Use increasing finite bounds between −10¹² and 10¹², at least 10⁻⁸ apart.');return;}setPlaying(false);setBounds({min,max});setX((min+max)/2);setError('');}}><label>x min<input aria-label="Plot minimum x" value={rangeMin} onChange={e=>setRangeMin(e.target.value)}/></label><label>x max<input aria-label="Plot maximum x" value={rangeMax} onChange={e=>setRangeMax(e.target.value)}/></label><button>Set range</button><div className="dp-interaction-controls"><button type="button" className="dp-follow-toggle" aria-pressed={followPointer} onClick={()=>setFollowPointer(!followPointer)}>Follow pointer: {followPointer?"On":"Off"}</button><div className="dp-playback"><button type="button" aria-label={playing?"Pause animation":"Play animation"} onClick={()=>setPlaying(value=>!value)}>{playing?"Ⅱ Pause":"▷ Play"}</button></div></div><span className="dp-sample-note">{sampled.count.toLocaleString()} samples{sampled.capped?" · limit reached; zoom in":" · sampled, not certified"}</span></form>

   <div className="dp-views">{[0,1,2,3].map(figure)}</div>

  </main>
  <footer className="dp-dock"><form onSubmit={e=>{e.preventDefault();try{scalar(draft,['x','a','b']);setExpression(draft);setError('');}catch(err){setError((err as Error).message);}}}><label><span>y =</span><input aria-label="Preview equation" value={draft} onChange={e=>setDraft(e.target.value)} maxLength={240} spellCheck={false} aria-invalid={!!error}/></label><div className="dp-form-bottom"><span>{draft!==expression?'Unapplied changes':`x = ${x.toFixed(2)} · f(x) = ${Number.isFinite(f(x))?f(x).toFixed(3):'undefined'}`}</span><button>Plot</button></div>{error&&<p role="alert">{error}</p>}</form>
  <div className="dp-inspect"><label>Inspect x<input type="range" min={bounds.min} max={bounds.max} step={span/1200} value={x} onChange={e=>{setPlaying(false);setX(+e.target.value);}}/></label></div>
  <div className="dp-parameters">{[{name:'a',value:a,set:setA,min:.2,max:2.4},{name:'b',value:b,set:setB,min:.5,max:6}].map(p=><label key={p.name}><span>{p.name}</span><input aria-label={`Parameter ${p.name}`} type="range" min={p.min} max={p.max} step=".01" value={p.value} onChange={e=>p.set(+e.target.value)}/><output>{p.value.toFixed(2)}</output></label>)}</div></footer>
 </div>;
}
