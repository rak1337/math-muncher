import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Crosshair, Layers, Move, RotateCcw } from 'lucide-react';
import { compileResearchExpression, domainColor, implicitContours, type ComplexValue, type PlotParameters, type ResearchExpression, type ResearchPlotMode } from './research-plot-math';
import './research-plots.css';
import {ContourExperiment} from './ContourExperiment';
import type {CirclePath} from './contour';

const SIZE = 400, OFFSET_X = 44, OFFSET_Y = 18, FIELD = 336;
const format = (value: number) => Number.isFinite(value) ? Math.abs(value) > 1e6 || Math.abs(value) < 1e-5 && value !== 0 ? value.toExponential(4) : Number(value.toFixed(6)).toString() : 'undefined';
const complexText = (value: ComplexValue | null) => !value ? 'undefined / outside numeric range' : `${format(value.re)} ${value.im < 0 ? '−' : '+'} ${format(Math.abs(value.im))}i`;

type PlotPreset = { expression: string; name: string; meaning: string; detail: string; extent: number };
const PRESETS: Record<ResearchPlotMode, PlotPreset[]> = {
  complex: [
    { expression: 'z^3-1', name: 'Roots of unity', meaning: 'Three zeros, one polynomial', detail: 'The zeros are the three cube roots of 1, equally spaced on the unit circle. Each is simple: a small counterclockwise loop around one zero makes the output phase turn once. Sampling suggests this structure; the factorization establishes it.', extent: 2 },
    { expression: '(z^2-1)/(z^2+1)', name: 'Zeros & poles', meaning: 'Zeros on the real axis, poles on the imaginary axis', detail: 'The numerator vanishes at z = ±1. The denominator vanishes at z = ±i, giving simple poles. Colors wind in opposite directions around simple zeros and poles. A pole may fall between pixels; inspect the exact coordinates to check its domain.', extent: 2 },
    { expression: 'z^2', name: 'Power map', meaning: 'Square the radius, double the angle', detail: 'Writing z = r exp(iθ) gives z² = r² exp(2iθ). The origin is a zero of order 2, and a loop around it traverses the hue wheel twice. This map preserves angles away from its critical point at zero.', extent: 2 },
    { expression: '1/z', name: 'Reciprocal', meaning: 'Invert the radius and reverse the angle', detail: 'For nonzero z = r exp(iθ), 1/z = r⁻¹ exp(−iθ). The origin is a simple pole, not a point with a finite output. Large values become bright, while undefined sampled values use the background pattern.', extent: 2 },
    { expression: 'exp(z)', name: 'Exponential', meaning: 'Horizontal motion changes size; vertical motion turns phase', detail: 'exp(x + iy) = exp(x)(cos y + i sin y). There are no finite zeros, and the map repeats when the input moves by 2πi. Vertical color repetitions reveal this imaginary period; equal phase colors alone do not imply equal values.', extent: 4 },
    { expression: 'sin(z)', name: 'Complex sine', meaning: 'Real-axis oscillations grow off the axis', detail: 'sin(x + iy) = sin x cosh y + i cos x sinh y. Its zeros lie at integer multiples of π on the real axis, while its magnitude generally grows as you move away from that axis.', extent: 4 },
    { expression: 'z^a+b', name: 'Parameter study', meaning: 'Change the power and translate the output', detail: 'Drag a and b to explore the family. For noninteger a, z^a uses the principal complex logarithm, so a branch discontinuity can appear along the negative real axis. A visible color seam need not be a zero or pole.', extent: 2 },
  ],
  implicit: [
    { expression: 'y^2=x^3-x', name: 'Elliptic curve', meaning: 'A real slice of an algebraic curve', detail: 'This nonsingular cubic is an elliptic curve when completed with its point at infinity. The plot shows only its real points in this window; it does not describe all rational points, complex points or the group law.', extent: 3 },
    { expression: 'x^2+y^2=4', name: 'Circle', meaning: 'A level set of squared distance', detail: 'Every point on this contour is two units from the origin. This plot traces a zero set after subtracting the two sides. Unlike y = f(x), an implicit equation can naturally represent two y values at the same x.', extent: 3 },
    { expression: 'y^2=x^3+a*x+b', name: 'Cubic family', meaning: 'Explore real geometry while changing coefficients', detail: 'For y² = x³ + ax + b, the discriminant is −16(4a³ + 27b²). A zero discriminant marks a singular curve. Finite sampling can miss narrow components and isolated points, so use exact computation to confirm special parameter values.', extent: 3 },
    { expression: 'x*y=1', name: 'Hyperbola', meaning: 'Two branches, one relationship', detail: 'The product xy remains one, so neither x nor y can be zero. The branches approach both axes without touching them. The plot window hides the unbounded parts of the curve.', extent: 4 },
    { expression: 'sin(x)+cos(y)=a', name: 'Periodic level set', meaning: 'Trace a shared value of a periodic field', detail: 'The contour consists of points where sin x + cos y has the chosen value a. Changing the level can merge or separate visible components. At critical levels, fine features may require a smaller window.', extent: 6 },
  ],
};

function drawAxes(ctx: CanvasRenderingContext2D, extent: number, mode: ResearchPlotMode, selected?: { re: number; im: number }) {
  const x = (value: number) => OFFSET_X + (value + extent) / (2 * extent) * FIELD;
  const y = (value: number) => OFFSET_Y + (extent - value) / (2 * extent) * FIELD;
  ctx.save();
  ctx.lineWidth = 0.65;
  ctx.font = '10px "DM Sans", sans-serif';
  for (let i = -2; i <= 2; i++) {
    const value = i * extent / 2;
    ctx.strokeStyle = i === 0 ? '#dae5ff88' : '#e1e8ff19';
    ctx.beginPath(); ctx.moveTo(x(value), OFFSET_Y); ctx.lineTo(x(value), OFFSET_Y + FIELD); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(OFFSET_X, y(value)); ctx.lineTo(OFFSET_X + FIELD, y(value)); ctx.stroke();
    ctx.fillStyle = '#a4afbf'; ctx.textAlign = 'center'; ctx.fillText(format(value), x(value), OFFSET_Y + FIELD + 19);
    ctx.textAlign = 'right'; ctx.fillText(format(value), OFFSET_X - 9, y(value) + 3);
  }
  ctx.fillStyle = '#d3dbea'; ctx.textAlign = 'right'; ctx.fillText(mode === 'complex' ? 'Re(z)' : 'x', OFFSET_X + FIELD, SIZE - 8);
  ctx.textAlign = 'left'; ctx.fillText(mode === 'complex' ? 'Im(z)' : 'y', 6, 11);
  ctx.strokeStyle = '#68778c'; ctx.lineWidth = 0.75; ctx.strokeRect(OFFSET_X, OFFSET_Y, FIELD, FIELD);
  if (selected && Math.abs(selected.re) <= extent && Math.abs(selected.im) <= extent) {
    const px = x(selected.re), py = y(selected.im);
    ctx.strokeStyle = '#03070a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px - 10, py); ctx.lineTo(px - 6, py); ctx.moveTo(px + 6, py); ctx.lineTo(px + 10, py); ctx.moveTo(px, py - 10); ctx.lineTo(px, py - 6); ctx.moveTo(px, py + 6); ctx.lineTo(px, py + 10); ctx.stroke();
  }
  ctx.restore();
}

function PlotCanvas({ expression, parameters, extent, selected, onSelect, circle }: { circle?: CirclePath; expression: ResearchExpression; parameters: PlotParameters; extent: number; selected: { re: number; im: number }; onSelect: (point: { re: number; im: number }) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const base = useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = useState(true);
  const [renderError, setRenderError] = useState('');
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let canceled = false, pending = 0;
    setRendering(true); setRenderError('');
    const offscreen = document.createElement('canvas'); offscreen.width = SIZE; offscreen.height = SIZE;
    const ctx = offscreen.getContext('2d');
    if (!ctx) { setRenderError('Canvas rendering is unavailable in this browser.'); setRendering(false); return; }
    ctx.fillStyle = '#12151b'; ctx.fillRect(0, 0, SIZE, SIZE);
    const finish = () => {
      if (canceled) return;
      base.current = offscreen;
      setGeneration(previous => previous + 1);
      setRendering(false);
    };
    if (expression.mode === 'implicit') {
      pending = window.setTimeout(() => {
        try {
          const contours = implicitContours((x, y) => expression.evaluate(x, y, parameters)?.re ?? NaN, extent, 84);
          if (canceled) return;
          ctx.strokeStyle = '#7dafff'; ctx.lineWidth = 1.7; ctx.beginPath();
          for (const [a, b] of contours) {
            ctx.moveTo(OFFSET_X + (a.x + extent) / (2 * extent) * FIELD, OFFSET_Y + (extent - a.y) / (2 * extent) * FIELD);
            ctx.lineTo(OFFSET_X + (b.x + extent) / (2 * extent) * FIELD, OFFSET_Y + (extent - b.y) / (2 * extent) * FIELD);
          }
          ctx.stroke(); finish();
        } catch { setRenderError('The contour could not be sampled. Try a simpler expression.'); setRendering(false); }
      }, 20);
    } else {
      // A low-resolution raster, evaluated in short cancellable batches, keeps controls responsive.
      const pixels = ctx.createImageData(FIELD, FIELD);
      let row = 0;
      const next = () => {
        if (canceled) return;
        const deadline = performance.now() + 10;
        do {
          for (let col = 0; col < FIELD; col++) {
            const re = -extent + (col + 0.5) / FIELD * 2 * extent;
            const im = extent - (row + 0.5) / FIELD * 2 * extent;
            const color = domainColor(expression.evaluate(re, im, parameters));
            const at = (row * FIELD + col) * 4;
            pixels.data[at] = color[0]; pixels.data[at + 1] = color[1]; pixels.data[at + 2] = color[2]; pixels.data[at + 3] = color[3];
          }
          row++;
        } while (row < FIELD && performance.now() < deadline);
        if (row < FIELD) pending = window.setTimeout(next, 0);
        else {
          // Undefined values retain transparency over the checkerboard; zeros are valid, dark pixels.
          const raster = document.createElement('canvas'); raster.width = FIELD; raster.height = FIELD;
          const rasterCtx = raster.getContext('2d');
          if (!rasterCtx) { setRenderError('Canvas rendering is unavailable in this browser.'); setRendering(false); return; }
          rasterCtx.putImageData(pixels, 0, 0);
          for (let cy = 0; cy < FIELD; cy += 8) for (let cx = 0; cx < FIELD; cx += 8) { ctx.fillStyle = (cx / 8 + cy / 8) % 2 ? '#1d2330' : '#303849'; ctx.fillRect(OFFSET_X + cx, OFFSET_Y + cy, 8, 8); }
          ctx.drawImage(raster, OFFSET_X, OFFSET_Y); finish();
        }
      };
      pending = window.setTimeout(next, 10);
    }
    return () => { canceled = true; window.clearTimeout(pending); };
  }, [expression, parameters, extent]);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx || !base.current || rendering) return;
    ctx.clearRect(0, 0, SIZE, SIZE); ctx.drawImage(base.current, 0, 0);
    drawAxes(ctx, extent, expression.mode, selected);
    if(circle && circle.radius>0 && circle.radius<=100){
      const scale=FIELD/(2*extent),cx=OFFSET_X+(circle.re+extent)*scale,cy=OFFSET_Y+(extent-circle.im)*scale;
      ctx.save();ctx.beginPath();ctx.rect(OFFSET_X,OFFSET_Y,FIELD,FIELD);ctx.clip();ctx.beginPath();ctx.arc(cx,cy,circle.radius*scale,0,2*Math.PI);ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.setLineDash([5,4]);ctx.stroke();ctx.setLineDash([]);
      const px=cx+circle.radius*scale;ctx.beginPath();ctx.moveTo(px-5,cy+circle.direction*7);ctx.lineTo(px,cy);ctx.lineTo(px+5,cy+circle.direction*7);ctx.stroke();ctx.restore();
    }
  }, [generation, selected, extent, expression.mode, rendering, circle]);
  return <div className="rp-canvas-wrap" aria-busy={rendering}>
    <canvas ref={canvas} width={SIZE} height={SIZE} role="img" aria-label={expression.mode === 'complex' ? `Complex domain coloring of ${expression.expression}. Real and imaginary axes range from ${-extent} to ${extent}. Use the point inspector below to inspect exact coordinates.` : `Implicit contour of ${expression.expression}. Both axes range from ${-extent} to ${extent}.`} onClick={event => {
      if (rendering) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width * SIZE, y = (event.clientY - rect.top) / rect.height * SIZE;
      if (x < OFFSET_X || x > OFFSET_X + FIELD || y < OFFSET_Y || y > OFFSET_Y + FIELD) return;
      onSelect({ re: Number((-extent + (x - OFFSET_X) / FIELD * 2 * extent).toFixed(4)), im: Number((extent - (y - OFFSET_Y) / FIELD * 2 * extent).toFixed(4)) });
    }} />
    {rendering && <span className="rp-render-status" role="status">Sampling the plane…</span>}
    {renderError && <p className="rp-render-error" role="alert">{renderError}</p>}
  </div>;
}

export function ResearchPlots({ initialMode = 'complex' }: { initialMode?: ResearchPlotMode }) {
  const [mode, setMode] = useState<ResearchPlotMode>(initialMode);
  const [drafts, setDrafts] = useState({ complex: 'z^3-1', implicit: 'y^2=x^3-x' });
  const [formulas, setFormulas] = useState({ complex: 'z^3-1', implicit: 'y^2=x^3-x' });
  const [extent, setExtent] = useState(initialMode === 'implicit' ? 3 : 2);
  const [parameters, setParameters] = useState<PlotParameters>({ a: 2, b: -1, c: 0 });
  const [selected, setSelected] = useState({ re: 1, im: 0 });
  const [error, setError] = useState('');
  const [circle,setCircle]=useState<CirclePath>({re:0,im:0,radius:1,direction:1});
  const expression = useMemo(() => compileResearchExpression(formulas[mode], mode), [formulas, mode]);
  const preset = PRESETS[mode].find(item => item.expression === formulas[mode]);
  const value = expression.evaluate(selected.re, selected.im, parameters);
  const magnitude = value ? Math.hypot(value.re, value.im) : null;
  const phase = value && magnitude !== 0 ? Math.atan2(value.im, value.re) : null;
  const discriminant = mode === 'implicit' && formulas.implicit === 'y^2=x^3+a*x+b' ? -16 * (4 * parameters.a ** 3 + 27 * parameters.b ** 2) : null;
  const apply = () => {
    try { compileResearchExpression(drafts[mode], mode); setFormulas(current => ({ ...current, [mode]: drafts[mode].trim() })); setError(''); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Please check the expression.'); }
  };
  const setTab = (next: ResearchPlotMode) => { setMode(next); setError(''); setExtent(next === 'complex' ? 2 : 3); };
  return <section className="research-plots" aria-label="Research plots">
    <div className="rp-intro"><div><span className="rp-kicker">VISUAL EXPERIMENTS</span><h2>See the structure of a function.</h2><p>Follow phase, inspect singularities, and explore the geometry behind an equation.</p></div><span className="rp-numeric-badge">Numerical exploration</span></div>
    <div className="rp-tabs" role="tablist" aria-label="Plot type">
      <button id="rp-tab-complex" role="tab" aria-selected={mode === 'complex'} aria-controls="rp-panel" onClick={() => setTab('complex')}><span>ℂ</span> Complex plane</button>
      <button id="rp-tab-implicit" role="tab" aria-selected={mode === 'implicit'} aria-controls="rp-panel" onClick={() => setTab('implicit')}><Layers size={15} /> Implicit curves</button>
    </div>
    <div id="rp-panel" role="tabpanel" aria-labelledby={`rp-tab-${mode}`}>
      <form className="rp-form" onSubmit={event => { event.preventDefault(); apply(); }}>
        <label htmlFor="rp-expression">{mode === 'complex' ? 'COMPLEX FUNCTION' : 'IMPLICIT EQUATION'}<span>{mode === 'complex' ? 'Variable z · parameters a, b, c' : 'Variables x, y · parameters a, b, c'}</span></label>
        <div className="rp-entry"><span>{mode === 'complex' ? 'f(z) =' : '𝒞'}</span><input id="rp-expression" value={drafts[mode]} onChange={event => setDrafts(current => ({ ...current, [mode]: event.target.value }))} autoComplete="off" spellCheck={false} aria-describedby={error ? 'rp-input-error' : 'rp-input-help'} /><button className="rp-primary" type="submit">Apply <ArrowUpRight size={15} /></button></div>
        {error ? <p id="rp-input-error" className="rp-error" role="alert">{error}</p> : <p id="rp-input-help" className="rp-input-help">Use * for multiplication, ^ for powers, and sin, cos, exp, log or sqrt. {mode === 'complex' ? 'Complex log, sqrt and fractional powers use principal branches.' : 'An expression without = is treated as equal to zero.'}</p>}
      </form>
      <div className="rp-presets" aria-label="Example formulas">{PRESETS[mode].map(item => <button key={item.name} className={item.expression === formulas[mode] ? 'selected' : ''} onClick={() => { setDrafts(current => ({ ...current, [mode]: item.expression })); setFormulas(current => ({ ...current, [mode]: item.expression })); setExtent(item.extent); setError(''); }}>{item.name}</button>)}</div>
      <div className="rp-grid">
        <div className="rp-plot-card"><div className="rp-plot-heading"><span><span className="rp-live-dot" />{mode === 'complex' ? 'Domain coloring' : 'Zero-set contour'}</span><label>Window <select aria-label="Plot window extent" value={extent} onChange={event => setExtent(Number(event.target.value))}>{[0.5, 1, 2, 3, 4, 6, 10].map(option => <option key={option} value={option}>±{option}</option>)}</select></label></div>
          <PlotCanvas expression={expression} parameters={parameters} extent={extent} selected={selected} onSelect={setSelected} circle={mode==='complex'?circle:undefined} />
          <div className="rp-plot-footer"><span><Crosshair size={13} /> Click a point to inspect its value</span><button onClick={() => { setExtent(mode === 'complex' ? 2 : 3); setSelected({ re: 1, im: 0 }); }}><RotateCcw size={12} /> Reset view</button></div>
        </div>
        <aside className="rp-inspector">
          <div className="rp-point-card"><h3><Crosshair size={15} /> Point inspector</h3><div className="rp-coordinates"><label>{mode === 'complex' ? 'Real part' : 'x coordinate'}<input type="number" aria-label={mode === 'complex' ? 'Inspector real part' : 'Inspector x coordinate'} min={-10000} max={10000} step="0.1" value={selected.re} onChange={event => { const number = event.target.valueAsNumber; if (Number.isFinite(number)) setSelected(current => ({ ...current, re: Math.max(-10000, Math.min(10000, number)) })); }} /></label><label>{mode === 'complex' ? 'Imaginary part' : 'y coordinate'}<input type="number" aria-label={mode === 'complex' ? 'Inspector imaginary part' : 'Inspector y coordinate'} min={-10000} max={10000} step="0.1" value={selected.im} onChange={event => { const number = event.target.valueAsNumber; if (Number.isFinite(number)) setSelected(current => ({ ...current, im: Math.max(-10000, Math.min(10000, number)) })); }} /></label></div>
            <div className="rp-value"><span>{mode === 'complex' ? 'f(z)' : 'Left side − right side'}</span><output>{mode === 'complex' ? complexText(value) : value ? format(value.re) : 'undefined / nonreal'}</output></div>
            {mode === 'complex' && <dl className="rp-metrics"><div><dt>Magnitude |f(z)|</dt><dd>{magnitude === null ? 'undefined' : format(magnitude)}</dd></div><div><dt>Argument</dt><dd>{phase === null ? 'undefined' : `${format(phase)} rad`}</dd></div></dl>}
            <p className="rp-inspector-note">{!value ? 'This input has no finite value in the numeric evaluator. A singularity or overflow can cause this.' : mode === 'implicit' ? 'A residual close to zero suggests a point on the curve. It is not an exact membership test.' : magnitude === 0 ? 'The evaluator returned zero here. Numerical output alone does not certify a zero or its multiplicity.' : 'Coordinates are inputs; colors encode the output. Use the numeric values to compare points precisely.'}</p>
          </div>
          {expression.parameters.length > 0 && <div className="rp-parameter-card"><h3><Move size={15} /> Parameters</h3>{expression.parameters.map(parameter => <div key={parameter} className="rp-slider"><label htmlFor={`rp-param-${parameter}`}><em>{parameter}</em><output>{format(parameters[parameter])}</output></label><input id={`rp-param-${parameter}`} type="range" min={-5} max={5} step={0.1} value={parameters[parameter]} onChange={event => setParameters(current => ({ ...current, [parameter]: Number(event.target.value) }))} /><span>−5 <span>5</span></span></div>)}</div>}
          <div className="rp-reading-card"><h3>{mode === 'complex' ? 'How to read the colors' : 'How to read the contour'}</h3>{mode === 'complex' ? <><div className="rp-phase-bar" aria-hidden="true" /><div className="rp-phase-labels"><span>0</span><span>π/2</span><span>π</span><span>3π/2</span><span>2π</span></div><p><strong>Hue → phase.</strong> Red is the positive real direction; the full spectrum is one counterclockwise turn.</p><p><strong>Lightness → magnitude.</strong> Dark approaches zero. Bright tends toward large values. Rings repeat when magnitude doubles; the pattern marks scale, not discontinuity.</p><p className="rp-undefined"><i /> Checkered pixels have no finite computed value.</p></> : <><p><strong>Blue → sampled zero set.</strong> The algorithm locates sign changes and refines them toward zero, rejecting apparent crossings at poles.</p><p>Axes have the same scale. Isolated zeros, tangencies, narrow components and fine topology may be missed.</p></>}</div>
        </aside>
      </div>
      {mode==='complex'&&<ContourExperiment expression={expression} parameters={parameters} path={circle} onPath={setCircle}/>}
      <div className="rp-explanation"><span className="rp-kicker">WHAT THIS SIGNIFIES</span><h3>{preset?.meaning ?? (mode === 'complex' ? 'A view of your complex function across the plane' : 'The geometry of an equation, beyond a single-valued graph')}</h3><p>{preset?.detail ?? (mode === 'complex' ? 'Each input point represents a complex number. Its color records the argument and magnitude of the output. Study possible zeros, singularities and branch cuts with the inspector, then use symbolic methods or proofs to establish the pattern.' : 'The plot samples points where the two sides agree. Sign changes help trace regular curves, but a finite contour does not enumerate or prove the complete solution set.')}</p>{discriminant !== null && <p className="rp-discriminant">Discriminant Δ = {format(discriminant)} {discriminant === 0 ? '· Singular member of this family' : '· Nonsingular for these coefficients'}</p>}<div className="rp-evidence-note">Sampled visualization · Floating-point arithmetic · No proof certification</div></div>
    </div>
  </section>;
}
