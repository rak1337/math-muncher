import { useState } from 'react';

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

export function useDeckAppearance() {
  const [appearance, setAppearance] = useState(readAppearance);
  function update(patch: Partial<typeof appearance>) {
    setAppearance(current => {
      const next = { ...current, ...patch };
      try { localStorage.setItem(preferenceKey, JSON.stringify(next)); } catch { /* Theme remains usable without storage. */ }
      return next;
    });
  }
  return { ...appearance, setPalette: (palette: number) => update({ palette }), setAtmosphere: (atmosphere: number) => update({ atmosphere }) };
}

export function AppearanceMenu({ palette, atmosphere, setPalette, setAtmosphere }: ReturnType<typeof useDeckAppearance>) {
  return <details className="dp-appearance" onKeyDown={event => {
    if (event.key === 'Escape') {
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

export function DeckNavigation({ active, onExit, onHome, appearance }: {
  active: string; onExit: () => void; onHome?: () => void;
  appearance: ReturnType<typeof useDeckAppearance>;
}) {
  return <header className="dp-nav">
    <button type="button" className="dp-brand" aria-label="One More Dimension home" onClick={onHome ?? onExit}><img src="/one-more-dimension-mark.svg" width="28" height="28" alt="" /><span>One More Dimension</span></button>
    {(['Functions', 'Derivatives', 'Integrals'] as const).map(name => <a key={name} href={`?workspace=${name}`} className={active === name ? 'dp-active' : undefined} aria-current={active === name ? 'page' : undefined}>{name}</a>)}
    {!["Functions", "Derivatives", "Integrals"].includes(active) && <span className="dp-current-workspace" aria-current="page">{active}</span>}
    <AppearanceMenu {...appearance} />
    <button type="button" onClick={onExit} className="dp-tools">All tools ↗</button>
  </header>;
}
