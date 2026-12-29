import { useState } from 'react'
import type { Game } from '../play/game'
import { totalOf } from '../play/journey'
import { ENDING, type Line } from '../play/story'
import { clock } from './format'
import { useGameState, useMenu } from './hooks'
import { MenuList } from './menu-list'
import { Facts, FinalScore } from './result-parts'
import { Stops } from './stops'
import { Telling } from './telling'
import { useStamp } from './use-stamp'
import { useTelling } from './use-telling'

const PAGES: ReadonlyArray<readonly Line[]> = [ENDING.hospital, ENDING.later]

/** After the last gate: two short scenes, and then the whole journey added up. */
export function EndingScreen({ game }: { game: Game }) {
  const [page, setPage] = useState(0)
  if (page === PAGES.length) return <Journey game={game} />
  return <Scene key={page} game={game} lines={PAGES[page]} onDone={() => setPage(page + 1)} />
}

function Scene({ game, lines, onDone }: { game: Game; lines: readonly Line[]; onDone: () => void }) {
  const { shown, told, hurry } = useTelling(game, lines)
  const next = told ? onDone : hurry
  useMenu(game, (key) => key === 'confirm' && next())
  return (
    <main className="screen page scene" onClick={next}>
      <Telling lines={lines} shown={shown} />
      <footer><button type="button" className="quiet">Next</button></footer>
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
      <section className="result-card">
        <h2>The Heart</h2>
        <p className="verdict">Delivered before sunrise.</p>
        <FinalScore game={game} score={score} />
        <div className="result-more">
          <Stops journey={journey} at={-1} />
          <Facts facts={[['Gang beaten', String(knockouts)], ['Wrecks', String(wrecks)], ['Time on the road', clock(seconds)]]} />
          <div className="wakes" inert={!stamped}>
            {stamped && <MenuList game={game} choices={[{ label: 'Home', act: home }]} onBack={home} />}
          </div>
        </div>
      </section>
    </main>
  )
}
