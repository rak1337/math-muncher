// The bar's play/pause switch for every animation, and Space as its key.
import { type MouseEvent, useEffect } from 'react'
import { togglePaused, usePaused } from './clock.ts'

const busy = 'input,textarea,select,button,a,[role=slider],[contenteditable]'

export function PauseToggle() {
  const paused = usePaused()

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as HTMLElement).closest?.(busy)) return
      e.preventDefault()
      togglePaused()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  return (
    <button className="pause-toggle" aria-label={paused ? 'Play animations' : 'Pause animations'} title={paused ? 'Play  Space' : 'Pause  Space'} aria-pressed={paused} onClick={togglePaused}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {paused ? <path d="M8 5.6v12.8c0 .8.9 1.3 1.6.8l9.4-6.4a1 1 0 0 0 0-1.6L9.6 4.8C8.9 4.3 8 4.8 8 5.6Z" /> : <><rect x="6.5" y="5" width="3.6" height="14" rx="1.2" /><rect x="13.9" y="5" width="3.6" height="14" rx="1.2" /></>}
      </svg>
    </button>
  )
}

/** A click on the standing values holds them still; a second click lets them run. */
export function onReadoutClick(e: MouseEvent) {
  if ((e.target as HTMLElement).closest(busy)) return
  if (getSelection()?.toString()) return
  togglePaused()
}
