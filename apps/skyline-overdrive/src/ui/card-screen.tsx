import type { Game } from '../play/game'
import { STORY } from '../play/story'
import { AREAS } from '../sim/areas'
import { BACKDROPS } from './backdrops'
import { useGameState, useMenu } from './hooks'
import { Stops } from './stops'
import { Telling } from './telling'
import { useTelling } from './use-telling'

/** The page before an area. It hides the road being laid behind it. */
export function CardScreen({ game }: { game: Game }) {
  const { area } = useGameState(game)
  return area !== null && <Card key={area} game={game} area={area} />
}

function Card({ game, area }: { game: Game; area: number }) {
  const { ready, journey } = useGameState(game)
  const { id, name } = AREAS[area]
  const { card } = STORY[id]
  const { shown, told, hurry } = useTelling(game, card)
  useMenu(game, (key) => {
    if (key === 'back') void game.toTitle()
    else if (key === 'confirm' && told) game.depart()
    else if (key === 'confirm') hurry()
  })
  return (
    <main className="screen page card" onClick={hurry}>
      <div className="page-photo"><img src={BACKDROPS[id]} alt="" /></div>
      <Stops journey={journey} at={area} />
      <h2>{name}</h2>
      <Telling lines={card} shown={shown} />
      <footer>
        <button type="button" className={told ? 'button big' : 'button big plain'} disabled={!ready} onClick={() => game.depart()}>
          {ready ? 'Ride' : 'Hold on'}
        </button>
        <button type="button" className="quiet" onClick={() => void game.toTitle()}>Home</button>
      </footer>
    </main>
  )
}
