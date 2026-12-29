import { useEffect, useState } from 'react'
import type { Game } from '../play/game'
import { Hud } from './hud'
import { useGameState } from './hooks'
import { PauseScreen } from './pause-screen'
import { ResultsScreen } from './results-screen'
import { TitleScreen } from './title-screen'
import { Wordmark } from './wordmark'

let loading: Promise<Game> | null = null

/** Loads once, however many times React asks. */
function load(progress: (share: number) => void): Promise<Game> {
  loading ??= import('../play/game').then(({ loadGame }) => loadGame(document.querySelector<HTMLCanvasElement>('#stage')!, progress))
  return loading
}

export function App() {
  const [game, setGame] = useState<Game | null>(null)
  const [share, setShare] = useState(0.04)
  const [broken, setBroken] = useState(false)
  useEffect(() => {
    load(setShare).then((loaded) => {
      // Lets test scripts drive the real page one step at a time.
      if (import.meta.env.DEV) Object.assign(window, { game: loaded })
      setGame(loaded)
    }, (problem: unknown) => {
      console.error(problem)
      setBroken(true)
    })
  }, [])
  if (broken) return <Trouble />
  return game ? <Machine game={game} /> : <Loading share={share} />
}

function Machine({ game }: { game: Game }) {
  const { screen, paused } = useGameState(game)
  if (screen === 'title') return <TitleScreen game={game} />
  if (screen === 'results') return <ResultsScreen game={game} />
  return (
    <>
      <Hud game={game} />
      {paused && <PauseScreen game={game} />}
    </>
  )
}

function Loading({ share }: { share: number }) {
  return (
    <main className="screen loading">
      <Wordmark />
      <div className="loading-road" role="progressbar" aria-label="Loading" aria-valuenow={Math.round(share * 100)}>
        <i style={{ transform: `scaleX(${share})` }} />
      </div>
    </main>
  )
}

function Trouble() {
  return (
    <main className="screen loading">
      <Wordmark />
      <p className="pitch">This browser could not start the 3D graphics. Update it, or try Chrome, Edge, Firefox or Safari on another device.</p>
    </main>
  )
}
