import { useEffect, useState } from 'react'
import type { Game } from '../play/game'

/** Just after the score stops counting. */
const STAMP_AT = 1150

/**
 * True once the rank has been stamped on the page. People are still hammering the strike button
 * when a ride ends, so nothing should listen to them before that.
 */
export function useStamp(game: Game): boolean {
  const [stamped, setStamped] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      game.sound.play('uiStamp')
      setStamped(true)
    }, STAMP_AT)
    return () => window.clearTimeout(timer)
  }, [game])
  return stamped
}
