import { useEffect, useRef, useSyncExternalStore } from 'react';
import './deck-theme.css';

export type DeckWorkspace = 'Functions' | 'Derivatives' | 'Integrals' | 'Vectors & matrices' | 'Compare formulas' | 'Research workbench' | 'Scan formula' | 'Math explorer' | 'Reality lab';

export const palettes = ['Moonlight', 'Aurora', 'Ultraviolet', 'Solar dust'];
export const atmospheres = ['Quiet', 'Starfield'];
const preferenceKey = 'omd.appearance.v1';

function readAppearance(): { palette: number; atmosphere: number } {
  try {
    const value = JSON.parse(localStorage.getItem(preferenceKey) ?? 'null');
    return {
      palette: Number.isInteger(value?.palette) && value.palette >= 0 && value.palette < palettes.length ? value.palette : 0,
      atmosphere: value?.atmosphere === 0 ? 0 : 1,
    };
  } catch { return { palette: 0, atmosphere: 1 }; }
}

let appearanceSnapshot: ReturnType<typeof readAppearance> | undefined;
const appearanceListeners = new Set<() => void>();
function getAppearance() { return appearanceSnapshot ??= readAppearance(); }
function notifyAppearance() { appearanceListeners.forEach(listener => listener()); }
function onAppearanceStorage(event: StorageEvent) {
  if (event.key !== preferenceKey && event.key !== null) return;
  appearanceSnapshot = readAppearance();
  notifyAppearance();
}
function subscribeAppearance(listener: () => void) {
  if (appearanceListeners.size === 0) window.addEventListener('storage', onAppearanceStorage);
  appearanceListeners.add(listener);
  return () => {
    appearanceListeners.delete(listener);
    if (appearanceListeners.size === 0) window.removeEventListener('storage', onAppearanceStorage);
  };
}
function updateAppearance(patch: Partial<ReturnType<typeof readAppearance>>) {
  appearanceSnapshot = { ...getAppearance(), ...patch };
  try { localStorage.setItem(preferenceKey, JSON.stringify(appearanceSnapshot)); } catch { /* Retain the session preference when storage is unavailable. */ }
  notifyAppearance();
}
export function useDeckAppearance() {
  const appearance = useSyncExternalStore(subscribeAppearance, getAppearance);
  return { ...appearance, setPalette: (palette: number) => updateAppearance({ palette }), setAtmosphere: (atmosphere: number) => updateAppearance({ atmosphere }) };
}

export function AppearanceMenu({ palette, atmosphere, setPalette, setAtmosphere }: ReturnType<typeof useDeckAppearance>) {
  return <details className="dp-appearance" onKeyDown={event => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      event.currentTarget.open = false;
      event.currentTarget.querySelector('summary')?.focus();
    }
  }}>
    <summary>Appearance</summary>
    <div className="dp-theme-bar">
      <div role="group" aria-label="Colour scheme"><span>Palette</span>{palettes.map((name, index) =>
        <button type="button" key={name} aria-pressed={palette === index} onClick={() => setPalette(index)}><i className={`dp-swatch dp-swatch-${index}`} />{name}</button>)}</div>
      <div role="group" aria-label="Space atmosphere"><span>Space</span>{atmospheres.map((name, index) =>
        <button type="button" key={name} aria-pressed={atmosphere === index} onClick={() => setAtmosphere(index)}>{name}</button>)}</div>
    </div>
  </details>;
}

export function PlaybackButton({ playing, onToggle, disabled = false, subject = "animation" }: { playing: boolean; onToggle: () => void; disabled?: boolean; subject?: string }) {
  return <div className="dp-playback"><button type="button" disabled={disabled} aria-label={`${playing ? "Pause" : "Play"} ${subject}`} onClick={onToggle}>{playing ? 'Ⅱ Pause' : '▷ Play'}</button></div>;
}

export function DeckNavigation({ active, onExit, onHome, onNavigate, appearance, toolsOpen }: {
  toolsOpen: boolean; active: string; onExit: () => void; onHome?: () => void; onNavigate?: (name: "Functions" | "Derivatives" | "Integrals") => void;
  appearance: ReturnType<typeof useDeckAppearance>;
}) {
  const toolsButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!toolsOpen) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onExit();
      toolsButton.current?.focus();
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [toolsOpen, onExit]);
  return <header className="dp-nav">
    <button type="button" className="dp-brand" aria-label="One More Dimension home" onClick={onHome ?? onExit}><img src="/one-more-dimension-mark.svg" width="28" height="28" alt="" /><span>One More Dimension</span></button>
    {(['Functions', 'Derivatives', 'Integrals'] as const).map(name => <a key={name} href={`?workspace=${name}`} onClick={event=>{if(!onNavigate || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;event.preventDefault();onNavigate(name);}} className={active === name ? 'dp-active' : undefined} aria-current={active === name ? 'page' : undefined}>{name}</a>)}
    {!["Functions", "Derivatives", "Integrals"].includes(active) && <span className="dp-current-workspace" aria-current="page">{active}</span>}
    <AppearanceMenu {...appearance} />
    <button ref={toolsButton} type="button" aria-expanded={toolsOpen} aria-controls="deck-workspaces" onClick={onExit} className="dp-tools">All tools ↗</button>
  </header>;
}

export function DeckToolList({ onDimensions, onWorkbench, onNavigate }: { onDimensions: () => void; onWorkbench: () => void; onNavigate: (workspace: DeckWorkspace) => void }) {
  const tools: [DeckWorkspace, string][] = [
    ['Vectors & matrices', 'Linear algebra'], ['Compare formulas', 'Compare formulas'],
    ['Research workbench', 'Research'], ['Scan formula', 'Scan formula'],
    ['Math explorer', 'Learn'], ['Reality lab', 'Physics'],
  ];
  return <nav id="deck-workspaces" className="dp-tool-list" aria-label="All workspaces">
    <button type="button" onClick={onDimensions}>Dimensions</button>
    <button type="button" onClick={onWorkbench}>Equation tools</button>
    {tools.map(([workspace, label]) => <a key={workspace} href={`?workspace=${encodeURIComponent(workspace)}`} onClick={event=>{if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();onNavigate(workspace);}}>{label}</a>)}
  </nav>;
}
