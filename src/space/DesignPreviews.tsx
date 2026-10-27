import { useEffect, useMemo, useState } from 'react';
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
 const compile=useMemo(()=>scalar(expression,['x','a','b']),[expression]);
 const f=(v:number)=>compile([v,a,b]);
 useEffect(()=>{if(!playing)return;let id=0,last=0;const tick=(now:number)=>{if(now-last>33){setTime(t=>t+.033);setX(v=>v>=6?-6:v+.018);last=now;}id=requestAnimationFrame(tick);};id=requestAnimationFrame(tick);return()=>cancelAnimationFrame(id);},[playing]);
 const graph=useMemo(()=>{
  const values=Array.from({length:321},(_,i)=>{const q=-6+i*12/320;return {x:q,y:compile([q,a,b])};});
  let sum=0;const integral=values.map((v,i)=>{if(i){const previous=values[i-1];sum=Number.isFinite(sum)&&Number.isFinite(v.y)&&Number.isFinite(previous.y)?sum+(v.y+previous.y)*.5*12/320:NaN;}return {...v,y:sum};});
  const derivative=values.map(v=>({...v,y:(compile([v.x+.0001,a,b])-compile([v.x-.0001,a,b]))/.0002}));
  return [values,values,derivative,integral];
 },[compile,a,b]);
 const path=(values:{x:number;y:number}[],height=100)=>{let pen=false;return values.map(v=>{if(!Number.isFinite(v.y)||Math.abs(v.y)>height){pen=false;return '';}const command=pen?'L':'M';pen=true;return `${command}${300+v.x*44},${150-v.y*25}`;}).join(' ');};
 const surface=(radius:number)=>Array.from({length:81},(_,j)=>{const angle=j*Math.PI/40,xx=radius*Math.cos(angle),yy=radius*Math.sin(angle),z=f(radius);const yaw=time*.16-.6;return {x:300+(xx*Math.cos(yaw)-yy*Math.sin(yaw))*43,y:162+(xx*Math.sin(yaw)+yy*Math.cos(yaw))*17-z*34};});
 const surfacePath=(radius:number)=>{const p=surface(radius);if(!Number.isFinite(f(radius))||Math.abs(f(radius))>4)return '';return p.map((q,i)=>`${i?'L':'M'}${q.x},${q.y}`).join(' ');};
 const figure=(kind:number)=> <section key={kind} className={`dp-view dp-view-${kind} ${focus===kind?'is-focus':''}`}>
  <button className="dp-view-title" onClick={()=>setFocus(kind)} aria-pressed={focus===kind}>{names[kind]} <span>{kind===1?'z = f(√(x²+y²))':kind===2?'numerical derivative':kind===3?'∫ from −6 to x · trapezoidal':''}</span></button>
  <div className="dp-plot">
  <svg viewBox={kind===1?"65 38 470 250":"0 0 600 300"} preserveAspectRatio={kind===1?"xMidYMid meet":"none"} role="img" aria-label={`${names[kind]} of ${expression}`} onPointerMove={e=>{if(kind===1||!followPointer)return;setPlaying(false);const r=e.currentTarget.getBoundingClientRect();setX(Math.max(-6,Math.min(6,((e.clientX-r.left)/r.width*600-300)/44)));}}>
   <defs><linearGradient id={`dp-light-${kind}`}><stop stopColor="var(--dp-cool)"/><stop offset=".55" stopColor="var(--dp-mid)"/><stop offset="1" stopColor="var(--dp-warm)"/></linearGradient></defs>
   {kind===1?<>{Array.from({length:19},(_,i)=><path key={i} d={surfacePath((i+1)*.25)} fill="none" stroke={`url(#dp-light-${kind})`} strokeOpacity={.22+i*.025} strokeWidth=".8"/>)}{Array.from({length:20},(_,j)=><path key={j} d={Array.from({length:40},(_,i)=>{const p=surface(i/8)[j*4];return Number.isFinite(p.y)&&Math.abs(f(i/8))<4?`${i?'L':'M'}${p.x},${p.y}`:'';}).join(' ')} fill="none" stroke="var(--dp-mid)" strokeOpacity=".18" strokeWidth=".6"/>)}<path d={surfacePath(Math.min(Math.abs(x),4.75))} fill="none" stroke="var(--dp-warm)" strokeWidth="1.6"/></>:<>
    <path d="M28 150H572M300 30V270" stroke="#a4b6da" strokeOpacity=".16" strokeWidth=".7"/>

    <path d={path(graph[kind],5.7)} stroke={`url(#dp-light-${kind})`} fill="none" strokeWidth="7" opacity=".08"/>
    <path d={path(graph[kind],5.7)} stroke={`url(#dp-light-${kind})`} fill="none" strokeWidth="1.3"/>
    <path d={`M${300+x*44} 35V265`} stroke="#b8c6e0" strokeWidth=".7" strokeDasharray="2 5" opacity=".5"/>
    {kind===0&&Number.isFinite(f(x))&&Math.abs(f(x))<5.7&&<circle cx={300+x*44} cy={150-f(x)*25} r="3.5" fill="#fff2df"/>}
    {kind===0&&Array.from({length:72},(_,i)=>{
     const q=((i*.167+time*(.35+(i%7)*.07))%12)-6;
     const offset=Math.sin(i*12.71)*.11;
     const points=Array.from({length:7},(_,j)=>{const u=q-j*.035;return {x:u,y:f(u)+offset};});
     return <path key={i} d={path(points,5.7)} fill="none" stroke={`url(#dp-light-${kind})`} strokeWidth={i%5===0?.9:.5} opacity={.18+(i%4)*.1} strokeLinecap="round"/>;
    })}
   </>}
  </svg>
  {kind!==1&&<div className="dp-ticks" aria-hidden="true">{[-6,-3,3,6].map(v=><span key={v} style={{left:`${(300+v*44)/6}%`}}>{v<0?'−'+Math.abs(v):v}</span>)}</div>}
  </div>
 </section>;
 return <div className={`design-preview dp-design-${design} dp-focus-${focus} dp-palette-${palette} dp-atmosphere-${atmosphere}`}>
  <header className="dp-nav"><button className="dp-brand" onClick={onExit}>◌ <span>One More Dimension</span></button><span className="dp-active">Functions</span><a href="?workspace=Derivatives">Derivatives</a><a href="?workspace=Integrals">Integrals</a><details className="dp-appearance" onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus();}}}><summary>Appearance</summary>  <div className="dp-theme-bar"><div role="group" aria-label="Colour scheme"><span>Palette</span>{palettes.map((name,i)=><button key={name} aria-pressed={palette===i} onClick={()=>setPalette(i)}><i className={`dp-swatch dp-swatch-${i}`}/>{name}</button>)}</div><div role="group" aria-label="Space atmosphere"><span>Space</span>{atmospheres.map((name,i)=><button key={name} aria-pressed={atmosphere===i} onClick={()=>setAtmosphere(i)}>{name}</button>)}</div></div></details><button onClick={onExit} className="dp-tools">All tools ↗</button></header>

  <main className="dp-universe">
   <div className="dp-stars" aria-hidden="true">{Array.from({length:180},(_,i)=><i key={i} style={{left:`${(i*37.73)%100}%`,top:`${(i*61.17)%100}%`,opacity:.15+(i%5)*.1,width:i%17===0?2:1,height:i%17===0?2:1}}/>)}</div>
   <div className="dp-equation"><EquationLabel expression={`y = ${expression}`}/></div>

   <div className="dp-views">{[0,1,2,3].map(figure)}</div>

  </main>
  <footer className="dp-dock"><form onSubmit={e=>{e.preventDefault();try{scalar(draft,['x','a','b']);setExpression(draft);setError('');}catch(err){setError((err as Error).message);}}}><label><span>y =</span><input aria-label="Preview equation" value={draft} onChange={e=>setDraft(e.target.value)} maxLength={240} spellCheck={false} aria-invalid={!!error}/></label><div className="dp-form-bottom"><span>{draft!==expression?'Unapplied changes':`x = ${x.toFixed(2)} · f(x) = ${Number.isFinite(f(x))?f(x).toFixed(3):'undefined'}`}</span><button>Plot</button></div>{error&&<p role="alert">{error}</p>}</form>
  <div className="dp-inspect"><label className="dp-follow"><input type="checkbox" checked={followPointer} onChange={e=>setFollowPointer(e.target.checked)}/> Follow pointer</label><label>Inspect x<input type="range" min="-6" max="6" step=".01" value={x} onChange={e=>{setPlaying(false);setX(+e.target.value);}}/></label><div className="dp-playback" role="group" aria-label="Animation playback"><button aria-pressed={playing} onClick={()=>setPlaying(true)}>▷ Play</button><button aria-pressed={!playing} onClick={()=>setPlaying(false)}>Ⅱ Pause</button></div></div>
  <div className="dp-parameters">{[{name:'a',value:a,set:setA,min:.2,max:2.4},{name:'b',value:b,set:setB,min:.5,max:6}].map(p=><label key={p.name}><span>{p.name}</span><input aria-label={`Parameter ${p.name}`} type="range" min={p.min} max={p.max} step=".01" value={p.value} onChange={e=>p.set(+e.target.value)}/><output>{p.value.toFixed(2)}</output></label>)}</div></footer>
 </div>;
}
