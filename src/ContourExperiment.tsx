import {saveSnapshot} from './snapshot-storage';
import {useEffect,useRef,useState} from 'react';
import {ContourFiles} from './ContourFiles';
import type {CirclePath} from './contour';
import {CONTOUR_STORAGE_KEY,readContourHistory,validateContourRecord,type ContourRecord} from './contour-record';
import {startCompute} from './compute-client';
import type {ResearchExpression,PlotParameters} from './research-plot-math';
const number=(n:number)=>Math.abs(n)<1e-12?n.toExponential(3):Number(n.toPrecision(9)).toString();
const value=(z:{re:number;im:number})=>`${number(z.re)} ${z.im<0?'−':'+'} ${number(Math.abs(z.im))}i`;
export function ContourExperiment({expression,parameters,path,onPath,onRestore}:{expression:ResearchExpression;parameters:PlotParameters;path:CirclePath;onPath:(path:CirclePath)=>void;onRestore:(record:ContourRecord)=>void}){
 const [samples,setSamples]=useState(256);
 const [initial]=useState(()=>{try{return {rows:readContourHistory(localStorage.getItem(CONTOUR_STORAGE_KEY)??'[]'),error:''};}catch{return {rows:[],error:'Saved contours could not be read. Storage has not been changed.'};}});
 const [saved,setSaved]=useState(initial.rows),[title,setTitle]=useState(''),[storageMessage,setStorageMessage]=useState(initial.error);
 const [saving,setSaving]=useState(false);
 const save=async()=>{if(saving)return;setSaving(true);try{const row=validateContourRecord({title,expression:expression.expression,parameters,path,samples});const rows=await saveSnapshot(localStorage,CONTOUR_STORAGE_KEY,row,readContourHistory);setSaved(rows);setStorageMessage('Contour settings saved in this browser.');}catch(e){setStorageMessage(String(e));}finally{setSaving(false);}};
 const restore=(row:ContourRecord)=>{try{onRestore(row);stop.current?.();stop.current=null;setBusy(false);setResult(null);setSamples(row.samples);setTitle(row.title);setStorageMessage('Settings restored. Estimate again to obtain a fresh result.');}catch(e){setStorageMessage(String(e));throw e;}};
 const [result,setResult]=useState<{key:string;fine:{re:number;im:number};coarse:{re:number;im:number}}|null>(null);
 const [error,setError]=useState('');
 const key=JSON.stringify([expression.expression,parameters,path,samples]);
 const current=result?.key===key?result:null;
 const [busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[notice,setNotice]=useState('');
 const stop=useRef<(()=>void)|null>(null);
 useEffect(()=>{stop.current?.();stop.current=null;setBusy(false);setError('');setNotice('');return()=>{stop.current?.();stop.current=null;};},[key]);
 const cancel=()=>{stop.current?.();stop.current=null;setBusy(false);setNotice('Calculation cancelled.');};
 const run=()=>{
  stop.current?.();setResult(null);setError('');setNotice('');setProgress(0);setBusy(true);
  stop.current=startCompute({kind:'integral',expression:expression.expression,parameters,path,samples},{
   progress:setProgress,error:message=>{setBusy(false);setError(message);},
   result:answer=>{setBusy(false);if(answer.kind==='integral')setResult({key,coarse:answer.coarse,fine:answer.fine});}
  });
 };
 return <section className="rp-explanation contour-experiment" aria-label="Contour integration"><span className="rp-kicker">CIRCULAR CONTOUR INTEGRAL</span><h3>Follow a path. Accumulate a complex value.</h3><p>Integrate the applied function <code>{expression.expression}</code> along z(t) = c + r exp(±it), for 0 ≤ t ≤ 2π. The dashed white circle on the plot is your path.</p><div className="contour-controls">{(['re','im','radius'] as const).map(field=><label key={field}>{field==='re'?'Center real':field==='im'?'Center imaginary':'Radius'}<input type="number" min={field==='radius'?0.01:-100} max={100} step="0.1" value={path[field]} onChange={e=>{if(Number.isFinite(e.target.valueAsNumber)){onPath({...path,[field]:e.target.valueAsNumber});setError('');}}}/></label>)}<label>Direction<select value={path.direction} onChange={e=>{onPath({...path,direction:Number(e.target.value) as 1|-1});setError('');}}><option value={1}>Counterclockwise</option><option value={-1}>Clockwise</option></select></label><label>Base samples<select value={samples} onChange={e=>{setSamples(Number(e.target.value));setError('');}}>{[64,128,256,512,1024,2048].map(n=><option key={n}>{n}</option>)}</select></label><button className="rp-primary" disabled={busy} onClick={run}>{busy?`Calculating… ${progress}%`:'Estimate integral'}</button>{busy&&<button className="rp-primary" onClick={cancel}>Cancel calculation</button>}</div>{notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className="rp-error">{error}</p>}{current?<div className="contour-results" aria-live="polite"><p>∮ f(z) dz ≈ <strong>{value(current.fine)}</strong></p><p>{samples} samples: {value(current.coarse)}<br/>{samples*2} samples: {value(current.fine)}<br/>Difference magnitude: {number(Math.hypot(current.fine.re-current.coarse.re,current.fine.im-current.coarse.im))}</p></div>:<p>Estimate after changing the function, parameters, or path. Previous estimates are hidden when inputs change.</p>}<p className="contour-note">Midpoint quadrature with two resolutions; their difference is a diagnostic, not an error bound. Singularities between samples and branch cuts can invalidate an apparently stable result. No analyticity or residue certification is performed.</p><p>Try Reciprocal with a unit circle centered at zero: the counterclockwise integral is 2πi. Move its center to 2 to exclude the pole. For analytic functions, the residue theorem relates the integral to enclosed residues under its hypotheses. <a href="https://dlmf.nist.gov/1.10.iv" target="_blank" rel="noreferrer">Read the theorem · NIST DLMF</a></p><div className="experiment-notes"><h3>Saved contours</h3><p>Keep up to 20 named configurations in plaintext browser storage. Restoring never runs an integral or restores a cached answer. Saving when full replaces the oldest entry.</p><label>Contour title<input value={title} maxLength={120} onChange={e=>setTitle(e.target.value)}/></label><div className="nt-presets"><button disabled={busy||saving||!!initial.error} onClick={save}>Save contour settings</button>{saved.map((row,i)=><button key={i} disabled={busy} onClick={()=>{try{restore(row);}catch{/* Restore error is shown above. */}}}>{row.title||row.expression} · r={row.path.radius}</button>)}</div><p role="status">{storageMessage}</p></div><ContourFiles record={{title,expression:expression.expression,parameters,path,samples}} onLoad={restore} disabled={busy}/></section>;
}
