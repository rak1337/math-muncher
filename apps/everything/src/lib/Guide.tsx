// The guide: a book beside the appearance menu that explains the world you are in, the scene
// you chose, and the last thing you touched. It never covers the controls it explains.
import { useEffect, useId, useState } from 'react'
import type { Entry, Topic } from '../guide/index.ts'
import { useNow } from './guide.ts'
import { go } from './route.ts'
import { Evidence } from './ui.tsx'
import { load, neighbours } from '../worlds/registry.ts'

type Content = { GUIDE: Record<string, Entry>; topicOf: (e: Entry, t: string) => Topic }
let content: Content | null = null
const fetchContent = () => import('../guide/index.ts').then((m) => (content = m))

const KEY = 'omd.dimensions.guide'
// A first visit on a wide screen opens the guide, so a newcomer sees what the world is for.
const remembered = () => {
  try {
    const v = localStorage.getItem(KEY)
    return v ? v === 'open' : innerWidth > 960
  } catch {
    return false
  }
}

export function Guide({ world }: { world: string }) {
  const [open, setOpen] = useState(remembered)
  const [, setLoaded] = useState(!!content)
  const id = useId()

  useEffect(() => {
    try {
      localStorage.setItem(KEY, open ? 'open' : 'closed')
    } catch {}
    if (open && !content) void fetchContent().then(() => setLoaded(true))
  }, [open])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input,textarea,select,[contenteditable]')) return
      if (e.key === '?' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        setOpen((o) => !o)
      } else if (e.key === 'Escape' && document.querySelector('.guide')) {
        // Close the guide before the world or the shell hears Escape and leaves.
        e.stopPropagation()
        setOpen(false)
      }
    }
    const ask = () => setOpen(true)
    addEventListener('keydown', key, true)
    addEventListener('omd:guide', ask)
    return () => {
      removeEventListener('keydown', key, true)
      removeEventListener('omd:guide', ask)
    }
  }, [])

  return (
    <>
      <button className="guide-toggle" aria-label="Explain this" title="Explain this  ?" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 6.5C10.2 5 7.6 4.5 4 4.8v13.4c3.6-.3 6.2.2 8 1.8 1.8-1.6 4.4-2.1 8-1.8V4.8c-3.6-.3-6.2.2-8 1.7Z" />
          <path d="M12 6.5V20" />
        </svg>
      </button>
      {open && <Panel id={id} world={world} onClose={() => setOpen(false)} />}
    </>
  )
}

function Panel({ id, world, onClose }: { id: string; world: string; onClose: () => void }) {
  const now = useNow()
  const entry = content?.GUIDE[world]
  const here = now?.world === world ? now : null
  const topic = entry && content ? content.topicOf(entry, here?.topic ?? '_') : null
  let said = null
  try {
    said = entry?.read && here ? entry.read(here) : null
  } catch {
    said = null
  }
  const lines = said?.lines.filter(Boolean) ?? []

  return (
    <aside className="guide" id={id} aria-label="Guide">
      <header className="guide-head">
        <h2>{topic?.name ?? 'Guide'}</h2>
        <button className="guide-close" aria-label="Close guide" onClick={onClose}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      {!entry || !topic ? (
        <div className="guide-body" aria-busy={!content}>
          {content && <p>No notes for this world yet.</p>}
        </div>
      ) : (
        <div className="guide-body">
          {said && (
            <section className="guide-now" key={said.title} aria-live="polite">
              <p className="guide-now-title">
                {said.title}
                {said.kind && <Evidence kind={said.kind} />}
              </p>
              {lines.map((l) => (
                <p key={l}>{l}</p>
              ))}
            </section>
          )}
          <p className="guide-lede">{topic.see ?? entry.about}</p>
          {topic.see && <p>{entry.about}</p>}
          <p className="guide-act">{entry.act}</p>

          {(topic.how || topic.eq || topic.cases) && (
            <section>
              <h3>How it works</h3>
              {topic.eq && (
                <div className="guide-eq">
                  {topic.eq.map((e) => (
                    <code key={e}>{e}</code>
                  ))}
                </div>
              )}
              {topic.how?.map((h) => (
                <p key={h}>{h}</p>
              ))}
              {topic.cases && (
                <dl className="guide-cases">
                  {topic.cases.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          )}

          {topic.try && (
            <section>
              <h3>Things to try</h3>
              <ul>
                {topic.try.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          )}

          {topic.real && (
            <section>
              <h3>In the real world</h3>
              {topic.real.map((r) => (
                <p key={r}>{r}</p>
              ))}
            </section>
          )}

          <section>
            <h3>Nearby worlds</h3>
            <div className="guide-near">
              {neighbours(world).map((n) => (
                <button key={n.id} onClick={() => void load(n.id).then(() => go(n.id))}>
                  {n.name}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </aside>
  )
}
