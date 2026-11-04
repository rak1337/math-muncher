import React, { useEffect, useMemo, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowUpRight,
  SlidersHorizontal,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Layers,
  Check,
} from "lucide-react";
import { plotTicks, tickLabel } from "./plot-ticks";
import { compileFormula, integrate, transform, fmt } from "./math";
import "./style.css";
import { Compare, Explanation } from "./Explore";
import { Scanner } from "./Scanner";
import { MathExplorer } from "./MathExplorer";
import { ResearchWorkbench } from "./ResearchWorkbench";
import "./workbench-theme.css";
import { Fold } from "./Fold";
import { CalculusViews } from "./interface/CalculusViews";
import { DeckNavigation, useDeckAppearance, type DeckWorkspace } from "./interface/DeckControls";
import "./interface/calculus-deck.css";
import { CosmicHome } from "./space/CosmicHome";
import { PhysicsStudio as PhysicsLab } from "./PhysicsStudio";
type Mode = DeckWorkspace;
const navigation: {
  label: string;
  items: { mode: Mode; symbol: string }[];
}[] = [
  {
    label: "Visualize",
    items: [
      { mode: "Functions", symbol: "ƒ" },
      { mode: "Derivatives", symbol: "∂" },
      { mode: "Integrals", symbol: "∫" },
      {
        mode: "Vectors & matrices",
        symbol: "↗",
      },
      { mode: "Compare formulas", symbol: "≋" },
    ],
  },
  {
    label: "Investigate",
    items: [
      {
        mode: "Research workbench",
        symbol: "∴",
      },
      { mode: "Reality lab", symbol: "◎" },
    ],
  },
  {
    label: "Discover",
    items: [
      { mode: "Scan formula", symbol: "▣" },
      {
        mode: "Math explorer",
        symbol: "◇",
      },
    ],
  },
];
function readMode(): Mode {
  const value = new URLSearchParams(location.search).get("workspace");
  return value &&
    navigation.some((group) => group.items.some((item) => item.mode === value))
    ? (value as Mode)
    : "Functions";
}
const presets = [
  {
    name: "Wave interference",
    expression: "a sin(b x) + c cos(x)",
    params: { a: 2, b: 1, c: 0.5 },
  },
  {
    name: "Quadratic",
    expression: "a x^2 + b x + c",
    params: { a: 1, b: 0, c: -2 },
  },
  {
    name: "Exponential",
    expression: "a exp(b x)",
    params: { a: 1, b: 0.5, c: 0 },
  },
  {
    name: "Harmonic wave",
    expression: "a sin(b x + c) + d",
    params: { a: 2, b: 1, c: 0 },
  },
];
const colors = ["var(--dp-warm, #edb867)", "var(--dp-mid, #b89afa)", "var(--dp-cool, #63cccf)"];
function App() {
  const deckAppearance = useDeckAppearance();
  const [secantDelta, setSecantDelta] = useState(1);
  const [dimensionStart,setDimensionStart] = useState(false);

  const [showFold, setShowFold] = useState(true);
  const [designStudies,setDesignStudies]=useState(true);
  const canvasRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; center: [number, number] } | null>(null);
  const [center, setCenter] = useState<[number, number]>([0, 0]);
  const [dimensions, setDimensions] = useState([900, 600]);
  const [mode, setMode] = useState<Mode>(readMode),
    [input, setInput] = useState("a*sin(b*x)"),
    [expression, setExpression] = useState(input),
    [params, setParams] = useState<Record<string, number>>({
      a: 1.3,
      b: 2.2,
      c: 0,
      d: 0,
      k: 1,
      m: 1,
      n: 1,
    }),
    [error, setError] = useState(""),
    [extent, setExtent] = useState(8),
    [decompose, setDecompose] = useState(true),
    [point, setPoint] = useState(1),
    [lower, setLower] = useState(-2),
    [upper, setUpper] = useState(2),
    [rectangles, setRectangles] = useState(24),
    [matrix, setMatrix] = useState([1, 1, 0, 1]),
    [vector, setVector] = useState([2, 1]);
  const formula = useMemo(() => compileFormula(expression), [expression]);
  const f = (x: number) => formula.evaluate(x, params);
  const slope = formula.slope(point, params),
    value = f(point),
    area = useMemo(()=>integrate(x=>formula.evaluate(x,params),lower,upper),[formula,params,lower,upper]);
  const linear = mode === "Vectors & matrices";
  const out = transform(matrix, vector),
    det = matrix[0] * matrix[3] - matrix[1] * matrix[2];
  const plotMode = ["Functions", "Derivatives", "Integrals", "Vectors & matrices"].includes(mode);
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setDimensions([width, height]);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [plotMode]);
  const pan = (x: number, y: number) => setCenter([Math.max(-1000, Math.min(1000, x)), Math.max(-1000, Math.min(1000, y))]);
  const W = dimensions[0],
    H = dimensions[1],
    scale = W / (extent * 2),
    sx = (x: number) => W / 2 + (x - center[0]) * scale,
    sy = (y: number) => H / 2 - (y - center[1]) * scale;
  const path = (fn: (x: number) => number) => {
    let s = "",
      last: number | undefined;
    for (let i = 0; i <= 1200; i++) {
      const x = center[0] - extent + (i * extent * 2) / 1200,
        y = fn(x);
      if (!Number.isFinite(y) || Math.abs(y - center[1]) > extent * 8) {
        last = undefined;
        continue;
      }
      s += `${last === undefined || Math.abs(y - last) > extent ? "M" : "L"}${sx(x).toFixed(2)},${sy(y).toFixed(2)} `;
      last = y;
    }
    return s;
  };
  const mainCurvePath = useMemo(()=>path(x=>formula.evaluate(x,params)),[formula,params,W,H,extent,center]);
  const derivativeCurvePath = useMemo(()=>path(x=>formula.slope(x,params)),[formula,params,W,H,extent,center]);
  const straightLine = (y:number,gradient:number,x0:number) => {
    const left=center[0]-extent,right=center[0]+extent;
    const y1=sy(y+gradient*(left-x0)),y2=sy(y+gradient*(right-x0));
    return Number.isFinite(y1)&&Number.isFinite(y2)?`M0 ${y1}L${W} ${y2}`:'';
  };
  const termFunctions = useMemo(
    () => formula.terms.map((t) => compileFormula(t)),
    [formula],
  );
  const apply = () => {
    try {
      compileFormula(input);
      setExpression(input);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const ticks = plotTicks(center[0] - extent, center[0] + extent, Math.max(2, Math.floor(W / 100)));
  const halfHeight = H / (2 * scale);
  const yTicks = plotTicks(center[1] - halfHeight, center[1] + halfHeight, Math.max(2, Math.floor(H / 70)));
  const line = (v: number[], color: string, label: string) => (
    <g>
      <line
        x1={sx(0)}
        y1={sy(0)}
        x2={sx(v[0])}
        y2={sy(v[1])}
        stroke={color}
        strokeWidth="3"
        markerEnd={`url(#${color === colors[0] ? "gold" : "green"})`}
      />
      <circle cx={sx(v[0])} cy={sy(v[1])} r="4" fill={color} />
      <text x={sx(v[0]) + 12} y={sy(v[1]) - 12} fill={color} fontSize="15">
        {label}
      </text>
    </g>
  );
  useEffect(() => {
    const onPop = () => setMode(readMode());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const openWorkspace = (next: Mode) => {
    setDimensionStart(false);
    setMode(next);

    const url = new URL(location.href);
    url.searchParams.set("workspace", next);
    url.hash = "";
    history.pushState({}, "", url);
    window.scrollTo({ top: 0 });
  };
  const calculusDeck = mode !== "Functions" || !showFold;
  if (showFold && designStudies && (mode === "Functions" || mode === "Derivatives" || mode === "Integrals")) {
    return <CosmicHome initialDimensions={dimensionStart} active={mode} study={{expression,params}} onStudyChange={study=>{setExpression(study.expression);setInput(study.expression);setParams(study.params);}} onNavigate={openWorkspace} onWorkbench={()=>setShowFold(false)}/>;
  }

  return (
    <div className={`app${calculusDeck ? ` calculus-deck dp-palette-${deckAppearance.palette} dp-atmosphere-${deckAppearance.atmosphere}` : ""}${plotMode ? " canvas-workbench" : " document-workbench"}${mode === "Reality lab" ? " physics-workbench" : ""}`}>
      <a className="skip-link" href="#workspace-content">
        Skip to workspace
      </a>
      {calculusDeck && <DeckNavigation active={mode==='Functions'&&!showFold?'Equation tools':mode} appearance={deckAppearance} onNavigate={next=>{setShowFold(true);openWorkspace(next);}} onHome={() => {setShowFold(true);openWorkspace("Functions");}} onDimensions={()=>{openWorkspace('Functions');setShowFold(true);setDimensionStart(true);}} onWorkbench={()=>{openWorkspace('Functions');setShowFold(false);}} /> }
      <header id="deck-workspaces" className="appbar" hidden={calculusDeck}>
        <nav aria-label="Workspaces">
        <a className="brand" href="?workspace=Functions" aria-label="One More Dimension home" title="One More Dimension" onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); openWorkspace("Functions"); }}>
          <img src="/one-more-dimension-mark.svg" alt="" width="30" height="30" />
        </a>
          {navigation.flatMap(group => group.items).map(item => (
            <a key={item.mode} href={`?workspace=${encodeURIComponent(item.mode)}`}
              aria-label={item.mode} aria-current={mode === item.mode ? "page" : undefined}
              className={mode === item.mode ? "active" : ""}
              onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); openWorkspace(item.mode); }}>
              {{"Functions":"Functions", "Derivatives":"Derivatives", "Integrals":"Integrals", "Vectors & matrices":"Vectors", "Compare formulas":"Compare", "Research workbench":"Research", "Reality lab":"Physics", "Scan formula":"Scan", "Math explorer":"Learn"}[item.mode] ?? item.mode}
            </a>
          ))}
        </nav>
      </header>
      <main id="workspace-content" tabIndex={-1}>
        <section className="heading"><h1>{mode}</h1></section>
        {mode === "Functions" && showFold && (designStudies?<CosmicHome study={{expression,params}} onStudyChange={study=>{setExpression(study.expression);setInput(study.expression);setParams(study.params);}} onNavigate={openWorkspace} onWorkbench={()=>setShowFold(false)}/>:<><button className="fold-return" onClick={()=>setDesignStudies(true)}>Dimensional space</button><Fold onPlot={() => setShowFold(false)} /></>)}
        {mode === "Functions" && !showFold && <button className="fold-return" onClick={() => setShowFold(true)}>Return to flight deck</button>}
        {mode === "Math explorer" && (
          <MathExplorer
            onOpen={(target, formula) => {
              setShowFold(true);
              if (formula) {
                setInput(formula);
                setExpression(formula);
                setError("");
              }
              openWorkspace(target);
            }}
          />
        )}
        <div hidden={mode !== "Research workbench"}>
          <ResearchWorkbench />
        </div>
        <div hidden={mode !== "Scan formula"}>
          <Scanner
            active={mode === "Scan formula"}
            onPlot={(value) => {
              const normalized = compileFormula(value).expression;
              setShowFold(true);
              setInput(normalized);
              setExpression(normalized);
              setError("");
              openWorkspace("Functions");
            }}
          />
        </div>
        <div hidden={mode !== "Compare formulas"}>
          <Compare />
        </div>
        <div hidden={mode !== "Reality lab"}>
          <PhysicsLab active={mode === "Reality lab"} />
        </div>
        {mode !== "Math explorer" &&
          mode !== "Compare formulas" &&
          mode !== "Reality lab" &&
          mode !== "Scan formula" &&
          mode !== "Research workbench" && (
            <>
              <div className="workspace" hidden={mode === "Functions" && showFold}>
                <div className={`main-column${linear ? " vector-plane" : ""}`}>
                  <section className="graph-card">
                    <div className="panel-title">
                      <div>
                        {linear ? "Transformation plane" : "Coordinate plane"}
                      </div>
                      <div className="graph-tools">
                        <button
                          aria-label="Zoom in"
                          onClick={() => setExtent(Math.max(2, extent / 1.5))}
                        >
                          <ZoomIn size={17} />
                        </button>
                        <button
                          aria-label="Zoom out"
                          onClick={() => setExtent(Math.min(24, extent * 1.5))}
                        >
                          <ZoomOut size={17} />
                        </button>
                        <button
                          aria-label="Reset zoom"
                          onClick={() => { setExtent(8); setCenter([0, 0]); }}
                        >
                          <RotateCcw size={15} />
                        </button>
                      </div>
                    </div>
                    <svg
                      ref={canvasRef}
                      tabIndex={0}
                      aria-describedby="canvas-keys"
                      onKeyDown={e => {
                        const shifts: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
                        if (shifts[e.key]) { e.preventDefault(); const [x, y] = shifts[e.key]; pan(center[0] + x * extent / 5, center[1] + y * extent / 5); }
                        if (e.key === "Home") { e.preventDefault(); setCenter([0, 0]); }
                      }}
                      onPointerDown={e => {
                        if (e.button !== 0) return;
                        drag.current = { x: e.clientX, y: e.clientY, center: [...center] };
                        e.currentTarget.setPointerCapture(e.pointerId);
                      }}
                      onPointerMove={e => {
                        if (!drag.current) return;
                        const bounds = e.currentTarget.getBoundingClientRect();
                        pan(drag.current.center[0] - (e.clientX - drag.current.x) * W / bounds.width / scale,
                          drag.current.center[1] + (e.clientY - drag.current.y) * H / bounds.height / scale);
                      }}
                      onPointerUp={() => { drag.current = null; }}
                      onPointerCancel={() => { drag.current = null; }}
                      onLostPointerCapture={() => { drag.current = null; }}
                      className="plot"
                      viewBox={`0 0 ${W} ${H}`}
                      role="img"
                      aria-label={
                        linear
                          ? "Original and transformed vectors on a coordinate grid"
                          : `Graph of ${expression}`
                      }
                    >
                      <defs>
                        <clipPath id="clip">
                          <rect width={W} height={H} />
                        </clipPath>
                        {["gold", "green"].map((id, i) => (
                          <marker
                            key={id}
                            id={id}
                            markerWidth="8"
                            markerHeight="8"
                            refX="6"
                            refY="3"
                            orient="auto"
                          >
                            <path
                              d="M0,0 L6,3 L0,6"
                              fill="none"
                              stroke={i === 0 ? colors[0] : "var(--dp-cool, #75a7ff)"}
                            />
                          </marker>
                        ))}
                      </defs>
                      <g clipPath="url(#clip)">
                        {ticks.map(t => <g key={`x-${t}`}>
                          <line x1={sx(t)} x2={sx(t)} y1="0" y2={H} className={t === 0 ? "axis" : "grid"} />
                          {t !== 0 && <text x={sx(t)} y={Math.max(22, Math.min(H - 60, sy(0) + 23))} className="tick" textAnchor="middle">{tickLabel(t)}</text>}
                        </g>)}
                        {yTicks.map(t => <g key={`y-${t}`}>
                          <line x1="0" x2={W} y1={sy(t)} y2={sy(t)} className={t === 0 ? "axis" : "grid"} />
                          {t !== 0 && <text x={Math.max(28, Math.min(W - 20, sx(0) - 13))} y={sy(t) + 4} className="tick" textAnchor="end">{tickLabel(t)}</text>}
                        </g>)}
                        <text x={W - 20} y={sy(0) - 12} className="tick">
                          x
                        </text>
                        <text x={sx(0) + 12} y="20" className="tick">
                          y
                        </text>
                        {linear ? (
                          <>
                            {plotTicks(-extent, extent, 10).map((t) => {
                              const a = transform(matrix, [t, -extent]),
                                b = transform(matrix, [t, extent]),
                                c = transform(matrix, [-extent, t]),
                                d = transform(matrix, [extent, t]);
                              return (
                                <g key={t} stroke="var(--dp-cool, #75a7ff)" opacity="0.18">
                                  <line
                                    x1={sx(a[0])}
                                    y1={sy(a[1])}
                                    x2={sx(b[0])}
                                    y2={sy(b[1])}
                                  />
                                  <line
                                    x1={sx(c[0])}
                                    y1={sy(c[1])}
                                    x2={sx(d[0])}
                                    y2={sy(d[1])}
                                  />
                                </g>
                              );
                            })}
                            {line(vector, colors[0], "v")}
                            {line(out, "var(--dp-cool, #75a7ff)", "Av")}
                          </>
                        ) : (
                          <>
                            {mode === "Integrals" &&
                              Array.from({ length: rectangles }, (_, i) => {
                                const dx = (upper - lower) / rectangles,
                                  x = lower + i * dx,
                                  y = f(x + dx / 2);
                                return Number.isFinite(y) ? (
                                  <rect
                                    key={i}
                                    x={Math.min(sx(x), sx(x + dx))}
                                    y={Math.min(sy(y), sy(0))}
                                    width={Math.abs(dx * scale)}
                                    height={Math.abs(y * scale)}
                                    fill="var(--dp-cool, #75a7ff)"
                                    fillOpacity="0.15"
                                    stroke="var(--dp-cool, #75a7ff)"
                                    strokeOpacity="0.3"
                                  />
                                ) : null;
                              })}
                            {decompose &&
                              mode === "Functions" &&
                              termFunctions.length > 1 &&
                              termFunctions.map((t, i) => (
                                <path
                                  key={i}
                                  d={path((x) => t.evaluate(x, params))}
                                  fill="none"
                                  stroke={colors[i % 3]}
                                  strokeWidth="1.8"
                                  strokeDasharray="6 6"
                                  opacity="0.7"
                                />
                              ))}
                            <path
                              d={mainCurvePath}
                              fill="none"
                              stroke="var(--dp-cool, #75a7ff)"
                              strokeWidth="3"
                            />
                            {mode === "Derivatives" && Number.isFinite(f(point + secantDelta)) && Number.isFinite(value) && <><path d={straightLine(value,(f(point+secantDelta)-value)/secantDelta,point)} fill="none" stroke="var(--dp-cool)" strokeWidth="1.4" strokeDasharray="4 5"/><circle cx={sx(point+secantDelta)} cy={sy(f(point+secantDelta))} r="4" fill="var(--dp-cool)"/></>}
                            {mode === "Derivatives" && (
                              <>
                                <path
                                  d={derivativeCurvePath}
                                  fill="none"
                                  stroke={colors[1]}
                                  strokeWidth="2"
                                  strokeDasharray="6 5"
                                />
                                {Number.isFinite(slope) &&
                                  Number.isFinite(value) && (
                                    <>
                                      <path
                                        d={straightLine(value,slope,point)}
                                        fill="none"
                                        stroke={colors[0]}
                                        strokeWidth="2"
                                      />
                                      <circle
                                        cx={sx(point)}
                                        cy={sy(value)}
                                        r="6"
                                        fill="var(--dp-cool, #75a7ff)"
                                        stroke="#111722"
                                        strokeWidth="3"
                                      />
                                    </>
                                  )}
                              </>
                            )}
                          </>
                        )}
                      </g>
                    </svg>
                    <span id="canvas-keys" className="sr-only">Drag to pan. When focused, use arrow keys to pan and Home to center the axes.</span>
                    <div className="graph-footer">
                      <span>
                        <i className="legend green" />
                        {linear ? "Transformed vector Av" : "ƒ(x)"}{" "}
                        {linear ? (
                          <>
                            <i className="legend gold" />
                            Original vector v
                          </>
                        ) : mode === "Derivatives" ? (
                          <>
                            <i className="legend gold" />
                            Tangent <i className="legend purple" />
                            Derivative
                          </>
                        ) : decompose && mode === "Functions" ? (
                          <>
                            <i className="legend gold" />
                            Component curves
                          </>
                        ) : null}
                      </span>
                      <span>
                        {fmt(extent * 2)} units wide
                      </span>
                    </div>
                  </section>
                  {!linear && (
                    <form
                      className="equation-card"
                      onSubmit={(e) => {
                        e.preventDefault();
                        apply();
                      }}
                    >
                      <label htmlFor="equation" className="sr-only">Expression</label>
                      <div className="equation-entry">
                        <span>ƒ(x) =</span>
                        <input
                          id="equation"
                          name="equation"
                          autoComplete="off"
                          aria-label="Equation"
                          value={input}
                          onChange={(e) => setInput(e.target.value)}
                          spellCheck={false}
                        />
                        <button className="plot-button" type="submit" aria-label="Plot function">
                          <ArrowUpRight size={18} />
                        </button>
                      </div>
                      {error && (
                        <p className="error" role="alert">
                          {error}
                        </p>
                      )}
                    </form>
                  )}
                </div>
                {(mode === "Derivatives" || mode === "Integrals") && <CalculusViews mode={mode} formula={formula} params={params} point={point} viewMin={center[0]-extent} viewMax={center[0]+extent} lower={lower} upper={upper} rectangles={rectangles} onRectangles={setRectangles} onDelta={setSecantDelta}/>}
                <aside className="controls">
                  <section className="control-card">
                    <div className="panel-title">
                      <span>
                        <SlidersHorizontal size={16} />{" "}
                        {linear ? "Transformation" : "Parameters"}
                      </span>
                      <button
                        aria-label="Reset parameters"
                        onClick={() => {
                          setParams({
                            a: 2,
                            b: 1,
                            c: 0.5,
                            d: 0,
                            k: 1,
                            m: 1,
                            n: 1,
                          });
                          setMatrix([1, 1, 0, 1]);
                          setVector([2, 1]);
                        }}
                      >
                        <RotateCcw size={15} />
                      </button>
                    </div>
                    {linear ? (
                      <>
                        <div className="matrix">
                          {matrix.map((v, i) => (
                            <input
                              key={i}
                              aria-label={`Matrix row ${Math.floor(i / 2) + 1} column ${(i % 2) + 1}`}
                              type="number"
                              min="-10"
                              max="10"
                              step="0.25"
                              value={v}
                              onChange={(e) =>
                                setMatrix(
                                  matrix.map((n, j) =>
                                    i === j ? Number(e.target.value) : n,
                                  ),
                                )
                              }
                            />
                          ))}
                        </div>
                        <div className="vector-input">
                          v ={" "}
                          {vector.map((v, i) => (
                            <input
                              key={i}
                              aria-label={`Vector ${i === 0 ? "x" : "y"}`}
                              type="number"
                              value={v}
                              onChange={(e) =>
                                setVector(
                                  vector.map((n, j) =>
                                    i === j ? Number(e.target.value) : n,
                                  ),
                                )
                              }
                            />
                          ))}
                        </div>
                        <div className="chips">
                          {[
                            ["Identity", [1, 0, 0, 1]],
                            ["Rotate 90°", [0, -1, 1, 0]],
                            ["Shear", [1, 1, 0, 1]],
                          ].map(([label, m]) => (
                            <button
                              key={String(label)}
                              onClick={() => setMatrix(m as number[])}
                            >
                              {String(label)}
                            </button>
                          ))}
                        </div>
                        <div className="stat">
                          <span>Determinant</span>
                          <strong>{fmt(det)}</strong>
                        </div>
                        <div className="stat"><span>Transformed vector Av</span><strong>({fmt(out[0])}, {fmt(out[1])})</strong></div>
                      </>
                    ) : (
                      <>
                        {formula.parameters.length === 0 && (
                          <p className="empty">
                            Add a, b or c to your expression to create a slider.
                          </p>
                        )}
                        {formula.parameters.map((p, i) => (
                          <Slider
                            key={p}
                            label={p}
                            description={describe(expression, p)}
                            value={params[p]}
                            min={-5}
                            max={5}
                            step={0.05}
                            color={colors[i % 3]}
                            onChange={(v) => setParams({ ...params, [p]: v })}
                          />
                        ))}
                      </>
                    )}
                  </section>
                  {!linear && (
                    <section className="control-card">
                      <div className="panel-title">
                        <span>
                          {mode === "Functions" ? (
                            <Layers size={16} />
                          ) : (
                            <Activity size={16} />
                          )}{" "}
                          {mode === "Functions"
                            ? "Formula breakdown"
                            : mode === "Derivatives"
                              ? "Tangent explorer"
                              : "Area explorer"}
                        </span>
                      </div>
                      {mode === "Functions" ? (
                        <>
                          <label className="toggle-row">
                            Show components
                            <input
                              type="checkbox"
                              checked={decompose}
                              onChange={(e) => setDecompose(e.target.checked)}
                            />
                          </label>
                          {formula.terms.map((term, i) => (
                            <div className="term" key={i}>
                              <span style={{ background: colors[i % 3] }} />
                              <div>
                                <code>{term}</code>
                                <small>
                                  {term.includes("sin") || term.includes("cos")
                                    ? "Oscillating component"
                                    : term.includes("x")
                                      ? "Variable component"
                                      : "Vertical offset"}
                                </small>
                              </div>
                            </div>
                          ))}
                        </>
                      ) : mode === "Derivatives" ? (
                        <>
                          <Slider
                            label="x"
                            description="Point on the curve"
                            value={point}
                            min={-8}
                            max={8}
                            step={0.05}
                            onChange={setPoint}
                          />
                          <div className="derivative">
                            ƒ′(x) = {formula.derivative}
                          </div>
                          <div className="stat">
                            <span>Slope at x = {fmt(point)}</span>
                            <strong>{fmt(slope)}</strong>
                          </div>
                        </>
                      ) : (
                        <>
                          <Slider
                            label="a"
                            description="Lower bound"
                            value={lower}
                            min={-8}
                            max={8}
                            step={0.1}
                            onChange={setLower}
                          />
                          <Slider
                            label="b"
                            description="Upper bound"
                            value={upper}
                            min={-8}
                            max={8}
                            step={0.1}
                            onChange={setUpper}
                          />
                          <Slider
                            label="n"
                            description="Midpoint rectangles"
                            value={rectangles}
                            min={4}
                            max={100}
                            step={1}
                            onChange={setRectangles}
                          />
                          <div className="stat">
                            <span>Signed integral ≈</span>
                            <strong>{fmt(area)}</strong>
                          </div>
                          <div className="parameter-tip">
                            Numerical estimate; singularities and improper
                            integrals may not converge.
                          </div>
                        </>
                      )}
                    </section>
                  )}
                </aside>
              </div>
              <details className="formula-notes">
                <summary>{linear ? "Understand the transformation" : "Explore this formula"}<span aria-hidden="true">+</span></summary>
                  <section className="insight">
                    <div className="insight-icon">
                      <Layers size={20} />
                    </div>
                    <div>
                      <div className="tiny-label">
                        {linear
                          ? "Geometric meaning"
                          : mode === "Functions"
                            ? "Reading the graph"
                            : mode === "Derivatives"
                              ? "Instantaneous slope"
                              : "Signed accumulation"}
                      </div>
                      <p>
                        {linear
                          ? `The matrix maps v = (${vector.join(", ")}) to Av = (${out.map(fmt).join(", ")}). Its determinant is ${fmt(det)}: ${det === 0 ? "the plane collapses to a line or point." : `areas scale by ${fmt(Math.abs(det))}${det < 0 ? " and orientation reverses" : ""}.`}`
                          : mode === "Functions"
                            ? "The solid curve is the sum of its components. At every x, add the heights of the dashed curves to find the result."
                            : mode === "Derivatives"
                              ? `At x = ${fmt(point)}, the curve has slope ${fmt(slope)}. The tangent captures its local direction; the purple curve traces the derivative.`
                              : "Each rectangle estimates a small slice of signed area. Increase the count to see the midpoint approximation approach the numerical integral."}
                      </p>
                    </div>
                  </section>
                {!linear && <Explanation formula={formula} params={params} />}
              </details>
              {!linear && (
                <section className="presets">
                  <div className="preset-heading"><h2>Start from a shape</h2></div>
                  <div className="preset-grid">
                    {presets.map((p) => (
                      <button
                        key={p.name}
                        className={
                          expression === p.expression ? "selected" : ""
                        }
                        onClick={() => {
                          setInput(p.expression);
                          setExpression(p.expression);
                          setParams({ ...params, ...p.params, d: 0 });
                          setError("");
                        }}
                      >
                        <PresetCurve expression={p.expression} params={p.params} />
                        <div>
                          <strong>{p.name}</strong>
                          <code>{p.expression}</code>
                        </div>
                        {expression === p.expression ? (
                          <Check size={16} />
                        ) : (
                          <ArrowUpRight size={16} />
                        )}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
      </main>
    </div>
  );
}
function PresetCurve({ expression, params }: { expression: string; params: Record<string, number> }) {
  const points = useMemo(() => {
    const curve = compileFormula(expression);
    const values = Array.from({ length: 81 }, (_, i) =>
      curve.evaluate(-3 + i * 6 / 80, { ...params, d: 0 }),
    );
    const scale = 32 / Math.max(1, ...values.map(Math.abs));
    return values.map((y, i) => `${i * 2},${40 - y * scale}`).join(" ");
  }, [expression, params]);
  return <svg className="preset-curve" viewBox="0 0 160 80" aria-hidden="true"><path d="M0 40H160M80 0V80" className="preview-axis" /><polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" /></svg>;
}
function describe(e: string, p: string) {
  if (e.includes(`${p} sin`) || e.includes(`${p} cos`)) return "Amplitude";
  if (e.includes(`(${p} x`)) return "Angular frequency";
  if (e.includes(`${p} x^2`)) return "Quadratic coefficient";
  if (e.endsWith(`+ ${p}`)) return "Vertical offset";
  return "Formula parameter";
}
function Slider({
  label,
  description,
  value,
  min,
  max,
  step,
  onChange,
  color = "var(--dp-cool, #75a7ff)",
}: {
  label: string;
  description: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (n: number) => void;
  color?: string;
}) {
  return (
    <div className="slider-group">
      <div>
        <label htmlFor={`slider-${description}-${label}`}>
          <em style={{ color }}>{label}</em> {description}
        </label>
        <output>{fmt(value)}</output>
      </div>
      <input
        id={`slider-${description}-${label}`}
        aria-label={`${description} ${label}`}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ accentColor: color }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <div className="range-labels">
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
