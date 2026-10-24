import { useEffect, useState } from "react";
import { ArrowUpRight, Pause, Play, RotateCcw } from "lucide-react";
import "./fold.css";

const TAU = Math.PI * 2;
export function Fold({ onPlot }: { onPlot: () => void }) {
  const [angle, setAngle] = useState(225);
  const [depth, setDepth] = useState(.85);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    let frame = 0, previous = 0;
    const stop = () => { if (document.hidden) setPlaying(false); };
    const tick = (time: number) => {
      if (previous) setAngle(a => (a + Math.min(time - previous, 80) * .025) % 360);
      previous = time; frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    document.addEventListener("visibilitychange", stop);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("visibilitychange", stop); };
  }, [playing]);
  const theta = angle * Math.PI / 180;
  // Orthographic projection of (theta, cos(theta), sin(theta)).
  // Unfolding interpolates the theta axis from zero to its full length.
  const project = (t: number, x: number, y: number): [number, number] =>
    [360 + (t / TAU - .5) * 460 * depth + x * 112, 300 + (t / TAU - .5) * 145 * depth + x * 52 - y * 156];
  const curve = (fn: (t: number) => [number, number], end = TAU) =>
    Array.from({ length: 241 }, (_, i) => {
      const p = fn(i / 240 * end); return `${i ? "L" : "M"}${p[0].toFixed(2)},${p[1].toFixed(2)}`;
    }).join(" ");
  const helix = (t: number) => project(t, Math.cos(t), Math.sin(t));
  const point = helix(theta);
  const real = project(theta, Math.cos(theta), -1.35);
  const imaginary = project(theta, -1.4, Math.sin(theta));
  const path = curve(helix);
  return <section className="fold" aria-label="The Fold: complex exponential">
    <div className="fold-copy">
      <div className="fold-title">The complex exponential</div>
      <h2 aria-label="e to the i theta">e<sup>iθ</sup></h2>
      <div className="fold-identity"><b>=</b><span>cos θ</span><b>+</b><span>i sin θ</span></div>
      <div className="fold-values">
        <div><span>Real</span><output>{Math.cos(theta).toFixed(3)}</output></div>
        <div><span>Imaginary</span><output>{Math.sin(theta).toFixed(3)}i</output></div>
      </div>
      <details className="fold-reading"><summary>Why a circle?</summary><p>Euler’s formula places cos θ on the real axis and sin θ on the imaginary axis. Their squared lengths add to 1. Unfolding adds θ as a third coordinate: the same rotation becomes a helix.</p><p>The glowing curve is an orthographic projection of (θ, cos θ, sin θ), not a curved physical space.</p></details>
      <button className="fold-open" onClick={onPlot}>Plot your own equation <ArrowUpRight size={18}/></button>
    </div>
    <div className="fold-construction">
      <svg viewBox="0 0 760 600" role="img" aria-label={`Complex exponential at ${angle.toFixed(1)} degrees, unfolded ${Math.round(depth * 100)} percent`}>
        <defs>
          <linearGradient id="fold-line"><stop stopColor="#8be8ff"/><stop offset=".55" stopColor="#729eff"/><stop offset="1" stopColor="#e5e8ff"/></linearGradient>
          <filter id="fold-glow"><feGaussianBlur stdDeviation="7"/></filter>
        </defs>
        <g className="fold-grid">
          {Array.from({length: 13}, (_, i) => {
            const t = i / 12 * TAU, a = project(t,-1.4,-1.35), b=project(t,1.4,-1.35), c=project(t,-1.4,1.35);
            return <path key={i} d={`M${b} L${a} L${c}`}/>;
          })}
          {[-1,-.5,0,.5,1].map(v => <g key={v}><path d={`M${project(0,v,-1.35)} L${project(TAU,v,-1.35)}`}/><path d={`M${project(0,-1.4,v)} L${project(TAU,-1.4,v)}`}/></g>)}
        </g>
        <path className="fold-projection real" d={curve(t=>project(t,Math.cos(t),-1.35))}/>
        <path className="fold-projection imaginary" d={curve(t=>project(t,-1.4,Math.sin(t)))}/>
        <path d={path} className="fold-halo"/>
        <path d={path} className="fold-curve"/>
        <path d={curve(helix,theta)} className="fold-traced"/>
        <path className="fold-guides" d={`M${real} L${point} L${imaginary}`}/>
        <circle cx={real[0]} cy={real[1]} r="4" fill="#8be8ff"/>
        <circle cx={imaginary[0]} cy={imaginary[1]} r="4" fill="#acaaff"/>
        <circle cx={point[0]} cy={point[1]} r="16" fill="#b4d9ff" opacity=".2"/>
        <circle cx={point[0]} cy={point[1]} r="6" fill="white"/>
        <text x={point[0]+19} y={point[1]-18} className="fold-point-label">eⁱθ</text>
        <text x="600" y="495" className="fold-axis-label">cos θ</text>
        <text x="90" y="210" className="fold-axis-label">sin θ</text>
      </svg>
      <div className="fold-transport">
        <button aria-label={playing ? "Pause rotation" : "Play rotation"} onClick={()=>setPlaying(!playing)}>{playing ? <Pause size={18}/> : <Play size={18}/>}</button>
        <label className="fold-angle"><span>θ <output>{(angle/180).toFixed(2)}π</output></span><input aria-label="Rotation angle" type="range" min="0" max="360" step=".5" value={angle} onChange={e=>{setPlaying(false);setAngle(+e.target.value);}}/></label>
        <button aria-label="Reset construction" onClick={()=>{setPlaying(false);setAngle(225);setDepth(.85);}}><RotateCcw size={16}/></button>
      </div>
    </div>
    <div className="fold-bottom">
      <span className="fold-caption">0 ≤ θ ≤ 2π</span>
      <label className="fold-depth"><span>Circle</span><input aria-label="Unfold dimension" type="range" min="0" max="1" step=".01" value={depth} onChange={e=>setDepth(+e.target.value)}/><span>Helix</span></label>
      <span className="fold-number">ℂ → ℝ³</span>
    </div>
  </section>;
}
