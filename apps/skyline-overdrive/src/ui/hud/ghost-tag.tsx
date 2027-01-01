import { useRef, type RefObject } from 'react'
import type { Game } from '../../play/game'
import { clamp } from '../../sim/math'
import { ghostOf } from '../../sim/quick-race'
import { useFrame, write } from '../hooks'
import { isFree, patchesOf } from './patch'

/** Metres above the road, just over their helmet. */
const LIFT = 1.95
/** Room the letters take up on screen, in pixels at full size: half their width, and their height. */
const ROOM = { half: 26, tall: 30 }

/** Three letters over the ghost, so that everyone can see whose ride it was. They wait while a headline or a tip of the `display` is there. */
export function GhostTag({ game, display }: { game: Game; display: RefObject<HTMLElement | null> }) {
  const plate = useRef<HTMLDivElement>(null)
  useFrame(game, () => {
    const { current } = plate
    const { race, show } = game
    const ghost = ghostOf(race)
    if (!current || !ghost) return
    const { s, x, h } = ghost.rider
    const at = race.phase === 'racing' && show.ghost.shown > 0.05 ? show.locate({ s, x, h: h + LIFT }) : null
    if (!at) {
      current.style.opacity = '0'
      return
    }
    const size = clamp(1.1 - Math.abs(s - race.player.s) / 130, 0.6, 1)
    const patch = { x: at.x * window.innerWidth, y: at.y * window.innerHeight, half: ROOM.half * size, tall: ROOM.tall * size }
    write(current, ghost.ride.tag)
    current.style.opacity = isFree(patch, patchesOf(display.current)) ? show.ghost.shown.toFixed(2) : '0'
    current.style.transform = `translate(${patch.x.toFixed(1)}px, ${patch.y.toFixed(1)}px) translate(-50%, -100%) scale(${size.toFixed(3)})`
  })
  return <div className="ghost-tag" ref={plate} />
}
