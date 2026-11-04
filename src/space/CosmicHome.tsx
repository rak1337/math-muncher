import { useState, useEffect } from 'react';
import { DesignPreviews, type FunctionStudyProps } from './DesignPreviews';
import { SpaceWorkspace } from './SpaceWorkspace';
import { DeckNavigation, useDeckAppearance } from '../interface/DeckControls';

export function CosmicHome({ onWorkbench, initialDimensions=false, ...studyProps }: FunctionStudyProps & { onWorkbench: () => void; initialDimensions?:boolean }) {
  const [dimensions, setDimensions] = useState(initialDimensions);
  const appearance = useDeckAppearance();
  useEffect(()=>setDimensions(initialDimensions),[studyProps.active,initialDimensions]);
  if (!dimensions) return <DesignPreviews {...studyProps} onExit={onWorkbench} onDimensions={() => setDimensions(true)} />;
  return <div className={`app calculus-deck dimensional-deck dp-palette-${appearance.palette} dp-atmosphere-${appearance.atmosphere}`}>
    <a className="skip-link" href="#dimension-content">Skip to workspace</a>
    <DeckNavigation active="Dimensions" onNavigate={name=>{setDimensions(false);studyProps.onNavigate(name);}} appearance={appearance} onHome={() => setDimensions(false)} onDimensions={()=>setDimensions(true)} onWorkbench={onWorkbench} />
    <div id="dimension-content" role="main" tabIndex={-1}><SpaceWorkspace initialDimension={3} initialExpression="z = sin(x) * cos(y)" onWorkbench={onWorkbench} /></div>
  </div>;
}
