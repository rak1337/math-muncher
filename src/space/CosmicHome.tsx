import { SpaceWorkspace } from "./SpaceWorkspace";
import "./observatory.css";

export function CosmicHome({ onWorkbench }: { onWorkbench: () => void }) {
  return <div className="observatory">
    <header className="observatory-header">
      <a href="?workspace=Functions" className="observatory-brand"><img src="/one-more-dimension-mark.svg" alt="" width="28" height="28" /><span>One More<br />Dimension</span></a>
      <nav aria-label="Mathematics"><a href="?workspace=Functions" aria-current="page">Functions</a><a href="?workspace=Derivatives">Derivatives</a><a href="?workspace=Integrals">Integrals</a></nav>
      <button onClick={onWorkbench}>Open workbench <span aria-hidden="true">↗</span></button>
    </header>
    <div className="observatory-title"><h1>A function.<br /><em>Another perspective.</em></h1><span className="observatory-index">01 / EXPLORE</span></div>
    <SpaceWorkspace onWorkbench={onWorkbench} initialDimension={3} initialExpression="z = sin(x) * cos(y)" />
  </div>;
}
