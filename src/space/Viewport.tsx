import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import type { Rendered } from "./engine";

import { useDeckAppearance } from "../interface/DeckControls";
function plotPalette(el:Element){const style=getComputedStyle(el);return {cool:style.getPropertyValue("--dp-cool").trim()||"#9acde9",mid:style.getPropertyValue("--dp-mid").trim()||"#bcc6ee",warm:style.getPropertyValue("--dp-warm").trim()||"#e2d8c8",base:style.getPropertyValue("--dp-base").trim()||"#03060d"};}
export function Viewport({data,three,mode,n,onPair,brush}:{data:Rendered|null;three:boolean;mode:"space"|"parallel"|"matrix";n:number;onPair:(a:number,b:number)=>void;brush:{axis:number;min:number;max:number}|null}){
 return three&&mode==="space"?<ThreeView data={data}/>:<CanvasView data={data} mode={mode} n={n} onPair={onPair} brush={brush}/>;
}
function ThreeView({data}:{data:Rendered|null}){
 const {palette,atmosphere}=useDeckAppearance();
 const atmosphereRef=useRef(atmosphere);atmosphereRef.current=atmosphere;
 const host=useRef<HTMLDivElement>(null),update=useRef<((d:Rendered|null,index:number)=>void)|null>(null);
 const connector=useRef<SVGPathElement>(null),endpoint=useRef<SVGCircleElement>(null);
 const [probe,setProbe]=useState(0);
 const selected=Math.min(probe,Math.max(0,(data?.points.length??1)-1));
 const [error,setError]=useState("");
 useEffect(()=>{
  const el=host.current;if(!el)return;
  let renderer:THREE.WebGLRenderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});}catch{setError("WebGL is unavailable. Choose 2D projection to use Canvas.");return;}
  renderer.setClearColor(0x000000,1);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));el.appendChild(renderer.domElement);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(42,1,.01,100);
  camera.position.set(2.5,1.75,3);
  const composer=new EffectComposer(renderer);
  const renderPass=new RenderPass(scene,camera),bloom=new UnrealBloomPass(new THREE.Vector2(512,512),.5,.35,.7),output=new OutputPass();
  composer.addPass(renderPass);composer.addPass(bloom);composer.addPass(output);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.08;controls.minDistance=1;controls.maxDistance=30;
  const group=new THREE.Group();scene.add(group);
  scene.add(new THREE.AmbientLight(0xb8caff,.8));
  const keyLight=new THREE.DirectionalLight(0xffe1be,2);keyLight.position.set(-3,5,4);scene.add(keyLight);
  const starGeometry=new THREE.BufferGeometry();
  starGeometry.setAttribute("position",new THREE.Float32BufferAttribute(Array.from({length:180},(_,i)=>[Math.sin(i*127.1)*18,Math.cos(i*71.7)*18,Math.sin(i*39.3)*18]).flat(),3));
  const starMaterial=new THREE.PointsMaterial({color:0x647496,size:.018,transparent:true,opacity:.6});
  scene.add(new THREE.Points(starGeometry,starMaterial));
  const grid=new THREE.GridHelper(8,16,0x151d32,0x0a0e19);grid.position.y=-1.6;scene.add(grid);
  const clear=()=>{while(group.children.length){const child=group.children[0] as THREE.Mesh;child.geometry?.dispose();const mat=child.material;if(Array.isArray(mat))mat.forEach(m=>m.dispose());else mat?.dispose();group.remove(child);}};
  let probePoint:THREE.Vector3|null=null,framed=false;
  update.current=(d,index)=>{
   const colorscheme=plotPalette(el);renderer.setClearColor(0x000000,1);starMaterial.opacity=atmosphereRef.current===0?0:.6;starMaterial.color.set(colorscheme.cool);
   clear();probePoint=null;if(!d)return;
   const positions=d.projected.map(p=>[p[0]??0,p[1]??0,p[2]??0]);
   const valid=(i:number)=>positions[i]?.every(Number.isFinite);
   if(!framed&&positions.some(p=>p.every(Number.isFinite))){
    const radius=Math.max(1.15,...positions.filter(p=>p.every(Number.isFinite)).map(p=>Math.hypot(...p)));
    camera.position.normalize().multiplyScalar(radius*3.2);framed=true;
   }
   if(valid(index)){
    probePoint=new THREE.Vector3(...positions[index] as [number,number,number]);
    const markerGeometry=new THREE.BufferGeometry().setFromPoints([probePoint]);
    group.add(new THREE.Points(markerGeometry,new THREE.PointsMaterial({color:new THREE.Color(colorscheme.warm).multiplyScalar(1.4),size:.08,depthTest:false,transparent:true,opacity:.95})));
   }
   const points=positions.filter(p=>p.every(Number.isFinite)).flat();
   const pointGeometry=new THREE.BufferGeometry();pointGeometry.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
   group.add(new THREE.Points(pointGeometry,new THREE.PointsMaterial({color:new THREE.Color(colorscheme.mid).multiplyScalar(1.4),size:d.edges.length?.028:.035,transparent:true,opacity:d.points.length>500?.35:.8})));
   const lines=d.edges.filter(([a,b])=>valid(a)&&valid(b)).flatMap(([a,b])=>[...positions[a],...positions[b]]);
   const lineGeometry=new THREE.BufferGeometry();lineGeometry.setAttribute("position",new THREE.Float32BufferAttribute(lines,3));
   const cold=new THREE.Color(colorscheme.cool).multiplyScalar(1.3),warm=new THREE.Color(colorscheme.warm).multiplyScalar(1.3);
   const colors=[];for(let i=0;i<lines.length;i+=3){const c=cold.clone().lerp(warm,Math.max(0,Math.min(1,(lines[i]+2)/4)));colors.push(c.r,c.g,c.b);}
   lineGeometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
   group.add(new THREE.LineSegments(lineGeometry,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:d.edges.length>1000?.5:.8})));
   if(d.faces.length){
    const triangles=d.faces.filter(face=>face.every(valid)).flatMap(face=>face.flatMap(i=>positions[i]));
    const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(triangles,3));
    const heights=positions.filter(p=>p.every(Number.isFinite)).map(p=>p[2]),lo=Math.min(...heights),hi=Math.max(...heights);
    const low=new THREE.Color(colorscheme.cool),middle=new THREE.Color(colorscheme.mid),high=new THREE.Color(colorscheme.warm),surfaceColors=[];
    for(let i=0;i<triangles.length;i+=3){const t=(triangles[i+2]-lo)/Math.max(hi-lo,1e-9);const color=t<.5?low.clone().lerp(middle,t*2):middle.clone().lerp(high,(t-.5)*2);surfaceColors.push(color.r,color.g,color.b);}
    geo.setAttribute("color",new THREE.Float32BufferAttribute(surfaceColors,3));geo.computeVertexNormals();
    group.add(new THREE.Mesh(geo,new THREE.MeshPhongMaterial({vertexColors:true,shininess:35,specular:0x425574,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1})));
   }
  };
  const observer=new ResizeObserver(()=>{const w=el.clientWidth,h=el.clientHeight;renderer.setSize(w,h);composer.setSize(w,h);camera.aspect=w/Math.max(1,h);camera.setViewOffset(w,h,w>600?-w*.14:0,0,w,h);camera.updateProjectionMatrix();});observer.observe(el);
  let frame=0;
  const animate=()=>{frame=requestAnimationFrame(animate);if(document.hidden)return;controls.update();composer.render();
   if(probePoint&&connector.current&&endpoint.current){
    const p=probePoint.clone().project(camera),w=el.clientWidth,h=el.clientHeight;
    const x=(p.x+1)*w/2,y=(1-p.y)*h/2,ax=w>600?210:32,ay=w>600?h*.58:h-100;
    const visible=p.z>=-1&&p.z<=1&&x>=0&&x<=w&&y>=0&&y<=h;
    connector.current.setAttribute("d",visible?`M ${ax} ${ay} L ${ax+32} ${ay} L ${x} ${y}`:"");
    endpoint.current.setAttribute("cx",String(x));endpoint.current.setAttribute("cy",String(y));endpoint.current.style.display=visible?"":"none";
   }else{connector.current?.setAttribute("d","");if(endpoint.current)endpoint.current.style.display="none";}
};animate();
  return()=>{cancelAnimationFrame(frame);observer.disconnect();controls.dispose();clear();grid.geometry.dispose();(grid.material as THREE.Material).dispose();starGeometry.dispose();starMaterial.dispose();bloom.dispose();output.dispose();renderPass.dispose();composer.dispose();renderer.dispose();el.replaceChildren();update.current=null;};
 },[]);
 useEffect(()=>{update.current?.(data,selected);},[data,selected,palette,atmosphere]);
 return <div className="space-optical-view">
  <div className="space-webgl" ref={host} role="img" aria-label="Interactive three-dimensional projection; drag to orbit, scroll to zoom"/>
  <svg className="space-probe-line" aria-hidden="true"><path ref={connector}/><circle ref={endpoint} r="5"/></svg>
  {data&&data.points.length>0&&<div className="space-probe"><label htmlFor="space-probe-index">Sample {selected+1}<input id="space-probe-index" aria-label="Inspect sample" type="range" min="0" max={data.points.length-1} value={selected} onChange={e=>setProbe(+e.target.value)}/></label><div className="space-probe-coordinates">{data.points[selected].map((v,i)=><span key={i}><i>x<sub>{i+1}</sub></i><output>{Number.isFinite(v)?v.toFixed(3):"undefined"}</output></span>)}</div></div>}
  {error&&<p role="alert">{error}</p>}
 </div>;
}
function CanvasView({data,mode,n,onPair,brush}:{data:Rendered|null;mode:"space"|"parallel"|"matrix";n:number;onPair:(a:number,b:number)=>void;brush:{axis:number;min:number;max:number}|null}){
 const {palette,atmosphere}=useDeckAppearance();
 const ref=useRef<HTMLCanvasElement>(null),drag=useRef<{x:number;y:number}|null>(null);
 const [view,setView]=useState({x:0,y:0,scale:1}),[size,setSize]=useState([800,600]);
 useEffect(()=>{const el=ref.current;if(!el)return;const obs=new ResizeObserver(([entry])=>setSize([entry.contentRect.width,entry.contentRect.height]));obs.observe(el);return()=>obs.disconnect();},[]);
 useEffect(()=>{
  const canvas=ref.current;if(!canvas)return;const ctx=canvas.getContext("2d");if(!ctx)return;
  const [w,h]=size,dpr=Math.min(devicePixelRatio,2);canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr);ctx.clearRect(0,0,w,h);
  const colors=plotPalette(canvas),ink=colors.cool,amber=colors.warm;
  for(let i=0;i<(atmosphere===0?0:85);i++){ctx.fillStyle=i%9?`${colors.mid}33`:`${colors.cool}66`;ctx.fillRect((i*137.5)%w,(i*i*17.9)%h,1,1);}
  if(!data)return;
  const finite=data.projected.filter(p=>p.every(Number.isFinite)),range=Math.max(1.5,...finite.flat().map(Math.abs));
  if(mode==="parallel"){
   const max=Math.max(1,...data.points.flat().filter(Number.isFinite).map(Math.abs)),x=(i:number)=>40+i/(n-1||1)*(w-80),y=(v:number)=>h/2-v/max*(h/2-50);
   for(let i=0;i<n;i++){ctx.strokeStyle=`${colors.mid}66`;ctx.beginPath();ctx.moveTo(x(i),35);ctx.lineTo(x(i),h-35);ctx.stroke();ctx.fillStyle=colors.mid;ctx.fillText(`x${i+1}`,x(i)-6,22);}
   for(const p of data.points.slice(0,1800)){const selected=!brush||(p[brush.axis]>=brush.min&&p[brush.axis]<=brush.max);ctx.strokeStyle=selected?(brush?amber:`${ink}4d`):`${ink}0c`;ctx.beginPath();p.forEach((v,i)=>i?ctx.lineTo(x(i),y(v)):ctx.moveTo(x(i),y(v)));ctx.stroke();}return;
  }
  if(mode==="matrix"){
   const cell=Math.min((w-40)/n,(h-40)/n),left=(w-cell*n)/2,top=20,max=Math.max(1,...data.points.flat().filter(Number.isFinite).map(Math.abs));
   for(let a=0;a<n;a++)for(let b=0;b<n;b++){const x=left+a*cell,y=top+b*cell;ctx.strokeStyle=`${colors.mid}44`;ctx.strokeRect(x,y,cell,cell);if(a===b){ctx.fillStyle=colors.mid;ctx.fillText(`x${a+1}`,x+5,y+15);continue;}ctx.fillStyle=`${ink}66`;for(const p of data.points.slice(0,300))ctx.fillRect(x+cell/2+p[a]/max*cell*.42,y+cell/2-p[b]/max*cell*.42,1.2,1.2);}return;
  }
  if(data.mapping&&mode==="space"){
   const max=Math.max(4,...data.mapping.map(p=>Math.abs(p.output)).filter(Number.isFinite)),scale=w*.36/max*view.scale,x=(v:number)=>w/2+view.x+v*scale;
   const y1=h*.35+view.y,y2=h*.65+view.y;ctx.strokeStyle=`${colors.mid}55`;ctx.beginPath();ctx.moveTo(30,y1);ctx.lineTo(w-30,y1);ctx.moveTo(30,y2);ctx.lineTo(w-30,y2);ctx.stroke();
   ctx.fillStyle=colors.mid;ctx.fillText("x",20,y1-12);ctx.fillText("f(x)",20,y2-12);
   const stride=Math.max(1,Math.ceil(data.mapping.length/32));
   data.mapping.forEach((p,i)=>{if(i%stride||!Number.isFinite(p.output))return;ctx.strokeStyle=`${ink}44`;ctx.beginPath();ctx.moveTo(x(p.input),y1);ctx.lineTo(x(p.output),y2);ctx.stroke();ctx.fillStyle=ink;ctx.fillRect(x(p.input)-1,y1-3,2,6);ctx.beginPath();ctx.arc(x(p.output),y2,2,0,Math.PI*2);ctx.fill();});return;
  }
  const scale=Math.min(w,h)*.36/range*view.scale,point=(p:number[])=>[w/2+view.x+p[0]*scale,h/2+view.y-(p[1]??0)*scale];
  ctx.strokeStyle=`${colors.mid}44`;ctx.beginPath();ctx.moveTo(0,h/2+view.y);ctx.lineTo(w,h/2+view.y);if(n>1){ctx.moveTo(w/2+view.x,0);ctx.lineTo(w/2+view.x,h);}ctx.stroke();
  ctx.font="11px monospace";ctx.fillStyle=colors.mid;for(let i=-4;i<=4;i++){if(w<300)continue;const value=i*range/4,x=w/2+view.x+value*scale;ctx.fillText(value.toFixed(1),x+4,h/2+view.y+17);}
  ctx.strokeStyle=ink;ctx.lineWidth=1;ctx.shadowColor=colors.mid;ctx.shadowBlur=12;
  ctx.beginPath();for(const [a,b] of data.edges){const p=data.projected[a],q=data.projected[b];if(!p.every(Number.isFinite)||!q.every(Number.isFinite))continue;const u=point(p),v=point(q);ctx.moveTo(u[0],u[1]);ctx.lineTo(v[0],v[1]);}ctx.stroke();ctx.shadowBlur=0;
  ctx.fillStyle=ink;for(const p of finite){const q=point(p);ctx.beginPath();ctx.arc(q[0],q[1],data.edges.length?1.3:2,0,Math.PI*2);ctx.fill();}
 },[data,size,view,mode,n,brush,palette,atmosphere]);
 return <canvas ref={ref} className="space-canvas" tabIndex={0} aria-label={mode==="space"?"Projected space; drag to pan, plus/minus to zoom, Home to reset":mode==="matrix"?"Pairwise scatter matrix; select a cell":"Parallel coordinates"}
 onKeyDown={e=>{if(e.key==="Home")setView({x:0,y:0,scale:1});if(e.key==="+"||e.key==="=")setView(v=>({...v,scale:Math.min(5,v.scale*1.2)}));if(e.key==="-")setView(v=>({...v,scale:Math.max(.2,v.scale/1.2)}));}}
 onWheel={e=>setView(v=>({...v,scale:Math.max(.2,Math.min(5,v.scale*Math.exp(-e.deltaY*.001)))}))}
 onPointerDown={e=>{if(mode==="matrix"){const bounds=e.currentTarget.getBoundingClientRect(),cell=Math.min((size[0]-40)/n,(size[1]-40)/n),left=(size[0]-cell*n)/2,a=Math.floor((e.clientX-bounds.left-left)/cell),b=Math.floor((e.clientY-bounds.top-20)/cell);if(a>=0&&b>=0&&a<n&&b<n&&a!==b)onPair(a,b);return;}drag.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);}}
 onPointerMove={e=>{if(!drag.current||mode!=="space")return;const dx=e.clientX-drag.current.x,dy=e.clientY-drag.current.y;drag.current={x:e.clientX,y:e.clientY};setView(v=>({...v,x:v.x+dx,y:v.y+dy}));}}
 onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}/>;
}
