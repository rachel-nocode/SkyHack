import type { Game } from '../play/game'
import { STORY } from '../play/story'
import { AREAS } from '../sim/areas'
import type { DeliveryStats } from '../sim/delivery'
import { clock } from './format'
import { useGameState } from './hooks'
import { MenuList } from './menu-list'
import { Facts, FinalScore } from './result-parts'
import { Said } from './said'
import { useStamp } from './use-stamp'

/** How a ride through one area was lost, and the way back in. Nobody stops to read when they win. */
export function ReportScreen({ game }: { game: Game }) {
  const { area, report } = useGameState(game)
  return area !== null && report && <Report game={game} area={area} stats={report} />
}

function Report({ game, area, stats }: { game: Game; area: number; stats: DeliveryStats }) {
  const awake = useStamp(game)
  const home = () => void game.toTitle()
  return (
    <main className="screen results report lost">
      <section className="result-card">
        <h2>The battery ran out</h2>
        <Said className="verdict" line={{ who: 'doc', text: STORY[AREAS[area].id].advice }} />
        <FinalScore game={game} score={game.points} />
        <div className="result-more">
          <Facts
            facts={[
              ['Gang beaten', `${stats.knockouts} of ${stats.foes}`],
              ['Wrecks', String(stats.wrecks)],
              ['Best chain', String(stats.bestChain)],
              ['Time', clock(stats.seconds)],
            ]}
          />
          <div className="wakes" inert={!awake}>
            {awake && <MenuList game={game} choices={[{ label: 'Try again', act: () => void game.again() }, { label: 'Home', act: home }]} onBack={home} />}
          </div>
        </div>
      </section>
    </main>
  )
}
