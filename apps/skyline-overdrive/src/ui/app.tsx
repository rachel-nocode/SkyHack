import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { firstRoad } from '../play/dare'
import type { Game, Screen } from '../play/game'
import { prefetchModels } from '../play/prefetch'
import { AREAS } from '../sim/areas'
import { BACKDROPS } from './backdrops'
import { CoverScreen } from './cover-screen'
import { EndingScreen } from './ending-screen'
import { useGameState } from './hooks'
import { Hud } from './hud/hud'
import { Mist } from './mist'
import { PauseScreen } from './pause-screen'
import { ReportScreen } from './report-screen'
import { ResultsScreen } from './results-screen'
import { TitleScreen } from './title-screen'
import { Wordmark } from './wordmark'

let loading: Promise<Game> | null = null

/** Loads once, however many times React asks. */
function load(progress: (share: number) => void): Promise<Game> {
  if (!loading) {
    prefetchModels()
    loading = import('../play/loading').then(({ loadGame }) => loadGame(document.querySelector<HTMLCanvasElement>('#stage')!, progress))
  }
  return loading
}

export function App() {
  const [game, setGame] = useState<Game | null>(null)
  const [share, setShare] = useState(0.04)
  const [starting, setStarting] = useState(false)
  const [broken, setBroken] = useState(false)
  /** The ride somebody picked before the game was here. It starts the moment it can. */
  const early = useRef<number | null | undefined>(undefined)
  useEffect(() => {
    load(setShare).then((loaded) => {
      // Lets test scripts drive the real page one step at a time.
      if (import.meta.env.DEV) Object.assign(window, { game: loaded })
      if (early.current !== undefined) void loaded.ride(early.current)
      setGame(loaded)
      setStarting(false)
    }, (problem: unknown) => {
      console.error(problem)
      setBroken(true)
    })
  }, [])
  if (broken) return <Trouble>This browser could not start the game. Update it, or try Chrome, Edge, Firefox or Safari on another device.</Trouble>
  const ride = (area: number | null) => {
    if (game) void game.ride(area)
    else {
      early.current = area
      setStarting(true)
    }
  }
  return (
    <>
      <Curtain game={game} />
      <Mist game={game} />
      <CurrentScreen game={game} title={<TitleScreen game={game} share={share} starting={starting} onRide={ride} />} />
    </>
  )
}

/** A photo of the road, whenever the road itself is not there to be seen. */
function Curtain({ game }: { game: Game | null }) {
  const [first] = useState(firstRoad)
  const { ready, screen, area } = useGameState(game) ?? { ready: false, screen: 'title', area: first }
  const drawn = screen === 'cover' || (!ready && screen !== 'passage')
  return (
    <div className={drawn ? 'curtain drawn' : 'curtain'}>
      <img src={area === null ? BACKDROPS.thunderhead : BACKDROPS[AREAS[area].id]} alt="" />
    </div>
  )
}

const SCREENS: Record<Exclude<Screen, 'title'>, ComponentType<{ game: Game }>> = {
  cover: CoverScreen, race: RaceScreen, results: ResultsScreen, report: ReportScreen, ending: EndingScreen,
  // The same one again, so that a thumb that is still on the glass keeps steering on the next road.
  passage: RaceScreen,
}

function CurrentScreen({ game, title }: { game: Game | null; title: ReactNode }) {
  const state = useGameState(game)
  if (state?.stuck) return <Trouble>The road did not load. Check your connection, then try again.</Trouble>
  if (!game || !state || state.screen === 'title') return title
  const Current = SCREENS[state.screen]
  return <Current game={game} />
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

function Trouble({ children }: { children: string }) {
  return (
    <main className="screen trouble">
      <Wordmark />
      <p className="pitch">{children}</p>
      <button type="button" className="button big" onClick={() => window.location.reload()}>Try again</button>
    </main>
  )
}
