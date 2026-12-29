import { useRef } from 'react'
import type { Game } from '../../play/game'
import { useRaceEvent } from '../hooks'

const FLASH: Keyframe[] = [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0.35, offset: 0.5 }, { opacity: 0.9, offset: 0.7 }, { opacity: 0 }]

/** Lights up the side of the screen a swing is coming from. */
export function EdgeWarning({ game }: { game: Game }) {
  const left = useRef<HTMLElement>(null)
  const right = useRef<HTMLElement>(null)
  useRaceEvent(game, (event) => {
    if (event.type !== 'tell') return
    const { race } = game
    const edge = race.rider(event.rider).x < race.player.x ? left : right
    edge.current?.animate(FLASH, { duration: 620 })
  })
  return (
    <div className="edges" aria-hidden="true">
      <i ref={left} />
      <b ref={right} />
    </div>
  )
}
