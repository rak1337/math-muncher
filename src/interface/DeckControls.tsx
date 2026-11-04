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

const workspaceLinks: [DeckWorkspace, string][] = [
 ['Functions','Functions'], ['Derivatives','Derivatives'], ['Integrals','Integrals'],
 ['Vectors & matrices','Linear algebra'], ['Compare formulas','Compare'],
 ['Research workbench','Research'], ['Scan formula','Scan'], ['Math explorer','Learn'], ['Reality lab','Physics'],
];
export function DeckNavigation({active,onHome,onNavigate,onDimensions,onWorkbench,appearance}: {
 active:string; onHome:()=>void; onNavigate:(name:DeckWorkspace)=>void;
 onDimensions:()=>void; onWorkbench:()=>void; appearance:ReturnType<typeof useDeckAppearance>;
}) {
 const nav=useRef<HTMLElement>(null);
 useEffect(()=>{nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView({block:'nearest',inline:'nearest'});},[active]);
 return <header className="dp-nav dp-flat-nav">
  <button type="button" className="dp-brand" aria-label="One More Dimension home" onClick={onHome}><img src="/one-more-dimension-mark.svg" width="28" height="28" alt=""/><span>One More Dimension</span></button>
  <nav ref={nav} className="dp-workspace-tabs" aria-label="Workspaces">
   {workspaceLinks.map(([name,label],i)=><span className="dp-tab-slot" key={name}>
    <a href={`?workspace=${encodeURIComponent(name)}`} onClick={event=>{if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();onNavigate(name);}} className={active===name?'dp-active':undefined} aria-current={active===name?'page':undefined}>{label}</a>
    {i===2&&<button type="button" onClick={onDimensions} className={active==='Dimensions'?'dp-active':undefined} aria-current={active==='Dimensions'?'page':undefined}>Dimensions</button>}
   </span>)}
   <button type="button" onClick={onWorkbench} className={active==='Equation tools'?'dp-active':undefined} aria-current={active==='Equation tools'?'page':undefined}>Equation tools</button>
  </nav>
  <AppearanceMenu {...appearance}/>
 </header>;
}
