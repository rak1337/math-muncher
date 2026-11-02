import { useState, useEffect } from 'react';
import { DesignPreviews, type FunctionStudyProps } from './DesignPreviews';
import { SpaceWorkspace } from './SpaceWorkspace';
import { DeckNavigation, DeckToolList, useDeckAppearance } from '../interface/DeckControls';

export function CosmicHome({ onWorkbench, ...studyProps }: FunctionStudyProps & { onWorkbench: () => void }) {
  const [dimensions, setDimensions] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const appearance = useDeckAppearance();
  useEffect(()=>setDimensions(false),[studyProps.active]);
  if (!dimensions) return <DesignPreviews {...studyProps} onExit={onWorkbench} onDimensions={() => setDimensions(true)} />;
  return <div className={`app calculus-deck dimensional-deck dp-palette-${appearance.palette} dp-atmosphere-${appearance.atmosphere}`}>
    <DeckNavigation toolsOpen={toolsOpen} active="Dimensions" onNavigate={studyProps.onNavigate} appearance={appearance} onHome={() => setDimensions(false)} onExit={() => setToolsOpen(value => !value)} />
    {toolsOpen && <DeckToolList onNavigate={studyProps.onNavigate} onDimensions={() => setToolsOpen(false)} onWorkbench={onWorkbench} />}
    <SpaceWorkspace initialDimension={3} initialExpression="z = sin(x) * cos(y)" onWorkbench={onWorkbench} />
  </div>;
}
