import { useCallback, useEffect, useRef, useState } from 'react'
import { AppearanceMenu, useAppearance } from '@omd/appearance'
import { type Engine, loadEngine, type Round } from '@omd/math-core'
import { countOf, dailySeed, type Game, levelOf, LIVES, type Mode, MODES, move, multiplier, munch, start, tierOf, timeout, today } from './game.ts'
import { MathView } from './Math.tsx'

const BEST = 'omd.muncher.best'
const readBest = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(BEST) ?? '{}')
  } catch {
    return {}
  }
}

export function App() {
  const [appearance, setAppearance] = useAppearance()
  const [engine, setEngine] = useState<Engine | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('sums')
  const [game, setGame] = useState<Game | null>(null)
  const [best, setBest] = useState(readBest)
  // The best score as it stood when this game began, so the end card can say "New best".
  const [before, setBefore] = useState(0)
  // Counts games, so that replaying the same daily seed still gets a fresh board and clock.
  const [run, setRun] = useState(0)

  useEffect(() => {
    loadEngine().then(setEngine, (e) => setFailed(String(e?.message ?? e)))
  }, [])

  const roundFor = useCallback(
    (m: Mode, seed: number, index: number): Round => {
      const level = levelOf(index)
      return engine!.request('muncher.round', { seed: (seed + index * 7919) % 2 ** 53, tier: tierOf(m, index), level, count: countOf(level) })
    },
    [engine],
  )

  const play = (m: Mode) => {
    const seed = Math.floor(Math.random() * 2 ** 31)
    setBefore(best[m] ?? 0)
    setRun((r) => r + 1)
    setGame(start(m, seed, 0, roundFor(m, seed, 0)))
  }
  // Everyone gets the same mixed board on the same UTC day.
  const playDaily = () => {
    const day = today()
    const seed = dailySeed(day)
    setBefore(best[`daily:${day}`] ?? 0)
    setRun((r) => r + 1)
    setGame(start('mixed', seed, 0, roundFor('mixed', seed, 0), { daily: day }))
  }
  const bestKey = (g: Game) => (g.daily ? `daily:${g.daily}` : g.mode)
  const next = useCallback(() => {
    setGame((g) => (g && (g.phase === 'cleared' || g.phase === 'timeout') ? start(g.mode, g.seed, g.index + 1, roundFor(g.mode, g.seed, g.index + 1), g) : g))
  }, [roundFor])

  // Remember the best score per mode, and per day for daily games.
  const key = game ? bestKey(game) : null
  useEffect(() => {
    if (game?.phase !== 'over' || !key) return
    setBest((b) => {
      if ((b[key] ?? 0) >= game.score) return b
      // Only today's daily best is worth keeping.
      const kept = Object.fromEntries(Object.entries(b).filter(([k]) => !k.startsWith('daily:') || k === key || k === `daily:${today()}`))
      const nb = { ...kept, [key]: game.score }
      try {
        localStorage.setItem(BEST, JSON.stringify(nb))
      } catch {
        // Not remembered in private mode.
      }
      return nb
    })
  }, [game?.phase, key, game?.score])

  return (
    <div className="app">
      <header className="bar">
        <button className="brand" onClick={() => setGame(null)} aria-label="Muncher menu">
          <img src="/mark.svg" alt="" width="26" height="26" />
          <span>Muncher</span>
        </button>
        {game ? <Hud game={game} /> : <a className="home-link" href="https://rakshak.dev" title="Rakshak D S: more projects">rakshak.dev</a>}
        <AppearanceMenu value={appearance} onChange={setAppearance} />
      </header>
      <main className="main">
        {failed ? (
          <p className="center bad">The engine could not load: {failed}</p>
        ) : !engine ? (
          <p className="center muted">Loading engine</p>
        ) : !game ? (
          <Menu mode={mode} setMode={setMode} best={best} daily={best[`daily:${today()}`]} onPlay={() => play(mode)} onDaily={playDaily} />
        ) : (
          <Board key={`${run}-${game.index}`} game={game} setGame={setGame} onNext={next} onAgain={() => (game.daily ? playDaily() : play(game.mode))} onMenu={() => setGame(null)} best={before} />
        )}
      </main>
    </div>
  )
}

function Menu({
  mode,
  setMode,
  best,
  daily,
  onPlay,
  onDaily,
}: {
  mode: Mode
  setMode: (m: Mode) => void
  best: Record<string, number>
  daily: number | undefined
  onPlay: () => void
  onDaily: () => void
}) {
  return (
    <section className="menu" aria-labelledby="menu-title">
      <h1 id="menu-title">Muncher</h1>
      <div className="modes" role="radiogroup" aria-label="Topic">
        {MODES.map((m) => (
          <button key={m.id} role="radio" aria-checked={mode === m.id} className="mode" onClick={() => setMode(m.id)} onDoubleClick={onPlay}>
            <span>{m.name}</span>
            {best[m.id] ? <small>{best[m.id]}</small> : null}
          </button>
        ))}
      </div>
      <div className="actions">
        <button className="primary" onClick={onPlay} autoFocus>
          Play
        </button>
        <button className="secondary daily" onClick={onDaily} aria-label={daily ? `Daily, best today ${daily}` : 'Daily'}>
          Daily
          {daily ? <small>{daily}</small> : null}
        </button>
      </div>
    </section>
  )
}

function Hud({ game }: { game: Game }) {
  return (
    <div className="hud" aria-label="Status">
      <span className="lives" aria-label={`${game.lives} of ${LIVES} lives`}>
        {Array.from({ length: LIVES }, (_, i) => (
          <i key={i} className={i < game.lives ? 'on' : ''} />
        ))}
      </span>
      <span className="score" aria-label={`Score ${game.score}`}>
        {game.score}
      </span>
      <span className={`streak ${multiplier(game.streak) > 1 ? 'hot' : ''}`} aria-label={`Multiplier ${multiplier(game.streak)}`}>
        ×{multiplier(game.streak)}
      </span>
    </div>
  )
}

function Board({
  game,
  setGame,
  onNext,
  onAgain,
  onMenu,
  best,
}: {
  game: Game
  setGame: React.Dispatch<React.SetStateAction<Game | null>>
  onNext: () => void
  onAgain: () => void
  onMenu: () => void
  best: number
}) {
  const { round } = game
  const total = round.tiles.length
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 640px)').matches)
  const cols = narrow ? 4 : total / 4
  const [cursor, setCursor] = useState(0)
  const cells = useRef<(HTMLButtonElement | null)[]>([])
  const bar = useRef<HTMLDivElement>(null)
  const deadline = useRef(performance.now() + game.limit * 1000)
  const left = () => Math.max(0, (deadline.current - performance.now()) / 1000)

  useEffect(() => {
    const mq = matchMedia('(max-width: 640px)')
    const on = () => setNarrow(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  // Countdown drawn straight to the bar; React state changes only on timeout.
  useEffect(() => {
    if (game.phase !== 'playing') return
    let frame = 0
    const tick = () => {
      const s = left()
      if (bar.current) {
        bar.current.style.transform = `scaleX(${s / game.limit})`
        bar.current.dataset.low = String(s < 10)
      }
      if (s <= 0) setGame((g) => g && timeout(g))
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [game.phase, game.limit, setGame])

  useEffect(() => {
    if (game.phase === 'playing') cells.current[cursor]?.focus({ preventScroll: true })
  }, [cursor, game.phase])

  // Clearing a round moves on by itself after a beat.
  useEffect(() => {
    if (game.phase !== 'cleared') return
    const t = setTimeout(onNext, 1400)
    return () => clearTimeout(t)
  }, [game.phase, onNext])

  const eat = (i: number) => {
    setCursor(i)
    setGame((g) => g && munch(g, i, left()))
  }
  const describe = round.rule === 'derivative' ? 'Eat every function whose derivative is' : 'Eat everything equal to'

  return (
    <section className="board" aria-label="Board">
      <div className="target">
        <span className="rule">{describe}</span>
        <MathView value={round.target} />
        <span className="meta">
          {round.tier} · level {round.level}
        </span>
      </div>
      <div className="timer" aria-hidden>
        <div ref={bar} />
      </div>
      <div
        className="grid"
        style={{ '--cols': cols } as React.CSSProperties}
        onKeyDown={(e) => {
          if (game.phase !== 'playing') return
          if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') {
            e.preventDefault()
            setCursor((c) => move(c, e.key, cols, total))
          }
        }}
      >
        {round.tiles.map((t, i) => {
          const eaten = game.eaten.includes(i)
          const wrong = game.wrong.includes(i)
          const state = eaten ? 'eaten' : wrong ? 'wrong' : 'live'
          return (
            <button
              key={i}
              ref={(el) => {
                cells.current[i] = el
              }}
              className={`tile ${state}`}
              tabIndex={i === cursor ? 0 : -1}
              aria-disabled={state !== 'live' || game.phase !== 'playing'}
              aria-label={eaten ? `${t.expr.text}, eaten` : wrong ? `${t.expr.text}, wrong, equals ${t.reveal.text}` : t.expr.text}
              onClick={() => state === 'live' && eat(i)}
              onFocus={() => setCursor(i)}
            >
              {state !== 'eaten' && <MathView value={t.expr} />}
              {wrong && (
                <span className="reveal">
                  {round.rule === 'derivative' ? 'gives ' : '= '}
                  <MathView value={t.reveal} />
                </span>
              )}
              {game.last?.tile === i && game.last.good && <span className="points">+{game.last.points}</span>}
            </button>
          )
        })}
      </div>
      <p className="sr" aria-live="assertive">
        {game.last ? (game.last.good ? `Yes, plus ${game.last.points}` : 'Wrong') : ''}
      </p>
      {game.phase !== 'playing' && <Overlay game={game} onNext={onNext} onAgain={onAgain} onMenu={onMenu} best={best} />}
    </section>
  )
}

function Overlay({ game, onNext, onAgain, onMenu, best }: { game: Game; onNext: () => void; onAgain: () => void; onMenu: () => void; best: number }) {
  const missed = game.round.tiles.map((t, i) => ({ t, i })).filter(({ t, i }) => t.correct && !game.eaten.includes(i))
  return (
    <div className="overlay" role="dialog" aria-modal="false" aria-labelledby="overlay-title">
      <div className="card">
        {game.phase === 'cleared' && (
          <>
            <h2 id="overlay-title">Cleared</h2>
            <p className="muted">Round {game.index + 1} · {game.score} points</p>
            <button className="primary" onClick={onNext} autoFocus>
              Next round
            </button>
          </>
        )}
        {game.phase === 'timeout' && (
          <>
            <h2 id="overlay-title">Time</h2>
            {missed.length > 0 && <Missed tiles={missed.map((m) => m.t.expr)} />}
            <button className="primary" onClick={onNext} autoFocus>
              Next round
            </button>
          </>
        )}
        {game.phase === 'over' && (
          <>
            <h2 id="overlay-title">{game.score}</h2>
            <p className="muted">{game.score > best ? 'New best' : best ? `Best ${best}` : 'Final score'}</p>
            {missed.length > 0 && <Missed tiles={missed.map((m) => m.t.expr)} />}
            <div className="actions">
              <button className="primary" onClick={onAgain} autoFocus>
                Play again
              </button>
              <button className="secondary" onClick={onMenu}>
                Topics
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Missed({ tiles }: { tiles: { text: string; latex: string; mathml: string }[] }) {
  return (
    <div className="missed">
      <span className="muted">Still on the board</span>
      <div>
        {tiles.map((t) => (
          <span key={t.text} className="pill">
            <MathView value={t} />
          </span>
        ))}
      </div>
    </div>
  )
}
