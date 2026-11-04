import { compileScene, timelineAt } from '@one-more-dimension/math-core';
import { useEffect, useMemo, useState, useRef } from 'react';
import { type Formula, integrate, fmt } from '../math';
import { PlaybackButton } from './DeckControls';

type Props = { mode: 'Derivatives' | 'Integrals'; formula: Formula; params: Record<string, number>; point: number; viewMin:number; viewMax:number; lower: number; upper: number; rectangles: number; onRectangles:(n:number)=>void; onDelta:(h:number)=>void };
export function CalculusViews(p: Props) {
 const progress=useRef(0);
 const emittedCount=useRef(p.rectangles);
 const [playing,setPlaying]=useState(false),[delta,setDelta]=useState(1);
 useEffect(()=>{setPlaying(false);progress.current=0;setDelta(1);p.onDelta(1);},[p.mode,p.formula,p.onDelta]);
 useEffect(()=>{setPlaying(false);},[p.params,p.lower,p.upper]);
 useEffect(()=>{if(playing && p.mode==='Integrals' && p.rectangles!==emittedCount.current)setPlaying(false);},[p.rectangles,playing,p.mode]);
 useEffect(()=>{if(!playing)return;let frame=0;
 const timeline={duration:8,position:progress.current,anchor:0,speed:1,playing:true};
 let anchored=false;
 const hide=()=>{if(document.hidden)setPlaying(false);};
 document.addEventListener('visibilitychange',hide);
 const tick=(now:number)=>{
  if(document.hidden){setPlaying(false);return;}
  // RAF timestamps can precede performance.now() captured in the effect.
  if(!anchored){timeline.anchor=now/1000;anchored=true;}
  progress.current=timelineAt(timeline,now/1000);
  const phase=progress.current/8;
  if(p.mode==='Derivatives'){const h=10**(-3*phase);setDelta(h);p.onDelta(h);}else {emittedCount.current=Math.round(4+96*phase);p.onRectangles(emittedCount.current);}
  if(phase<1)frame=requestAnimationFrame(tick);else setPlaying(false);
 };frame=requestAnimationFrame(tick);return()=>{cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',hide);};},[playing,p.mode,p.onDelta,p.onRectangles]);
 const data=useMemo(()=>{
  const f=(x:number)=>p.formula.evaluate(x,p.params);
  if(p.mode==='Derivatives') {
   const at=compileScene({version:1,objects:[{id:'derivative',kind:'scalar-curve',expression:p.formula.expression,operation:'derivative',parameters:p.params,domain:[p.viewMin,p.viewMax],samples:241}]});
   const frame=at(0).objects[0];
   if(frame.kind!=='scalar-curve')throw new Error('Expected derivative curve.');
   return frame.points.map(q=>({x:q.x,y:q.y??NaN}));
  }
  return Array.from({length:241},(_,i)=>{const x=p.lower+(p.upper-p.lower)*i/240;return {x,y:integrate(f,p.lower,x,80)};});
 },[p.mode,p.formula,p.params,p.lower,p.upper,p.viewMin,p.viewMax]);
 const low=p.mode==='Derivatives'?p.viewMin:p.lower,high=p.mode==='Derivatives'?p.viewMax:p.upper;
 const limit=data.reduce((m,q)=>Number.isFinite(q.y)?Math.max(m,Math.abs(q.y)):m,1)*1.15;
 const sx=(x:number)=>30+(high===low?0:(x-low)/(high-low))*540,sy=(y:number)=>110-y/limit*85;
 let pen=false;const path=data.map(q=>{if(!Number.isFinite(q.y)){pen=false;return '';}const c=pen?'L':'M';pen=true;return `${c}${sx(q.x)},${sy(q.y)}`;}).join(' ');
 const f=(x:number)=>p.formula.evaluate(x,p.params),slope=p.formula.slope(p.point,p.params),secant=(f(p.point+delta)-f(p.point))/delta;
 const dx=(p.upper-p.lower)/p.rectangles,midpoint=Array.from({length:p.rectangles},(_,i)=>f(p.lower+(i+.5)*dx)*dx).reduce((a,b)=>a+b,0);
 return <section className="calculus-linked" aria-label="Linked calculus views">
  <div className="calculus-linked-plot"><header><h2>{p.mode==='Derivatives'?'Derivative':'Accumulation'}</h2><span>{p.mode==='Derivatives'?'f′(x)':`∫ from ${fmt(p.lower)} to x`}</span></header>
   <svg viewBox="0 0 600 220" role="img" aria-label={p.mode==='Derivatives'?'Linked derivative curve':'Signed accumulated area curve'}><path d="M30 110H570" stroke="currentColor" opacity=".18"/><path d={path} fill="none" stroke="var(--dp-mid)" strokeWidth="1.6"/>{p.mode==='Derivatives'&&Number.isFinite(slope)&&<><path d={`M${sx(p.point)} 20V200`} stroke="var(--dp-warm)" strokeDasharray="3 5" opacity=".4"/><circle cx={sx(p.point)} cy={sy(slope)} r="4" fill="var(--dp-warm)"/></>}</svg>
   <div className="calculus-scale"><span>{fmt(low)}</span><span>±{fmt(limit)} · sampled</span><span>{fmt(high)}</span></div>
  </div>
  <div className="calculus-experiment"><header><h2>{p.mode==='Derivatives'?'Secant → tangent':'Rectangles → area'}</h2><PlaybackButton subject={p.mode==='Derivatives'?'secant convergence':'rectangle refinement'} playing={playing} onToggle={()=>{if(!playing && p.mode==='Integrals'){emittedCount.current=p.rectangles;progress.current=(p.rectangles-4)/96*8;}if(progress.current>=8)progress.current=0;setPlaying(v=>!v);}}/></header>
   {p.mode==='Derivatives'?<><label>Δx <output>{delta.toFixed(3)}</output><input aria-label="Secant separation" type="range" min="-3" max="0" step=".01" value={Math.log10(delta)} onChange={e=>{setPlaying(false);const h=10**Number(e.target.value);progress.current=-Math.log10(h)/3*8;setDelta(h);p.onDelta(h);}}/></label><dl><div><dt>Secant slope</dt><dd>{fmt(secant)}</dd></div><div><dt>Tangent slope</dt><dd>{fmt(slope)}</dd></div><div><dt>Difference</dt><dd>{fmt(secant-slope)}</dd></div></dl></>:<><div className="calculus-count">{p.rectangles}<span>midpoint rectangles</span></div><dl><div><dt>Midpoint sum</dt><dd>{fmt(midpoint)}</dd></div><div><dt>Numerical integral</dt><dd>{fmt(integrate(f,p.lower,p.upper))}</dd></div></dl><p>Refinement illustrates convergence for regular functions; it does not certify an integral.</p></>}
  </div>
 </section>;
}
