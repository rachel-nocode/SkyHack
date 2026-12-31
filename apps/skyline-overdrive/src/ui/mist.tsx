import { useState, type CSSProperties } from 'react'
import type { Game } from '../play/game'
import { AREAS } from '../sim/areas'
import type { AreaId } from '../sim/delivery'
import { useGameState } from './hooks'
import tuft from './tuft.webp'

/** Tufts that fly past: which way, in turns, how big they get, and how far into their flight they are at the start. */
const TUFTS: ReadonlyArray<readonly [way: number, size: number, at: number]> = [
  [0.04, 1, 0], [0.55, 1.25, 0.12], [0.3, 0.9, 0.24], [0.8, 1.1, 0.35], [0.17, 1.3, 0.46], [0.66, 0.85, 0.57], [0.42, 1.15, 0.68], [0.92, 1.2, 0.8], [0.24, 1, 0.9],
]

/**
 * The cloud between two areas. The game paints the first and the last of it on the road itself. This is the
 * middle, where one road is swapped for another. It keeps moving, even while the page is too busy to draw the game.
 */
export function Mist({ game }: { game: Game | null }) {
  const state = useGameState(game)
  const [ahead, setAhead] = useState<AreaId | null>(null)
  const inside = state?.screen === 'passage'
  if (inside && !ahead) setAhead(AREAS[state.journey.area].id)
  if (!ahead) return null
  return (
    <div className={inside ? 'mist' : 'mist opens'} data-area={ahead} aria-hidden="true" onAnimationEnd={() => !inside && setAhead(null)}>
      {TUFTS.map(([way, size, at]) => (
        <i key={way} style={{ '--way': `${way}turn`, '--size': size, '--at': at } as CSSProperties}><img src={tuft} alt="" /></i>
      ))}
    </div>
  )
}
