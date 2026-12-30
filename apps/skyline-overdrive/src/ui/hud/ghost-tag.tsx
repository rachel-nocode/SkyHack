import { useRef } from 'react'
import type { Game } from '../../play/game'
import { clamp } from '../../sim/math'
import { ghostOf } from '../../sim/quick-race'
import { useFrame, write } from '../hooks'

/** Metres above the road, just over their helmet. */
const LIFT = 1.95

/** Three letters over the ghost, so that everyone can see whose ride it was. */
export function GhostTag({ game }: { game: Game }) {
  const plate = useRef<HTMLDivElement>(null)
  useFrame(game, () => {
    const { current } = plate
    const { race, show } = game
    const ghost = ghostOf(race)
    if (!current || !ghost) return
    const { s, x, h } = ghost.rider
    const at = race.phase === 'racing' && show.ghost.shown > 0.05 ? show.locate({ s, x, h: h + LIFT }) : null
    current.style.opacity = at ? show.ghost.shown.toFixed(2) : '0'
    if (!at) return
    write(current, ghost.ride.tag)
    const size = clamp(1.1 - Math.abs(s - race.player.s) / 130, 0.6, 1)
    current.style.transform = `translate(${(at.x * window.innerWidth).toFixed(1)}px, ${(at.y * window.innerHeight).toFixed(1)}px) translate(-50%, -100%) scale(${size.toFixed(3)})`
  })
  return <div className="ghost-tag" ref={plate} />
}
