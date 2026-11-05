import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { PlaybackButton } from './interface/DeckControls';
import { COMMON_ANGLES, unitCircle } from './unit-circle';
import './unit-circle.css';
const display = (n: number) => Math.abs(n) < 0.0000005 ? '0' : Number(n.toFixed(6)).toString();
const trace = (fn: (r: number) => number) => Array.from({ length: 361 }, (_, degree) =>
  `${degree ? 'L' : 'M'}${36 + degree * 1.2},${120 - fn(degree * Math.PI / 180) * 78}`).join(' ');
const sineTrace = trace(Math.sin), cosineTrace = trace(Math.cos);
export function UnitCircle() {
  const [angle, setAngle] = useState(45), [playing, setPlaying] = useState(false);
  const value = unitCircle(angle), x = 180 + value.cosine * 125, y = 180 - value.sine * 125;
  const choose = (next: number) => { setPlaying(false); setAngle(next); };
  useEffect(() => {
    if (!playing) return;
    let frame = 0, last = 0;
    const tick = (now: number) => {
      if (document.hidden) { setPlaying(false); return; }
      if (last) setAngle(a => Math.min(360, a + Math.min((now - last) / 1000, 0.1) * 45));
      last = now; frame = requestAnimationFrame(tick);
    };
    const pause = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', pause);
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); document.removeEventListener('visibilitychange', pause); };
  }, [playing]);
  useEffect(() => { if (angle >= 360) setPlaying(false); }, [angle]);
  return <section id="unit-circle" className="unit-circle-lab" aria-labelledby="unit-circle-title">
    <div className="unit-circle-heading"><h2 id="unit-circle-title">Unit circle</h2>
      <div className="unit-circle-playback">
        <PlaybackButton playing={playing} subject="rotation" onToggle={() => { if (angle >= 360) setAngle(0); setPlaying(p => !p); }} />
        <button aria-label="Reset angle" onClick={() => choose(0)}><RotateCcw size={16} /></button>
      </div>
    </div>
    <div className="unit-circle-views">
      <svg viewBox="0 0 360 360" role="img" aria-label={`Unit circle at ${display(angle)} degrees: cosine ${display(value.cosine)}, sine ${display(value.sine)}`}>
        <path d="M25 180H335M180 25V335" className="axis" />
        <circle cx="180" cy="180" r="125" fill="none" stroke="var(--muted, #526785)" />
        <path d={`M180 180 L${x} 180 L${x} ${y} Z`} fill="var(--dp-cool, #497cff)" fillOpacity=".12" />
        <path d={`M180 180 H${x}`} stroke="var(--dp-cool, #9dbbff)" strokeWidth="4" />
        <path d={`M${x} 180 V${y}`} stroke="var(--dp-warm, #edb867)" strokeWidth="4" />
        <path d={`M180 180 L${x} ${y}`} stroke="var(--text, #eef1ed)" strokeWidth="2" />
        <circle cx={x} cy={y} r="6" fill="var(--text, #eef1ed)" stroke="var(--dp-base, #10151e)" strokeWidth="2" />
        <circle cx="180" cy="180" r="3" fill="var(--text, #eef1ed)" />
        <text x="313" y="201">1</text><text x="38" y="201">−1</text>
        <text x="192" y="48">1</text><text x="192" y="324">−1</text>
        <text x="315" y="166">x</text><text x="192" y="27">y</text>
      </svg>
      <div className="unit-circle-trace">
        <svg viewBox="0 0 500 240" role="img" aria-label={`Sine and cosine over one full turn, current angle ${display(angle)} degrees`}>
          {[0, 90, 180, 270, 360].map(d => <g key={d}>
            <path d={`M${36 + d * 1.2} 30V205`} className="grid" />
            <text x={36 + d * 1.2} y="224" textAnchor="middle">{d}°</text>
          </g>)}
          <path d="M36 42H468M36 120H468M36 198H468" className="grid" />
          <text x="8" y="47">1</text><text x="8" y="125">0</text><text x="3" y="203">−1</text>
          <path d={sineTrace} strokeDasharray="6 4" fill="none" stroke="var(--dp-warm, #edb867)" strokeWidth="2" />
          <path d={cosineTrace} fill="none" stroke="var(--dp-cool, #9dbbff)" strokeWidth="2" />
          <path d={`M${36 + angle * 1.2} 30V205`} stroke="var(--text, #eef1ed)" strokeDasharray="4 5" />
          <circle cx={36 + angle * 1.2} cy={120 - value.sine * 78} r="5" fill="var(--dp-warm, #edb867)" />
          <circle cx={36 + angle * 1.2} cy={120 - value.cosine * 78} r="5" fill="var(--dp-cool, #9dbbff)" />
        </svg>
        <dl className="unit-circle-values">
          <div><dt>cos θ · x</dt><dd>{value.exact?.[1] ?? `≈ ${display(value.cosine)}`}</dd></div>
          <div><dt>sin θ · y</dt><dd>{value.exact?.[2] ?? `≈ ${display(value.sine)}`}</dd></div>
          <div><dt>tan θ · y/x</dt><dd>{value.tangent === null ? 'Undefined' : `≈ ${display(value.tangent)}`}</dd></div>
        </dl>
      </div>
    </div>
    <label className="unit-circle-angle">Angle θ <output>{display(angle)}° {value.exact ? `= ${value.exact[0]}` : `≈ ${display(value.radians)}`} rad</output>
      <input aria-label="Unit circle angle" type="range" min="0" max="360" step="1" value={angle} onChange={e => choose(Number(e.target.value))} />
    </label>
    <div className="unit-circle-presets" aria-label="Common angles">{COMMON_ANGLES.map(d =>
      <button key={d} aria-pressed={angle === d} onClick={() => choose(d)}>{d}°</button>)}</div>
    <details><summary>Coordinates, radians & tangent</summary>
      <p>The radius is 1. A counterclockwise rotation by θ places the point at (cos θ, sin θ), so cos² θ + sin² θ = 1. Cosine is the horizontal projection; sine is the vertical projection. The sine trace is dashed and the cosine trace is solid.</p>
      <p>One full turn is 360° = 2π radians. On a unit circle, the angle in radians equals the arc length. The right-hand curves trace the same coordinates as the angle changes.</p>
      <p>Tangent is sin θ / cos θ. At 90° and 270°, x = 0 and tangent is undefined. Common-angle sine and cosine values shown as fractions or radicals are exact; other values are rounded numerical approximations.</p>
    </details>
  </section>;
}
