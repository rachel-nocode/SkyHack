import type { Game } from '../play/game'
import { STORY } from '../play/story'
import { AREAS } from '../sim/areas'
import type { DeliveryStats } from '../sim/delivery'
import { clock } from './format'
import { useGameState } from './hooks'
import { MenuList, type Choice } from './menu-list'
import { Facts, FinalScore, Stamp } from './result-parts'
import { Said } from './said'
import { Stops } from './stops'
import { useStamp } from './use-stamp'

/** How a ride through one area went, and where to go from here. */
export function ReportScreen({ game }: { game: Game }) {
  const { area, report } = useGameState(game)
  return area !== null && report && <Report game={game} area={area} {...report} />
}

function Report({ game, area, won, stats }: { game: Game; area: number; won: boolean; stats: DeliveryStats }) {
  const { journey } = useGameState(game)
  const stamped = useStamp(game)
  const { id, name } = AREAS[area]
  const { advice, won: praise } = STORY[id]
  const home: Choice = { label: 'Home', act: () => void game.toTitle() }
  const again = () => void game.again()
  const choices = won
    ? [{ label: `Next: ${AREAS[journey.area].name}`, act: () => void game.ride(journey.area) }, { label: 'Ride it again', act: again }, home]
    : [{ label: 'Try again', act: again }, home]
  return (
    <main className={won ? 'screen results report' : 'screen results report lost'}>
      <section className="result-card">
        <header>
          <h2>{won ? name : 'The battery ran out'}</h2>
          {won && <Stamp rank={stats.rank} />}
        </header>
        <Said className="verdict" line={won ? { text: praise } : { who: 'doc', text: advice }} />
        <FinalScore game={game} score={stats.score} />
        <div className="result-more">
          <Facts
            facts={[
              ['Gang beaten', `${stats.knockouts} of ${stats.foes}`],
              ['Wrecks', String(stats.wrecks)],
              won ? ['Battery left', `${Math.ceil(stats.charge * 100)}%`] : ['Best chain', String(stats.bestChain)],
              ['Time', clock(stats.seconds)],
            ]}
          />
          {won && <Stops journey={journey} at={journey.area} />}
          <div className="wakes" inert={!stamped}>
            {stamped && <MenuList game={game} choices={choices} onBack={home.act} />}
          </div>
        </div>
      </section>
    </main>
  )
}
