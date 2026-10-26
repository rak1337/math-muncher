import { useMemo, useState } from 'react';
import { surfaceSample } from './surface-study-math';
export function SurfaceStudy({parameters,onChange}:{parameters:{a:number;b:number;c:number;scale:number};onChange:(value:{a:number;b:number;c:number;scale:number})=>void}){
 const {a,b,c,scale}=parameters;
 const setA=(a:number)=>onChange({...parameters,a}),setB=(b:number)=>onChange({...parameters,b}),setC=(c:number)=>onChange({...parameters,c}),setScale=(scale:number)=>onChange({...parameters,scale});
 const [view,setView]=useState('Surface'),[px,setPx]=useState(.6),[py,setPy]=useState(.4),[yaw,setYaw]=useState(-.64);
 const f=(x:number,y:number)=>surfaceSample(x,y,a,b,c).value;
 const inspected=surfaceSample(px,py,a,b,c);
 const project=(x:number,y:number,z:number)=>{const u=x*Math.cos(yaw)-y*Math.sin(yaw),v=x*Math.sin(yaw)+y*Math.cos(yaw);const zoom=Math.min(1,1.6/(a*scale));return [290+u*51*zoom,265+(v*22-z*scale*78)*zoom];};
 const pt=(p:number[])=>p.map(v=>v.toFixed(2)).join(',');
 const colour=(z:number,light=1)=>{const t=Math.max(0,Math.min(1,(z/Math.max(a,.01)+1)/2));const stops=[[32,138,245],[139,78,218],[255,200,103]];const u=t<.5?0:1,k=t<.5?t*2:(t-.5)*2;return `rgb(${stops[u].map((v,i)=>Math.min(255,Math.round((v+(stops[u+1][i]-v)*k)*light))).join(",")})`;};
 const mesh=useMemo(()=>{const cells=[];const n=30;for(let i=0;i<n;i++)for(let j=0;j<n;j++){const x=-Math.PI+i*2*Math.PI/n,y=-Math.PI+j*2*Math.PI/n,d=2*Math.PI/n;const corners=[[x,y],[x+d,y],[x+d,y+d],[x,y+d]];const z=corners.map(([x,y])=>a*Math.sin(b*x)*Math.cos(c*y));const depth=(x+d/2)*Math.sin(yaw)+(y+d/2)*Math.cos(yaw);const normal=surfaceSample(x+d/2,y+d/2,a,b,c);const nx=-normal.dx*scale,ny=-normal.dy*scale;const light=.72+.32*Math.max(0,(-nx*.35-ny*.45+1)/Math.hypot(nx,ny,1)/1.15);cells.push({light,points:corners.map(([x,y],k)=>project(x,y,z[k])).map(pt).join(' '),z:z.reduce((s,z)=>s+z,0)/4,depth});}return cells.sort((u,v)=>u.depth-v.depth);},[a,b,c,scale,yaw]);
 const contours=useMemo(()=>{const result:{d:string;z:number}[]=[];const n=42,d=2*Math.PI/n;for(let level=-.8;level<=.81;level+=.2){const z=level*a;let path='';for(let i=0;i<n;i++)for(let j=0;j<n;j++){const x=-Math.PI+i*d,y=-Math.PI+j*d;const p=[[x,y],[x+d,y],[x+d,y+d],[x,y+d]];const v=p.map(([x,y])=>a*Math.sin(b*x)*Math.cos(c*y));const cuts:number[][]=[];for(let k=0;k<4;k++){const l=(k+1)%4;if((v[k]>z)!==(v[l]>z)){const t=(z-v[k])/(v[l]-v[k]);cuts.push([p[k][0]+t*(p[l][0]-p[k][0]),p[k][1]+t*(p[l][1]-p[k][1])]);}}for(let k=0;k+1<cuts.length;k+=2){const to=(q:number[])=>[100+q[0]*27,100-q[1]*27];path+=`M${pt(to(cuts[k]))}L${pt(to(cuts[k+1]))}`;}}result.push({d:path,z});}return result;},[a,b,c]);
 const marker=project(px,py,f(px,py));
 return <div className="surface-study">
  <div className="study-figure">
   <div className="study-equation">f(x,y) = <span>{a===1?'':`${a.toFixed(2)} `}sin({b===1?'':b.toFixed(2)}x)</span> cos({c===1?'':c.toFixed(2)}y)</div>
   <svg viewBox="0 0 580 460" role="img" aria-label={`${view} of a sine cosine surface`}>
    <defs><radialGradient id="study-halo"><stop stopColor="#3661ae" stopOpacity=".22"/><stop offset="1" stopColor="#030711" stopOpacity="0"/></radialGradient></defs>
    <ellipse cx="300" cy="285" rx="275" ry="175" fill="url(#study-halo)"/>
    {view==='Surface'?<>
     {[-3,-2,-1,0,1,2,3].map(v=><g key={v} stroke="#7898c5" strokeOpacity=".19" fill="none"><polyline points={[-Math.PI,Math.PI].map(x=>pt(project(x,v,-1.5))).join(' ')}/><polyline points={[-Math.PI,Math.PI].map(y=>pt(project(v,y,-1.5))).join(' ')}/></g>)}
     {mesh.map((cell,i)=><polygon key={i} points={cell.points} fill={colour(cell.z,cell.light)} fillOpacity=".95" stroke="#d8e5ff" strokeOpacity=".19" strokeWidth=".45"/>)}
     <polyline points={[project(-Math.PI,-Math.PI,-1.5),project(-Math.PI,Math.PI,-1.5),project(Math.PI,Math.PI,-1.5)].map(pt).join(' ')} fill="none" stroke="#93a4be" strokeWidth=".7"/>
     <line x1={marker[0]} y1={marker[1]} x2={project(px,py,-1.5)[0]} y2={project(px,py,-1.5)[1]} stroke="#f5edda" strokeDasharray="3 5" opacity=".6"/><circle cx={marker[0]} cy={marker[1]} r="4" fill="#fff5df"/>
     <text x="510" y="360">x</text><text x="70" y="355">y</text><text x="285" y="65">z</text>
    </>:view==='Contour'?<g transform="translate(95 35) scale(1.9)">{contours.map((q,i)=><path key={i} d={q.d} fill="none" stroke={colour(q.z)} strokeWidth=".65"/>)}<circle cx={100+px*27} cy={100-py*27} r="2.3" fill="white"/></g>:<>
     <path d="M40 230H550M290 70V390" stroke="#7c92b44d"/><polyline points={Array.from({length:201},(_,i)=>{const t=-Math.PI+i*Math.PI/100;return pt([290+t*77,230-f(view==='X-slice'?t:px,view==='X-slice'?py:t)*scale*80]);}).join(' ')} fill="none" stroke="#74cfff" strokeWidth="2"/>
     <text x="45" y="420">{view==='X-slice'?`y = ${py.toFixed(2)}`:`x = ${px.toFixed(2)}`}</text>
    </>}
   </svg>
   <label className="study-orbit">View angle<input aria-label="Surface view angle" disabled={view!=='Surface'} type="range" min="-3.14" max="3.14" step=".02" value={yaw} onChange={e=>setYaw(+e.target.value)}/><button disabled={view!=='Surface'} onClick={()=>setYaw(-.64)}>Reset</button></label>
  </div>
  <aside className="study-panels">
   <section className="study-controls">
    <div className="study-tabs" aria-label="Surface views">{['Surface','X-slice','Y-slice','Contour'].map(v=><button key={v} aria-pressed={view===v} onClick={()=>setView(v)}>{v}</button>)}</div>
    {([{name:'Amplitude',value:a,set:setA,max:2,min:.2},{name:'X frequency',value:b,set:setB,max:3,min:.5},{name:'Y frequency',value:c,set:setC,max:3,min:.5},{name:'Z scale',value:scale,set:setScale,max:1.5,min:.5}]).map((q,i)=><label className={`study-slider slider-${i}`} key={q.name}><span>{q.name}</span><input aria-label={q.name} type="range" min={q.min} max={q.max} step=".05" value={q.value} onChange={e=>q.set(+e.target.value)}/><output>{q.value.toFixed(2)}</output></label>)}
   </section>
   <section className="study-inspect">
    <div><h2>At point <i>(x, y)</i></h2><dl><dt>f(x,y)</dt><dd>{f(px,py).toFixed(4)}</dd><dt>∂f / ∂x</dt><dd>{inspected.dx.toFixed(4)}</dd><dt>∂f / ∂y</dt><dd>{inspected.dy.toFixed(4)}</dd></dl></div>
    <svg viewBox="0 0 200 200" role="img" aria-label="Contour map of the same function">{[20,60,100,140,180].map(v=><path key={v} d={`M${v} 15V185M15 ${v}H185`} stroke="#56709925"/>)}{contours.map((q,i)=><path key={i} d={q.d} fill="none" stroke={colour(q.z)} strokeWidth=".8" opacity=".75"/>)}<circle cx={100+px*27} cy={100-py*27} r="3" fill="#fff3dc"/></svg>
    <div className="study-point">{[{name:'x',v:px,set:setPx},{name:'y',v:py,set:setPy}].map(q=><label key={q.name}>{q.name}<input aria-label={`Inspect ${q.name}`} type="range" min="-3.14" max="3.14" step=".02" value={q.v} onChange={e=>q.set(+e.target.value)}/><output>{q.v.toFixed(2)}</output></label>)}</div>
   </section>
  </aside>
 </div>;
}
