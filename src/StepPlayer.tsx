import { PlaybackButton } from "./interface/DeckControls";
import {useEffect,useRef,useState} from 'react';
export function StepPlayer({rows}:{rows:string[]}){
 const [step,setStep]=useState(0),[playing,setPlaying]=useState(false),[delay,setDelay]=useState(1000);const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{const pause=()=>{if(document.hidden)setPlaying(false);};document.addEventListener('visibilitychange',pause);return()=>document.removeEventListener('visibilitychange',pause);},[]);
 useEffect(()=>{if(!playing)return;const timer=setInterval(()=>{if(document.hidden||root.current?.closest('[hidden]')){setPlaying(false);return;}if(step>=rows.length-1)setPlaying(false);else setStep(step+1);},delay);return()=>clearInterval(timer);},[playing,delay,rows.length,step]);
 if(!rows.length)return null;
 return <div ref={root} className="step-player"><h4>Follow the calculation</h4><progress aria-label="Algorithm progress" value={step+1} max={rows.length}/><p><code>{rows[step]}</code></p><div className="nt-presets"><PlaybackButton subject="steps" playing={playing} onToggle={()=>{if(step===rows.length-1)setStep(0);setPlaying(p=>!p);}}/><button onClick={()=>{setPlaying(false);setStep(0);}}>Restart steps</button></div><label>Step {step+1} of {rows.length}<input aria-label="Algorithm step" type="range" min={0} max={rows.length-1} value={step} onChange={e=>{setPlaying(false);setStep(+e.target.value);}}/></label><label>Step duration<select value={delay} onChange={e=>setDelay(+e.target.value)}><option value={1500}>Slow</option><option value={1000}>Normal</option><option value={400}>Fast</option></select></label></div>;
}
