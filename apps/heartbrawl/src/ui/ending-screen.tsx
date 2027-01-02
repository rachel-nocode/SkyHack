import { useState } from 'react'
import type { Game } from '../play/game'
import { totalOf } from '../play/journey'
import { ENDING, type Page } from '../play/story'
import { clock } from './format'
import { useFrame, useGameState, useMenu } from './hooks'
import { MenuList } from './menu-list'
import { Slip } from './paper/slip'
import { Facts, FinalScore } from './result-parts'
import { Stops } from './stops'
import { Telling } from './telling'
import { useStamp } from './use-stamp'
import { useTelling } from './use-telling'

/** After the last gate: two short scenes that play by themselves, and then the whole journey added up. */
export function EndingScreen({ game }: { game: Game }) {
  const [scene, setScene] = useState<'arrival' | 'epilogue' | 'journey'>('arrival')
  if (scene === 'journey') return <Journey game={game} />
  if (scene === 'epilogue') return <Epilogue game={game} onDone={() => setScene('journey')} />
  const leave = () => {
    void game.sixWeeksLater()
    setScene('epilogue')
  }
  return <Arrival game={game} onDone={leave} />
}

/** Nobody says a word until the bike stands at the doors. */
function Arrival({ game, onDone }: { game: Game; onDone: () => void }) {
  const [there, setThere] = useState(game.parked)
  useFrame(game, () => game.parked && setThere(true))
  return <Scene game={game} page={ENDING.arrival} allowed={there ? undefined : 0} onWait={() => setThere(true)} onDone={onDone} />
}

/** The first line covers for the road that is being laid behind it. */
function Epilogue({ game, onDone }: { game: Game; onDone: () => void }) {
  const { ready } = useGameState(game)
  return <Scene game={game} page={ENDING.epilogue} allowed={ready ? undefined : 1} onDone={onDone} />
}

interface SceneProps {
  game: Game
  page: Page
  /** How many lines there is a picture for. All of them, unless it says otherwise. */
  allowed?: number
  /** Somebody would rather not wait for the first line. */
  onWait?: () => void
  onDone: () => void
}

function Scene({ game, page, allowed = page.lines.length, onWait, onDone }: SceneProps) {
  const { shown, hurry } = useTelling(game, page, allowed, onDone)
  const next = shown === 0 && onWait ? onWait : hurry
  useMenu(game, (key) => key === 'confirm' && next())
  return (
    <main className="screen scene" onClick={next}>
      <Telling lines={page.lines} shown={shown} />
    </main>
  )
}

function Journey({ game }: { game: Game }) {
  const { journey } = useGameState(game)
  const stamped = useStamp(game)
  const { score, knockouts, wrecks, seconds } = totalOf(journey)
  const home = () => void game.toTitle()
  return (
    <main className="screen results report">
      <Slip
        head={(
          <>
            <h2 className="rubber done worn">Delivered</h2>
            <p className="verdict">The heart got there before sunrise.</p>
            <FinalScore game={game} score={score} />
          </>
        )}
        ends={stamped && <MenuList game={game} choices={[{ label: 'Home', act: home }]} onBack={home} />}
      >
        <Stops journey={journey} at={-1} />
        <Facts facts={[['Gang beaten', String(knockouts)], ['Wrecks', String(wrecks)], ['Time on the road', clock(seconds)]]} />
      </Slip>
    </main>
  )
}
