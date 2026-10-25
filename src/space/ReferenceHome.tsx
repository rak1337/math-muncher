import { useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Atom, Compass, Infinity, Layers3, Move3D, Sparkles, X } from "lucide-react";
import "./reference-home.css";

const dimensions = [
  { n: 1, title: "1D", items: ["Number line", "Function mappings", "Prime gaps"] },
  { n: 2, title: "2D", items: ["Function plots", "Rose curves", "Lissajous figures"] },
  { n: 3, title: "3D", items: ["Surfaces z = f(x,y)", "Torus & saddle", "Orbit controls"] },
  { n: 4, title: "4D", items: ["Tesseract projections", "Clifford torus", "Sphere slices"] },
  { n: 5, title: "5D", items: ["Penteract projections", "Regular simplex", "Two hidden axes"] },
  { n: 8, title: "nD", items: ["Up to 12 dimensions", "Unit-ball samples", "Parallel coordinates"] },
];
const features = [
  { Icon: Atom, title: "Unified engine", text: "One system. All dimensions." },
  { Icon: Move3D, title: "Dynamic input", text: "Dimension follows your variables." },
  { Icon: Layers3, title: "Multiple views", text: "Projections, slices and coordinates." },
  { Icon: Compass, title: "Direct interaction", text: "Rotate, inspect and explore." },
  { Icon: Sparkles, title: "Built for discovery", text: "Follow patterns into new dimensions." },
];

export function ReferenceHome({ open, submit }: { open: (n: number) => void; submit: (expression: string) => void }) {
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  function exploreExpression(expression: string) {
    try {
      submit(expression);
      setError("");
    } catch (err) {
      setError((err as Error).message);
      inputRef.current?.focus();
    }
  }

  return (
    <div className="reference-home">
      <header className="landing-nav">
        <a className="landing-brand" href="?workspace=Functions" aria-label="One More Dimension home">
          <img src="/one-more-dimension-mark.svg" alt="" width="32" height="32" />
          <span>One More Dimension</span>
        </a>
        <nav aria-label="Explore mathematics">
          <button onClick={() => open(1)}>Explore</button>
          <a href="#reference-dimensions">Presets</a>
          <button onClick={() => dialogRef.current?.showModal()}>About</button>
        </nav>
      </header>

      <div className="landing-content">
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-copy">
            <p className="landing-eyebrow">One engine. Infinite dimensions.</p>
            <h1 id="landing-title">From 1D to <em>nD</em></h1>
            <p className="landing-intro">Explore functions, shapes and patterns across dimensions. One engine. Infinite perspectives.</p>
            <form className={`landing-equation${error ? " has-error" : ""}`} onSubmit={e => { e.preventDefault(); exploreExpression(input); }}>
              <input name="equation" ref={inputRef} aria-label="Equation to explore" aria-invalid={Boolean(error)} aria-describedby={error ? "landing-error" : undefined}
                value={input} onChange={e => { setInput(e.target.value); setError(""); }} maxLength={240}
                placeholder="Try: sin(x), y = x^2, z = sin(x)*cos(y)…" autoComplete="off" autoCapitalize="none" spellCheck={false} />
              <button aria-label="Explore equation" type="submit"><ArrowRight size={20} /></button>
            </form>
            {error && <p id="landing-error" className="landing-error" role="alert">{error}</p>}
            <div className="landing-dimensions" aria-label="Open a dimension">
              {dimensions.map(({ n, title }) => <button key={n} onClick={() => open(n)} aria-label={`Explore ${title}`}>{title}</button>)}
            </div>
          </div>
          <div className="landing-visual">
            <div className="landing-wave-art" role="img" aria-label="Luminous mathematical wave illustration from the selected design reference" />
            <div className="landing-coordinate"><span>1D</span><i>x ∈ ℝ</i></div>
            <button className="landing-wave-link" onClick={() => exploreExpression("y = sin(x)")}><span><b aria-hidden="true">●</b> sin(x)</span><ArrowUpRight size={15} /><span className="landing-sr">Explore sine graph</span></button>
          </div>
        </section>

        <section className="landing-features" aria-label="Capabilities">
          {features.map(({ Icon, title, text }) => <div key={title}><span className="landing-feature-icon"><Icon size={23} strokeWidth={1.25} aria-hidden="true" /></span><div><h2>{title}</h2><p>{text}</p></div></div>)}
        </section>

        <section className="landing-catalog" id="reference-dimensions" aria-labelledby="catalog-title">
          <div className="landing-section-heading"><h2 id="catalog-title">Explore by Dimension</h2><p>Each dimension opens another way to see mathematics.</p></div>
          <div className="landing-cards">
            {dimensions.map(({ n, title, items }, index) => <button className="landing-card" key={n} onClick={() => open(n)} aria-label={`View ${title} presets`}>
              <span className="landing-card-title">{title}</span>
              <span className={`landing-card-art art-${index}`} aria-hidden="true" />
              <span className="landing-card-items">{items.map(item => <span key={item}>{item}</span>)}</span>
              <span className="landing-card-action">View presets <ArrowRight size={14} /></span>
            </button>)}
          </div>
        </section>

        <section className="landing-engine" aria-labelledby="engine-title">
          <span className="landing-feature-icon"><Infinity size={27} strokeWidth={1.3} aria-hidden="true" /></span>
          <div><h2 id="engine-title">More than just plots</h2><p>Coordinates, projections, slices and rotations.<br />One connected mathematical workspace.</p></div>
          <button className="landing-engine-demo" onClick={() => open(4)} aria-label="Explore tesseract in four dimensions">
            <code>n = 4<br />object = tesseract<br />projection = P (3 × 4)<br />rotation = XW</code>
            <span className="landing-mini-cube" aria-hidden="true">◇<span>◇</span></span>
            <span className="landing-projection">PROJECTION<br />4D → 3D <ArrowUpRight size={13} /></span>
          </button>
        </section>
      </div>

      <footer className="landing-footer">
        <a className="landing-brand" href="?workspace=Functions"><img src="/one-more-dimension-mark.svg" alt="" width="28" height="28" /><span>One More Dimension</span></a>
        <p>Higher dimensions. Clearer thinking.</p>
        <nav aria-label="Footer"><button onClick={() => open(1)}>Explore</button><a href="#reference-dimensions">Presets</a><button onClick={() => dialogRef.current?.showModal()}>About</button></nav>
      </footer>
      <dialog className="landing-dialog" ref={dialogRef} aria-labelledby="about-title">
        <button className="landing-dialog-close" aria-label="Close about" onClick={() => dialogRef.current?.close()}><X size={20} /></button>
        <h2 id="about-title">One More Dimension</h2>
        <p>A local workspace for functions, calculus and higher-dimensional geometry.</p>
        <p>Higher dimensions are explored through projections, slices and encodings. Sampled plots are numerical views, not proofs.</p>
      </dialog>
    </div>
  );
}
