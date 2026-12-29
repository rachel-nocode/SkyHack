import { useEffect, useState, type ComponentType } from 'react'
import type { Game, Screen } from '../play/game'
import { BACKDROPS } from './backdrops'
import { CardScreen } from './card-screen'
import { EndingScreen } from './ending-screen'
import { useGameState } from './hooks'
import { Hud } from './hud/hud'
import { PauseScreen } from './pause-screen'
import { ReportScreen } from './report-screen'
import { ResultsScreen } from './results-screen'
import { TitleScreen } from './title-screen'
import { Wordmark } from './wordmark'

let loading: Promise<Game> | null = null

/** Loads once, however many times React asks. */
function load(progress: (share: number) => void): Promise<Game> {
  loading ??= import('../play/loading').then(({ loadGame }) => loadGame(document.querySelector<HTMLCanvasElement>('#stage')!, progress))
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

const SCREENS: Record<Screen, ComponentType<{ game: Game }>> = {
  title: TitleScreen, card: CardScreen, race: RaceScreen, results: ResultsScreen, report: ReportScreen, ending: EndingScreen,
}

function Machine({ game }: { game: Game }) {
  const { screen, ready } = useGameState(game)
  const Current = SCREENS[screen]
  return (
    <>
      <div className={ready ? 'curtain' : 'curtain drawn'}><img src={BACKDROPS.golden} alt="" /></div>
      <Current game={game} />
    </>
  )
}

function RaceScreen({ game }: { game: Game }) {
  const { paused } = useGameState(game)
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
