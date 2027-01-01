import { useRef } from 'react'
import type { Game } from '../../play/game'
import { ghostOf } from '../../sim/quick-race'
import { gap } from '../format'
import { useFrame, write } from '../hooks'

/** Seconds after the start in which nobody is ahead of anybody. */
const TOGETHER = 2

/** How far apart you and the ghost are. */
export function Lead({ game }: { game: Game }) {
  const chip = useRef<HTMLSpanElement>(null)
  useFrame(game, () => {
    const { race } = game
    const ghost = ghostOf(race)
    if (!ghost || race.phase !== 'racing') return
    const ahead = ghost.timeAt(race.player.s) - race.time
    write(chip.current, race.time < TOGETHER ? '' : gap(ahead, ghost.ride.tag))
    chip.current?.classList.toggle('behind', ahead < 0)
  })
  return <span className="lead paper strip" ref={chip} />
}
