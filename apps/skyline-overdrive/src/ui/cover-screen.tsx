import type { Game } from '../play/game'
import { STORY } from '../play/story'
import { AREAS } from '../sim/areas'
import { useGameState, useMenu } from './hooks'
import { Said } from './said'

const QUICK = { name: 'Quick race', cover: { text: 'Eight riders, 80 seconds, one winner.' } }

/** Where the ride is going, and one sentence, while the road is being laid. It leaves by itself. */
export function CoverScreen({ game }: { game: Game }) {
  const { area } = useGameState(game)
  const { name, cover } = area === null ? QUICK : { ...AREAS[area], ...STORY[AREAS[area].id] }
  useMenu(game, (key) => {
    if (key === 'back') void game.toTitle()
    else if (key === 'confirm') game.hurry()
  })
  return (
    <main className="screen cover" onClick={() => game.hurry()}>
      <h2>{name}</h2>
      <Said line={cover} />
    </main>
  )
}
