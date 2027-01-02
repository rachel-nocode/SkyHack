import { useRef, type RefObject } from 'react'
import type { Game } from '../../play/game'
import { damp } from '../../sim/math'
import { fill, useFrame } from '../hooks'

/** A ring that is always as full as the overdrive meter, and is marked with what the meter is doing. */
export function useOverdrive<T extends HTMLElement>(game: Game): RefObject<T | null> {
  const ring = useRef<T>(null)
  const shown = useRef(0)
  useFrame(game, (dt) => {
    const { current } = ring
    if (!current) return
    const { meter, state } = game.race.overdrive
    // Slides towards what was earned, so that every bit of style can be seen going in.
    const next = damp(shown.current, meter, 12, dt)
    shown.current = Math.abs(meter - next) < 0.004 ? meter : next
    fill(current, shown.current)
    if (current.dataset.state !== state) current.dataset.state = state
  })
  return ring
}
