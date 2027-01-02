import type { Game } from '../play/game'
import { STORY } from '../play/story'
import { AREAS } from '../sim/areas'
import type { DeliveryStats } from '../sim/delivery'
import { clock } from './format'
import { useGameState } from './hooks'
import { MenuList } from './menu-list'
import { Slip } from './paper/slip'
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
      <Slip
        head={(
          <>
            <h2 className="rubber worn"><span>The battery</span> <span>ran out</span></h2>
            <Said className="verdict" line={{ who: 'doc', text: STORY[AREAS[area].id].advice }} />
            <FinalScore game={game} score={game.points} />
          </>
        )}
        ends={awake && <MenuList game={game} choices={[{ label: 'Try again', act: () => void game.again() }, { label: 'Home', act: home }]} onBack={home} />}
      >
        <Facts
          facts={[
            ['Gang beaten', `${stats.knockouts} of ${stats.foes}`],
            ['Wrecks', String(stats.wrecks)],
            ['Best chain', String(stats.bestChain)],
            ['Time', clock(stats.seconds)],
          ]}
        />
      </Slip>
    </main>
  )
}
