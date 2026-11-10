import { useEffect, useRef, useState } from 'react'

export const PALETTES = [
  { name: 'Moonlight', cool: '#9acde9', mid: '#bcc6ee', warm: '#e2d8c8' },
  { name: 'Aurora', cool: '#66dbc7', mid: '#97cce0', warm: '#d4ebbe' },
  { name: 'Ultraviolet', cool: '#93adff', mid: '#c7a5ef', warm: '#f0b7d0' },
  { name: 'Solar dust', cool: '#d0a477', mid: '#eccca0', warm: '#f3dfc2' },
] as const
export const ATMOSPHERES = ['Quiet', 'Starfield'] as const

export interface Appearance {
  palette: number
  atmosphere: number
}

const KEY = 'omd.appearance'

function read(): Appearance {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    const ok = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < max
    return {
      palette: ok(v.palette, PALETTES.length) ? v.palette : 0,
      atmosphere: ok(v.atmosphere, ATMOSPHERES.length) ? v.atmosphere : 1,
    }
  } catch {
    return { palette: 0, atmosphere: 1 }
  }
}

/** Current appearance, applied as classes on <html> and remembered per browser. */
export function useAppearance(): [Appearance, (next: Appearance) => void] {
  const [value, setValue] = useState(read)
  useEffect(() => {
    const el = document.documentElement
    el.className = el.className.replace(/\bdp-(palette|atmosphere)-\d\b/g, '').trim()
    el.classList.add(`dp-palette-${value.palette}`, `dp-atmosphere-${value.atmosphere}`)
    try {
      localStorage.setItem(KEY, JSON.stringify(value))
    } catch {
      // Private mode: appearance just isn't remembered.
    }
  }, [value])
  return [value, setValue]
}

/** Reads a palette's colours from CSS so canvases can paint with the same inks. */
export function inks(): { cool: string; mid: string; warm: string; base: string; text: string } {
  const s = getComputedStyle(document.documentElement)
  const v = (k: string) => s.getPropertyValue(k).trim()
  return { cool: v('--dp-cool'), mid: v('--dp-mid'), warm: v('--dp-warm'), base: v('--dp-base'), text: v('--text') }
}

function Swatch({ p }: { p: (typeof PALETTES)[number] }) {
  return (
    <span
      className="omd-swatch"
      style={{ '--sw-cool': p.cool, '--sw-mid': p.mid, '--sw-warm': p.warm } as React.CSSProperties}
    />
  )
}

export function AppearanceMenu({ value, onChange }: { value: Appearance; onChange: (a: Appearance) => void }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => root.current?.contains(e.target as Node) || setOpen(false)
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        button.current?.focus()
      }
    }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  return (
    <div className="omd-appearance" ref={root}>
      <button ref={button} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
        <Swatch p={PALETTES[value.palette]} />
        Appearance
      </button>
      {open && (
        <div role="dialog" aria-label="Appearance">
          <fieldset>
            <legend>Palette</legend>
            <div className="omd-options">
              {PALETTES.map((p, i) => (
                <label key={p.name}>
                  <input
                    type="radio"
                    name="omd-palette"
                    checked={value.palette === i}
                    onChange={() => onChange({ ...value, palette: i })}
                  />
                  <Swatch p={p} />
                  {p.name}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Atmosphere</legend>
            <div className="omd-options omd-row">
              {ATMOSPHERES.map((a, i) => (
                <label key={a}>
                  <input
                    type="radio"
                    name="omd-atmosphere"
                    checked={value.atmosphere === i}
                    onChange={() => onChange({ ...value, atmosphere: i })}
                  />
                  {a}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      )}
    </div>
  )
}
