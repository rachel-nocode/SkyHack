import type { CSSProperties } from 'react'
import type { Game } from '../play/game'
import { STORY } from '../play/story'
import { AREAS } from '../sim/areas'
import { useGameState, useMenu } from './hooks'
import { Slip } from './paper/slip'
import { Said } from './said'

const QUICK = { name: 'Quick race', cover: { text: 'Eight riders, 80 seconds, one winner.' } }

/** Where the ride is going, and one sentence, while the road is being laid. It leaves by itself. */
export function CoverScreen({ game }: { game: Game }) {
  const { area } = useGameState(game)
  const { name, cover } = area === null ? QUICK : { ...AREAS[area], ...STORY[AREAS[area].id] }
  const longest = Math.max(...name.split(' ').map((word) => word.length))
  useMenu(game, (key) => {
    if (key === 'back') void game.toTitle()
    else if (key === 'confirm') game.hurry()
  })
  return (
    <main className="screen cover" onClick={() => game.hurry()}>
      <Slip
        head={(
          <>
            <h2 className="worn" style={{ '--letters': longest } as CSSProperties}>{name}</h2>
            <Said className="verdict" line={cover} />
          </>
        )}
      />
    </main>
  )
}
