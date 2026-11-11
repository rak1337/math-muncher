// Small shared pieces of every world: chips, sliders, readout lines and the stage layout.
import { createContext, type ReactNode, type RefObject, useContext, useId, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { EngineErrorShape } from '@omd/math-core'
import type { Inks } from './color.ts'
import { fmt, type Size } from './view.ts'
import { usePaused } from './clock.ts'
import { onReadoutClick } from './Pause.tsx'

export const InksContext = createContext<Inks | null>(null)
export const useInks = () => useContext(InksContext)!

/** Where a world's controls appear: the header, beside its name. */
export const ToolSlot = createContext<HTMLElement | null>(null)

export function Chip({ on, onClick, dot, children, disabled, label }: { on?: boolean; onClick: () => void; dot?: 'cool' | 'mid' | 'warm'; children: ReactNode; disabled?: boolean; label?: string }) {
  return (
    <button className="chip" aria-pressed={on} onClick={onClick} disabled={disabled} aria-label={label}>
      {dot && <span className={`dot dot-${dot}`} aria-hidden />}
      {children}
    </button>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={value === v} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  )
}

export function Slider({ name, value, min, max, step, onChange, playing, onPlay, format = (v) => fmt(v, 3), wide }: {
  name: ReactNode
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
  playing?: boolean
  onPlay?: () => void
  format?: (v: number) => string
  wide?: boolean
}) {
  const id = useId()
  // As wide as the widest value in the range: a readout that changes width shoves everything
  // after it. Values near zero print longest (−0.000123), so those are sampled too, and the
  // width only ever grows while the range stays the same.
  const widest = useRef({ key: '', n: 1 })
  const key = `${min} ${max}`
  if (widest.current.key !== key) {
    let n = 1
    const span = max - min || 1
    for (let k = 0; k <= 64; k++) n = Math.max(n, format(min + (span * k) / 64).length)
    for (let e = 1; e <= 6; e++) n = Math.max(n, format(-span * 1.234567 * 10 ** -e).length, format(span * 1.234567 * 10 ** -e).length)
    widest.current = { key, n }
  }
  const chars = (widest.current.n = Math.max(widest.current.n, format(value).length))
  return (
    <div className={`param${wide ? ' wide' : ''}`}>
      <label htmlFor={id}>{name}</label>
      <input id={id} type="range" min={min} max={max} step={step ?? (max - min) / 1000} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output htmlFor={id} style={{ width: `${chars}ch` }}>{format(value)}</output>
      {onPlay && (
        <button className="play" onClick={onPlay} aria-pressed={!!playing} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
      )}
    </div>
  )
}

export function Evidence({ kind, title }: { kind: 'exact' | 'numerical' | 'sampled'; title?: string }) {
  return (
    <span className={`evidence ev-${kind}`} title={title}>
      {kind}
    </span>
  )
}

export function Line({ label, swatch = 'none', children }: { label: ReactNode; swatch?: 'cool' | 'warm' | 'mid' | 'none'; children: ReactNode }) {
  return (
    <div className="line">
      <span className={`key key-${swatch}`}>{label}</span>
      {children}
    </div>
  )
}

export function Problem({ source, error }: { source?: string; error: EngineErrorShape }) {
  const chars = [...(source ?? '')]
  const [a, b] = error.span ?? [chars.length, chars.length]
  return (
    <div className="problem" role="alert">
      {source !== undefined && error.span && (
        <code>
          {chars.slice(0, a).join('')}
          <mark>{chars.slice(a, Math.max(b, a + 1)).join('') || ' '}</mark>
          {chars.slice(Math.max(b, a + 1)).join('')}
        </code>
      )}
      <span>{error.message}</span>
    </div>
  )
}

/** Puts a world's controls in the header. */
export function Tools({ children }: { children: ReactNode }) {
  const slot = useContext(ToolSlot)
  if (!slot) return null
  return createPortal(
    <div className="tools" role="toolbar" aria-label="Controls">
      {children}
    </div>,
    slot,
  )
}

/** Measurements beside whatever is being pointed at, kept inside the stage. */
export function Reading({ at, size, children }: { at: readonly [number, number]; size: Size; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null)
  const [x, y] = at
  useLayoutEffect(() => {
    const n = el.current
    if (!n) return
    const w = n.offsetWidth
    const h = n.offsetHeight
    const gap = 20
    const left = x + gap + w > size.w - 8 ? x - gap - w : x + gap
    const top = y - gap - h < 8 ? y + gap : y - gap - h
    n.style.transform = `translate(${Math.round(Math.max(8, Math.min(size.w - w - 8, left)))}px,${Math.round(Math.max(8, Math.min(size.h - h - 8, top)))}px)`
  })
  if (x < 0 || y < 0 || x > size.w || y > size.h) return null
  return <div className="reading" ref={el}>{children}</div>
}

/** The standing values. A click holds them still, a second lets them run again. */
function Readout({ children }: { children: ReactNode }) {
  const paused = usePaused()
  return (
    <div className="readout" onClick={onReadoutClick} title={paused ? 'Click to play' : 'Click to hold still'} data-paused={paused || undefined}>
      {children}
      {paused && (
        <span className="held" aria-hidden>
          <svg width="10" height="10" viewBox="0 0 10 10"><path d="M3 1.5v7M7 1.5v7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          paused
        </span>
      )}
    </div>
  )
}

/** Controls in the header, the stage filling the rest, the standing results along its foot. */
export function World({ tools, stage, reading, readout, stageRef, className }: { tools?: ReactNode; stage: ReactNode; reading?: ReactNode; readout?: ReactNode; stageRef: RefObject<HTMLDivElement | null>; className?: string }) {
  return (
    <div className={`world ${className ?? ''}`}>
      {tools && <Tools>{tools}</Tools>}
      <div className="stage" ref={stageRef}>
        {stage}
        {reading}
        {readout && <Readout>{readout}</Readout>}
      </div>
    </div>
  )
}

export function Field({ label, value, onChange, invalid, name, wide }: { label: ReactNode; value: string; onChange: (v: string) => void; invalid?: boolean; name: string; wide?: boolean }) {
  return (
    <label className={`field${wide ? ' wide' : ''}`}>
      <span className="fx">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} autoCapitalize="off" autoComplete="off" name={name} aria-label={name} aria-invalid={invalid} maxLength={2000} />
    </label>
  )
}

export const Sep = () => <span className="sep" aria-hidden />

export const PlayIcon = () => (
  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden>
    <path d="M4 2.5v11l9-5.5z" fill="currentColor" />
  </svg>
)
export const PauseIcon = () => (
  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden>
    <path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor" />
  </svg>
)
